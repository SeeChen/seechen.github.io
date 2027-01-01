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
 * @fileoverview Optional project demonstrations and locale-independent journey times.
 */

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {normalizeProjectCatalog} from '../../src/js/repositories/projects-repository.js';
import {logger} from '../../src/js/util/logger.js';

function project(fields = {}) {
    const card = {title: 'Example', summary: 'Summary', category: 'Test',
        story: [{heading: 'Example', body: 'Body'}], preview: {src: '/example.svg', alt: '99 minutes'}};
    return {id: 'example', slug: 'example', copy: {
        en_US: {...card, demo: {reset: 'Reset'}},
        zh_CN: {...card, demo: {reset: '重置'}},
    }, ...fields};
}

function read(item) {
    return normalizeProjectCatalog({items: [item]}).projects[0];
}

test('journey times come from the project independently of preview text and locale', () => {
    const journey = {changeMinutes: 27.5, directMinutes: 20};
    const item = project({journey});
    const result = read(item);
    assert.deepEqual(result.journey, journey);
    assert.deepEqual(result.copy.en_US.demo, item.copy.en_US.demo);
    assert.deepEqual(result.copy.zh_CN.demo, item.copy.zh_CN.demo);
    assert.equal(read(project()).journey, undefined);
});

test('invalid or incomplete durations disable only the journey', t => {
    const warn = t.mock.method(logger, 'warn', () => {});
    for (const field of ['changeMinutes', 'directMinutes']) {
        for (const value of [undefined, null, 0, -1, NaN, Infinity, '18', true]) {
            const journey = {changeMinutes: 10, directMinutes: 15, [field]: value};
            const result = read(project({journey}));
            assert.equal(result.journey, undefined);
            assert.equal(result.copy.en_US.story.length, 1);
            assert.ok(warn.mock.calls.at(-1).arguments.includes(result.id));
        }
    }
});

test('bad demo labels do not discard a story or affect other translations', t => {
    t.mock.method(logger, 'warn', () => {});
    for (const demo of [null, [], {}, 'Reset', {reset: '  '}, {reset: 42}]) {
        const item = project();
        item.copy.en_US.demo = demo;
        const {copy} = read(item);
        assert.equal(copy.en_US.demo, undefined);
        assert.deepEqual(copy.en_US.story, item.copy.en_US.story);
        assert.deepEqual(copy.zh_CN.demo, item.copy.zh_CN.demo);
        assert.equal(item.copy.en_US.demo, demo);
    }
});
