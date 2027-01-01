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
 * @fileoverview Config-driven router for SeeChen Website.
 */

import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
import { logger } from '../util/logger.js';

const ROUTE_PARAMETER = /:([a-zA-Z][a-zA-Z0-9_]*)/g;
const OPTIONAL_TRAILING_SLASH = '/?$';
const SEECHEN_HISTORY_STATE_KEY = 'seechenRouteHistory';
let routerConfig = null;
let routeHandler = null;
let historyPath = '';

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
export function decodePath(path) {
    try {
        return decodeURIComponent(path);
    } catch (error) {
        logger.warn(`Failed to decode path: ${path}`, error);
        return path;
    }
}

/**
 * Keep query strings for page state, outside the route pattern and its parameters.
 * @param {string} path
 * @return {{originalPath: string, search: string}}
 */
function splitPath(path) {
    const [value] = String(path || '/').split('#');
    const index = value.indexOf('?');
    const pathname = index < 0 ? value : value.slice(0, index);
    return {
        originalPath: pathname.startsWith('/') ? pathname : '/' + pathname,
        search: index < 0 ? '' : value.slice(index),
    };
}

function currentPath() {
    return window.location.pathname + (window.location.search || '');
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
    const current = router.matchRoute(currentPath());
    const previousPath = replace ?
        currentMetadata?.previousPath || '' :
        current.originalPath + current.search;
    const previousRoutePath = replace ?
        currentMetadata?.previousRoutePath || '' :
        current.normalizedPath + current.search;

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

    const path = currentPath();
    const current = router.matchRoute(path);
    const routePath = current.normalizedPath + current.search;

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
        .replace(ROUTE_PARAMETER, '([^/]+)');

    return new RegExp(`^${pattern || '/'}${OPTIONAL_TRAILING_SLASH}`);
}

/**
 * Extracts dynamic parameter names from a route path.
 * @param {string} routePath
 * @return {!Array<string>}
 */
function getParamNames(routePath) {
    return [...routePath.matchAll(ROUTE_PARAMETER)].map((match) => match[1]);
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
    currentPath,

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
        historyPath = currentPath();
        initializeHistoryState();
        if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
        logger.info(`Router initialized with ${routerConfig.ROUTES.length} routes.`);
    },

    /** Builds a link from the same manifest pattern used to match it. */
    pathFor(routeName, params = {}) {
        const route = findRouteByName(routeName);
        if (!route || route.PATH === '*') {
            throw new Error(`Missing route path: ${routeName}`);
        }

        return route.PATH.replace(ROUTE_PARAMETER, (token, name) => {
            const value = params[name];
            if (value == null || value === '') {
                throw new Error(`Missing route parameter: ${routeName}.${name}`);
            }
            return encodeURIComponent(value);
        });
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
     * Registers a handler that commits history when the destination is visible.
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
        const routeResult = router.matchRoute(path);
        const routePath = routeResult.normalizedPath + routeResult.search;
        const targetPath = config.PRESERVE_ORIGINAL_URL ?
            routeResult.originalPath + routeResult.search : routePath;
        // Fragments belong to the address, outside the route's history identity.
        const fragment = String(path).match(/#.*$/)?.[0] || '';
        const historyMethod = replace ? 'replaceState' : 'pushState';

        const restore = {scrollY: window.scrollY || 0};
        if (routeResult.params.slug) restore.detailPath = routeResult.normalizedPath;
        const commitHistory = () => {
            if (!replace && (restore.scrollY || restore.detailPath || getHistoryMetadata()?.restore)) {
                // Native fragment jumps may have created an entry without router metadata.
                initializeHistoryState();
                window.history.replaceState({
                    ...window.history.state,
                    [SEECHEN_HISTORY_STATE_KEY]: {...getHistoryMetadata(), restore},
                }, '');
            }
            window.history[historyMethod](
                createHistoryState(targetPath, routePath, replace),
                '',
                targetPath + fragment,
            );
            historyPath = currentPath();
        };

        if (executed && routeHandler) {
            const status = await routeHandler(routeResult, commitHistory);
            return {...routeResult, status};
        }

        commitHistory();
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
            metadata?.previousRoutePath === fallbackRoute.normalizedPath + fallbackRoute.search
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
        const entry = getHistoryMetadata();
        if (entry?.path === path && entry.restore) routeResult.restore = entry.restore;
        logger.debug(`Route matched: ${routeResult.name} | ${routeResult.originalPath}`);

        if (executed && routeHandler) {
            const status = await routeHandler(routeResult);
            return {...routeResult, status};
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
        const {originalPath, search} = splitPath(path);
        // Directory hosts append a slash. History identity must still match links from pathFor().
        const normalizedPath = applyPathAliases(originalPath).replace(/\/$/, '') || '/';
        const routes = config.ROUTES.filter((route) => {
            return route.PATH !== '*' && route.ENABLED !== false;
        });

        for (const route of routes) {
            const match = normalizedPath.match(pathToRegex(route.PATH));

            if (match) {
                const result = createRouteResult(
                    route,
                    extractParams(route, match),
                    originalPath,
                    normalizedPath,
                    false,
                );
                return {...result, search};
            }
        }

        return {...getNotFoundRoute(originalPath, normalizedPath), search};
    },
};

window.addEventListener('popstate', () => {
    if (!router.isInitialized()) {
        return;
    }

    // Native fragment jumps fire popstate too. Remounting would undo the scroll.
    const path = currentPath();
    if (historyPath === path) return;
    historyPath = path;
    router.route(path).catch((error) => {
        logger.error('Failed to route browser history change.', error);
    });
});
