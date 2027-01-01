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
 * @fileoverview Canvas state, reversible branching and selective Graveyard recovery.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {drawTaskTree, drawCemetery} from '../../src/js/components/projects/architecture-tree.js';

const keys = 'goal locate verify report read compare parent root recheck drift confirm route claim cleanup archive retained resume log review state weights goal mismatch located signed scored';
const labels = Object.freeze(Object.fromEntries(keys.split(' ').map(key => [key, '_' + key])));

function addColorStop(at, color) {
    assert.ok(at >= 0 && at <= 1);
    assert.match(color, /^#[a-f0-9]{6,8}$/);
}

function frame(draw, position, fontSize = 27, options = {}) {
    const calls = [];
    const stack = [];
    const ctx = {
        globalAlpha: .85,
        createRadialGradient(...geometry) {
            assert.ok(geometry.every(Number.isFinite));
            return {geometry, addColorStop};
        },
        save() { stack.push({...this}); },
        restore() { Object.assign(this, stack.pop()); },
    };
    for (const name of ['beginPath', 'moveTo', 'lineTo', 'bezierCurveTo', 'arc', 'roundRect',
        'fill', 'stroke', 'closePath', 'setLineDash', 'fillText']) {
        ctx[name] = (...args) => {
            for (const value of args.filter(value => typeof value === 'number')) assert.ok(Number.isFinite(value));
            calls.push({name, args, alpha: ctx.globalAlpha, ink: ctx.fillStyle, stroke: ctx.strokeStyle});
        };
    }
    const focus = draw(ctx, Object.freeze({position, labels, fontSize, ...options}));
    assert.ok(focus.every(Number.isFinite));
    assert.equal(stack.length, 0);
    assert.equal(ctx.globalAlpha, .85);
    const text = new Map(calls.filter(c => c.name === 'fillText').map(c => [c.args[0], c.args.slice(1)]));
    for (const [key, [x, y, width]] of text) {
        assert.ok(key === 'A' || key === 'B' || Object.values(options.labels ?? labels).includes(key));
        assert.ok(x - width / 2 >= 0 && x + width / 2 <= 640);
        assert.ok(y >= fontSize / 2 && y + fontSize / 2 <= 400);
    }
    return {calls, text, focus};
}

test('replaying from either direction produces the same drawing at each position', () => {
    for (const draw of [drawTaskTree, drawCemetery]) {
        for (const size of [19, 27]) {
            const frames = Array.from({length: 21}, (_, i) => frame(draw, i / 10, size));
            for (let i = 20; i >= 0; i--) assert.deepEqual(frame(draw, i / 10, size), frames[i]);
        }
    }
});

test('the selected branch remains visible during the two-weight review', () => {
    const initial = frame(drawTaskTree, 0);
    const expanded = frame(drawTaskTree, 1);
    const reviewed = frame(drawTaskTree, 2);
    // Each branch is a bundle of paths sharing one origin.
    const branches = f => {
        let segments = 0;
        return f.calls.filter(({name, stroke}) => {
            if (name === 'beginPath') segments = 0;
            if (name === 'lineTo') segments++;
            return name === 'stroke' && segments > 10 && stroke.length === 7;
        }).length;
    };
    assert.equal(branches(initial), 3);
    assert.ok(branches(expanded) > branches(initial));
    assert.equal(branches(reviewed), branches(expanded));
    assert.ok(!initial.text.has(labels.read));
    assert.ok(!expanded.text.has(labels.recheck));
    for (const name of keys.split(' ').slice(0, 9)) assert.ok(reviewed.text.has(labels[name]));
});

test('one goal grows into a fork and the comparison favors its parent over the root', () => {
    const start = frame(drawTaskTree, 0, 16, {arrival: 0, viewWidth: 1400});
    assert.deepEqual([...start.text.keys()], [labels.goal]);
    const final = frame(drawTaskTree, 2, 24);
    assert.deepEqual(final.focus, final.text.get(labels.recheck).slice(0, 2));
    const segments = color => final.calls.filter(c => c.name === 'stroke' && c.stroke === color).length;
    assert.ok(segments('#7be9d3') > segments('#ffc476'));
    assert.ok(final.text.get(labels.parent)[0] < final.text.get(labels.recheck)[0]);
    assert.ok(final.text.get(labels.root)[0] > final.text.get(labels.recheck)[0]);
});

test('the fracture follows the trace and sinks without moving the independent anchors', () => {
    const trace = frame(drawCemetery, 1, 24);
    const fall = frame(drawCemetery, 1.6, 24);
    const end = frame(drawCemetery, 2, 24);
    for (const key of [labels.route, labels.claim, labels.cleanup]) {
        assert.ok(trace.text.get(key)[1] < fall.text.get(key)[1]);
        assert.ok(fall.text.get(key)[1] < end.text.get(key)[1]);
    }
    assert.ok(!trace.text.has(labels.resume));
    assert.ok(!end.text.has(labels.drift));
    assert.ok(!end.text.has(labels.confirm));
});

test('only the relationship and its dependencies enter isolation after confirmation', () => {
    const start = frame(drawCemetery, 0);
    const traced = frame(drawCemetery, 1);
    assert.ok(start.text.has(labels.drift));
    assert.ok(traced.text.has(labels.confirm));
    assert.ok(!traced.text.has(labels.archive));
    assert.ok(!traced.text.has(labels.resume));
    assert.notDeepEqual(start.calls, traced.calls);
    for (let i = 0; i <= 20; i++) {
        const {text} = frame(drawCemetery, i / 10);
        for (const key of ['A', 'B']) assert.deepEqual(text.get(key), start.text.get(key));
        if (i > 0) assert.deepEqual(text.get(labels.retained), traced.text.get(labels.retained));
        else assert.ok(text.has(labels.review));
    }
    const end = frame(drawCemetery, 2);
    const [, boundary] = end.text.get(labels.archive);
    for (const key of [labels.route, labels.claim, labels.cleanup]) assert.ok(end.text.get(key)[1] > boundary);
    for (const key of ['A', 'B', labels.retained, labels.resume]) assert.ok(end.text.get(key)[1] < boundary);
});

test('the camera fades lettering independently of the moving branch and fault', () => {
    for (const draw of [drawTaskTree, drawCemetery]) {
        const solid = frame(draw, 2);
        const clear = frame(draw, 2, 27, {labelOpacity: 0});
        assert.equal(clear.text.size, 0);
        assert.deepEqual(clear.focus, solid.focus);
        assert.deepEqual(clear.calls, solid.calls.filter(call => call.name !== 'fillText'));
        const faded = frame(draw, 2, 27, {labelOpacity: .4});
        assert.deepEqual(faded.text, solid.text);
        assert.ok(faded.calls.every(call => call.name !== 'fillText' || call.alpha <= .85 * .4));
    }
});

test('the long burial shot excludes all five dependencies before recovery and root-cause review', () => {
    const words = 'title badEdge decision buried excluded recheck autopsy restored session'.split(' ');
    const copy = Object.freeze({...labels, ...Object.fromEntries(words.map(key => [key, '_' + key]))});
    const shot = (arrival, labelOpacity = 1) => frame(drawCemetery, 2, 24, {labels: copy, arrival, labelOpacity});
    const before = frame(drawCemetery, 1, 24, {labels: copy});
    const start = shot(0);
    const locked = shot(.57);
    const end = shot(1);
    assert.ok(before.text.has(copy.badEdge) && before.text.has(copy.confirm));
    assert.ok(start.text.has(copy.title) && !start.text.has(copy.excluded));
    assert.ok(locked.text.has(copy.excluded) && !locked.text.has(copy.resume));
    assert.ok(locked.text.has(copy.buried));
    assert.ok(!end.text.has(copy.excluded));
    for (const key of ['restored', 'resume', 'recheck', 'autopsy']) assert.ok(end.text.has(copy[key]));
    const seal = locked.calls.find(c => c.name === 'arc' && c.args[2] === 23);
    const boundary = seal.args[1];
    for (const key of ['route', 'claim', 'decision', 'session', 'cleanup']) {
        assert.ok(before.text.has(copy[key]));
        assert.ok(start.text.get(copy[key])[1] < boundary);
        assert.ok(locked.text.get(copy[key])[1] > boundary);
    }
    for (const key of ['A', 'B']) assert.deepEqual(end.text.get(key), before.text.get(key));
    const forward = Array.from({length: 11}, (_, i) => shot(i / 10));
    for (let i = 10; i >= 0; i--) {
        assert.deepEqual(shot(i / 10), forward[i]);
        assert.deepEqual(shot(i / 10, 0).calls, forward[i].calls.filter(c => c.name !== 'fillText'));
    }
});
