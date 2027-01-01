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
 * @fileoverview Component registry for SeeChen Website.
 */

import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
import { SEECHEN_LAYOUT } from '../repositories/layout-repository.js';
import { SEECHEN_RESOURCE } from '../services/resource.js';
import { logger } from '../util/logger.js';
import { isNonEmptyString } from '../util/type.js';

const layouts = new Map();
const pending = new Map();

/**
 * Normalizes a component name.
 * @param {string} name
 * @return {string}
 */
function normalizeComponentName(name) {
    if (!isNonEmptyString(name)) {
        throw new TypeError('Component name must be a non-empty string.');
    }

    return name.trim().toUpperCase();
}

export const SEECHEN_COMPONENTS = {
    /** The page loads these even when the component layout is cached. */
    getNamespaces(name) {
        const key = normalizeComponentName(name);
        return SEECHEN_WEBPAGE_CONFIG.REGISTRY.COMPONENTS_LAYOUT[key].I18N || [];
    },

    /**
     * Registers a configured component.
     * @param {string} name
     * @return {!Promise<!Object>}
     */
    async register(name) {
        const key = normalizeComponentName(name);
        if (layouts.has(key)) return layouts.get(key);
        if (pending.has(key)) return pending.get(key);

        const style = SEECHEN_LAYOUT.getComponentStylePath(key);
        const loader = Promise.all([
            SEECHEN_LAYOUT.getComponentLayout(key),
            style && SEECHEN_RESOURCE.loadStyle(style),
        ]).then(([layout]) => layout);
        pending.set(key, loader);

        try {
            const layout = await loader;
            // A reset can invalidate this request while the next one is loading.
            if (pending.get(key) === loader) layouts.set(key, layout);
            return layout;
        } catch (error) {
            logger.error(`Failed to register component: ${key}`, error);
            throw error;
        } finally {
            if (pending.get(key) === loader) pending.delete(key);
        }
    },

    /**
     * Checks whether a component is registered.
     * @param {string} name
     * @return {boolean}
     */
    has(name) {
        return layouts.has(normalizeComponentName(name));
    },

    /**
     * Gets a registered component layout.
     * @param {string} name
     * @return {?Object}
     */
    get(name) {
        return layouts.get(normalizeComponentName(name)) || null;
    },

    /**
     * Clears registered component state.
     */
    clear() {
        layouts.clear();
        pending.clear();
    },
};
