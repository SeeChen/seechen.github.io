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
 * @fileoverview Shared type helpers for SeeChen Website.
 */

/**
 * Checks whether a value is a non-empty string.
 * @param {*} value
 * @return {boolean}
 */
export function isNonEmptyString(value) {
    return typeof value === 'string' && value.trim() !== '';
}

/**
 * Checks whether a value is a plain object.
 * @param {*} value
 * @return {boolean}
 */
export function isPlainObject(value) {
    return Boolean(
        value &&
        typeof value === 'object' &&
        Object.getPrototypeOf(value) === Object.prototype,
    );
}

/**
 * Checks whether an object owns a key.
 * @param {?Object} target
 * @param {string} key
 * @return {boolean}
 */
export function hasOwn(target, key) {
    return Boolean(
        target &&
        Object.prototype.hasOwnProperty.call(target, key),
    );
}

/**
 * Deeply freezes a SeeChen configuration or manifest value.
 * @param {*} target
 * @return {*}
 */
export function freezeSeeChenObject(target) {
    if (!target || typeof target !== 'object' || Object.isFrozen(target)) {
        return target;
    }

    Object.values(target).forEach((value) => {
        freezeSeeChenObject(value);
    });

    return Object.freeze(target);
}

/**
 * Clones a JSON-compatible SeeChen object.
 * @param {*} target
 * @return {*}
 */
export function cloneSeeChenObject(target) {
    if (typeof structuredClone === 'function') {
        return structuredClone(target);
    }

    return JSON.parse(JSON.stringify(target));
}
