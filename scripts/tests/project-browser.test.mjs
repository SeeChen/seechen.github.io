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
 * @fileoverview Amber product routing, scoped interactions and legacy previews.
 */

import assert from 'node:assert/strict';
import {test} from 'node:test';

globalThis.window = {
    addEventListener() {}, location: new URL('https://example.test/'), history: {replaceState() {}},
    matchMedia: () => ({matches: false}),
};
const {router} = await import('../../src/js/core/route.js');
const {vDom} = await import('../../src/js/core/vDom.js');
router.initialize({ROUTES: [
    {NAME: 'HOME', PATH: '/start'}, {NAME: 'TRAVEL', PATH: '/atlas'},
    {NAME: 'ARTICLES', PATH: '/journal'}, {NAME: 'ARTICLE', PATH: '/journal/:slug'},
]});
const {render, mount, preview} = await import('../../src/js/components/projects/browser.js');

function context(locale = 'en_US') {
    const project = {slug: 'test-site', tags: ['HTML', 'CSS'], copy: {}};
    for (const key of ['en_US', 'zh_CN']) {
        project.copy[key] = {
            title: key, preview: {src: '/' + key + '.png', alt: key},
            story: [1, 2, 3, 4].map(id => ({heading: key + id, body: 'body ' + id})),
        };
    }
    const element = (tag, name, children, props = {}) => ({tag, props: {class: name, ...props}, children});
    return {project, copy: project.copy[locale], locale, element, path: '/custom/test-site'};
}

function find(tree, predicate) {
    if (!tree?.props) return [];
    return [...(predicate(tree) ? [tree] : []), ...tree.children.flatMap(child => find(child, predicate))];
}

test('all chapters retain their configured routes, language and prose, including extensions', () => {
    for (const locale of ['en_US', 'zh_CN']) {
        const input = context(locale);
        const page = render(input);
        assert.equal(page.props.lang, locale.replace('_', '-'));
        const chapters = find(page, node => node.tag === 'section');
        const links = find(page, node => node.props.class.includes('projects__chapter-link'));
        assert.equal(chapters.length, input.copy.story.length);
        chapters.forEach((section, index) => {
            assert.match(section.props.class, /\bprojects__chapter\b/);
            assert.equal(section.props.id, 'project-test-site-' + (index + 1));
            assert.equal(section.props.tabindex, -1);
            const link = links[index];
            assert.match(link.props.class, /\bprojects__chapter-link\b/);
            assert.equal(link.props.href, input.path + '#' + section.props.id);
            const [heading] = find(section, node => node.tag === 'h2');
            const [body] = find(section, node => node.tag === 'p');
            assert.equal(heading.children[0], link);
            assert.deepEqual(link.children, [input.copy.story[index].heading]);
            assert.deepEqual(body.children, [input.copy.story[index].body]);
        });
        const pages = find(page, node => node.props['data-page']);
        assert.equal(find(page, item => item.props['aria-pressed'] === 'true').length, 1);
        assert.deepEqual(pages.filter(item => !item.props.hidden).map(item => item.props.href),
            [input.copy.preview.src]);
        for (const page of pages) assert.equal(page.children[0].props.alt, page.props['data-page']);
    }
});

test('a single proof needs no switch, and missing proofs leave the text readable', () => {
    const input = context();
    delete input.project.copy.zh_CN;
    assert.equal(find(render(input), node => node.props['data-proof']).length, 0);
    assert.equal(find(render(input), node => node.props['data-page']).length, 1);
    delete input.copy.preview;
    delete input.project.tags;
    assert.equal(find(render(input), node => node.props['data-page']).length, 0);
    assert.equal(find(render(input), node => node.tag === 'p').length, 4);
    input.copy.story = [];
    assert.equal(render(input), null);
});

test('inactive or absent stories never begin loading photos', () => {
    mount({querySelector: () => null}, {signal: new AbortController().signal});
    mount({querySelector: () => ({})}, {signal: AbortSignal.abort()});
});

function product(locale = 'en_US') {
    const input = context(locale);
    const labels = Object.fromEntries(['brand', 'bar', 'base', 'paper', 'travel', 'articles', 'travelNote',
        'articlesNote', 'switch', 'previous', 'read', 'source', 'home'].map(key => [key, locale + key]));
    input.project.source = 'https://example.test/source';
    input.copy.story = ['layers', 'globe', 'race', 'links', 'release', 'another'].map(scene => ({
        heading: locale + scene, body: 'Body ' + scene, scene, labels, article: 'history',
    }));
    return input;
}

test('the product view uses configured paths and labels, with optional modules and no fake export', () => {
    for (const locale of ['en_US', 'zh_CN']) {
        const input = product(locale);
        const page = render(input);
        const targets = find(page, item => item.props['data-view']);
        assert.deepEqual(targets.map(item => item.props['data-path']), ['/atlas', '/journal']);
        assert.deepEqual(targets.map(item => item.children[0]), [locale + 'travel', locale + 'articles']);
        assert.equal(find(page, item => item.props['data-publish'] !== undefined).length, 0);
        assert.equal(find(page, item => item.props['data-page']).length, 0);
        assert.deepEqual(find(page, item => item.props['data-projects-route'] !== undefined)
            .map(item => item.props.href), ['/start', '/journal/history']);
        const [source] = find(page, item => item.props.href === input.project.source);
        assert.equal(source.props.rel, 'noopener noreferrer');
        assert.equal(find(page, item => item.tag === 'section').length, 6);
        assert.equal(find(page, item => item.props['data-scene'] === 'text').length, 4);
        assert.deepEqual(find(page, item => item.tag === 'h2').map(item => item.children[0].children[0]),
            input.copy.story.map(section => section.heading));
        assert.equal(preview({...input, active: true}).children[0].props.loading, 'eager');
        delete input.copy.preview;
        delete input.copy.story[0].labels.paper;
        delete input.project.source;
        input.copy.story[4].article = '../article';
        assert.equal(preview(input), null);
        const plain = render(input);
        assert.equal(find(plain, item => item.props['data-view']).length, 0);
        assert.equal(find(plain, item => item.tag === 'p').length, 5);
        assert.equal(find(plain, item => item.props['data-projects-route'] !== undefined).length, 1);
    }
});

test('the page handoff patches a single region, returns to its origin and releases old listeners', t => {
    const region = {querySelector: () => ({style: {removeProperty() {}}}), replaceChildren() {}};
    const output = {};
    const path = {};
    const back = new EventTarget();
    const buttons = ['travel', 'articles'].map(view => Object.assign(new EventTarget(), {
        textContent: view, dataset: {view, path: '/' + view, note: 'Note ' + view},
        setAttribute(name, value) { this[name] = value; },
        focus() { this.focused = true; },
    }));
    const lab = Object.assign(new EventTarget(), {
        dataset: {},
        querySelectorAll: () => buttons,
        querySelector: selector => ({
            '.amber-site__region': region, '.amber-site__back': back, '.amber-site__path': path, output,
        })[selector],
    });
    const site = {querySelector: () => null, querySelectorAll: selector => selector === '.amber-site__lab' ? [lab] : []};
    const root = {querySelector: selector => selector === '.amber-site' ? site : null};
    const patches = [];
    t.mock.method(vDom, 'update', (node, previous, next) => {
        assert.equal(node, region);
        assert.equal(previous, patches.at(-1));
        patches.push(next);
        return next;
    });
    const controller = new AbortController();
    mount(root, {signal: controller.signal});
    assert.equal(back.disabled, true);
    const click = control => control.dispatchEvent(new Event('click'));
    click(buttons[1]);
    click(buttons[1]);
    assert.equal(patches.length, 2);
    assert.equal(path.textContent, '/articles');
    assert.equal(output.textContent, 'Note articles');
    assert.equal(buttons[1]['aria-pressed'], 'true');
    assert.equal(back.disabled, false);
    click(back);
    assert.equal(path.textContent, '/travel');
    assert.equal(back.disabled, true);
    assert.equal(buttons[0].focused, true);
    controller.abort();
    click(buttons[1]);
    assert.equal(patches.length, 3);
    assert.equal(lab.dataset.active, 'travel');
});



// Self-contained because an exported Studio snapshot can have an empty project catalog.
test('the five Amber scenes put their controls and explanations in different semantic contexts', () => {
    for (const locale of ['zh_CN', 'en_US']) {
        const input = product(locale);
        const story = input.copy.story.slice(0, 5);
        input.copy.story = story;
        const labels = keys => Object.fromEntries(keys.split(' ').map(key => [key, locale + key]));
        Object.assign(story[1], {
            area: 'MY', feature: 'MY-14', center: [125, 20],
            labels: labels('place alt reveal fade morph end seek loading error retry'),
        });
        Object.assign(story[2], {
            scenes: ['one', 'two', 'three'].map(name => ({name, src: '/' + name})),
            labels: labels('choices raw guard sent received pending waiting late current ignored shown simulation'),
        });
        Object.assign(story[3], {
            example: {slug: 'route', collection: 'notes', fragment: 'section', ...labels('title anchor excerpt')},
            labels: {
                ...labels('replay open target direct inside'),
                ...labels('directMark directStatus directResponse directRuntime directRoute directTarget'),
                ...labels('insideMark insideStatus insideResponse insideRuntime insideRoute insideTarget'),
            },
        });
        const page = render(input);
        const [layers, globe, race, links, release] = page.children;
        const has = (root, tag) => find(root, item => item.tag === tag).length > 0;
        assert.deepEqual(page.children.map(section => section.props['data-scene']), story.map(item => item.scene));
        assert.equal(find(page, node => node.props.class === 'amber-site__text').length, 0);
        for (const [i, section] of page.children.entries()) {
            assert.equal(section.props.id, 'project-test-site-' + (i + 1));
            const headings = find(section, node => node.tag === 'h2');
            assert.equal(headings.length, 1);
            assert.equal(headings[0].children[0].props.href, input.path + '#' + section.props.id);
            assert.equal(headings[0].children[0].children[0], story[i].heading);
            assert.ok(find(section, node => node.children.includes(story[i].body)).length);
        }
        assert.ok(has(layers, 'header') && has(layers, 'figure') && has(layers, 'output'));
        assert.ok(has(globe, 'canvas') && has(globe, 'figcaption') && has(globe, 'input'));
        assert.ok(has(race, 'dl') && has(race, 'aside'));
        assert.equal(find(race, node => node.props.class === 'amber-race__lane').length, 2);
        const [address] = find(links, node => node.props.class === 'amber-links__url');
        assert.ok(has(links, 'ol') && has(links, 'svg'));
        assert.equal(address.tag, 'a');
        assert.equal(address.props.href, '/journal/route?collection=notes#section');
        assert.ok(has(release, 'footer') && has(release, 'nav') && has(release, 'small'));
        assert.equal(find(page, node => node.props['data-project-pages']).length, 0);
    }
});


test('incomplete demo labels do not expose a partial simulation', () => {
    const input = context();
    input.copy.demo = {back: 'Back'};
    const page = render(input);
    assert.equal(find(page, node => node.props['data-home']).length, 0);
    assert.equal(find(page, node => node.tag === 'p').length, 4);
});
