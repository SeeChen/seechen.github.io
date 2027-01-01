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
 * @fileoverview Language preference detection and persistence utility.
 */

import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
import { logger } from './logger.js';

const config = SEECHEN_WEBPAGE_CONFIG.LANGUAGE;
export const SEECHEN_DEFAULT_LOCALE = config.DEFAULT;
export const SEECHEN_SUPPORTED_LOCALES = config.SUPPORTED;

const LANGUAGE_COOKIE_NAME = config.COOKIE;
const COOKIE_MAX_AGE_SECONDS = config.COOKIE_DAYS * 24 * 60 * 60;

const localeKey = value => value.replaceAll('_', '-').toLowerCase();
const locales = new Map(SEECHEN_SUPPORTED_LOCALES.map(locale => [localeKey(locale), locale]));
for (const [alias, locale] of Object.entries(config.ALIASES)) {
    if (SEECHEN_SUPPORTED_LOCALES.includes(locale)) locales.set(localeKey(alias), locale);
}

function knownLocale(language) {
    return typeof language === 'string' && locales.get(localeKey(language.trim()));
}

export function languageName(locale, displayLocale = locale) {
    return new Intl.DisplayNames([displayLocale.replaceAll('_', '-')], {type: 'language'})
        .of(locale.split('_')[0]);
}

export class UserLanguage {
    normalizeLocale(language) {
        return knownLocale(language) || SEECHEN_DEFAULT_LOCALE;
    }

    getLanguage() {
        const cookies = document.cookie.split(';').map(part => part.trim());
        const read = name => cookies.find(part => part.startsWith(name + '='))?.slice(name.length + 1);
        const cookie = read(LANGUAGE_COOKIE_NAME);
        // The previous site indexes its dictionaries with the unchanged two-letter cookie.
        const locale = knownLocale(cookie) || knownLocale(read(config.LEGACY_COOKIE)) ||
            this.normalizeLocale(navigator.language);
        if (locale !== cookie) this.setLanguage(locale);
        return locale;
    }

    /**
     * Persists the user language.
     * @param {string} language
     * @return {string}
     */
    setLanguage(language) {
        const locale = this.normalizeLocale(language);
        logger.debug(`Setting user language: ${locale}`);
        document.cookie =
            `${LANGUAGE_COOKIE_NAME}=${locale};max-age=${COOKIE_MAX_AGE_SECONDS};path=/`;
        return locale;
    }
}
