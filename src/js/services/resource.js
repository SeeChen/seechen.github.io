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
 * @fileoverview Resource loading service for SeeChen Website.
 */

import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
import { logger } from '../util/logger.js';
import { isPlainObject } from '../util/type.js';

const LOADED_STYLES = new Set();
const STYLE_LOADERS = new Map();
const MODULE_LOADERS = new Map();
const ABSOLUTE_URL_PATTERN = /^[a-z][a-z\d+\-.]*:/i;

/**
 * Validates a resource path.
 * @param {string} path
 */
function validatePath(path) {
    if (!path || typeof path !== 'string') {
        throw new TypeError('Resource path must be a non-empty string.');
    }
}

/**
 * Checks whether a resource path is absolute.
 * @param {string} path
 * @return {boolean}
 */
function isAbsoluteUrl(path) {
    return ABSOLUTE_URL_PATTERN.test(path);
}

/**
 * Appends query parameters to a URL.
 * @param {!URL} url
 * @param {!Object=} query
 */
function appendQuery(url, query = {}) {
    Object.entries(query).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') {
            return;
        }

        if (Array.isArray(value)) {
            value.forEach((item) => {
                url.searchParams.append(key, String(item));
            });
            return;
        }

        url.searchParams.set(key, String(value));
    });
}

/**
 * Creates the final request URL for static and API resources.
 * @param {string} path
 * @param {!Object=} query
 * @param {string=} baseUrl
 * @return {string}
 */
function createResourceUrl(path, query = {}, baseUrl = '') {
    validatePath(path);

    const trimmedPath = path.trim();
    // Treat the API base as a directory, even for root-relative content paths.
    const useBase = baseUrl && !isAbsoluteUrl(trimmedPath);
    const origin = window.location.origin;
    const base = useBase ? new URL(baseUrl.replace(/\/?$/, '/'), origin) : origin;
    const url = new URL(useBase ? trimmedPath.replace(/^\/+/, '') : trimmedPath, base);

    appendQuery(url, query);

    if (useBase || isAbsoluteUrl(trimmedPath)) {
        return url.href;
    }

    return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Keep cancellation attached to the response stream after fetch resolves.
 * @param {?AbortSignal} signal
 * @param {number} timeoutMs
 * @return {?AbortSignal}
 */
function createRequestSignal(signal, timeoutMs) {
    if (timeoutMs <= 0) {
        return signal;
    }

    const timeout = AbortSignal.timeout(timeoutMs);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/**
 * Normalizes fetch options before sending the request.
 * @param {!Object} options
 * @return {!Object}
 */
function createFetchOptions(options) {
    const headers = new Headers(options.headers || {});
    let body = options.body;

    if (isPlainObject(body)) {
        if (!headers.has('Content-Type')) {
            headers.set('Content-Type', 'application/json');
        }

        body = JSON.stringify(body);
    }

    return {
        ...options,
        headers,
        body,
    };
}

/**
 * Fetches a resource and checks the HTTP response status.
 * @param {string} path
 * @param {!Object=} options
 * @return {!Promise<!Response>}
 */
async function fetchResource(path, options = {}) {
    const {
        baseUrl = '',
        query = {},
        timeoutMs = SEECHEN_WEBPAGE_CONFIG.API.TIMEOUT_MS,
        ...fetchOptions
    } = options;
    const url = createResourceUrl(path, query, baseUrl);
    const normalizedOptions = createFetchOptions({
        ...fetchOptions,
        signal: createRequestSignal(fetchOptions.signal ?? null, timeoutMs),
    });

    logger.debug(`Fetching resource: ${url}`);

    const response = await fetch(url, normalizedOptions);
    if (!response.ok) {
        throw new Error(`Failed to fetch ${url}. HTTP status: ${response.status}`);
    }

    return response;
}

export const SEECHEN_RESOURCE = {
    /**
     * Requests a resource and returns the raw HTTP response.
     * @param {string} path
     * @param {!Object=} options
     * @return {!Promise<!Response>}
     */
    request(path, options = {}) {
        return fetchResource(path, options);
    },

    /** Only business data follows API.BASE_URL. Layouts and dictionaries stay local. */
    getContentJson(path, options = {}) {
        return SEECHEN_RESOURCE.getJson(path, {
            baseUrl: SEECHEN_WEBPAGE_CONFIG.API.BASE_URL,
            ...options,
        });
    },

    /** Relative references in a document follow the URL used to request it. */
    getContentUrl(path, baseUrl = SEECHEN_WEBPAGE_CONFIG.API.BASE_URL) {
        return createResourceUrl(path, {}, baseUrl);
    },

    /** Markdown bodies use the same API prefix and cancellation as their catalogs. */
    getContentText(path, options = {}) {
        return SEECHEN_RESOURCE.getText(path, {
            baseUrl: SEECHEN_WEBPAGE_CONFIG.API.BASE_URL,
            ...options,
        });
    },

    /**
     * Loads a JSON resource.
     * @param {string} path
     * @param {!Object=} options
     * @return {!Promise<*>}
     */
    async getJson(path, options = {}) {
        try {
            const response = await fetchResource(path, options);
            return await response.json();
        } catch (error) {
            if (!options.signal?.aborted) {
                logger.error(`Failed to load JSON resource: ${path}`, error);
            }
            throw error;
        }
    },

    /**
     * Loads a text resource.
     * @param {string} path
     * @param {!Object=} options
     * @return {!Promise<string>}
     */
    async getText(path, options = {}) {
        try {
            const response = await fetchResource(path, options);
            return await response.text();
        } catch (error) {
            if (!options.signal?.aborted) {
                logger.error(`Failed to load text resource: ${path}`, error);
            }
            throw error;
        }
    },

    /**
     * Loads a stylesheet once.
     * @param {string} path
     * @return {!Promise<void>}
     */
    loadStyle(path) {
        validatePath(path);

        // Prevent loading the same stylesheet after it has completed.
        if (LOADED_STYLES.has(path)) {
            logger.debug(`Stylesheet already loaded: ${path}`);
            return Promise.resolve();
        }

        // Reuse the same promise while the stylesheet is still loading.
        if (STYLE_LOADERS.has(path)) {
            logger.debug(`Stylesheet is already loading: ${path}`);
            return STYLE_LOADERS.get(path);
        }

        const loader = new Promise((resolve, reject) => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = path;
            link.dataset.seechenResource = 'style';
            link.dataset.seechenPath = path;

            link.onload = () => {
                LOADED_STYLES.add(path);
                STYLE_LOADERS.delete(path);
                logger.debug(`Stylesheet loaded: ${path}`);
                resolve();
            };

            link.onerror = () => {
                STYLE_LOADERS.delete(path);
                link.remove();

                const error = new Error(`Failed to load stylesheet: ${path}`);
                logger.error(error.message);
                reject(error);
            };

            document.head.appendChild(link);
        });

        STYLE_LOADERS.set(path, loader);
        return loader;
    },

    /**
     * Loads an ES module once.
     * @param {string} path
     * @return {!Promise<!Object>}
     */
    loadModule(path) {
        validatePath(path);

        if (MODULE_LOADERS.has(path)) {
            logger.debug(`Module already requested: ${path}`);
            return MODULE_LOADERS.get(path);
        }

        logger.debug(`Loading module: ${path}`);
        const loader = import(path).catch((error) => {
            MODULE_LOADERS.delete(path);
            logger.error(`Failed to load module: ${path}`, error);
            throw error;
        });

        MODULE_LOADERS.set(path, loader);
        return loader;
    },
};
