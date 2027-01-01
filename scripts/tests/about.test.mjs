/**
 * seechen.github.io
 * https://github.com/SeeChen/seechen.github.io
 *
 * Copyright (C) 2024-2026 LEE SEE CHEN.
 *
 * This file is licensed under the MIT + No Capture License (MITNC-1.1).
 *
 * SPDX-License-Identifier: LicenseRef-MITNC-1.1
 * Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
 */

/**
 * @fileoverview About page configuration, translation and lifecycle tests.
 */

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

globalThis.window = {
    location: new URL('https://example.test/'),
    addEventListener() {},
    history: {replaceState(state) { this.state = state; }},
};

const {SEECHEN_WEBPAGE_CONFIG: config} = await import('../../src/js/config/app-config.js');
const {SEECHEN_WEBPAGE_CONTEXT: context} = await import('../../src/js/core/app-context.js');
const {SEECHEN_RESOURCE: resource} = await import('../../src/js/services/resource.js');
const {SEECHEN_I18N: i18n} = await import('../../src/js/services/i18n-service.js');
const {router} = await import('../../src/js/core/route.js');
const {vDom} = await import('../../src/js/core/vDom.js');
const {default: about} = await import('../../src/js/pages/about.js');
const {loadArticleCatalog} = await import('../../src/js/repositories/articles-repository.js');
const read = path => readFile(new URL('../..' + path, import.meta.url));
const json = async path => JSON.parse(await read(path));
const manifest = await json(config.REGISTRY.SITE_MANIFEST);
router.initialize(manifest.ROUTER);
const route = router.matchRoute(router.pathFor('ABOUT'));
const template = await json(config.REGISTRY.PAGES_LAYOUT[route.layout]);
const lifecycle = {signal: new AbortController().signal};

function nodes(node, tag) {
    if (typeof node === 'string') return [];
    return [
        ...(node.tag === tag ? [node] : []),
        ...node.children.flatMap(child => nodes(child, tag)),
    ];
}

function render(state) {
    return vDom.create(about.transformLayout(structuredClone(template), route, state));
}

async function setup(t, sections, showIndex = true, catalog) {
    const requests = t.mock.method(resource, 'getJson', async path => {
        if (path === manifest.DATA.ABOUT.CONTENT && sections) return {sections, showIndex};
        if (path === manifest.DATA.ARTICLES.CATALOG && catalog) return catalog;
        return json(path);
    });
    context.LANGUAGE.CURRENT = config.LANGUAGE.DEFAULT;
    await i18n.loadNamespaces(['ABOUT', 'SHELL']);
    return requests;
}

test('About uses registered resources and resolves its content in every supported language', async t => {
    const requests = await setup(t);
    assert.equal(route.isFallback, false);
    assert.equal(router.getRouteByName('ABOUT').ENABLED, true);
    const state = await about.load(route, lifecycle);
    const keys = new Set();
    JSON.parse(await read(manifest.DATA.ABOUT.CONTENT), (field, value) => {
        if (field.endsWith('Key')) keys.add(value);
        return value;
    });
    for (const locale of config.LANGUAGE.SUPPORTED) {
        context.LANGUAGE.CURRENT = locale;
        const dictionary = await i18n.loadNamespace('ABOUT');
        await i18n.loadNamespace('SHELL');
        for (const key of keys) assert.ok(dictionary[key], locale + '/' + key);
        const view = render(state);
        assert.deepEqual(nodes(view, 'h1').map(node => node.children[0]), [dictionary.TITLE]);
        for (const image of nodes(view, 'img')) {
            assert.ok(image.props.alt);
            if (image.props.src.startsWith('/')) assert.ok((await read(image.props.src)).length);
        }
        const ids = new Set(nodes(view, 'section').map(node => '#' + node.props.id));
        for (const nav of nodes(view, 'nav')) {
            for (const link of nodes(nav, 'a')) assert.ok(ids.has(link.props.href));
        }
    }
    assert.equal(requests.mock.calls.filter(c => c.arguments[0] === manifest.DATA.ABOUT.CONTENT).length, 1);
    assert.ok(!requests.mock.calls.some(c => c.arguments[0].endsWith('.md')));
});

test('About keeps contact links with the author and reserves legacy fragments only when available', async t => {
    const sections = [
        {id: 'overview', type: 'profile', titleKey: 'OVERVIEW'},
        {id: 'site', type: 'text', titleKey: 'SITE'},
        {id: 'studio', type: 'studio', titleKey: 'STUDIO', headingKey: 'STUDIO_HEADING'},
        {id: 'thanks', type: 'text', titleKey: 'THANKS'},
        {id: 'profile', type: 'contact', titleKey: 'PROFILE', bodyKey: 'BIO', emailId: 'email',
            items: [{socialId: 'github'}]},
    ];
    await setup(t, sections);
    const view = render(await about.load(route, lifecycle));
    const links = nodes(nodes(view, 'nav')[0], 'a');
    assert.deepEqual(links.map(link => link.props.href),
        ['#about-site', '#about-studio', '#about-thanks', '#about-profile']);
    assert.ok(links.every(link => link.children.length === 2 && !nodes(link, 'span')
        .some(span => span.props.class === 'about__arrow')));
    const author = nodes(view, 'section').at(-1);
    assert.deepEqual(nodes(author, 'h2').map(title => title.props.id), ['about-contact']);
    assert.equal(nodes(view, 'div').filter(div => div.props.id === 'about-journey').length, 1);
    const [mail, social] = nodes(author, 'a');
    assert.equal(mail.props.href, manifest.SOCIAL.ITEMS.find(item => item.ID === 'email').HREF);
    assert.equal(social.props.target, '_blank');
    assert.equal(social.props.rel, 'noopener noreferrer');
    sections.push({id: 'contact', type: 'text', titleKey: 'PROFILE'},
        {id: 'journey', type: 'text', titleKey: 'SITE'});
    const custom = render(await about.load(route, lifecycle));
    assert.ok(!nodes(custom, 'h2').some(title => title.props.id === 'about-contact'));
    assert.ok(!nodes(custom, 'div').some(div => div.props.id === 'about-journey'));
});

test('credits show only linked local portraits in configured order with translated names', async t => {
    const person = {id: 'guest', titleKey: 'CONTACT', avatar: '/images/one.png', href: 'https://example.org/one', order: 10};
    const section = {
        id: 'friends', type: 'credits', titleKey: 'TYPEFACES', bodyKey: 'INVITATION',
        people: [
            {...person, id: 'later', titleKey: 'SITE', avatar: '/images/two.png', href: 'https://example.org/two', order: 20},
            {...person, href: 'javascript:void(0)'}, {...person, href: '/articles'},
            {...person, avatar: '//example.org/x'}, {...person, avatar: 'https://example.org/x'},
            {...person, avatar: 'relative.png'}, {...person, avatar: null},
            null, {id: 'incomplete'}, {...person, id: 'hidden', enabled: false}, person,
        ],
    };
    await setup(t, [section]);
    const state = await about.load(route, lifecycle);
    for (const locale of config.LANGUAGE.SUPPORTED) {
        context.LANGUAGE.CURRENT = locale;
        const dictionary = await i18n.loadNamespace('ABOUT');
        const view = render(state);
        const links = nodes(view, 'a');
        assert.deepEqual(links.map(link => link.props.href), [person.href, section.people[0].href]);
        assert.ok(links.every(link => link.props.target === '_blank' && link.props.rel === 'noopener noreferrer' &&
            link.children.length === 1 && link.children[0].tag === 'img'));
        assert.deepEqual(nodes(view, 'img').map(img => [img.props.src, img.props.alt]),
            [[person.avatar, dictionary.CONTACT], [section.people[0].avatar, dictionary.SITE]]);
        assert.equal(nodes(view, 'details').length, 0);
        assert.ok(nodes(view, 'p').length);
    }
    section.people = [];
    assert.ok(!nodes(render(await about.load(route, lifecycle)), 'div').some(node => node.props.class === 'about__people'));
});

test('font credits use the configured typeface and leave unstyled names alone', async t => {
    await setup(t, [{
        id: 'thanks', type: 'credits', titleKey: 'THANKS', listKey: 'FONTS',
        items: [
            {name: 'Example A', roleKey: 'FONT_MONO', font: 'mono', order: 20},
            {name: 'Example B', roleKey: 'FONT_BRAND', order: 10},
        ],
    }], false);
    const view = render(await about.load(route, lifecycle));
    assert.deepEqual(nodes(view, 'dt').map(node => [node.children[0], node.props['data-font']]),
        [['Example B', undefined], ['Example A', 'mono']]);
    assert.deepEqual(nodes(view, 'dd').map(node => node.children[0]),
        ['FONT_BRAND', 'FONT_MONO'].map(key => i18n.t('ABOUT', key)));
});

test('visibility and order drive the hero, chapter links, numbering and nested items', async t => {
    const sections = [
        {id: 'intro', type: 'profile', titleKey: 'OVERVIEW', greetingKey: 'INTRO', order: 10,
            portrait: {imageRef: 'WORKSPACE', altKey: 'WORKSPACE_ALT'}},
        {id: 'work', type: 'studio', enabled: false, articles: {collection: 'hidden'}},
        {id: 'road', type: 'timeline', titleKey: 'SITE', order: 20, initial: 'recent', items: [
            {id: 'recent', order: 2, titleKey: 'PROFILE', bodyKey: 'BIO', dateKey: 'OVERVIEW'},
            {id: 'old', order: 1, titleKey: 'ORIGIN_TITLE', bodyKey: 'ORIGIN_BODY', date: '2021'},
            {id: 'draft', order: 0, enabled: false},
        ]},
        {id: 'start', type: 'text', titleKey: 'SITE', bodyKey: 'SITE_BODY', order: 5},
    ];
    const requests = await setup(t, sections);
    const state = await about.load(route, lifecycle);
    assert.deepEqual(state.sections.map(s => s.id), ['start', 'intro', 'road']);
    const view = render(state);
    const indexLinks = page => nodes(nodes(page, 'nav')[0], 'a').map(a => a.props.href);
    assert.deepEqual(indexLinks(view), ['#about-start', '#about-intro', '#about-road']);
    assert.deepEqual(nodes(view, 'small').map(s => s.children[0]), ['01', '02', '03']);
    assert.deepEqual(nodes(view, 'details').map(node => node.props.open), [false, true]);
    assert.equal(nodes(view, 'h1').length, 1);
    sections[0].order = 1;
    const first = render(await about.load(route, lifecycle));
    const header = nodes(first, 'header')[0];
    assert.equal(header.props.id, 'about-intro');
    assert.equal(nodes(header, 'img')[0].props.src, manifest.SITE.IMAGES.WORKSPACE);
    assert.deepEqual(indexLinks(first), ['#about-start', '#about-road']);
    for (const section of sections) section.enabled = false;
    const empty = render(await about.load(route, lifecycle));
    assert.equal(nodes(empty, 'h1').length, 1);
    assert.equal(nodes(empty, 'nav').length + nodes(empty, 'section').length, 0);
    assert.ok(!requests.mock.calls.some(c => c.arguments[0] === manifest.DATA.ARTICLES.CATALOG));
});

test('a disabled release falls back to the first visible version and contact links use the manifest', async t => {
    const link = manifest.SOCIAL.ITEMS.find(item => item.ENABLED !== false);
    await setup(t, [
        {id: 'site', type: 'versions', titleKey: 'SITE', initial: 'hidden', items: [
            {id: 'hidden', enabled: false},
            {id: 'origin', titleKey: 'ORIGIN_TITLE', labelKey: 'ORIGIN_LABEL'},
            {id: 'now', releaseId: manifest.CURRENT_RELEASE, titleKey: 'RELEASE_TITLE', labelKey: 'RELEASE_LABEL'},
        ]},
        {id: 'social', type: 'contact', titleKey: 'PROFILE', items: [
            {socialId: 'unknown'}, {socialId: link.ID}, {socialId: link.ID, enabled: false},
        ]},
    ], false);
    const view = render(await about.load(route, lifecycle));
    assert.equal(nodes(view, 'nav').length, 0);
    const choices = nodes(view, 'input');
    const panels = nodes(view, 'div').filter(node => node.props.class === 'about__history');
    assert.deepEqual(choices.map(input => input.props.checked), [true, false]);
    assert.deepEqual(choices.map(input => input.props['aria-controls']), panels.map(panel => panel.props.id));
    assert.deepEqual(panels.map(panel => panel.props.inert), [false, true]);
    assert.deepEqual(nodes(view, 'a').map(a => a.props.href), [link.HREF]);
});

test('studio links stay in the configured collection and never expose an unrelated feed', async t => {
    const articles = {collection: 'sample', labelKey: 'STUDIO_READ', linkKey: 'STUDIO_ALL', limit: 1};
    const studio = {id: 'lab', type: 'studio', titleKey: 'STUDIO', headingKey: 'STUDIO_HEADING', articles};
    await setup(t, [studio], false, {
        collections: [{id: 'sample', labelKey: 'STUDIO'}],
        items: ['first', 'second'].map(slug => ({
            slug, published: '2026-01-01', collections: ['sample'],
            copy: {[config.LANGUAGE.DEFAULT]: {title: slug, summary: slug, path: '/' + slug + '.md'}},
        })),
    });
    const state = await about.load(route, lifecycle);
    assert.equal(nodes(render(state), 'a').length, 0);
    state.catalog = await loadArticleCatalog(lifecycle.signal);
    const links = nodes(render(state), 'a');
    assert.deepEqual(links.map(link => router.matchRoute(link.props.href).name), ['ARTICLE', 'ARTICLES']);
    assert.ok(links.every(link => link.props.href.endsWith('?collection=sample')));
    const detailPath = links[0].props.href.split('?')[0];
    const restored = await about.load({...route, restore: {detailPath}}, lifecycle);
    assert.equal(nodes(render(restored), 'h3')[0].props['data-motion-title'], detailPath);
    assert.equal(nodes(render(restored), 'details')[0].props.open, true);
    assert.equal(nodes(render({...state, catalog: null}), 'a').length, 0);
    articles.collection = 'missing';
    const missing = await about.load(route, lifecycle);
    assert.equal(nodes(render({...missing, catalog: state.catalog}), 'a').length, 0);
});

test('About restores the originating disclosure, focus and link position after a layout change', async t => {
    await setup(t, [{id: 'guide', type: 'text', titleKey: 'SITE'}]);
    const disclosure = {open: false};
    const link = {
        href: 'https://example.test/articles',
        closest: selector => selector === 'details' ? disclosure : null,
        focus: t.mock.fn(),
        getBoundingClientRect: () => ({top: disclosure.open ? 100 : 0}),
    };
    const section = {querySelectorAll: () => [link]};
    const root = {addEventListener() {}, querySelectorAll: () => [], contains: node => node === section};
    const history = window.history.state;
    t.after(() => {
        window.history.state = history;
        delete globalThis.document;
        delete window.scrollBy;
    });
    globalThis.document = {
        querySelector: () => root,
        getElementById: id => id === 'about-guide' ? section : null,
    };
    window.scrollBy = t.mock.fn();
    window.history.state = {aboutOrigin: {section: 'about-guide', href: link.href, top: 360, scrollY: 800}};
    const restored = {...route, restore: {scrollY: 800}};
    about.mount(restored, await about.load(restored, lifecycle), lifecycle);
    assert.equal(disclosure.open, true);
    assert.deepEqual(link.focus.mock.calls[0].arguments, [{preventScroll: true}]);
    assert.deepEqual(window.scrollBy.mock.calls[0].arguments, [{top: -260, behavior: 'instant'}]);
    const other = {...route, restore: {scrollY: 500}};
    about.mount(other, await about.load(other, lifecycle), lifecycle);
    assert.equal(link.focus.mock.callCount(), 1);
});

test('a new text section accepts translated Markdown through the same renderer as articles', async t => {
    await setup(t, [{id: 'notes', type: 'text', titleKey: 'SITE', bodyKey: 'SAMPLE'}]);
    const translate = i18n.t;
    t.mock.method(i18n, 't', (namespace, key) =>
        key === 'SAMPLE' ? '**Example**\n\n- First\n- Second' : translate(namespace, key));
    const view = render(await about.load(route, lifecycle));
    assert.deepEqual(nodes(view, 'strong')[0].children, ['Example']);
    assert.equal(nodes(view, 'li').length, 2);
});

test('version history uses its own release and skips missing references', async t => {
    const {SEECHEN_SITE_MANIFEST: site} = await import('../../src/js/repositories/site-manifest-repository.js');
    const history = {id: 'old', releaseId: 'old', titleKey: 'RELEASE_TITLE', labelKey: 'RELEASE_LABEL'};
    await setup(t, [
        null, {id: 'draft'}, {id: 'site', type: 'versions', titleKey: 'SITE', items: [
            history, {...history, id: 'missing', releaseId: 'missing'},
        ]},
    ]);
    const original = await site.get();
    const old = {...original.RELEASE, ID: 'old', VERSION: 'X', NAME: 'Historical', YEAR: '2019.02'};
    t.mock.method(site, 'get', async () => ({...original, RELEASES: [...original.RELEASES, old]}));
    const view = render(await about.load(route, lifecycle));
    assert.deepEqual(nodes(view, 'label').map(node => node.children[0]), ['2019 · Historical']);
});
