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
 * @fileoverview Scroll-only source actions, independent gates and reverse playback.
 */

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {channels, drawEntrances, entryPath} from '../../src/js/components/projects/architecture-entrances.js';

const labels = ['request', 'precheck', 'main'];
const keys = [...channels, 'mention', 'instant', 'batch', 'authorized', 'ask', 'window', 'interval', 'changed'];
const demo = Object.fromEntries(keys.map(key => [key, 'copy-' + key]));

// Record geometry in order, including transformations. The same positions
// reached by different scroll histories should generate identical strokes.
function render(position, options = {}) {
    const words = [];
    const geometry = [];
    const stack = [];
    const gradient = {addColorStop() {}};
    const ctx = new Proxy({
        globalAlpha: .8,
        save() { stack.push(this.globalAlpha); },
        restore() { this.globalAlpha = stack.pop(); },
        measureText: () => ({width: 164}),
        fillText(text) {
            if (this.globalAlpha > .01) words.push(text);
        },
        createLinearGradient: () => gradient,
        createRadialGradient: () => gradient,
    }, {
        get: (target, key) => target[key] ?? ((...args) => {
            for (const value of args) {
                if (typeof value === 'number') assert.ok(Number.isFinite(value), key);
            }
            geometry.push([key, ...args]);
        }),
    });
    const focus = drawEntrances(ctx, {position, labels, demo, ...options});
    assert.equal(stack.length, 0);
    assert.equal(ctx.globalAlpha, .8);
    assert.ok(focus.every(Number.isFinite));
    return {focus, words, geometry};
}

test('a mention bypasses batching but stays in the same human request path', () => {
    assert.deepEqual(channels, ['select', 'listen', 'timer', 'event']);
    const human = {human: true, gate: labels[1]};
    assert.deepEqual(entryPath('select', labels, demo), {...human, via: undefined});
    assert.deepEqual(entryPath('listen', labels, demo), {...human, via: demo.batch});
    assert.deepEqual(entryPath('mention', labels, demo), {...human, via: demo.instant});
    for (const key of ['timer', 'event']) {
        assert.deepEqual(entryPath(key, labels, demo), {human: false, gate: demo.authorized, via: undefined});
    }
});

test('the listener collects before the mention and continues after it has left', () => {
    const [before, during, after] = [.267, .34, .398].map(p => render(p).words);
    for (const words of [before, during, after]) {
        assert.ok(words.includes(demo.listen) && words.includes(demo.batch));
    }
    for (const key of ['instant', 'mention']) {
        assert.ok(!before.includes(demo[key]) && during.includes(demo[key]) && !after.includes(demo[key]));
    }
});

test('each reduced-motion view shows its own action and the final view exposes both gates', () => {
    const phone = {viewWidth: 640, viewHeight: 981, fontSize: 26, reduced: true};
    for (const [i, p] of [.1, .34, .55, .73].entries()) {
        const {words} = render(p, phone);
        assert.deepEqual(channels.filter(key => words.includes(demo[key])), [channels[i]]);
        assert.ok(words.includes([demo.ask, demo.window, demo.interval, demo.changed][i]));
    }
    const summary = render(.95, phone).words;
    for (const value of [...channels.map(key => demo[key]), labels[1], demo.authorized]) {
        assert.ok(summary.includes(value));
    }
    assert.ok(!summary.includes(demo.mention));
});

test('fast seeks reconstruct the same frames and meet the adjoining shots at the centre', () => {
    for (const screen of [{viewWidth: 927}, {viewHeight: 1071, fontSize: 26}]) {
        const samples = [0, .082, .208, .321, .489, .551, .65, .718, .813, .927, 1];
        const frames = samples.map(p => render(p, screen));
        assert.deepEqual(frames.at(0).focus, [320, 200]);
        assert.deepEqual(frames.at(-1).focus, [320, 200]);
        for (const i of [9, 5, 3, 7, 0, 8, 1, 6, 2, 4]) {
            assert.deepEqual(render(samples[i], screen), frames[i]);
        }
    }
});

test('older copies without the optional action examples retain the four sources', () => {
    const old = {...demo};
    for (const key of ['ask', 'window', 'interval', 'changed']) delete old[key];
    for (const [i, p] of [.1, .34, .55, .73].entries()) {
        const {words} = render(p, {demo: old});
        assert.ok(words.includes(demo[channels[i]]));
        assert.ok(words.every(Boolean));
    }
});

test('the outgoing scene hands off lettering without erasing its four instruments', () => {
    const {words, geometry, focus} = render(1);
    for (const key of channels) assert.ok(words.includes(demo[key]));
    assert.ok(words.includes(labels[1]) && words.includes(demo.authorized));
    const bridge = render(1, {labelOpacity: 0});
    assert.deepEqual(bridge.words, []);
    assert.deepEqual(bridge.focus, focus);
    assert.deepEqual(bridge.geometry, geometry.filter(([key]) => key !== 'strokeText'));
});
