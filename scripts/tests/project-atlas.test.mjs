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
 * @fileoverview Reading order and reversible routes in the Hermit archipelago.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {renderAtlas} from '../../src/js/components/projects/architecture-atlas.js';

const element = (tag, name, children, props = {}) => ({tag, children, props: {class: name, ...props}});
const section = {scene: 'overview', heading: 'overview'};

function flatten(node) {
    return typeof node === 'string' ? [node] : [node, ...node.children.flatMap(flatten)];
}

// Studio can filter projects out of a snapshot. Distinct labels make omissions observable.
const keys = [
    'question', 'gate', 'task', 'taskNote', 'memory', 'muscle', 'muscleNote',
    'trail', 'trailNote', 'brain', 'brainNote', 'records', 'located', 'pending',
    'resume', 'resumeNote', 'reply', 'replyNote', 'review', 'reviewNote', 'sleep', 'sleepNote',
];
const labels = Object.fromEntries(keys.map(key => [key, 'copy-' + key]));

test('the atlas tells the whole story in reading order without a controller or navigation', () => {
    const root = renderAtlas({element, labels, section});
    const tree = flatten(root);
    assert.equal(root.props.class, 'hermit-atlas');
    assert.deepEqual(tree.filter(node => typeof node === 'string'), [section.heading, ...Object.values(labels)]);
    const nodes = tree.filter(node => node.tag);
    assert.ok(!nodes.some(({tag, props}) => ['button', 'a', 'input', 'select', 'table', 'section'].includes(tag)
        || props.hidden || props.href || props.tabindex != null || ['tab', 'button', 'link'].includes(props.role)));
    const diagrams = nodes.filter(node => node.tag === 'svg');
    assert.ok(diagrams.length > 0 && diagrams.every(node => node.props['aria-hidden'] === 'true'));
    assert.deepEqual(nodes.filter(node => node.props['data-lane']).map(node => node.props['data-lane']),
        ['live', 'live', 'recall', 'recall', 'recall', 'live', 'live', 'live', 'parallel', 'background']);
    assert.equal(nodes.find(node => node.props.class === 'atlas-fan').children.length, 3);
});

test('both projections follow the same islands and keep review and consolidation off the live path', () => {
    const render = () => renderAtlas({element, labels, section});
    const root = render();
    assert.deepEqual(root, render());
    const nodes = flatten(root).filter(node => node.tag);
    const islands = nodes.filter(node => node.props['data-lane']);
    const anchors = islands.map(node => node.props.style.match(/\d+/g));
    assert.ok(!nodes.some(node => node.tag === 'path' && /NaN|undefined|Infinity/.test(node.props.d)));
    for (const [i, name] of ['wide', 'portrait'].entries()) {
        const routes = nodes.find(node => node.props.class === 'atlas-current atlas-' + name);
        const points = anchors.map(row => row.slice(i * 2, i * 2 + 2).join(' '));
        const trace = item => item.props.d.split(/[MQC]/).slice(1)
            .map(part => part.trim().split(' ').slice(-2).join(' '));
        const wire = key => routes.children.find(node => node.props.class === 'atlas-' + key);
        const [gate, task, muscle, trail, brain, records, resume, reply, audit, background] = points;
        assert.deepEqual(trace(wire('stream')), [gate, task, records, resume, reply]);
        assert.deepEqual(trace(wire('spark')), trace(wire('stream')));
        assert.deepEqual(trace(wire('access')), [muscle, task, trail, task, brain, task]);
        const [sleep, review] = routes.children.filter(node => node.props.class === 'atlas-return');
        assert.equal(trace(sleep)[0], background);
        assert.equal(trace(sleep).at(-1), muscle);
        assert.deepEqual(trace(review), [reply, audit, task]);
    }
});

test('an incomplete translation or another scene falls back to the project story', () => {
    assert.equal(renderAtlas({element, section}), null);
    assert.equal(renderAtlas({element, labels, section: {...section, scene: 'request'}}), null);
    for (const key of keys) {
        assert.equal(renderAtlas({element, section, labels: {...labels, [key]: ' '}}), null, key);
    }
});
