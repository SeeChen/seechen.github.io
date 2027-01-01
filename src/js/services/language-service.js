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
 * @fileoverview Runtime language state and change-event service.
 */

import { SEECHEN_WEBPAGE_CONTEXT } from '../core/app-context.js';
import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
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

    // A navigation can finish while the requested language is loading.
    const page = SEECHEN_WEBPAGE_CONTEXT.PAGE;
    for (;;) {
        const namespaces = page.I18N;
        try {
            await SEECHEN_I18N.loadNamespaces([
                ...SEECHEN_WEBPAGE_CONFIG.APP_SHELL.I18N,
                ...namespaces,
            ], nextLocale);
        } catch (error) {
            if (namespaces === page.I18N) throw error;
        }
        if (namespaces === page.I18N) break;
    }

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
