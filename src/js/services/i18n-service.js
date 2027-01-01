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
 * @fileoverview Translation resource service for SeeChen Website.
 */

import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
import { SEECHEN_WEBPAGE_CONTEXT } from '../core/app-context.js';
import { SEECHEN_DEFAULT_LOCALE } from '../util/language.js';
import { logger } from '../util/logger.js';
import { isNonEmptyString, hasOwn } from '../util/type.js';
import { SEECHEN_RESOURCE } from './resource.js';

const NAMESPACE_LOADERS = new Map();
const NAMESPACE_PATHS   = new Map();

/**
 * Gets the active locale.
 * @param {string=} locale
 * @return {string}
 */
function getLocale(locale = '') {
    if (isNonEmptyString(locale)) {
        return locale;
    }

    // Use the runtime language when the caller does not provide one.
    return SEECHEN_WEBPAGE_CONTEXT.LANGUAGE.CURRENT || SEECHEN_DEFAULT_LOCALE;
}

/**
 * Gets the configured path segment for a namespace.
 * @param {string} namespace
 * @return {string}
 */
function getNamespacePath(namespace) {
    const languagePath = SEECHEN_WEBPAGE_CONFIG.REGISTRY.LANGUAGE_PATH;
    const configuredPath = languagePath[namespace.toUpperCase()];

    return NAMESPACE_PATHS.get(namespace) || configuredPath || namespace;
}

/**
 * Builds the resource path for a namespace and locale.
 * @param {string} namespace
 * @param {string} locale
 * @return {string}
 */
function buildResourcePath(namespace, locale) {
    const root = SEECHEN_WEBPAGE_CONFIG.REGISTRY.LANGUAGE_PATH.ROOT;

    return `${root}/${getNamespacePath(namespace)}/${locale}.json`;
}

/**
 * Gets the translation store for a locale.
 * @param {string} locale
 * @return {!Object}
 */
function getLocaleStore(locale) {
    const translations = SEECHEN_WEBPAGE_CONTEXT.LANGUAGE.TRANSLATIONS;

    if (!translations[locale]) {
        translations[locale] = {};
    }

    return translations[locale];
}

export const SEECHEN_I18N = {
    /** Ensures a set of dictionaries for one locale, sharing in-flight requests. */
    loadNamespaces(namespaces, locale = '') {
        return Promise.all([...new Set(namespaces)].map((namespace) =>
            SEECHEN_I18N.loadNamespace(namespace, locale),
        ));
    },

    /**
     * Loads a translation namespace for a locale.
     * @param {string} namespace
     * @param {string=} locale
     * @param {string=} namespacePath
     * @return {!Promise<!Object>}
     */
    async loadNamespace(namespace, locale = '', namespacePath = '') {
        if (!isNonEmptyString(namespace)) {
            throw new TypeError('I18n namespace must be a non-empty string.');
        }

        if (namespacePath) {
            if (!isNonEmptyString(namespacePath)) {
                throw new TypeError(
                    'I18n namespace path must be a non-empty string.',
                );
            }

            const registeredPath = NAMESPACE_PATHS.get(namespace);

            if (registeredPath && registeredPath !== namespacePath) {
                throw new Error(
                    `I18n namespace path cannot change: ${namespace}`,
                );
            }

            NAMESPACE_PATHS.set(namespace, namespacePath);
        }

        const targetLocale = getLocale(locale);
        const localeStore = getLocaleStore(targetLocale);

        if (localeStore[namespace]) {
            logger.debug(`I18n namespace already loaded: ${targetLocale}/${namespace}`);
            return localeStore[namespace];
        }

        const loaderKey = `${targetLocale}:${namespace}`;
        if (NAMESPACE_LOADERS.has(loaderKey)) {
            logger.debug(`I18n namespace is already loading: ${loaderKey}`);
            return NAMESPACE_LOADERS.get(loaderKey);
        }

        const resourcePath = buildResourcePath(namespace, targetLocale);
        logger.debug(`Loading i18n namespace: ${resourcePath}`);

        const loader = SEECHEN_RESOURCE.getJson(resourcePath)
            .then((data) => {
                localeStore[namespace] = data;
                NAMESPACE_LOADERS.delete(loaderKey);
                return data;
            })
            .catch((error) => {
                NAMESPACE_LOADERS.delete(loaderKey);
                logger.error(`Failed to load i18n namespace: ${loaderKey}`, error);
                throw error;
            });

        NAMESPACE_LOADERS.set(loaderKey, loader);
        return loader;
    },

    /**
     * Gets a translated string.
     * @param {string} namespace
     * @param {string} key
     * @param {string=} locale
     * @return {string}
     */
    t(namespace, key, locale = '') {
        const targetLocale = getLocale(locale);
        const localeStore = getLocaleStore(targetLocale);
        const namespaceStore = localeStore[namespace];

        if (!hasOwn(namespaceStore, key)) {
            logger.warn(`Missing i18n key: ${targetLocale}/${namespace}.${key}`);
            return key;
        }

        return namespaceStore[key];
    },

    /** Lets each dictionary control word order, punctuation and spacing. */
    format(namespace, key, values) {
        return SEECHEN_I18N.t(namespace, key).replace(
            /\{(\w+)\}/g,
            (token, name) => hasOwn(values, name) ? String(values[name]) : token,
        );
    },

    /**
     * Checks whether a translation key exists.
     * @param {string} namespace
     * @param {string} key
     * @param {string=} locale
     * @return {boolean}
     */
    has(namespace, key, locale = '') {
        const targetLocale = getLocale(locale);
        const localeStore = getLocaleStore(targetLocale);
        return hasOwn(localeStore[namespace], key);
    },
};
