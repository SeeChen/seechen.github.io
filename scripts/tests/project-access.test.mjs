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
 * @fileoverview The two access chapters tell their complete story without input.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {renderAccess} from '../../src/js/components/projects/architecture-access.js';

const terms = [
    'request', 'private', 'sandbox', 'partial', 'root', 'kept', 'omit', 'dropped', 'limit',
    'question', 'find', 'discovery', 'admit', 'trial', 'call', 'fact', 'failure',
];
const element = (tag, name, children, props) => ({tag, props: {class: name, ...props}, children});
const labelsFor = locale => Object.fromEntries(terms.map(key => [key, locale + '-' + key]));
const flatten = node => typeof node === 'string' ? [node] : [node, ...node.children.flatMap(flatten)];

function render(scene, labels) {
    return renderAccess({
        element, labels,
        href() { assert.fail('These chapters have no internal navigation.'); },
        section: {scene, heading: '§ ' + scene, body: 'Fallback'},
    });
}

for (const locale of ['zh_CN', 'en_US']) {
    const labels = labelsFor(locale);
    for (const scene of ['gate', 'tools']) {
        test(scene + ' presents every outcome without controls in ' + locale, () => {
            const root = render(scene, labels);
            assert.equal(root.props.class, 'hermit-access');
            assert.equal(root.props['data-access'], scene);
            const nodes = flatten(root);
            assert.equal(nodes.filter(n => n.tag === 'h2').length, 1);
            assert.equal(nodes.filter(n => n.tag === 'figure').length, 1);
            assert.equal(nodes.filter(n => n.tag === 'figcaption').length, 1);
            assert.ok(!nodes.includes('Fallback'));
            for (const node of nodes.filter(n => n.tag)) {
                assert.ok(!['a', 'button', 'input', 'details', 'select', 'dialog'].includes(node.tag));
                assert.ok(!node.props.hidden && !node.props.tabindex && !node.props.role);
                if (node.tag === 'svg') assert.equal(node.props['aria-hidden'], 'true');
            }
            const start = terms.indexOf('question');
            const keys = scene === 'gate' ? terms.slice(0, start) : terms.slice(start);
            for (const key of keys) assert.ok(nodes.includes(labels[key]), key);
        });
    }
}

test('the omitted request never appears inside the root task', () => {
    const labels = labelsFor('zh_CN');
    const nodes = flatten(render('gate', labels));
    const kept = flatten(nodes.find(n => n.props?.class === 'access-kept'));
    assert.ok(kept.includes(labels.kept) && kept.includes(labels.root));
    assert.ok(!kept.includes(labels.dropped) && !kept.includes(labels.private));
    assert.ok(nodes.indexOf(labels.request) < nodes.indexOf(labels.partial));
});

test('discovery, approval and readback precede the build number and timeout outcome', () => {
    const labels = labelsFor('en_US');
    const nodes = flatten(render('tools', labels));
    const steps = nodes.filter(n => n.tag === 'li');
    assert.deepEqual(steps.map(step => flatten(step).find(n => n.tag === 'strong').children[0]),
        [labels.find, labels.admit, labels.call]);
    assert.ok(nodes.indexOf(labels.call) < nodes.indexOf(labels.fact));
    assert.ok(nodes.indexOf(labels.fact) < nodes.indexOf(labels.failure));
});

test('incomplete translations fall back per scene', () => {
    const labels = labelsFor('zh_CN');
    assert.equal(render('gate', null), null);
    assert.equal(render('tools', {...labels, failure: ' '}), null);
    assert.equal(render('gate', {...labels, omit: ''}), null);
    assert.ok(render('gate', {...labels, failure: ''}));
    assert.equal(render('unknown', labels), null);
});

test('the prism splits one incident ray at a shared point and the tool returns by a separate path', () => {
    const paths = scene => Object.fromEntries(flatten(render(scene, labelsFor('en_US')))
        .filter(node => node.props?.class?.startsWith('access-beam '))
        .map(node => {
            const filaments = flatten(node).filter(n => n.props?.class === 'access-filament');
            assert.ok(filaments.length);
            assert.ok(filaments.every(n => n.props.pathLength === 1 && n.props.d === filaments[0].props.d));
            return [node.props.class.split(' ')[1], filaments[0].props.d];
        }));
    const gate = paths('gate');
    const [, x, y] = gate['access-input'].match(/^M(\d+) -?\d+V(\d+)$/);
    for (const branch of ['access-clear', 'access-denied']) {
        assert.ok(gate[branch].startsWith(`M${x} ${y}`));
    }
    const tools = paths('tools');
    assert.deepEqual(Object.keys(tools).sort(), ['access-lost', 'access-receive', 'access-send']);
    assert.equal(new Set(Object.values(tools)).size, 3);
});

test('both scenes can coexist with independent SVG paint definitions', () => {
    const used = new Set();
    for (const scene of ['gate', 'tools']) {
        const nodes = flatten(render(scene, labelsFor('zh_CN')));
        const ids = nodes.map(n => n.props?.id).filter(Boolean);
        assert.ok(ids.length);
        for (const id of ids) {
            assert.ok(!used.has(id), id);
            used.add(id);
        }
        for (const node of nodes) {
            for (const value of Object.values(node.props ?? {})) {
                const match = /^url\(#(.+)\)$/.exec(value);
                if (match) assert.ok(ids.includes(match[1]), value);
            }
        }
    }
});
