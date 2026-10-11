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
 * @fileoverview Config-driven router for SeeChen Website.
 */

import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
import { logger } from '../util/logger.js';

const OPTIONAL_TRAILING_SLASH = '/?$';
const SEECHEN_HISTORY_STATE_KEY = 'seechenRouteHistory';
let routerConfig = null;
let routeHandler = null;

/**
 * Gets the initialized Router configuration.
 * @return {!Object}
 */
function getRouterConfig() {
    if (!routerConfig) {
        throw new Error('Router must be initialized before use.');
    }

    return routerConfig;
}

/**
 * Decodes a URL path safely.
 * @param {string} path
 * @return {string}
 */
function decodePath(path) {
    try {
        return decodeURIComponent(path);
    } catch (error) {
        logger.warn(`Failed to decode path: ${path}`, error);
        return path;
    }
}

/**
 * Removes query strings and hash fragments from a path.
 * @param {string} path
 * @return {string}
 */
function cleanPath(path) {
    const clean = String(path || '/').split(/[?#]/)[0] || '/';
    return clean.startsWith('/') ? clean : `/${clean}`;
}

/**
 * Normalizes a path segment for alias lookup.
 * @param {string} segment
 * @return {string}
 */
function normalizeAliasKey(segment) {
    return decodePath(segment).trim().toUpperCase();
}

/**
 * Gets a route by its configured name.
 * @param {string} routeName
 * @return {?Object}
 */
function findRouteByName(routeName) {
    return getRouterConfig().ROUTES.find((route) => route.NAME === routeName) || null;
}

/**
 * Gets SeeChen-owned metadata without disturbing other history state.
 * @return {?Object}
 */
function getHistoryMetadata() {
    const metadata = window.history.state?.[SEECHEN_HISTORY_STATE_KEY];
    return metadata && typeof metadata === 'object' ? metadata : null;
}

/**
 * Creates one browser-history state for a route transition.
 * @param {string} path
 * @param {string} routePath
 * @param {boolean} replace
 * @return {!Object}
 */
function createHistoryState(path, routePath, replace) {
    const currentMetadata = getHistoryMetadata();
    const currentPath = cleanPath(window.location.pathname);
    const currentRoutePath = router.matchRoute(currentPath).normalizedPath;
    const previousPath = replace ?
        currentMetadata?.previousPath || '' :
        currentPath;
    const previousRoutePath = replace ?
        currentMetadata?.previousRoutePath || '' :
        currentRoutePath;

    return {
        ...(replace ? window.history.state || {} : {}),
        [SEECHEN_HISTORY_STATE_KEY]: {
            path,
            routePath,
            previousPath,
            previousRoutePath,
        },
    };
}

/**
 * Marks an initial or externally loaded route as a history root.
 */
function initializeHistoryState() {
    if (getHistoryMetadata()) {
        return;
    }

    const path = cleanPath(window.location.pathname);
    const routePath = router.matchRoute(path).normalizedPath;

    window.history.replaceState(
        {
            ...(window.history.state || {}),
            [SEECHEN_HISTORY_STATE_KEY]: {
                path,
                routePath,
                previousPath: '',
                previousRoutePath: '',
            },
        },
        '',
    );
}

/**
 * Resolves a path alias with direct and case-insensitive matching.
 * @param {!Object} aliases
 * @param {string} path
 * @return {string}
 */
function resolvePathAlias(aliases, path) {
    if (aliases[path]) {
        return aliases[path];
    }

    const normalizedPath = normalizeAliasKey(path);
    const aliasEntry = Object.entries(aliases).find(([alias]) => {
        return normalizeAliasKey(alias) === normalizedPath;
    });

    return aliasEntry ? aliasEntry[1] : '';
}

/**
 * Applies full-path and segment-level path aliases.
 * @param {string} path
 * @return {string}
 */
function applyPathAliases(path) {
    const aliases = getRouterConfig().PATH_ALIASES || {};
    const decodedPath = decodePath(path);
    const fullPathAlias = resolvePathAlias(aliases, decodedPath);

    if (fullPathAlias) {
        return fullPathAlias;
    }

    const segments = decodedPath.split('/').filter(Boolean);
    if (segments.length === 0) {
        return '/';
    }

    const firstSegment = `/${segments[0]}`;
    const firstAlias = resolvePathAlias(aliases, firstSegment);
    if (!firstAlias) {
        return decodedPath;
    }

    return [firstAlias, ...segments.slice(1)].join('/').replace(/\/+/g, '/');
}

/**
 * Converts a configured route path to a regular expression.
 * @param {string} routePath
 * @return {!RegExp}
 */
function pathToRegex(routePath) {
    if (routePath === '*') {
        return /^.*$/;
    }

    const pattern = routePath
        .replace(/\/+$/, '')
        .replace(/:[a-zA-Z][a-zA-Z0-9_]*/g, '([^/]+)');

    return new RegExp(`^${pattern || '/'}${OPTIONAL_TRAILING_SLASH}`);
}

/**
 * Extracts dynamic parameter names from a route path.
 * @param {string} routePath
 * @return {!Array<string>}
 */
function getParamNames(routePath) {
    return [...routePath.matchAll(/:([a-zA-Z][a-zA-Z0-9_]*)/g)].map((match) => match[1]);
}

/**
 * Extracts decoded params from a route match.
 * @param {!Object} route
 * @param {!Array<string>} match
 * @return {!Object}
 */
function extractParams(route, match) {
    const params = {};
    const paramNames = getParamNames(route.PATH);

    paramNames.forEach((paramName, index) => {
        params[paramName] = decodePath(match[index + 1]);
    });

    return params;
}

/**
 * Builds a standard route result.
 * @param {!Object} route
 * @param {!Object} params
 * @param {string} originalPath
 * @param {string} normalizedPath
 * @param {boolean} isFallback
 * @return {!Object}
 */
function createRouteResult(route, params, originalPath, normalizedPath, isFallback) {
    return {
        name: route.NAME,
        page: route.PAGE,
        layout: route.LAYOUT,
        region: route.REGION || '',
        title: route.TITLE || null,
        activeMenu: route.ACTIVE_MENU || route.NAME,
        navigation: route.NAVIGATION || null,
        shell: route.SHELL || {},
        data: route.DATA || {},
        params,
        originalPath,
        normalizedPath,
        isFallback,
    };
}

/**
 * Gets the configured 404 route result.
 * @param {string} originalPath
 * @param {string} normalizedPath
 * @return {!Object}
 */
function getNotFoundRoute(originalPath, normalizedPath) {
    const notFoundRoute = findRouteByName(getRouterConfig().NOT_FOUND_ROUTE);

    if (!notFoundRoute) {
        return createRouteResult(
            {
                NAME: 'NOT_FOUND',
                PAGE: 'NOT_FOUND',
                LAYOUT: 'NOT_FOUND',
            },
            {},
            originalPath,
            normalizedPath,
            true,
        );
    }

    return createRouteResult(notFoundRoute, {}, originalPath, normalizedPath, true);
}

export const router = {
    /**
     * Initializes the Router with manifest-provided route data.
     * @param {!Object} manifestRouterConfig
     */
    initialize(manifestRouterConfig) {
        if (!manifestRouterConfig || !Array.isArray(manifestRouterConfig.ROUTES)) {
            throw new TypeError('Router configuration must include ROUTES.');
        }

        routerConfig = {
            ...SEECHEN_WEBPAGE_CONFIG.ROUTER,
            ...manifestRouterConfig,
        };
        initializeHistoryState();
        logger.info(`Router initialized with ${routerConfig.ROUTES.length} routes.`);
    },

    /**
     * Checks whether manifest route data has been initialized.
     * @return {boolean}
     */
    isInitialized() {
        return Boolean(routerConfig);
    },

    /**
     * Gets a configured route by name.
     * @param {string} routeName
     * @return {?Object}
     */
    getRouteByName(routeName) {
        return findRouteByName(routeName);
    },

    /**
     * Registers a route result handler.
     * @param {Function} handler
     */
    setRouteHandler(handler) {
        routeHandler = handler;
    },

    /**
     * Navigates to a path and updates browser history.
     * @param {string} path
     * @param {{replace: boolean, executed: boolean}=} options
     * @return {!Promise<!Object>}
     */
    async navigate(path, options = {}) {
        const config = getRouterConfig();
        const replace = options.replace || false;
        const executed = options.executed !== false;
        const originalPath = cleanPath(path);
        const routeResult = router.matchRoute(originalPath);
        const targetPath = config.PRESERVE_ORIGINAL_URL ?
            originalPath :
            routeResult.normalizedPath;
        const historyMethod = replace ? 'replaceState' : 'pushState';

        window.history[historyMethod](
            createHistoryState(
                targetPath,
                routeResult.normalizedPath,
                replace,
            ),
            '',
            targetPath,
        );

        if (executed && routeHandler) {
            await routeHandler(routeResult);
        }

        return routeResult;
    },

    /**
     * Returns to an expected parent route or replaces a direct deep link.
     * @param {string} fallbackPath
     * @return {!Promise<boolean>}
     */
    async back(fallbackPath) {
        const metadata = getHistoryMetadata();
        const fallbackRoute = router.matchRoute(fallbackPath);

        if (
            metadata?.previousRoutePath === fallbackRoute.normalizedPath
        ) {
            logger.debug(
                `Router returned through browser history: ${fallbackPath}`,
            );
            window.history.back();
            return true;
        }

        logger.debug(
            `Router replaced a deep-link parent fallback: ${fallbackPath}`,
        );
        await router.navigate(fallbackPath, {replace: true});
        return false;
    },

    /**
     * Routes a path without forcing it to its normalized URL.
     * @param {string} path
     * @param {boolean=} executed
     * @return {!Promise<!Object>}
     */
    async route(path, executed = true) {
        const routeResult = router.matchRoute(path);
        logger.debug(`Route matched: ${routeResult.name} | ${routeResult.originalPath}`);

        if (executed && routeHandler) {
            await routeHandler(routeResult);
        }

        return routeResult;
    },

    /**
     * Matches a path against configured routes.
     * @param {string} path
     * @return {!Object}
     */
    matchRoute(path) {
        const config = getRouterConfig();
        const originalPath = cleanPath(path);
        const normalizedPath = applyPathAliases(originalPath);
        const routes = config.ROUTES.filter((route) => {
            return route.PATH !== '*' && route.ENABLED !== false;
        });

        for (const route of routes) {
            const match = normalizedPath.match(pathToRegex(route.PATH));

            if (match) {
                return createRouteResult(
                    route,
                    extractParams(route, match),
                    originalPath,
                    normalizedPath,
                    false,
                );
            }
        }

        return getNotFoundRoute(originalPath, normalizedPath);
    },
};

window.addEventListener('popstate', () => {
    if (!router.isInitialized()) {
        return;
    }

    router.route(window.location.pathname).catch((error) => {
        logger.error('Failed to route browser history change.', error);
    });
});
