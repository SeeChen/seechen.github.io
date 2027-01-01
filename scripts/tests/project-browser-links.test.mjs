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
 * @fileoverview The deep-link replay shares a destination without navigating the outer page.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.window = {
    location: new URL('https://example.test/portfolio'),
    history: {replaceState() {}},
    addEventListener() {},
};
const {router} = await import('../../src/js/core/route.js');
const {render, mount} = await import('../../src/js/components/projects/browser-links.js');
router.initialize({ROUTES: [
    {NAME: 'ARTICLE', PATH: '/notes/:slug', PAGE: 'ARTICLES'},
    {NAME: 'OTHER', PATH: '*', PAGE: 'NOT_FOUND'},
]});

function fixture(locale) {
    const example = {
        slug: 'routing', collection: 'web', fragment: 'heading-2',
        title: 'Title ' + locale, anchor: 'Heading 2', excerpt: 'Excerpt ' + locale,
    };
    const labels = {open: 'Read', replay: 'Replay', target: 'Target'};
    for (const mode of ['direct', 'inside']) {
        for (const suffix of ['', 'Mark', 'Status', 'Response', 'Runtime', 'Route', 'Target']) {
            labels[mode + suffix] = mode + suffix + locale;
        }
    }
    const element = (tag, name, children, props = {}) => ({tag, props: {class: name, ...props}, children});
    return {element, locale, section: {example, labels}};
}

test('the displayed URL and real article link follow the configured route and fragment', () => {
    for (const locale of ['en_US', 'zh_CN']) {
        const input = fixture(locale);
        const tree = render(input);
        assert.equal(tree.props.class, 'amber-links');
        assert.equal(tree.props.lang, locale.replace('_', '-'));
        const [bar, url, stage, actions, record] = tree.children;
        const link = bar.children.find(node => node.tag === 'a');
        assert.equal(link.props.href, '/notes/routing?collection=web#heading-2');
        assert.equal(link.props.target, '_blank');
        assert.equal(url.children[0] + url.children[1].children[0], link.props.href);
        assert.deepEqual(stage.children.at(-1).children.map(item => item.children[0]),
            [input.section.example.title, input.section.example.anchor, input.section.example.excerpt]);
        assert.equal(record.props['aria-live'], 'polite');
        for (const [i, action] of actions.children.entries()) {
            const track = record.children[i];
            assert.equal(action.props.type, 'button');
            assert.equal(action.props['data-mode'], track.props['data-track']);
            assert.equal(track.children.length, 3);
            assert.equal(track.children[0].children[0].children[0],
                input.section.labels[action.props['data-mode'] + 'Status']);
        }
    }
});

test('incomplete material or malformed identifiers omit the replay', () => {
    assert.equal(render({}), null);
    for (const key of ['slug', 'collection', 'fragment']) {
        const input = fixture('zh_CN');
        input.section.example[key] = '../missing?x=1';
        assert.equal(render(input), null);
    }
    const input = fixture('en_US');
    delete input.section.labels.insideRoute;
    assert.equal(render(input), null);
});

test('the last selection wins and abort removes the replay listeners', () => {
    const modes = ['direct', 'inside'];
    const choices = modes.map(mode => Object.assign(new EventTarget(), {
        dataset: {mode}, setAttribute(name, value) { this[name] = value; },
    }));
    const tracks = modes.map(track => ({dataset: {track}}));
    const root = {
        querySelectorAll(selector) { return selector === '[data-track]' ? tracks : choices; },
        setAttribute(key, value) { this[key] = value; },
        removeAttribute(key) { delete this[key]; },
    };
    const control = new AbortController();
    mount(root, control);
    for (const index of [0, 1, 1, 0, 1]) {
        choices[index].dispatchEvent(new Event('click'));
        assert.equal(root['data-playing'], modes[index]);
        assert.equal(choices[index]['aria-pressed'], 'true');
        assert.equal(choices[1 - index]['aria-pressed'], 'false');
        assert.equal(tracks[index].hidden, false);
        assert.equal(tracks[1 - index].hidden, true);
    }
    control.abort();
    choices[1].dispatchEvent(new Event('click'));
    assert.equal(root['data-playing'], undefined);
    assert.equal(window.location.pathname, '/portfolio');
});
