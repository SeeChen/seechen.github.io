/**
 * seechen.github.io
 * https://github.com/SeeChen/seechen.github.io
 *
 * Copyright (C) 2024-2026 LEE SEE CHEN.
 *
 * This file is licensed under the GNU General Public License v3.0 (GPLv3).
 * You can redistribute it and/or modify it under the terms of the GPLv3.
 * For more details, see <https://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: GPL-3.0-only
 */

/**
 * @fileoverview JSON layout tree utilities for SeeChen Website.
 */

/**
 * Finds a named slot in a JSON layout tree.
 * @param {*} node
 * @param {string} slotName
 * @return {?Object}
 */
export function findSeeChenLayoutSlot(node, slotName) {
    if (!node || typeof node === 'string') {
        return null;
    }

    if (node.props?.['data-seechen-slot'] === slotName) {
        return node;
    }

    for (const child of node.children || []) {
        const match = findSeeChenLayoutSlot(child, slotName);

        if (match) {
            return match;
        }
    }

    return null;
}

/**
 * Replaces the children of a required JSON layout slot.
 * @param {!Object} layout
 * @param {string} slotName
 * @param {!Array<*>} children
 */
export function setSeeChenLayoutSlotChildren(layout, slotName, children) {
    const slot = findSeeChenLayoutSlot(layout, slotName);

    if (!slot) {
        throw new Error(`Layout slot not found: ${slotName}`);
    }

    slot.children = children;
}
