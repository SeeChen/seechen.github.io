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
 * @fileoverview Reversible retrieval, edge semantics and source validation in the Hermit illustration.
 */

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {drawHippocampus} from '../../src/js/components/projects/architecture-hippocampus.js';

const labels = Object.freeze(Object.fromEntries([
    'node', 'context', 'edge', 'confirmed', 'candidate', 'primary', 'backup', 'source', 'verified',
].map(key => [key, 'fixture-' + key])));

const evidence = Object.freeze({
    ...labels,
    ...Object.fromEntries([
        'hitId', 'ruleId', 'faultId', 'paper', 'chapter', 'pointerRule', 'faultRule', 'priorCheck',
        'question', 'finding', 'pendingEdge', 'confirmedEdge', 'removedEdge', 'pendingWhy',
        'confirmedWhy', 'removedWhy', 'reverseNote', 'copyCheck', 'onlyPrimary',
    ].map(key => [key, key])),
});

function frame(position, fontSize = 27, dictionary = labels, orbit, edgeState, view = {}) {
    const texts = [];
    const dots = [];
    const stack = [];
    const dashes = [];
    const paths = [];
    const captions = {};
    const textAlpha = [];
    const lights = [];
    const context = {
        globalAlpha: 1,
        createRadialGradient(x, y, inner, endX, endY, outer) {
            assert.ok([x, y, inner, endX, endY, outer].every(Number.isFinite));
            return {addColorStop() {}};
        },
        fillRect(x, y, w, h) {
            if (this.globalAlpha) lights.push([x, y, w, h, this.globalAlpha]);
        },
        save() { stack.push(this.globalAlpha); },
        restore() { this.globalAlpha = stack.pop(); },
        beginPath() {}, closePath() {}, rect() {}, clip() {}, stroke() {}, fill() {},
        moveTo() {}, lineTo() {}, rotate() {}, translate(x, y) {
            if (this.globalAlpha) paths.push([x, y]);
        },
        arc(x, y, radius) {
            assert.ok([x, y, radius].every(Number.isFinite));
            if (this.globalAlpha) dots.push([x, y, radius]);
        },
        setLineDash(pattern) {
            if (this.globalAlpha && pattern.length) dashes.push(pattern);
        },
        fillText(value, x, y, width) {
            if (!this.globalAlpha) return;
            assert.ok(x - width / 2 >= 0 && x + width / 2 <= 640, value + ' horizontal bounds');
            assert.ok(y - fontSize / 2 >= 0 && y + fontSize / 2 <= 400, value + ' vertical bounds');
            texts.push(value);
            textAlpha.push(this.globalAlpha);
            captions[value] = [x, y];
        },
    };
    const target = drawHippocampus(context, Object.freeze({position, fontSize, labels: dictionary, orbit, edgeState, ...view}));
    assert.equal(stack.length, 0);
    assert.equal(context.globalAlpha, 1);
    return {texts, textAlpha, dots, dashes, paths, captions, lights, target};
}

test('retrieval precedes traversal, and a candidate remains distinct from a confirmed edge', () => {
    const whole = frame(0);
    assert.ok(whole.dots.length > 100);
    assert.deepEqual(whole.texts, []);
    assert.deepEqual(frame(1).texts.sort(), [labels.context, labels.node]);
    const graph = frame(2);
    assert.ok(graph.dashes.length);
    assert.deepEqual(graph.texts.sort(), [labels.candidate, labels.confirmed, labels.edge, labels.node]);
    assert.equal(graph.paths.length, 1);
});

test('the close-up identifies the source and context before the backup result', () => {
    for (const size of [19, 27]) {
        const {texts, captions} = frame(1, size, evidence);
        for (const key of ['paper', 'chapter', evidence.context, 'pointerRule', 'faultRule']) {
            assert.ok(texts.includes(key));
        }
        assert.ok(captions.ruleId[1] < captions.hitId[1] && captions.hitId[1] < captions.faultId[1]);
        assert.ok(!texts.some(key => ['priorCheck', 'question', 'finding', 'copyCheck', 'onlyPrimary'].includes(key)));
        const result = frame(3, size, evidence).texts;
        assert.ok(result.includes('copyCheck') && result.includes('onlyPrimary'));
        assert.equal(texts.filter(key => key === 'ruleId').length, 1);
        assert.ok(!texts.includes('confirmedEdge'));
    }
});

test('the director fades labels independently of the projected network', () => {
    for (const position of [1, 1.7, 2, 2.95, 3]) {
        const render = view => frame(position, 24, evidence, 0, 'confirmed', view);
        const original = render();
        assert.deepEqual(render({labelOpacity: 1}), original);
        assert.deepEqual(render({labelOpacity: .25}), {...original, textAlpha: original.textAlpha.map(a => a * .25)});
        assert.deepEqual(render({labelOpacity: 0}), {...original, texts: [], textAlpha: [], captions: {}});
    }
});

test('review changes the one A-to-B edge in place without granting a reverse edge', () => {
    for (const size of [19, 27]) {
        const pending = frame(2, size, evidence);
        assert.deepEqual(pending, frame(2, size, evidence, 0, 'pending'));
        for (const state of ['pending', 'confirmed', 'removed']) {
            const {texts, paths, dashes, captions} = frame(2, size, evidence, 0, state);
            assert.deepEqual(captions.hitId, pending.captions.hitId);
            assert.deepEqual(captions.ruleId, pending.captions.ruleId);
            assert.deepEqual(captions.faultId, pending.captions.faultId);
            assert.ok(captions.faultId[1] > captions.hitId[1]);
            assert.deepEqual(paths, state === 'removed' ? [] : [captions.hitId]);
            assert.equal(dashes.length, Number(state === 'pending'));
            assert.ok(texts.includes(state + 'Edge') && texts.includes(state + 'Why'));
            assert.ok(texts.includes('reverseNote'));
            assert.deepEqual(frame(3, size, evidence, 0, state), frame(3, size, evidence));
        }
    }
});

test('the director can hold the camera and scrub the light along one edge', () => {
    const sample = arrival => frame(2, 24, evidence, 0, 'confirmed', {arrival});
    const start = sample(.55);
    const mid = sample(.74);
    const end = sample(1);
    assert.deepEqual(start.target, end.captions.hitId);
    assert.deepEqual(mid.paths, [start.target]);
    assert.deepEqual(mid.target, end.target);
    assert.ok(mid.lights.length > start.lights.length);
    assert.deepEqual(end.dashes, []);
    assert.deepEqual(sample(.74), mid);
});

test('a failed primary precedes the backup read and only then is verification shown', () => {
    assert.deepEqual(frame(2.6).texts.sort(), [labels.node, labels.primary]);
    const read = frame(2.8);
    assert.ok(read.texts.includes(labels.backup) && read.texts.includes(labels.source));
    assert.ok(!read.texts.includes(labels.verified));
    assert.deepEqual(frame(3).texts.sort(), [labels.backup, labels.node, labels.primary, labels.source, labels.verified]);
    assert.deepEqual(frame(3, 19, {}).texts, []);
});

test('backward seeking restores the same projection at both presentation sizes', () => {
    for (const size of [19, 27]) {
        const render = i => frame(i / 20, size, evidence, 4, 'confirmed');
        const frames = Array.from({length: 61}, (_, i) => render(i));
        for (let i = frames.length - 1; i >= 0; i--) assert.deepEqual(render(i), frames[i]);
    }
});

test('the extended field keeps the same selected vertex and the same reading area', () => {
    for (const [viewWidth, viewHeight, size] of [[1240, 400, 16], [640, 960, 24]]) {
        const render = (p, arrival = 1) => frame(p, size, evidence, -1.1, 'confirmed', {
            viewWidth, viewHeight, arrival,
        });
        const whole = render(0);
        const arriving = render(0, .25);
        assert.deepEqual(whole.dots.at(-1), arriving.dots.at(-1));
        assert.deepEqual(whole.target, whole.dots.at(-1).slice(0, 2));
        assert.ok(arriving.dots.some(([x, y]) => viewWidth > 640 ? x < 0 || x > 640 : y < 0 || y > 400));
        const route = [0, .34, .72, 1, 1.6, 1.85, 2, 2.45, 2.7, 3];
        const frames = route.map(p => render(p));
        for (const p of route.reverse()) {
            const sample = render(p);
            assert.deepEqual(sample, frames.pop());
            const standard = frame(p, size, evidence, -1.1, 'confirmed');
            assert.deepEqual(sample.captions, standard.captions);
            assert.deepEqual(sample.dots.at(-1), standard.dots.at(-1));
        }
    }
});

test('the whole volume turns in depth within the lens and a frozen clock repeats exactly', () => {
    const still = frame(0);
    const hits = [];
    for (let i = 0; i < 64; i++) {
        const {dots} = frame(0, 19, labels, i / 4);
        hits.push(dots.at(-1));
        for (const [x, y, r] of dots) {
            assert.ok(x - r >= 0 && x + r <= 640 && y - r >= 0 && y + r <= 400);
        }
    }
    assert.ok(Math.abs(hits[16][0] - hits[48][0]) > 50);
    assert.ok(Math.abs(hits[0][1] - hits[32][1]) > 20);
    assert.deepEqual(frame(0, 27, labels, 0), still);
    assert.deepEqual(frame(0), still);
});

test('a dolly from either side tracks the same hit and settles on identical outgoing edges', () => {
    for (const orbit of [0, 4, 8, 12]) {
        let [x, y] = frame(0, 19, labels, orbit).dots.at(-1);
        for (let i = 1; i <= 40; i++) {
            const dots = frame(i / 40, 19, labels, orbit).dots;
            const [a, b] = dots.at(-1);
            assert.ok(Math.abs(a - 240) <= Math.abs(x - 240) + 1e-8);
            assert.ok(Math.abs(b - 200) <= Math.abs(y - 200) + 1e-8);
            assert.ok(Math.hypot(a - x, b - y) < 5);
            x = a;
            y = b;
        }
        for (const position of [1, 2, 3]) {
            assert.deepEqual(frame(position, 19, labels, orbit), frame(position, 19));
        }
    }
});
