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
 * @fileoverview Site manifest repository for shared Shell and Router data.
 */

import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
import { SEECHEN_RESOURCE } from '../services/resource.js';
import { logger } from '../util/logger.js';
import {
    freezeSeeChenObject,
    isNonEmptyString,
    isPlainObject,
} from '../util/type.js';

let manifestLoader = null;

/** Apply shared page presentation before routes reach the shell and router. */
function normalizeRouter(routerConfig) {
    if (!isPlainObject(routerConfig) || !Array.isArray(routerConfig.ROUTES)) {
        throw new TypeError('Site manifest must include ROUTER.ROUTES.');
    }

    const {NAVIGATION_VARIANTS, PAGES, REGISTRY} = SEECHEN_WEBPAGE_CONFIG;
    const variants = Object.values(NAVIGATION_VARIANTS);
    const names = new Set();
    const routes = routerConfig.ROUTES.map(entry => {
        if (!isNonEmptyString(entry?.NAME) || !isNonEmptyString(entry.PATH) ||
            !isNonEmptyString(entry.PAGE) || names.has(entry.NAME)) {
            throw new TypeError('Each route requires a unique NAME, PATH, and PAGE.');
        }
        names.add(entry.NAME);
        const route = {...routerConfig.PAGE_DEFAULTS?.[entry.PAGE], ...entry};
        if (!PAGES[route.PAGE] || !REGISTRY.PAGES_LAYOUT[route.LAYOUT || PAGES[route.PAGE].LAYOUT]) {
            throw new TypeError('Unknown page or layout for route ' + route.NAME);
        }
        if (route.NAVIGATION !== undefined && !variants.includes(route.NAVIGATION?.VARIANT)) {
            throw new TypeError('Unknown navigation variant for route ' + route.NAME);
        }
        if (route.SHELL !== undefined && (!isPlainObject(route.SHELL) ||
            (route.SHELL.FOOTER !== undefined && typeof route.SHELL.FOOTER !== 'boolean'))) {
            throw new TypeError('Route SHELL requires an optional FOOTER boolean.');
        }
        return route;
    });
    return {...routerConfig, ROUTES: routes};
}

/** An unavailable footer link must not take down the route table. */
function normalizeSocial(social) {
    const items = Array.isArray(social?.ITEMS) ? social.ITEMS : [];
    const enabled = items.filter(item => {
        if (item?.ENABLED === false) return false;
        if (isNonEmptyString(item?.ID) && isNonEmptyString(item.LABEL) &&
            isNonEmptyString(item.HREF)) return true;

        logger.warn('Skipping an incomplete social link.', item?.ID);
        return false;
    }).sort((a, b) => (b.PRIORITY || 0) - (a.PRIORITY || 0));

    const limits = {};
    for (const viewport of Object.values(SEECHEN_WEBPAGE_CONFIG.RESPONSIVE.VIEWPORT)) {
        const limit = social?.MAX_VISIBLE?.[viewport];
        limits[viewport] = Number.isInteger(limit) && limit >= 0 ? limit : enabled.length;
    }
    return {ITEMS: enabled, MAX_VISIBLE: limits};
}

/**
 * Validates and freezes a loaded site manifest.
 * @param {*} manifest
 * @return {!Object}
 */
function normalizeManifest(manifest) {
    if (!isPlainObject(manifest)) {
        throw new TypeError('Site manifest must be a JSON object.');
    }

    if (!isPlainObject(manifest.SITE) || !isPlainObject(manifest.DATA)) {
        throw new TypeError('Site manifest must include SITE and DATA.');
    }
    const release = manifest.RELEASES?.find(item => item.ID === manifest.CURRENT_RELEASE);
    if (!release) throw new TypeError('CURRENT_RELEASE must reference a configured release.');

    return freezeSeeChenObject({
        ...manifest,
        RELEASE: release,
        ROUTER: normalizeRouter(manifest.ROUTER),
        SOCIAL: normalizeSocial(manifest.SOCIAL),
    });
}

/**
 * Loads and caches the site manifest.
 * @return {!Promise<!Object>}
 */
async function loadManifest() {
    if (manifestLoader) {
        return manifestLoader;
    }

    const manifestPath = SEECHEN_WEBPAGE_CONFIG.REGISTRY.SITE_MANIFEST;
    logger.debug(`Loading site manifest: ${manifestPath}`);

    manifestLoader = SEECHEN_RESOURCE.getJson(manifestPath)
        .then(normalizeManifest)
        .catch((error) => {
            manifestLoader = null;
            logger.error('Failed to load site manifest.', error);
            throw error;
        });

    return manifestLoader;
}

export const SEECHEN_SITE_MANIFEST = {
    /**
     * Gets the complete immutable site manifest.
     * @return {!Promise<!Object>}
     */
    get() {
        return loadManifest();
    },

    /**
     * Gets routes intended for shared navigation surfaces.
     * @return {!Promise<!Array<!Object>>}
     */
    async getMenuRoutes() {
        const manifest = await loadManifest();
        return manifest.ROUTER.ROUTES
            .filter((route) => route.MENU?.VISIBLE)
            .sort((first, second) => {
                return (first.MENU.ORDER || 0) - (second.MENU.ORDER || 0);
            });
    },
};
