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
 * @fileoverview A reversible Dreaming shot keeps the timeout example readable without its artwork.
 */

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {renderDreaming} from '../../src/js/components/projects/architecture-dreaming.js';

// Studio can publish a catalog with every project hidden. Exercise the
// renderer independently of which projects survive publication.
const keys = [
    'reply', 'next', 'wake', 'primary', 'backup', 'verified', 'break', 'pending',
    'once', 'resume', 'fact', 'write', 'rule', 'approval',
];
const element = (tag, name, children, props = {}) => ({tag, name, children, props});
const text = node => typeof node === 'string' ? node : node.children.map(text).join('');
const elements = node => typeof node === 'string' ? [] : [node, ...node.children.flatMap(elements)];

test('the night and crystal are stable projections, with no second animation clock or duplicated narration', () => {
    const section = {scene: 'sleep', heading: 'heading'};
    const labels = Object.fromEntries(keys.map(key => [key, key]));
    const tree = renderDreaming({element, section, labels});
    const artwork = elements(tree).filter(node => node.tag === 'svg');
    assert.equal(artwork.length, 2);
    const ids = new Set();
    const paints = new Set();
    for (const plane of artwork) {
        assert.equal(plane.props['aria-hidden'], 'true');
        assert.equal(text(plane), '');
        for (const {tag, props} of elements(plane)) {
            assert.ok(!['animate', 'animateTransform', 'image', 'foreignObject'].includes(tag));
            if (props.id) {
                assert.ok(!ids.has(props.id));
                ids.add(props.id);
            }
            const paint = /^url\(#(.+)\)$/.exec(props.fill);
            if (paint) paints.add(paint[1]);
        }
    }
    for (const name of paints) assert.ok(ids.has(name), name);
    assert.deepEqual(renderDreaming({element, section, labels}), tree);
});

for (const locale of ['zh_CN', 'en_US']) {
    const section = {scene: 'sleep', heading: locale + '-heading'};
    const labels = Object.fromEntries(keys.map(key => [key, locale + '-' + key]));

    test(locale + ' shows the foreground, saved result, interruption and recovery in reading order', () => {
        const tree = renderDreaming({element, section, labels});
        assert.equal(tree?.name, 'hermit-dreaming');
        const nodes = elements(tree);
        assert.deepEqual(nodes.filter(node => node.tag === 'h2').map(text), [section.heading]);
        for (const key of keys) assert.ok(text(tree).includes(labels[key]), key);
        const operations = nodes.find(node => node.tag === 'ol').children.map(text);
        assert.equal(operations.length, 3);
        assert.ok(operations[0].includes(labels.primary) && operations[0].includes(labels.backup));
        assert.ok(operations[0].includes(labels.verified));
        assert.ok(operations[1].includes(labels.pending));
        assert.ok(operations[2].includes(labels.once) && operations[2].includes(labels.resume));
        assert.ok(text(tree).indexOf(labels.reply) < text(tree).indexOf(labels.wake));
    });

    test(locale + ' shows both outcomes in the same diagram without extra controls', () => {
        const tree = renderDreaming({element, section, labels});
        const nodes = elements(tree);
        assert.equal(nodes.filter(node => node.tag === 'figure').length, 1);
        const outcomes = nodes.find(node => node.tag === 'dl').children;
        assert.deepEqual(outcomes.map(row => row.children.map(text)), [
            [labels.fact, labels.write], [labels.rule, labels.approval],
        ]);
        for (const node of nodes) {
            assert.ok(!['button', 'input', 'a', 'details', 'dialog', 'select', 'nav'].includes(node.tag));
            assert.ok(!('tabindex' in node.props || 'hidden' in node.props || 'href' in node.props));
            assert.notEqual(node.props.role, 'button');
        }
    });

    test(locale + ' requests the parent chapter fallback when a required phrase is missing', () => {
        for (const key of ['pending', 'resume', 'approval']) {
            assert.equal(renderDreaming({element, section, labels: {...labels, [key]: ' '}}), null);
        }
        assert.equal(renderDreaming({element, section, labels: null}), null);
        assert.equal(renderDreaming({element, labels, section: {...section, scene: 'other'}}), null);
    });
}
