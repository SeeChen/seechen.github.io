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
 * @fileoverview Content, reading order and control-free delivery of the three Hermit examples.
 */

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderTimeline} from '../../src/js/components/projects/architecture-timeline.js';

const element = (tag, className, children, props = {}) => ({tag, className, children, props});
const inputs = scene => ({
    element,
    section: {scene, heading: 'Localized heading', body: 'Fallback narrative'},
    labels: new Proxy({}, {get: (_, key) => 'localized-' + key}),
    href: () => assert.fail('No internal navigation in a spoken example'),
});

function nodes(tree) {
    return typeof tree === 'string' ? [] : [tree, ...tree.children.flatMap(nodes)];
}

const byTag = (tree, tag) => nodes(tree).filter(node => node.tag === tag);
const words = tree => typeof tree === 'string' ? [tree] : tree.children.flatMap(words);

for (const scene of ['mouth', 'review', 'records']) {
    test(scene + ' is complete on first render without controls, hidden material or a duplicated story', () => {
        const args = inputs(scene);
        const tree = renderTimeline(args);
        assert.equal(tree.tag, 'div');
        assert.equal(byTag(tree, 'figure').length, 1);
        assert.match(tree.className, /\bhermit-timeline\b/);
        assert.equal(byTag(tree, 'h2').length, 1);
        assert.deepEqual(words(byTag(tree, 'h2')[0]), [args.section.heading]);
        assert.ok(words(tree).every(word => word === args.section.heading || word.startsWith('localized-')));
        const art = byTag(tree, 'svg');
        assert.ok(art.length >= 2);
        for (const illustration of art) {
            assert.equal(illustration.props['aria-hidden'], 'true');
            assert.equal(illustration.props.focusable, 'false');
            assert.deepEqual(words(illustration), []);
        }
        for (const node of nodes(tree)) {
            if (node.tag !== 'svg') assert.equal(node.props['aria-hidden'], undefined);
            assert.ok(!['button', 'a', 'input', 'select', 'details', 'summary', 'section'].includes(node.tag));
            for (const name of ['href', 'role', 'tabindex', 'hidden', 'onclick', 'id', 'onload']) {
                assert.equal(node.props[name], undefined);
            }
        }
        const labels = Object.fromEntries(words(tree).filter(word => word.startsWith('localized-'))
            .map(word => [word.slice('localized-'.length), word]));
        assert.deepEqual(renderTimeline({...args, labels}), tree);
        for (const key of Object.keys(labels)) {
            assert.equal(renderTimeline({...args, labels: {...labels, [key]: '  '}}), null, key);
        }
    });
}

test('both voices converge on one pending email', () => {
    const tree = renderTimeline(inputs('mouth'));
    assert.deepEqual(byTag(tree, 'blockquote').map(words), [['localized-shortDraft'], ['localized-longDraft']]);
    assert.deepEqual(byTag(tree, 'strong').map(words), [['localized-pending']]);
    assert.deepEqual(byTag(tree, 'figcaption').map(words), [['localized-voiceRule']]);
});

test('the proof compares the original claim to two sources before correcting it', () => {
    const tree = renderTimeline(inputs('review'));
    assert.deepEqual(words(byTag(tree, 'del')[0]), ['localized-mistake']);
    assert.deepEqual(words(byTag(tree, 'ins')[0]), ['localized-correction']);
    assert.deepEqual(byTag(tree, 'dd').map(words), [['localized-file'], ['localized-logEvidence']]);
    assert.ok(words(tree).indexOf('localized-logEvidence') < words(tree).indexOf('localized-correction'));
});

test('interruption separates current state and the stale instruction', () => {
    const tree = renderTimeline(inputs('records'));
    assert.deepEqual(byTag(tree, 'code').map(words), [['localized-stateFile'], ['localized-planFile']]);
    assert.deepEqual(words(byTag(tree, 'del')[0]), ['localized-planText']);
    const content = words(tree);
    assert.ok(content.indexOf('localized-stateText') < content.indexOf('localized-interrupted'));
    assert.ok(content.indexOf('localized-interrupted') < content.indexOf('localized-planText'));
    assert.ok(content.indexOf('localized-resolution') > content.indexOf('localized-planText'));
});

test('the outer story handles missing data and unrelated scenes', () => {
    for (const scene of ['sleep', 'queue', 'other']) assert.equal(renderTimeline(inputs(scene)), null);
    assert.equal(renderTimeline({...inputs('review'), labels: null}), null);
    assert.equal(renderTimeline({...inputs('records'), section: null}), null);
    assert.equal(renderTimeline({...inputs('records'), section: {scene: 'records', heading: 1}}), null);
});
