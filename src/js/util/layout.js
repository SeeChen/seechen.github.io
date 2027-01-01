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
