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
 * @fileoverview Check the Amber globe controls and reversible projection against Travel data.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TRAVEL_CONFIG } from '../../src/js/config/travel-config.js';

globalThis.window = {addEventListener() {}};
const {render, projectBoundary, frameAt, projectionTime, followTime} =
    await import('../../src/js/components/projects/browser-globe.js');
const element = (tag, name, children, props) => ({tag, children, props: {class: name, ...props}});
const map = TRAVEL_CONFIG.MAP;
const reveal = map.DETAIL_LAYER_REVEAL_DURATION_MS;
const unfold = reveal + map.BASE_LAYER_FADE_DURATION_MS;
const end = unfold + map.PROJECTION_MORPH_DURATION_MS;

test('globe controls retain configured labels and stay disabled until the map is ready', () => {
    assert.equal(render({element, section: {}}), null);
    for (const locale of ['zh_CN', 'en_US']) {
        const labels = {place: locale, seek: locale + '-seek'};
        const section = {labels, area: 'MY', feature: 'MY-14', center: [125, 20]};
        assert.equal(render({element, locale, section}), null);
        for (const key of ['alt', 'reveal', 'fade', 'morph', 'end', 'loading', 'error', 'retry']) {
            labels[key] = locale + '-' + key;
        }
        const scene = render({element, locale, section});
        assert.equal(scene.props.class, 'amber-globe');
        const [seek] = scene.children.at(-1).children;
        assert.equal(scene.children.at(-1).children.length, 1);
        assert.equal(seek.props['aria-label'], labels.seek);
        assert.equal(seek.props.max, end);
        assert.equal(seek.props.disabled, true);
        assert.equal(JSON.parse(scene.props['data-globe']).labels.place, locale);
    }
});

test('detail lands on the sphere before the world fades, then moves with cubic easing', () => {
    assert.deepEqual(frameAt(0), {world: 1, detail: 0, p: 0, phase: 'reveal'});
    assert.deepEqual(frameAt(reveal), {world: 1, detail: 1, p: 0, phase: 'fade'});
    const handoff = frameAt(unfold);
    assert.equal(handoff.detail, 1);
    assert.equal(handoff.phase, 'morph');
    assert.equal(handoff.p, 0);
    assert.ok(handoff.world > .3 && handoff.world < .5);
    assert.ok(frameAt(832).world > .2);
    assert.equal(frameAt(unfold + (end - unfold) / 2).world, 0);
    for (let t = 1; t <= end; t++) {
        const before = frameAt(t - 1);
        const after = frameAt(t);
        assert.ok(before.world >= after.world && before.world - after.world < .002);
        assert.ok(after.world === 1 || after.detail === 1);
        assert.ok(before.p <= after.p);
    }
    assert.equal(frameAt(unfold + (end - unfold) / 4).p, 1 / 16);
    assert.equal(frameAt(unfold + (end - unfold) / 2).p, 0.5);
    assert.deepEqual(frameAt(end), {world: 0, detail: 1, p: 1, phase: 'end'});
});

test('a discrete wheel step settles locally and a reversal starts on the visible frame', () => {
    const step = Array.from({length: 12}, (_, i) => followTime(0, 278, i * 16));
    assert.equal(step[0], 0);
    assert.equal(step.at(-1), 278);
    for (let i = 1; i < step.length; i++) {
        assert.ok(step[i] > step[i - 1] && step[i] - step[i - 1] < 55);
    }
    const shown = step[4];
    assert.equal(followTime(shown, 0, 0), shown);
    assert.ok(followTime(shown, 0, 16) < shown);
    assert.equal(followTime(shown, 0, 200), 0);
    assert.equal(followTime(0, end, 200), end);
});

test('the actual Kuala Lumpur vertex starts on the globe and all endpoints fit both layouts', () => {
    const read = path => JSON.parse(readFileSync(new URL('../..' + path, import.meta.url)));
    const geography = read('/public/data/pages/travel/geography.json');
    const country = read(geography.AREAS.find(area => area.ID === 'MY').BOUNDARY);
    const features = country.features.map(({properties, geometry}) => ({
        id: properties.ID,
        polygons: geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates,
    }));
    const point = features.find(item => item.id === 'MY-14').polygons[0][0][0];
    for (const [w, h] of [[1000, 536], [320, 350]]) {
        const {pairs} = projectBoundary(features, [125, 20], w, h);
        const [x, y, dx] = pairs.get(point);
        if (w === 1000) {
            assert.ok(Math.abs(x - 417.18) < 0.01);
            assert.ok(Math.abs(y - 322.63) < 0.01);
        }
        assert.ok(dx < 0);
        for (const [a, b, u, v] of pairs.values()) {
            assert.ok(a + u >= 0 && a + u <= w && b + v >= 0 && b + v <= h);
        }
    }
});

test('scroll and keyboard seeks share a reversible curve with stable endpoints', () => {
    assert.equal(projectionTime(0, null, false), 0);
    assert.equal(projectionTime(1, null, false), end);
    const manual = {p: .5, time: end * .25};
    assert.equal(projectionTime(.25, manual, false), end * .125);
    assert.equal(projectionTime(.5, manual, false), manual.time);
    assert.equal(projectionTime(.75, manual, false), end * .625);
    assert.equal(projectionTime(.8, manual, true), manual.time);
    assert.equal(projectionTime(.2, null, true), 0);
    assert.equal(projectionTime(.8, null, true), end);
});
