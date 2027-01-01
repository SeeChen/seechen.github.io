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
 * @fileoverview Check the scroll-only Hermit opening and closing diagrams.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {renderCanopy} from '../../src/js/components/projects/architecture-canopy.js';

const topics = ['source', 'method', 'progress'];
const element = (tag, name, children, props = {}) => ({tag, name, children, props});
const labels = Object.fromEntries(['question', 'answer', ...topics,
    ...topics.flatMap(key => [key + 'Ask', key + 'Reply']),
].map(key => [key, 'fixture-' + key]));

function flatten(node) {
    return typeof node === 'string' ? [node] : [node, ...node.children.flatMap(flatten)];
}

for (const [scene, flow, heading, suffix] of [
    ['request', 'grow', 'question', 'Ask'],
    ['reuse', 'return', 'answer', 'Reply'],
]) {
    test('canopy presents all three localized branches without controls in ' + scene, () => {
        const root = renderCanopy({element, labels, scene});
        assert.equal(root.name, 'hermit-canopy');
        assert.equal(root.props['data-flow'], flow);
        const all = flatten(root);
        const beacons = all.filter(n => n.props?.['data-hermit-beacon']);
        assert.equal(beacons.length, 1);
        assert.equal(beacons[0].name, 'canopy-signal');
        const echo = root.children.find(n => n.name === 'canopy-echo');
        assert.equal(echo.props['aria-hidden'], 'true');
        assert.deepEqual(echo.children.map(n => n.children[0]), topics.map(k => labels[k + 'Ask']));
        const spoken = root.children.filter(n => n.props['aria-hidden'] !== 'true').flatMap(flatten);
        assert.deepEqual(all.filter(n => n.tag === 'h2').map(n => n.children[0]), [labels[heading]]);
        assert.deepEqual(spoken.filter(n => typeof n === 'string'), [
            labels[heading], ...topics.flatMap(key => [labels[key], labels[key + suffix]]),
        ]);
        assert.deepEqual(all.filter(n => n.tag === 'dt').map(n => n.children[0]), topics.map(k => labels[k]));
        assert.equal(all.filter(n => n.tag === 'dd').length, 3);
        assert.ok(!all.some(n => ['a', 'button', 'section', 'input', 'select', 'details'].includes(n.tag)
            || n.props?.tabindex != null || n.props?.role === 'button'));
    });
}

test('both viewports keep the same three paths for outward growth and the return trip', () => {
    const diagrams = scene => renderCanopy({element, labels, scene}).children.filter(n => n.tag === 'svg');
    const trees = diagrams('request');
    assert.deepEqual(trees, diagrams('reuse'));
    assert.equal(trees.length, 2);
    for (const svg of trees) {
        assert.equal(svg.props['aria-hidden'], 'true');
        const branches = svg.children.filter(n => n.name === 'canopy-limb');
        assert.deepEqual(branches.map(n => n.props['data-topic']), topics);
        for (const branch of branches) {
            const stem = branch.children.find(n => n.name === 'canopy-stem');
            const sap = branch.children.find(n => n.name === 'canopy-sap');
            assert.equal(stem.props.d, sap.props.d);
            assert.equal(stem.props.pathLength, 1);
        }
    }
});

test('only missing text for the visible scene triggers the fallback', () => {
    const render = (scene, labels) => renderCanopy({element, scene, labels});
    assert.equal(render('other', labels), null);
    assert.equal(render('request', undefined), null);
    assert.equal(render('request', {...labels, methodAsk: '  '}), null);
    assert.equal(render('reuse', {...labels, progressReply: false}), null);
    assert.ok(render('request', {...labels, answer: undefined}));
    assert.ok(render('reuse', {...labels, sourceAsk: undefined}));
});
