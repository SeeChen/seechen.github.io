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
 * @fileoverview Hermit A.8 source verification and passive reading order.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {renderSources} from '../../src/js/components/projects/architecture-sources.js';

const keys = [
    'clue', 'search', 'dormant', 'headline', 'return',
    'hint', 'hintTitle', 'hintResult', 'failed', 'failedTitle', 'failedResult',
    'checked', 'checkedTitle', 'checkedResult',
];
const fixture = locale => Object.fromEntries(keys.map(key => [key, locale + '-' + key]));
const element = (tag, name, children, props = {}) => ({tag, name, children, props});
const render = (labels, scene = 'dormant') => renderSources({element, labels, section: {scene}});

function flatten(item) {
    return typeof item === 'string' ? [item] : [item, ...item.children.flatMap(flatten)];
}

for (const locale of ['zh_CN', 'en_US']) {
    test('source evidence reads in order without controls in ' + locale, () => {
        const labels = fixture(locale);
        const tree = render(labels);
        const all = flatten(tree);
        const nodes = all.filter(item => typeof item !== 'string');
        assert.equal(tree.name, 'hermit-sources');
        assert.deepEqual(nodes.filter(n => n.tag === 'h2').map(n => n.children[0]), [labels.clue]);
        assert.ok(!nodes.some(n => ['button', 'a', 'input', 'select', 'section', 'dialog', 'nav'].includes(n.tag)));
        assert.ok(nodes.every(n => !('tabindex' in n.props || 'hidden' in n.props || 'href' in n.props)));
        assert.deepEqual(all.filter(item => typeof item === 'string').sort(), Object.values(labels).sort());
        const cases = nodes.filter(n => n.tag === 'li');
        assert.equal(cases.length, 3);
        for (const [i, key] of ['hint', 'failed', 'checked'].entries()) {
            assert.ok(cases[i].name.includes('sources-' + key));
            assert.deepEqual(flatten(cases[i]).filter(n => typeof n === 'string'),
                [labels[key], labels[key + 'Title'], labels[key + 'Result']]);
        }
        const text = all.filter(item => typeof item === 'string');
        assert.deepEqual(text.slice(0, 3), [labels.clue, labels.search, labels.dormant]);
        assert.deepEqual(text.slice(-3), [labels.checkedResult, labels.return, labels.headline]);
        assert.equal(nodes.filter(n => n.tag === 'figure').length, 1);
        assert.equal(nodes.filter(n => n.tag === 'figcaption').length, 1);
    });
}

test('only the verified source exposes its pages, matching evidence and a seal', () => {
    const nodes = flatten(render(fixture('en_US'))).filter(item => typeof item !== 'string');
    const books = nodes.filter(n => n.tag === 'li').map(book => flatten(book).map(n => n.name));
    assert.ok(books.every(book => book.includes('sources-cover')));
    for (const part of ['left', 'right', 'ribbon', 'scan', 'seal', 'tick']) {
        assert.deepEqual(books.map(book => book.includes('sources-' + part)), [false, false, true]);
    }
    const stamps = nodes.filter(n => n.name === 'sources-stamp');
    assert.equal(stamps.length, 2);
    assert.equal(stamps[0].props.d, stamps[1].props.d);
    assert.ok(nodes.filter(n => n.tag === 'svg').every(n => n.props['aria-hidden'] === 'true'));
});

test('the signal in both compositions leaves through the original it reached', () => {
    const nodes = flatten(render(fixture('en_US'))).filter(n => n.tag === 'svg');
    const lights = nodes.filter(n => n.name.startsWith('sources-light '));
    assert.equal(lights.length, 2);
    for (const light of lights) {
        const curve = name => light.children.find(n => n.name === 'sources-' + name).props;
        const entering = curve('thread');
        const leaving = curve('release');
        assert.equal(entering.d, curve('flash').d);
        assert.equal(leaving.d, curve('echo').d);
        assert.equal(entering.pathLength, 1);
        assert.equal(leaving.pathLength, 1);
        const points = path => path.d.match(/-?[\d.]+/g).map(Number);
        assert.deepEqual(points(entering).slice(-2), points(leaving).slice(0, 2));
    }
});

test('incomplete localized material defers to the chapter fallback', () => {
    assert.equal(render(null), null);
    assert.equal(render(fixture('zh_CN'), 'backup'), null);
    for (const key of keys) assert.equal(render({...fixture('en_US'), [key]: ' '}), null);
});
