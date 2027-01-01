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
 * @fileoverview The two Amber race views share responses but commit different results.
 */

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mount, render} from '../../src/js/components/projects/browser-race.js';

function fixture() {
    const keys = ['choices', 'raw', 'guard', 'sent', 'received',
        'pending', 'waiting', 'late', 'current', 'ignored', 'shown', 'simulation'];
    const labels = Object.fromEntries(keys.map(key => [key, 'label-' + key]));
    return {labels, scenes: ['A', 'B', 'C'].map(name => ({name, src: '/' + name}))};
}

// Only the DOM surface needed to exercise the actual controls and timer cleanup.
function element(tag, className, children, props = {}) {
    const descendants = children.filter(child => typeof child !== 'string')
        .flatMap(child => [child, ...child.descendants]);
    return Object.assign(new EventTarget(), {
        tag, className, descendants, props, dataset: {raceLabels: props['data-race-labels']},
        textContent: children.filter(child => typeof child === 'string').join(''),
        setAttribute(key, value) { props[key] = value; },
        removeAttribute(key) { delete props[key]; },
        querySelectorAll(selector) {
            return descendants.filter(node => selector.split(', ').some(part =>
                part === '.' + node.className || part === node.tag));
        },
        querySelector(selector) { return this.querySelectorAll(selector)[0]; },
        click() { this.dispatchEvent(new Event('click')); },
    });
}

function setup(t) {
    const queue = new Set();
    t.mock.method(globalThis, 'setTimeout', callback => {
        queue.add(callback);
        return callback;
    });
    t.mock.method(globalThis, 'clearTimeout', callback => queue.delete(callback));
    const next = () => {
        assert.equal(queue.size, 1);
        const [callback] = queue;
        queue.delete(callback);
        callback();
    };
    const root = render({element, section: fixture(), locale: 'en_US'});
    const control = new AbortController();
    mount(root, control);
    t.after(() => control.abort());
    return {
        root, control, next, queue,
        choices: root.querySelectorAll('.amber-race__pick'),
        views: () => root.querySelectorAll('.amber-race__name').map(node => node.textContent),
    };
}

test('missing assets or UI copy leave the surrounding story in charge', () => {
    for (const section of [undefined, {}, {...fixture(), scenes: []}, {...fixture(), labels: {}}]) {
        assert.equal(render({element, section, locale: 'zh_CN'}), null);
    }
});

test('both lanes hold their view until the newest result, only one accepts late arrivals', t => {
    const {choices, next, views, queue, root} = setup(t);
    const initial = views();
    for (const choice of choices) choice.click();
    assert.deepEqual(views(), initial);
    next();
    assert.deepEqual(views(), ['C', 'C']);
    next();
    assert.deepEqual(views(), ['B', 'C']);
    next();
    assert.deepEqual(views(), ['A', 'C']);
    assert.equal(queue.size, 0);
    assert.equal(root.querySelectorAll('button').length, 3);
    assert.match(root.querySelector('.amber-race__reader').textContent, /label-ignored/);
});

test('repeated choices are distinguished by request order', t => {
    const {choices, next, views, root} = setup(t);
    choices[0].click();
    choices[2].click();
    choices[0].click();
    next();
    next();
    assert.deepEqual(views(), ['C', 'A']);
    next();
    assert.deepEqual(views(), ['A', 'A']);
    assert.equal(root.querySelectorAll('.amber-race__verdict')[1].textContent, fixture().labels.ignored);
    assert.equal(choices[0].props['aria-pressed'], 'true');
});

test('a new request supersedes the sequence and abort detaches every choice', t => {
    const {choices, next, queue, control, views} = setup(t);
    choices[1].click();
    choices[2].click();
    next();
    choices[0].click();
    next();
    assert.deepEqual(views(), ['A', 'A']);
    assert.equal(queue.size, 0);
    choices[1].click();
    assert.equal(queue.size, 1);
    control.abort();
    assert.equal(queue.size, 0);
    choices[2].click();
    assert.equal(queue.size, 0);
});
