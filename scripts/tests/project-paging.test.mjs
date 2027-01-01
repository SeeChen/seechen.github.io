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
 * @fileoverview Project cover gestures, continuous reading and scroll restoration.
 */

import assert from 'node:assert/strict';
import {setMaxListeners} from 'node:events';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

globalThis.window = new EventTarget();
const {default: projects} = await import('../../src/js/pages/projects.js');

function fixture(t, {reader = false, restore, hash = '', state = {index: 0}, links = []} = {}) {
    const controller = new AbortController();
    // A mounted gallery binds the frame and the cover gestures to one page signal.
    setMaxListeners(20, controller.signal);
    t.after(() => controller.abort());
    const attributes = new Set();
    const root = new EventTarget();
    const style = {setProperty() {}, removeProperty() {}};
    const stage = Object.assign(new EventTarget(), {
        children: Array.from({length: state.items?.length ?? 1}, () => ({
            style, dataset: {}, querySelectorAll: () => links,
        })),
        querySelector: () => stage.children[state.index],
        getBoundingClientRect: () => ({top: 160 - window.scrollY, bottom: 5000 - window.scrollY}),
    });
    const hero = Object.assign(new EventTarget(), {querySelector: () => ({offsetHeight: 40})});
    const header = {offsetHeight: 60, style, toggleAttribute() {}, removeAttribute() {}};
    const chapter = {
        matches: () => true,
        scrollIntoView({behavior}) {
            assert.equal(behavior, 'instant');
            window.scrollY = 1210;
        },
        focus({preventScroll}) { assert.ok(preventScroll); },
    };
    Object.assign(root, {
        style,
        classList: {contains: () => reader},
        querySelector: selector => selector === '.projects__stage' ? stage : hero,
        toggleAttribute(name, on) { if (on) attributes.add(name); else attributes.delete(name); },
    });
    globalThis.window = Object.assign(new EventTarget(), {
        location: {hash}, innerHeight: 700, scrollY: 0, visualViewport: {scale: 1},
        matchMedia: () => Object.assign(new EventTarget(), {matches: true}),
        scrollTo({top}) { this.scrollY = top; },
    });
    globalThis.document = {
        querySelector: () => root,
        getElementById: id => id === 'componentNavigation' ? header : chapter,
    };
    globalThis.getComputedStyle = () => ({backgroundColor: 'black'});
    globalThis.cancelAnimationFrame = () => {};
    globalThis.ResizeObserver = class { observe() {} disconnect() {} };
    projects.mount({params: {slug: reader ? 'story' : ''}, restore}, state, {signal: controller.signal});
    function send(target, type, data) {
        return !target.dispatchEvent(Object.assign(new Event(type, {cancelable: true}), data));
    }
    return {
        root, attributes, controller,
        wheel: (deltaY, extra) => send(root, 'wheel', {deltaY, deltaX: 0, deltaMode: 0, ...extra}),
        touch: (type, clientY) => send(root, type, {touches: [{clientX: 120, clientY}]}),
        key: key => send(window, 'keydown', {key}),
        scroll(y) {
            window.scrollY = y;
            window.dispatchEvent(new Event('scroll'));
            window.dispatchEvent(new Event('scrollend'));
            return window.scrollY;
        },
    };
}

test('only crossing the cover threshold consumes the opening wheel gesture', t => {
    const {attributes, wheel, scroll} = fixture(t);
    assert.equal(wheel(90, {ctrlKey: true}), false);
    assert.equal(wheel(20), false);
    assert.equal(scroll(20), 20);
    assert.equal(attributes.has('data-open'), false);
    assert.equal(wheel(25), true);
    assert.equal(window.scrollY, 100);
    assert.ok(attributes.has('data-open'));
    assert.equal(wheel(-9), false);
    assert.equal(scroll(0), 0);
    assert.equal(attributes.has('data-open'), false);
});

test('reading leaves wheel, keyboard, touch and arbitrary offsets to the browser', t => {
    const {wheel, key, touch, scroll} = fixture(t, {reader: true, hash: '#chapter'});
    assert.equal(window.scrollY, 1210);
    for (const delta of [93, -34, 7]) assert.equal(wheel(delta), false);
    for (const code of ['ArrowDown', 'PageUp', ' ', 'PageDown']) assert.equal(key(code), false);
    touch('touchstart', 420);
    assert.equal(touch('touchmove', 301), false);
    for (const offset of [1358, 1437, 1103, 987]) assert.equal(scroll(offset), offset);
});

test('a keyboard or touch opening stops at the cover, then native scrolling resumes', t => {
    const {key, touch, scroll} = fixture(t);
    assert.equal(key('PageDown'), true);
    assert.equal(window.scrollY, 100);
    assert.equal(key('ArrowDown'), false);
    assert.equal(scroll(318), 318);
    scroll(0);
    touch('touchstart', 450);
    assert.equal(touch('touchmove', 323), true);
    assert.equal(window.scrollY, 100);
    touch('touchstart', 314);
    assert.equal(touch('touchmove', 210), false);
});

test('restoration wins over a deep link and the footer releases on reverse scroll', t => {
    const {attributes, scroll} = fixture(t, {reader: true, restore: {scrollY: 1357}, hash: '#chapter'});
    assert.equal(window.scrollY, 1357);
    assert.equal(scroll(4300), 4300);
    assert.ok(attributes.has('data-open'));
    assert.equal(scroll(4334), 4334);
    assert.ok(attributes.has('data-end'));
    assert.equal(scroll(4127), 4127);
    assert.ok(attributes.has('data-open'));
});

test('unmounting removes the cover gesture listeners', t => {
    const {controller, key, wheel} = fixture(t);
    controller.abort();
    assert.equal(key('PageDown'), false);
    assert.equal(wheel(120), false);
});

test('Back from an article restores its gallery project, scroll position and referring link', async t => {
    const {router} = await import('../../src/js/core/route.js');
    const {SEECHEN_RESOURCE} = await import('../../src/js/services/resource.js');
    const {SEECHEN_SITE_MANIFEST} = await import('../../src/js/repositories/site-manifest-repository.js');
    const manifest = JSON.parse(await readFile(new URL('../../public/config/site-manifest.json', import.meta.url)));
    const items = ['first', 'second'].map(slug => ({
        id: slug, slug, copy: {en_US: {title: slug, summary: 'Test', category: 'Demo'}},
    }));
    t.mock.method(SEECHEN_SITE_MANIFEST, 'get', async () => manifest);
    t.mock.method(SEECHEN_RESOURCE, 'getContentJson', async () => ({items}));

    const {root, scroll, controller} = fixture(t, {state: {items, index: 1}});
    const pushed = [];
    window.location = new URL('https://example.test/projects');
    window.history = {
        state: {other: 'keep'},
        replaceState(state) { this.state = state; },
        pushState(state, title, path) { pushed.push(path); },
    };
    router.initialize(manifest.ROUTER);
    const detail = router.pathFor('PROJECT_STORY', {slug: 'second'});
    const paper = router.pathFor('ARTICLE', {slug: 'paper'});
    let focused;
    const links = [detail, paper].map(pathname => ({
        pathname, search: '', hasAttribute: () => false,
        closest: selector => selector === '.projects__chapters',
        focus({preventScroll}) { assert.ok(preventScroll); focused = pathname; },
    }));
    root.closest = selector => selector.includes('a[data-projects-route]') ? links[1] : null;
    scroll(100);
    scroll(4290);
    root.dispatchEvent(Object.assign(new Event('click', {cancelable: true}), {button: 0}));
    assert.deepEqual(pushed, [paper]);
    assert.equal(window.history.state.other, 'keep');
    controller.abort();

    const route = await router.route('/projects', false);
    assert.deepEqual(route.restore, {scrollY: 4290, detailPath: paper});
    const state = await projects.load(route, {});
    assert.equal(state.index, 1);
    // A previous chapter link must not override an ordinary reader return.
    const ordinary = await projects.load({...route, restore: {detailPath: '/projects/first'}}, {});
    assert.equal(ordinary.index, 0);
    const back = fixture(t, {restore: route.restore, state, links});
    assert.equal(window.scrollY, 4290);
    assert.ok(back.attributes.has('data-open'));
    assert.equal(focused, paper);
    back.controller.abort();

    focused = null;
    const direct = fixture(t, {reader: true, hash: '#chapter', restore: route.restore, links});
    assert.equal(window.scrollY, 4290);
    assert.equal(focused, paper);
    direct.controller.abort();

    focused = null;
    fixture(t, {reader: true, restore: route.restore, links: [links[0]]});
    assert.equal(focused, null);
});
