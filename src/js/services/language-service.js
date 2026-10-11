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
 * @fileoverview Runtime language state and change-event service.
 */

import { SEECHEN_WEBPAGE_CONTEXT } from '../core/app-context.js';
import { EventAgent } from '../middleware/eventAgent.js';
import {
    SEECHEN_DEFAULT_LOCALE,
    SEECHEN_SUPPORTED_LOCALES,
    UserLanguage,
} from '../util/language.js';
import { logger } from '../util/logger.js';
import { SEECHEN_I18N } from './i18n-service.js';

const LANGUAGE_CHANGED_EVENT = 'LANGUAGE_CHANGED';
const EVENT_SENDER = 'LanguageService';
const userLanguage = new UserLanguage();

let languageChangeQueue = Promise.resolve();

/**
 * Updates the runtime language and its document metadata.
 * @param {string} locale
 */
function updateRuntimeLocale(locale) {
    SEECHEN_WEBPAGE_CONTEXT.LANGUAGE.CURRENT = locale;
    document.documentElement.lang = locale.replace('_', '-');
}

/**
 * Gets namespaces already used by the active locale.
 * @param {string} locale
 * @return {!Array<string>}
 */
function getLoadedNamespaces(locale) {
    const translations = SEECHEN_WEBPAGE_CONTEXT.LANGUAGE.TRANSLATIONS;
    return Object.keys(translations[locale] || {});
}

/**
 * Applies one queued language change after its resources are ready.
 * @param {string} nextLocale
 * @return {!Promise<!Object>}
 */
async function applyLocale(nextLocale) {
    const previousLocale = SEECHEN_WEBPAGE_CONTEXT.LANGUAGE.CURRENT ||
        SEECHEN_DEFAULT_LOCALE;

    if (nextLocale === previousLocale) {
        userLanguage.setLanguage(nextLocale);
        updateRuntimeLocale(nextLocale);
        return Object.freeze({
            changed: false,
            locale: nextLocale,
            previousLocale,
        });
    }

    const namespaces = getLoadedNamespaces(previousLocale);
    await Promise.all(namespaces.map((namespace) => {
        return SEECHEN_I18N.loadNamespace(namespace, nextLocale);
    }));

    updateRuntimeLocale(nextLocale);
    userLanguage.setLanguage(nextLocale);

    const change = Object.freeze({
        changed: true,
        locale: nextLocale,
        previousLocale,
    });

    EventAgent.emit(LANGUAGE_CHANGED_EVENT, change, EVENT_SENDER);
    logger.info(`Language changed: ${previousLocale} -> ${nextLocale}`);
    return change;
}

export const SEECHEN_LANGUAGE = {
    /**
     * Initializes runtime language from persisted or browser preferences.
     * @return {string}
     */
    initialize() {
        const locale = userLanguage.getLanguage();
        updateRuntimeLocale(locale);
        return locale;
    },

    /**
     * Gets the active runtime locale.
     * @return {string}
     */
    getLocale() {
        return SEECHEN_WEBPAGE_CONTEXT.LANGUAGE.CURRENT ||
            SEECHEN_DEFAULT_LOCALE;
    },

    /**
     * Gets a copy of the supported locale list.
     * @return {!Array<string>}
     */
    getSupportedLocales() {
        return [...SEECHEN_SUPPORTED_LOCALES];
    },

    /**
     * Changes language after preloading namespaces used by the current view.
     * @param {string} locale
     * @return {!Promise<!Object>}
     */
    setLocale(locale) {
        const nextLocale = userLanguage.normalizeLocale(locale);
        const operation = languageChangeQueue
            .catch(() => undefined)
            .then(() => applyLocale(nextLocale));

        languageChangeQueue = operation;
        return operation;
    },

    /**
     * Subscribes to committed language changes.
     * @param {Function} listener
     * @param {string|!Object=} options
     * @return {Function}
     */
    subscribe(listener, options = {}) {
        if (typeof listener !== 'function') {
            throw new TypeError('Language listener must be a function.');
        }

        return EventAgent.on(LANGUAGE_CHANGED_EVENT, listener, options);
    },
};
