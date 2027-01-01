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
 * @fileoverview Semantic sequence and fallback for the scroll-only handoff.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {renderDispatch} from '../../src/js/components/projects/architecture-dispatch.js';

const element = (tag, className, children, props) => ({tag, className, children, props});
const keys = [
    'title', 'first', 'second', 'interrupted', 'sent', 'lease', 'takeover', 'checked',
    'record', 'operation', 'recipient', 'version', 'once', 'retry', 'pause', 'pending',
];

function nodes(node) {
    return typeof node === 'string' ? [] : [node, ...node.children.flatMap(nodes)];
}

function fixture(locale) {
    return Object.fromEntries(keys.map(key => [key, locale + '/' + key]));
}

test('a linear reading gives both devices, one send record and the blocked alternative without input', () => {
    for (const locale of ['zh_CN', 'en_US']) {
        const labels = fixture(locale);
        const root = renderDispatch({element, labels, section: {scene: 'queue'}});
        assert.equal(root.className, 'hermit-dispatch');
        const all = nodes(root);
        const find = tag => all.filter(node => node.tag === tag);
        assert.equal(find('h2').length, 1);
        assert.deepEqual(find('h2')[0].children, [labels.title]);
        assert.equal(find('figure').length, 1);
        const parts = name => all.filter(node => node.className === 'dispatch-' + name);
        for (const [kind, key] of [['laptop', 'first'], ['desktop', 'second']]) {
            assert.equal(parts(kind).length, 1);
            const device = parts(kind)[0];
            assert.equal(device.props['aria-hidden'], 'true');
            assert.deepEqual(nodes(device).find(part => part.className === 'dispatch-identity').children, [labels[key]]);
        }
        assert.equal(parts('letter').length, 1);
        assert.equal(parts('receipt').length, 1);
        assert.deepEqual(nodes(parts('receipt')[0]).filter(node => node.children.length === 1)
            .map(node => node.children[0]), [labels.record, labels.operation, labels.recipient,
            labels.version, labels.once, labels.retry]);
        assert.deepEqual(find('dt').map(node => node.children[0]), [labels.first, labels.second]);
        assert.equal(parts('seal')[0].props['aria-hidden'], 'true');
        assert.equal(parts('signal')[0].props['aria-hidden'], 'true');
        assert.equal(find('figcaption').length, 1);
        assert.equal(find('dl').length, 2);
        assert.equal(find('li').length, 0);
        assert.equal(find('p').length, 2);
        const visible = all.filter(node => !node.props?.['aria-hidden'])
            .flatMap(node => node.children.filter(child => typeof child === 'string'));
        assert.deepEqual(visible.slice().sort(), Object.values(labels).sort());
        assert.ok(visible.indexOf(labels.checked) < visible.indexOf(labels.once));
        assert.ok(visible.indexOf(labels.once) < visible.indexOf(labels.pending));
        for (const {tag, props} of all) {
            assert.ok(!['button', 'a', 'input', 'select', 'details', 'nav', 'section'].includes(tag));
            assert.ok(!props?.hidden && !props?.inert && !props?.tabindex && !props?.href);
        }
    }
});

test('the project can use plain prose when dispatch vocabulary is absent or incomplete', () => {
    assert.equal(renderDispatch({element}), null);
    for (const key of keys) {
        const labels = fixture('en_US');
        labels[key] = '  ';
        assert.equal(renderDispatch({element, labels}), null, key);
    }
});
