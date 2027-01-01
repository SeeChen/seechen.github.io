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
 * @fileoverview The Hermit comparison is a complete diagram without local interaction.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {renderPractice} from '../../src/js/components/projects/architecture-practice.js';

const element = (tag, name, children, props = {}) => ({tag, children, props: {class: name, ...props}});
const section = {scene: 'muscle', heading: 'Fixture'};
const fields = ['example', 'before', 'after', 'steps', 'review', 'condition', 'passed', 'save', 'failed', 'hold'];
const labels = {runs: 3, ...Object.fromEntries(fields.map(key => [key, 'sample-' + key]))};

function flatten(node) {
    return typeof node === 'string' ? [node] : [node, ...node.children.flatMap(flatten)];
}

test('the full comparison and both outcomes are readable before entry, without controls', () => {
    const tree = renderPractice({element, section, labels});
    const all = flatten(tree);
    assert.equal(tree.props.class, 'hermit-practice');
    assert.equal(all.find(node => node.tag === 'h2').children[0], section.heading);
    for (const key of fields) assert.equal(all.filter(item => item === labels[key]).length, 1);
    for (const node of all.filter(item => item.props)) {
        assert.ok(!['button', 'a', 'nav', 'input', 'select', 'details', 'section'].includes(node.tag));
        assert.ok(!Object.keys(node.props).some(key => /^(hidden|inert|tabindex|on)/i.test(key)));
    }
    assert.equal(all.filter(node => node.tag === 'svg').length, 1);
    assert.equal(all.find(node => node.tag === 'svg').props['aria-hidden'], 'true');
    assert.ok(all.indexOf(labels.review) < all.indexOf(labels.save));
    assert.ok(all.indexOf(labels.failed) < all.indexOf(labels.hold));
});

test('each execution takes a distinct route to the same Skill, while the failed trace breaks away', () => {
    for (const runs of [2, 3, 4, 6]) {
        const example = {...labels, runs, passed: '{n} verified'};
        const all = flatten(renderPractice({element, section, labels: example}));
        assert.ok(all.includes(runs + ' verified'));
        const tracks = all.filter(node => node.props?.class === 'practice-run');
        assert.equal(tracks.length, runs);
        const paths = tracks.map(track => track.children.find(n => n.props.class === 'practice-core').props.d);
        assert.equal(new Set(paths).size, runs);
        const incoming = all.find(n => n.props?.class === 'practice-arrival').children[0].props.d;
        const outgoing = all.find(n => n.props?.class === 'practice-release').children[0].props.d;
        for (const path of paths) {
            assert.ok(incoming.endsWith(path.match(/^M([\d ]+)\s/)[1].trim()));
            assert.ok(path.endsWith(outgoing.match(/^M([\d ]+)C/)[1]));
            assert.doesNotMatch(path, /NaN|Infinity/);
        }
        const split = all.find(n => n.props?.class === 'practice-fray').props.d;
        assert.ok(paths.at(-1).includes(split.match(/^M([\d ]+)C/)[1]));
        assert.ok(!split.endsWith(outgoing.match(/^M([\d ]+)C/)[1]));
    }
});

test('re-entering the scene produces identical paths and no autonomous animation', () => {
    const render = () => flatten(renderPractice({element, labels, section}));
    const nodes = render();
    assert.deepEqual(nodes, render());
    assert.ok(!nodes.some(n => ['animate', 'animateMotion', 'animateTransform'].includes(n.tag)));
});

test('incomplete localized content uses the parent fallback', () => {
    assert.equal(renderPractice({element, section}), null);
    assert.equal(renderPractice({element, labels}), null);
    assert.equal(renderPractice({element, section, labels: {...labels, runs: Infinity}}), null);
    for (const key of fields) {
        assert.equal(renderPractice({element, section, labels: {...labels, [key]: ' '}}), null);
    }
});
