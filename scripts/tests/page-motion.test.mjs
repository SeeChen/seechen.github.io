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
 * @fileoverview Page motion fallbacks, fragment history and Home carousel input.
 */

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {transitionPage} from '../../src/js/core/page-transition.js';

globalThis.window = new EventTarget();
window.matchMedia = () => ({matches: false});
const {attachTravelCarousel} = await import('../../src/js/components/home-travel-carousel.js');
const {scrollToFragment} = await import('../../src/js/util/page-link.js');

test('only a committed, visible page change gets a fallback animation', async t => {
    const setAttribute = t.mock.fn();
    const root = {ownerDocument: {}, firstElementChild: {setAttribute}};
    const replace = (restore, changed = true) =>
        transitionPage(root, {}, {restore}, () => changed);
    await replace();
    await replace({scrollY: 100});
    await replace(null, false);
    root.ownerDocument.hidden = true;
    await replace();
    root.ownerDocument.hidden = false;
    t.mock.method(window, 'matchMedia', () => ({matches: true}));
    await replace();
    assert.deepEqual(setAttribute.mock.calls.map(call => call.arguments), [
        ['data-page-enter', 'forward'], ['data-page-enter', 'return'],
    ]);
});

test('native fragment traversal restores the index without replacing route metadata', t => {
    const root = new EventTarget();
    const link = {href: 'https://example.test/about#story', hash: '#story',
        hasAttribute: () => false, focus: t.mock.fn()};
    const section = {closest: () => root, scrollIntoView: t.mock.fn()};
    root.closest = () => link;
    globalThis.location = new URL('https://example.test/about');
    globalThis.history = {state: {route: 1}, replaceState(state) { this.state = state; }};
    globalThis.document = {links: [link], getElementById: () => section};
    window.location = location;
    window.scrollY = 75;
    window.scrollTo = t.mock.fn();
    scrollToFragment(root);
    root.dispatchEvent(Object.assign(new Event('click'), {button: 0}));
    assert.equal(history.state.route, 1);
    window.dispatchEvent(Object.assign(new Event('hashchange'), {oldURL: link.href}));
    assert.equal(link.focus.mock.callCount(), 1);
    assert.equal(window.scrollTo.mock.calls[0].arguments[0].top, 75);
    location.hash = link.hash;
    window.dispatchEvent(new Event('hashchange'));
    assert.equal(section.scrollIntoView.mock.callCount(), 1);
});

test('passing cards cannot consume a second arrow command or animate a history return', t => {
    const track = Object.assign(new EventTarget(), {clientWidth: 100, scrollTo: t.mock.fn()});
    const carousel = new EventTarget();
    carousel.classList = {toggle() {}};
    const cards = ['first', 'second', 'third'].map((id, index) => ({
        offsetWidth: 100, offsetLeft: 100 * index,
        dataset: {seechenTravelIndex: index, seechenTravelHighlight: id},
        querySelector: () => ({focus: t.mock.fn()}),
    }));
    carousel.querySelector = () => track;
    carousel.querySelectorAll = () => [];
    track.querySelectorAll = () => cards;
    globalThis.document = {querySelector: () => carousel};
    let observe;
    globalThis.IntersectionObserver = class {
        constructor(callback) { observe = callback; }
        observe() {}
        disconnect() {}
    };
    const right = () => track.dispatchEvent(Object.assign(new Event('keydown'), {key: 'ArrowRight'}));
    const detach = attachTravelCarousel();
    const back = Object.assign(new Event('keydown', {cancelable: true}), {key: 'ArrowRight', altKey: true});
    assert.equal(track.dispatchEvent(back), true);
    right();
    observe([{target: cards[0], isIntersecting: true, intersectionRatio: .8}]);
    right();
    detach();
    right();
    attachTravelCarousel('second')();
    assert.deepEqual(track.scrollTo.mock.calls.map(({arguments: [options]}) => options), [
        {left: 100, top: 0, behavior: 'smooth'},
        {left: 200, top: 0, behavior: 'smooth'},
        {left: 100, top: 0, behavior: 'instant'},
    ]);
});
