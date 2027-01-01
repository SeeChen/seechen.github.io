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
 * @fileoverview Article catalog, filtering and reader behavior tests.
 */

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

const listeners = {};
globalThis.window = {
    location: new URL('https://example.test/'),
    addEventListener(name, callback) { listeners[name] = callback; },
    history: {
        replaceState(state, title, url) {
            this.state = state;
            if (url) window.location = new URL(url, window.location);
        },
        pushState(state, title, url) { this.replaceState(state, title, url); },
    },
};

const {SEECHEN_WEBPAGE_CONFIG: config} = await import('../../src/js/config/app-config.js');
const {SEECHEN_RESOURCE: resource} = await import('../../src/js/services/resource.js');
const {SEECHEN_WEBPAGE_CONTEXT: context} = await import('../../src/js/core/app-context.js');
const {SEECHEN_I18N: i18n} = await import('../../src/js/services/i18n-service.js');
const {router} = await import('../../src/js/core/route.js');
const {vDom} = await import('../../src/js/core/vDom.js');
const {renderMarkdown} = await import('../../src/js/components/markdown.js');
const {loadArticleCatalog, selectArticles, readArticle} = await import('../../src/js/repositories/articles-repository.js');
const {default: articles, articleReturnFocus, articleScroll} = await import('../../src/js/pages/articles.js');
const read = path => readFile(new URL('../..' + path, import.meta.url), 'utf8');
const json = async path => JSON.parse(await read(path));
const manifest = await json(config.REGISTRY.SITE_MANIFEST);
router.initialize(manifest.ROUTER);
const {SUPPORTED: locales, DEFAULT: preferred} = config.LANGUAGE;
const secondary = locales.find(locale => locale !== preferred);
const articlesPath = router.pathFor('ARTICLES');
const detail = slug => router.pathFor('ARTICLE', {slug});
const lifecycle = {signal: new AbortController().signal};

test('list focus returns only from the body or the picker that just closed in the reader', () => {
    const focus = articleReturnFocus();
    const doc = {body: {}};
    const trigger = {matches: selector => selector === '[data-seechen-action="toggle-language"]'};
    const choice = {ownerDocument: doc, closest: selector => selector === '[data-seechen-action="language"]'};
    const calls = [];
    const link = {ownerDocument: doc, closest: () => null, focus: options => calls.push(options)};
    const switchLanguage = () => {
        doc.activeElement = trigger;
        focus.observe({type: 'click', target: choice});
    };

    doc.activeElement = doc.body;
    focus.restore(link);
    switchLanguage();
    focus.restore(link);
    assert.deepEqual(calls, [{preventScroll: true}, {preventScroll: true}]);

    // The same control can receive deliberate focus later, even before the swap.
    focus.restore(link);
    switchLanguage();
    focus.observe({type: 'focusin', target: choice});
    focus.restore(link);
    switchLanguage();
    doc.activeElement = {matches: () => false};
    focus.restore(link);
    switchLanguage();
    focus.restore(null);
    focus.restore(link);
    switchLanguage();
    focus.restore({...link, closest: () => ({hidden: true})});
    focus.restore(link);
    assert.equal(calls.length, 2);
});

test('reader scroll interpolates from the current position, retargets and cancels cleanly', () => {
    const frames = new Map();
    let id = 0;
    const view = {
        scrollY: 200,
        scrollTo({top}) { this.scrollY = top; },
        requestAnimationFrame(callback) { frames.set(++id, callback); return id; },
        cancelAnimationFrame(key) { frames.delete(key); },
    };
    function tick(time) {
        assert.equal(frames.size, 1);
        const [key, callback] = frames.entries().next().value;
        frames.delete(key);
        callback(time);
    }
    const scroll = articleScroll(view);
    scroll.move(() => 5000, true);
    assert.equal(view.scrollY, 200);
    tick(0);
    tick(200);
    const halfway = view.scrollY;
    assert.ok(halfway > 200 && halfway < 5000);
    let destination = 50;
    scroll.move(() => destination, true);
    tick(220);
    assert.equal(view.scrollY, halfway);
    tick(350);
    assert.ok(view.scrollY < halfway && view.scrollY > 50);
    destination = 80;
    tick(1050);
    assert.equal(view.scrollY, 80);
    assert.equal(scroll.moving, false);
    scroll.move(() => 1000, true);
    scroll.cancel();
    assert.equal(frames.size, 0);
    scroll.move(() => 3000, false);
    assert.equal(view.scrollY, 3000);
    assert.equal(frames.size, 0);
});

function fixtureCatalog() {
    const items = ['first', 'second'].map((slug, i) => ({
        slug,
        published: i ? '2026-01-01' : '2026-01-02',
        collections: ['sample'],
        copy: Object.fromEntries(locales.map(locale => [locale, {
            title: slug + locale, summary: slug, path: '/' + slug + '/' + locale + '.md',
        }])),
    }));
    return {collections: [{id: 'sample', labelKey: 'ALL'}], items};
}

function nodes(layout, tag) {
    if (typeof layout === 'string') return [];
    return [
        ...(layout.tag === tag ? [layout] : []),
        ...(layout.children || []).flatMap(child => nodes(child, tag)),
    ];
}

async function view(catalog, path) {
    const route = router.matchRoute(path);
    const template = await json(config.REGISTRY.PAGES_LAYOUT[route.layout]);
    return vDom.create(await articles.transformLayout(template, route, catalog, lifecycle));
}

test('list, detail and menu share configured routes, locale keys and available resources', async t => {
    t.mock.method(resource, 'getJson', json);
    const catalog = await loadArticleCatalog();
    const raw = await json(manifest.DATA.ARTICLES.CATALOG);
    const menu = router.getRouteByName('ARTICLES').MENU;
    assert.equal(router.matchRoute(detail('example')).activeMenu, 'ARTICLES');
    for (const locale of locales) {
        const translate = await i18n.loadNamespace('ARTICLES', locale);
        const shell = await i18n.loadNamespace('SHELL', locale);
        const footer = await i18n.loadNamespace('FOOTER', locale);
        assert.ok(shell[menu.LABEL_KEY] && footer[menu.DESCRIPTION_KEY]);
        for (const group of raw.collections) assert.ok(translate[group.labelKey], group.id);
    }
    for (const item of catalog.items) {
        if (item.cover) assert.ok((await read(item.cover.src)).length);
        for (const locale of item.locales) {
            const body = await read(item.copy[locale].path);
            assert.ok(renderMarkdown(body).length, item.slug);
        }
    }
});

test('a new collection is ordered and filtered without a page change or duplicate articles', async t => {
    const fixture = fixtureCatalog();
    const [first, second] = fixture.items;
    fixture.collections = [
        {id: 'hidden', labelKey: 'HIDDEN', enabled: false},
        {id: 'new', labelKey: 'NEW', order: 2, featured: second.slug},
        {id: 'other', labelKey: 'OTHER', order: 1},
        {id: 'empty', labelKey: 'EMPTY', order: 3},
    ];
    first.collections = ['new', 'other', 'hidden'];
    second.collections = ['new'];
    second.copy = {[secondary]: second.copy[secondary]};
    fixture.items = [
        first, second, {...first, slug: 'private', collections: ['hidden']},
        {...first, slug: 'draft', enabled: false},
    ];
    t.mock.method(resource, 'getJson', json);
    t.mock.method(resource, 'getContentJson', async () => fixture);
    const catalog = await loadArticleCatalog();
    const filtered = selectArticles(catalog, preferred, 'new');
    assert.deepEqual(filtered.collections.map(g => [g.id, g.count]), [['other', 1], ['new', 2], ['empty', 0]]);
    assert.equal(filtered.total, 2);
    assert.equal(filtered.items[0].slug, second.slug);
    assert.equal(filtered.items[0].locale, secondary);
    assert.equal(filtered.items[0].path, second.copy[secondary].path);
    assert.equal(selectArticles(catalog, preferred, 'empty').items.length, 0);
    assert.equal(selectArticles(catalog, preferred, 'hidden').selected, undefined);
    assert.equal(selectArticles(catalog, preferred, 'other', second.slug).selected, undefined);
    assert.equal(selectArticles(catalog, preferred).items[0].slug, first.slug);
});

test('automatic covers follow the featured article in each collection without extra thumbnails', async t => {
    const fixture = fixtureCatalog();
    fixture.featured = 'second';
    fixture.collections[0].featured = 'first';
    for (const item of fixture.items) {
        item.cover = {src: '/' + item.slug + '.svg'};
        for (const copy of Object.values(item.copy)) copy.coverAlt = item.slug;
    }
    t.mock.method(resource, 'getJson', json);
    t.mock.method(resource, 'getContentJson', async () => fixture);
    await i18n.loadNamespace('ARTICLES');
    const catalog = await loadArticleCatalog();
    const filtered = articlesPath + '?collection=sample';
    for (const [path, slug] of [[articlesPath, 'second'], [filtered, 'first']]) {
        const list = await view(catalog, path);
        const images = nodes(list, 'img');
        assert.equal(images.length, 1);
        assert.equal(images[0].props.src, '/' + slug + '.svg');
        assert.equal(images[0].props.alt, slug);
        assert.equal(images[0].props['data-motion-cover'], detail(slug));
        assert.equal(nodes(list, 'article').length, 2);
    }
    catalog.items[0].cover = null;
    assert.equal(nodes(await view(catalog, filtered), 'img').length, 0);
});

test('the list never fetches Markdown, each cover placement is independent and missing slugs stay local', async t => {
    const fixture = fixtureCatalog();
    t.mock.method(resource, 'getJson', json);
    for (const locale of locales) await i18n.loadNamespace('ARTICLES', locale);
    t.after(() => { context.LANGUAGE.CURRENT = preferred; });
    const first = fixture.items[0];
    fixture.featured = first.slug;
    first.cover = {src: '/reader.svg', showInList: false};
    fixture.items[1].cover = {src: '/list.svg', showInList: true, showInReader: false};
    t.mock.method(resource, 'getContentJson', async () => fixture);
    const markdown = 'Intro.\n\n## Content\n\nOne paragraph.\n\n### Detail\n\nText.\n\n## End\n\nDone.';
    const bodies = t.mock.method(resource, 'getContentText', async () => markdown);
    const catalog = await loadArticleCatalog();
    const list = await view(catalog, articlesPath);
    assert.deepEqual(nodes(list, 'img').map(n => n.props.src), ['/list.svg']);
    assert.equal(nodes(await view(catalog, detail('missing')), 'h1').length, 1);
    assert.equal(bodies.mock.callCount(), 0);
    const reader = await view(catalog, detail(first.slug));
    assert.deepEqual(nodes(reader, 'img').map(n => n.props.src), ['/reader.svg']);
    assert.equal(nodes(reader, 'h2')[0].children[0], 'Content');
    const body = nodes(reader, 'div').find(node => node.props.class === 'articles__body');
    assert.deepEqual(body.children.map(node => node.tag), ['p', 'h2', 'p', 'h3', 'p', 'h2', 'p']);
    assert.equal(nodes(await view(catalog, detail(fixture.items[1].slug)), 'img').length, 0);
    for (const locale of locales) {
        context.LANGUAGE.CURRENT = locale;
        const rendered = await view(catalog, detail(first.slug));
        assert.equal(nodes(rendered, 'h1')[0].children[0], first.copy[locale].title);
        const [path, options] = bodies.mock.calls.at(-1).arguments;
        assert.equal(path, first.copy[locale].path);
        assert.equal(options.signal, lifecycle.signal);
    }
});

test('reader chapters share rendered IDs and omit fenced and quoted headings', async t => {
    t.mock.method(resource, 'getJson', json);
    await i18n.loadNamespace('ARTICLES', context.LANGUAGE.CURRENT);
    t.mock.method(resource, 'getContentJson', fixtureCatalog);
    let markdown = ['## **目录**', '### Details', '> ## Aside', '~~~', '## Example', '~~~', '## 目录'].join('\n');
    t.mock.method(resource, 'getContentText', async () => markdown);
    const catalog = await loadArticleCatalog();
    const path = detail('first') + '?collection=sample';
    const reader = await view(catalog, path);
    const chapters = nodes(reader, 'a').filter(node => ['articles__chapter', 'articles__jump'].includes(node.props.class));
    assert.deepEqual(chapters.map(node => decodeURIComponent(node.props.href)), ['#目录', '#details', '#目录-2']);
    const branch = nodes(reader, 'button').find(node => node.props.class === 'articles__chapter');
    assert.equal(branch.props['aria-expanded'], 'false');
    assert.ok(chapters[0].props['aria-label'].includes('目录'));
    assert.deepEqual([branch, ...chapters.slice(1)].map(node => node.children[0].children[0]), ['01', '1.1', '02']);
    assert.equal(branch.children[1].children[0], '目录');
    assert.equal(nodes(branch, 'a').length, 0);
    markdown = '## Main\n#### Skipped\n###### Inner\n### Sibling\n## End';
    const nested = await view(catalog, path);
    const groups = nodes(nested, 'div').filter(node => node.props.class === 'articles__group');
    const buttons = nodes(nested, 'button').filter(node => node.props.class === 'articles__chapter');
    assert.deepEqual(groups.map(group => group.children.length), [2, 1]);
    assert.deepEqual(buttons.map(button => button.props['aria-controls']), groups.map(group => group.props.id));
    assert.equal(nodes(groups[1], 'a')[0].props.href, '#inner');
    markdown = 'A short note.';
    const short = await view(catalog, path);
    assert.equal(nodes(short, 'nav').length, 0);
    assert.equal(nodes(short, 'button').length, 0);
    assert.equal(nodes(short, 'a')[0].props.href, articlesPath + '?collection=sample');
});

test('numbered papers keep their own section and appendix labels in the reader', async t => {
    t.mock.method(resource, 'getJson', json);
    await i18n.loadNamespace('ARTICLES', context.LANGUAGE.CURRENT);
    t.mock.method(resource, 'getContentJson', fixtureCatalog);
    const markdown = [
        '## 摘要', '## 1. Overview', '### 1.1 术语', '#### Examples',
        '~~~markdown', '## 14:32 Log', '~~~', '## References', '## Appendix A', '### A.13 Recovery',
    ].join('\n');
    t.mock.method(resource, 'getContentText', async () => markdown);
    const reader = await view(await loadArticleCatalog(), detail('first'));
    const chapters = [];
    function collect(node) {
        if (node.props?.class === 'articles__chapter') chapters.push(node);
        node.children?.forEach(collect);
    }
    collect(nodes(reader, 'nav')[0]);
    assert.deepEqual(chapters.map(link => link.children.map(part => part.children[0]).join(' ')), [
        '摘要', '1. Overview', '1.1 术语', 'Examples', 'References', 'Appendix A', 'A.13 Recovery',
    ]);
    assert.equal(chapters.at(-1).props.href, '#a-13-recovery');
    assert.equal(nodes(reader, 'h3').at(-1).children[0], 'A.13 Recovery');
});

test('only standalone figures linking to their own original open separately', async t => {
    t.mock.method(resource, 'getJson', json);
    await i18n.loadNamespace('ARTICLES', context.LANGUAGE.CURRENT);
    t.mock.method(resource, 'getContentJson', fixtureCatalog);
    t.mock.method(resource, 'getContentText', async () =>
        '[![Diagram](./a.svg)](./a.svg)\n\n[![Map](./b.svg)](/travel)\n\n[Text](./a.svg)');
    const reader = await view(await loadArticleCatalog(), detail('first'));
    const body = nodes(reader, 'div').find(node => node.props.class === 'articles__body');
    const [diagram, map, text] = nodes(body, 'a');
    assert.equal(diagram.props.target, '_blank');
    assert.equal(diagram.props.rel, 'noopener noreferrer');
    assert.equal(diagram.props.title, i18n.t('ARTICLES', 'OPEN_IMAGE'));
    assert.equal(diagram.children[0].props.alt, 'Diagram');
    assert.equal(map.props.target, undefined);
    assert.equal(text.props.target, undefined);
});

test('reader uses only explicit visible recommendations and the selected translation’s web document', async t => {
    const fixture = fixtureCatalog();
    const [first, second] = fixture.items;
    fixture.collections.push({id: 'outside', labelKey: 'ALL'});
    second.collections = ['outside'];
    delete second.copy[preferred];
    fixture.items.push({...first, slug: 'hidden', enabled: false}, {...first, slug: 'third'});
    first.related = ['second', 'first', 'missing', 'second', 'hidden', 'third'];
    first.copy[preferred].document = {label: 'Paper', href: 'https://example.org/paper.pdf'};
    first.copy[secondary].document = {label: 'Invalid', href: 'javascript:alert(1)'};
    t.mock.method(resource, 'getJson', json);
    for (const locale of locales) await i18n.loadNamespace('ARTICLES', locale);
    t.after(() => { context.LANGUAGE.CURRENT = preferred; });
    context.LANGUAGE.CURRENT = preferred;
    t.mock.method(resource, 'getContentJson', async () => fixture);
    const bodies = t.mock.method(resource, 'getContentText', async () => 'Text');
    const catalog = await loadArticleCatalog();
    const path = detail('first') + '?collection=sample';
    const links = nodes(await view(catalog, path), 'a');
    const cards = links.filter(link => link.props.class === 'articles__card');
    assert.deepEqual(cards.map(card => card.props.href), [detail('second'), detail('third') + '?collection=sample']);
    assert.equal(cards[0].children[1].children[0], second.copy[secondary].title);
    assert.equal(bodies.mock.callCount(), 1);
    const paper = links.find(link => link.props.class === 'articles__document');
    assert.equal(paper.children[0], 'Paper');
    assert.equal(paper.props.href, first.copy[preferred].document.href);
    context.LANGUAGE.CURRENT = secondary;
    assert.ok(!nodes(await view(catalog, path), 'a').some(link => link.props.class === 'articles__document'));
    assert.ok(!nodes(await view(catalog, detail('second')), 'a').some(link => link.props.class === 'articles__card'));
});

test('headings, links, images, lists and fences use safe text nodes', () => {
    const markdown = [
        '# A', '## A', '### 目录', 'two **bold** *words* and `x`', '',
        '1. One', '2. Two', '- Item', '> Quote', '---',
        '[ok](/travel) [jump](#a) [bad](javascript:alert) ![test](/assets/test.svg)',
        '![bad](data:text/html,hello) <script>ignore()</script>',
        '```js', '    if (a < b) run()', '```',
    ].join('\r\n');
    const root = {tag: 'div', children: renderMarkdown(markdown)};
    assert.deepEqual(nodes(root, 'h2').map(n => n.props.id), ['a', 'a-2']);
    assert.equal(nodes(root, 'h3')[0].props.id, '目录');
    assert.equal(nodes(root, 'script').length, 0);
    assert.deepEqual(nodes(root, 'a').map(n => n.props.href), ['/travel', '#a']);
    assert.deepEqual(nodes(root, 'img').map(n => n.props.alt), ['test']);
    assert.equal(nodes(root, 'li').length, 3);
    for (const tag of ['strong', 'em', 'blockquote', 'hr']) assert.equal(nodes(root, tag).length, 1);
    assert.equal(nodes(root, 'pre')[0].children[0].children[0], '    if (a < b) run()');
});

test('body requests respect the API prefix and are cancellable', async t => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('# Test'));
    const path = '/public/data/example.md';
    assert.equal(await resource.getContentText(path, {baseUrl: '/api/v1'}), '# Test');
    assert.equal(fetch.mock.calls[0].arguments[0], window.location.origin + '/api/v1' + path);
    const abort = new AbortController();
    abort.abort();
    fetch.mock.mockImplementation(async (url, {signal}) => signal.throwIfAborted());
    await assert.rejects(readArticle(path, abort.signal), {name: 'AbortError'});
});

test('relative article media follow the content endpoint while site links stay local', async t => {
    const path = '/posts/route/zh_CN.md';
    const source = '![map](./map.png) ![logo](/assets/logo.svg) [next](../more.pdf) [home](/)';
    t.mock.method(resource, 'getContentText', async () => source);
    assert.deepEqual(await readArticle(path), {markdown: source, path});
    for (const [base, origin] of [
        ['/api/v1', window.location.origin + '/api/v1'], ['https://cdn.example.test/v2/', 'https://cdn.example.test/v2'],
    ]) {
        const url = resource.getContentUrl(path, base);
        assert.equal(url, origin + path);
        const root = {tag: 'div', children: renderMarkdown(source, {path: url})};
        assert.deepEqual(nodes(root, 'img').map(img => img.props.src), [origin + '/posts/route/map.png', '/assets/logo.svg']);
        assert.deepEqual(nodes(root, 'a').map(a => a.props.href), [origin + '/posts/more.pdf', '/']);
    }
});

test('queries survive history and deep links while a fragment jump keeps the reader mounted', async () => {
    const target = articlesPath + '?collection=example';
    const routes = [];
    router.setRouteHandler((route, commit) => {
        routes.push(route);
        commit?.();
    });
    await router.navigate(target);
    assert.equal(router.currentPath(), target);
    assert.equal(routes[0].search, '?collection=example');
    assert.equal(routes[0].originalPath, articlesPath);
    const path = detail('article') + '?collection=example';
    await router.navigate(path);
    assert.equal(routes[1].params.slug, 'article');
    window.location.hash = '#section';
    listeners.popstate();
    assert.equal(routes.length, 2);
    window.location = new URL(target, window.location);
    listeners.popstate();
    assert.equal(routes[2].search, '?collection=example');
    router.setRouteHandler(null);
});

test('an incomplete article or collection leaves the published feed readable', async t => {
    const data = fixtureCatalog();
    data.collections.push(null, {...data.collections[0]}, {id: 'draft', enabled: false});
    data.items.push(null, {slug: 'incomplete'}, {...data.items[0]});
    data.items[0].updated = 42;
    t.mock.method(resource, 'getJson', json);
    t.mock.method(resource, 'getContentJson', async () => data);
    const catalog = await loadArticleCatalog();
    assert.deepEqual(catalog.collections.map(group => group.id), ['sample']);
    assert.equal(catalog.items.length, 2);
    assert.equal(catalog.items.find(item => item.slug === 'first').updated, undefined);
});
