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

/** @fileoverview Language picker and map notice exit interruption tests. */

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cancelDisclosureExit, exitDisclosure} from '../../src/js/components/disclosure-motion.js';

function disclosure() {
    const attributes = new Set();
    return {
        isConnected: true,
        setAttribute: name => attributes.add(name),
        removeAttribute: name => attributes.delete(name),
        getAnimations() {
            if (!attributes.has('data-closing') || !this.fade) return [];
            return [{transitionProperty: 'opacity', finished: this.fade}];
        },
        get closing() { return attributes.has('data-closing'); },
    };
}

test('without a fade the native close completes synchronously', t => {
    const surface = disclosure();
    const close = t.mock.fn();
    exitDisclosure(surface, close);
    assert.equal(close.mock.callCount(), 1);
    assert.equal(surface.closing, false);
});

test('reopening and closing again ignores the cancelled fade and duplicate dismissals', async t => {
    const surface = disclosure();
    const close = t.mock.fn();
    let interrupt;
    surface.fade = new Promise((resolve, reject) => { interrupt = reject; });
    exitDisclosure(surface, close);
    cancelDisclosureExit(surface);
    assert.equal(surface.closing, false);

    let finish;
    surface.fade = new Promise(resolve => { finish = resolve; });
    exitDisclosure(surface, close);
    exitDisclosure(surface, close);
    interrupt(new Error('Reversed'));
    await Promise.resolve();
    assert.equal(close.mock.callCount(), 0);
    assert.equal(surface.closing, true);
    finish();
    await surface.fade;
    assert.equal(close.mock.callCount(), 1);
    assert.equal(surface.closing, false);
});

test('changing motion preference finishes an exit, while a detached surface stays untouched', async t => {
    for (const connected of [true, false]) {
        const surface = disclosure();
        const close = t.mock.fn();
        surface.fade = Promise.reject(new Error('Transition cancelled'));
        exitDisclosure(surface, close);
        surface.isConnected = connected;
        await Promise.resolve();
        assert.equal(close.mock.callCount(), Number(connected));
        assert.equal(surface.closing, false);
    }
});
