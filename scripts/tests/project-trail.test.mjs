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
 * @fileoverview Familiar Trail presents the entire causal sequence without a local player.
 */

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {renderTrail} from '../../src/js/components/projects/architecture-trail.js';

const keys = [
    'name', 'heading', 'lead', 'scale', 'previous', 'hitDay', 'hit', 'extension', 'coldDay', 'cold',
    'idle', 'hardDay', 'hard', 'lock',
];

function scene(labels) {
    return renderTrail({
        element: (tag, className, children, props = {}) => ({tag, className, children, props}),
        labels, section: {scene: 'trail'},
    });
}

function flatten(node) {
    return typeof node === 'string' ? [node] : [node, ...node.children.flatMap(flatten)];
}

// Studio can export a catalog with no projects. Exercise both locales even then.
const fixtures = {
    en_US: {
        name: 'Familiar Trail', heading: 'The source may change.', lead: 'Read §4.3 again.',
        scale: 'Example timeline', previous: 'Day 4',
        hitDay: 'Day 2', hit: 'Another hit', extension: 'Soft expiry moves to day 6.',
        coldDay: 'Day 6', cold: 'The trail goes cold', idle: 'Dreaming may retire the route.',
        hardDay: 'Day 10', hard: 'Hard expiry', lock: 'Fetch fresh material and verify the route.',
    },
    zh_CN: {
        name: '熟路记忆', heading: '原文可能变了。', lead: '再读一遍 §4.3。',
        scale: '时间示意', previous: '第 4 天',
        hitDay: '第 2 天', hit: '再次命中', extension: '软期限推到第 6 天。',
        coldDay: '第 6 天', cold: '闲置转冷', idle: '睡眠巩固时可淘汰。',
        hardDay: '第 10 天', hard: '硬期限', lock: '重新取材并核实路线。',
    },
};

for (const locale of ['en_US', 'zh_CN']) {
    test('one complete route and both deadlines are readable on arrival in ' + locale, () => {
        const labels = fixtures[locale];
        assert.ok(keys.every(key => labels[key]?.trim()));
        const root = scene(labels);
        assert.equal(root.className, 'hermit-trail');
        const nodes = flatten(root);
        assert.equal(nodes.filter(node => node.tag === 'figure').length, 1);
        assert.equal(nodes.filter(node => node.tag === 'svg').length, 1);
        assert.equal(nodes.filter(node => node.tag === 'li').length, 3);
        const text = nodes.filter(node => typeof node === 'string');
        for (const key of keys) assert.equal(text.filter(value => value === labels[key]).length, 1, key);
        assert.ok(text.indexOf(labels.extension) < text.indexOf(labels.idle));
        assert.ok(text.indexOf(labels.idle) < text.indexOf(labels.lock));
        for (const {tag, props} of nodes.filter(node => typeof node !== 'string')) {
            assert.ok(!['a', 'button', 'select', 'input', 'details'].includes(tag));
            assert.equal(props.tabindex, undefined);
            assert.notEqual(props.role, 'button');
            assert.ok(!props.hidden);
            if (tag === 'svg') assert.equal(props['aria-hidden'], 'true');
        }
    });
}

test('missing timeline copy falls back to the parent story', () => {
    assert.equal(scene(undefined), null);
    for (const labels of Object.values(fixtures)) {
        for (const key of keys) assert.equal(scene({...labels, [key]: ' '}), null, key);
    }
});

test('the signal and the moving soft limit stay on the route up to the fixed stop', () => {
    const nodes = flatten(scene(fixtures.en_US));
    const props = name => nodes.find(node => node.className === 'trail-' + name).props;
    const path = props('bed').d;
    assert.equal(props('ember').d, path);
    assert.equal(props('signal').style, 'offset-path:path("' + path + '")');
    const shift = props('shift').style.match(/path\("M(.+)"\)/)[1];
    assert.ok(path.includes(shift));
    const stop = props('stop').transform.match(/translate\((.+)\)/)[1];
    assert.ok(path.endsWith(stop));
    assert.ok(props('cool').d.endsWith(stop));
    assert.ok(nodes.every(node => !['animate', 'animateMotion', 'animateTransform'].includes(node.tag)));
});
