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
 * @fileoverview Device ownership, round trips and a project-independent fallback fixture.
 */

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderDevices} from '../../src/js/components/projects/architecture-devices.js';

const element = (tag, name, children, props = {}) => ({tag, name, children, props});
const roles = {
    server: ['shared', 'only', 'waiting', 'merge'],
    laptop: ['local', 'offline', 'claim', 'result'],
    desktop: ['pull', 'sync'],
};
const keys = ['title', ...Object.keys(roles), ...Object.values(roles).flat(), 'syncNote', 'workNote', 'returnNote'];
const fixture = locale => Object.fromEntries(keys.map(key => [key, locale + '-' + key]));
const render = labels => renderDevices({scene: 'devices', labels, element});

function flatten(node) {
    return typeof node === 'string' ? [node] : [node, ...node.children.flatMap(flatten)];
}

test('each device owns its own states and the only writer holds the shared crystal', () => {
    for (const lang of ['en_US', 'zh_CN']) {
        const labels = fixture(lang);
        const tree = render(labels);
        const nodes = flatten(tree);
        assert.equal(tree.name, 'hermit-devices');
        assert.deepEqual(nodes.filter(n => typeof n === 'string').sort(), Object.values(labels).sort());
        assert.equal(nodes.filter(n => n.props?.['data-hermit-beacon']).length, 1);
        assert.ok(nodes.every(n => !['a', 'button', 'select', 'input', 'canvas'].includes(n.tag)));
        const machines = nodes.find(n => n.tag === 'dl').children;
        assert.equal(machines.length, 3);
        for (const [key, states] of Object.entries(roles)) {
            const machine = machines.find(item => item.name.includes('devices-unit-' + key));
            assert.deepEqual(machine.children.map(n => n.tag), ['dt', 'dd']);
            assert.deepEqual(flatten(machine).filter(n => typeof n === 'string'),
                [labels[key], ...states.map(state => labels[state])]);
            assert.equal(flatten(machine).some(n => n.props?.['data-hermit-beacon']), key === 'server');
        }
    }
});

test('both projections show requests from both readers but one claim and one return', () => {
    const tree = render(fixture('test'));
    const paths = flatten(tree).filter(n => n.name?.includes('devices-cables'));
    assert.equal(paths.length, 2);
    for (const svg of paths) {
        const transfers = svg.children.filter(g => g.props['data-reader']);
        assert.deepEqual(transfers.map(g => [g.name.split(' ').at(-1), g.props['data-reader']]), [
            ['devices-seek', 'laptop'], ['devices-seek', 'desktop'],
            ['devices-receive', 'laptop'], ['devices-receive', 'desktop'],
            ['devices-assign', 'laptop'], ['devices-report', 'laptop'],
            ['devices-refresh', 'desktop'], ['devices-distribute', 'desktop'],
        ]);
        const route = {};
        for (const group of transfers) {
            const id = group.props['data-reader'];
            for (const path of group.children) {
                route[id] ??= path.props.d;
                assert.equal(path.props.pathLength, 1);
                assert.equal(path.props.d, route[id]);
            }
        }
        assert.notEqual(route.laptop, route.desktop);
    }
    assert.deepEqual(render(fixture('test')), tree);
});

test('missing device copy leaves the ordinary chapter available in smaller exports', () => {
    const labels = fixture('test');
    assert.equal(render(), null);
    for (const key of keys) {
        assert.equal(render({...labels, [key]: '  '}), null);
        assert.equal(render({...labels, [key]: false}), null);
    }
});
