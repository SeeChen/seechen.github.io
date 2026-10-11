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

const EDITORIAL_NAVIGATION_VARIANT = 'EDITORIAL';

let manifestLoader = null;

/**
 * Validates the route section of a site manifest.
 * @param {!Object} routerConfig
 */
function validateRouterConfig(routerConfig) {
    if (!isPlainObject(routerConfig) || !Array.isArray(routerConfig.ROUTES)) {
        throw new TypeError('Site manifest must include ROUTER.ROUTES.');
    }

    routerConfig.ROUTES.forEach((route) => {
        if (
            !isPlainObject(route) ||
            !isNonEmptyString(route.NAME) ||
            !isNonEmptyString(route.PATH) ||
            !isNonEmptyString(route.PAGE)
        ) {
            throw new TypeError('Each manifest route requires NAME, PATH, and PAGE.');
        }

        if (route.NAVIGATION !== undefined) {
            const navigation = route.NAVIGATION;

            if (
                !isPlainObject(navigation) ||
                !isNonEmptyString(navigation.VARIANT)
            ) {
                throw new TypeError(
                    'Route NAVIGATION requires a valid variant.',
                );
            }

            if (
                navigation.VARIANT === EDITORIAL_NAVIGATION_VARIANT &&
                (
                    !Number.isFinite(navigation.COLLAPSE_AT) ||
                    !Number.isFinite(navigation.EXPAND_AT) ||
                    navigation.EXPAND_AT < 0 ||
                    navigation.COLLAPSE_AT <= navigation.EXPAND_AT
                )
            ) {
                throw new TypeError(
                    'Editorial NAVIGATION requires valid scroll thresholds.',
                );
            }
        }

        if (
            route.SHELL !== undefined &&
            (
                !isPlainObject(route.SHELL) ||
                (
                    route.SHELL.FOOTER !== undefined &&
                    typeof route.SHELL.FOOTER !== 'boolean'
                )
            )
        ) {
            throw new TypeError(
                'Route SHELL must contain a valid optional FOOTER boolean.',
            );
        }

        if (route.DATA !== undefined && !isPlainObject(route.DATA)) {
            throw new TypeError('Route DATA must be an object.');
        }
    });
}

/**
 * Validates the configurable social link section.
 * @param {!Object} socialConfig
 */
function validateSocialConfig(socialConfig) {
    if (!isPlainObject(socialConfig) || !Array.isArray(socialConfig.ITEMS)) {
        throw new TypeError('Site manifest must include SOCIAL.ITEMS.');
    }

    const maxVisible = socialConfig.MAX_VISIBLE;
    const viewportNames = ['MOBILE', 'TABLET', 'DESKTOP'];

    if (
        !isPlainObject(maxVisible) ||
        viewportNames.some((name) => {
            return !Number.isInteger(maxVisible[name]) || maxVisible[name] < 0;
        })
    ) {
        throw new TypeError(
            'SOCIAL.MAX_VISIBLE requires non-negative MOBILE, TABLET, and DESKTOP integers.',
        );
    }

    socialConfig.ITEMS.forEach((item) => {
        if (
            !isPlainObject(item) ||
            !isNonEmptyString(item.ID) ||
            !isNonEmptyString(item.LABEL) ||
            !isNonEmptyString(item.HREF) ||
            (item.ICON !== undefined && !isNonEmptyString(item.ICON))
        ) {
            throw new TypeError(
                'Each social item requires ID, LABEL, HREF, and a valid optional ICON.',
            );
        }
    });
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

    if (!isPlainObject(manifest.SITE) || !isPlainObject(manifest.RELEASE)) {
        throw new TypeError('Site manifest must include SITE and RELEASE.');
    }

    validateRouterConfig(manifest.ROUTER);
    validateSocialConfig(manifest.SOCIAL);
    return freezeSeeChenObject(manifest);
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

    /**
     * Gets all enabled social links according to priority.
     * @return {!Promise<!Array<!Object>>}
     */
    async getSocialItems() {
        const manifest = await loadManifest();

        return manifest.SOCIAL.ITEMS
            .filter((item) => item.ENABLED !== false)
            .sort((first, second) => {
                return (second.PRIORITY || 0) - (first.PRIORITY || 0);
            });
    },
};
