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
 * @fileoverview Persistent application Shell lifecycle manager.
 */

import { SEECHEN_FOOTER } from './components/footer.js';
import { SEECHEN_NAVIGATION } from './components/navigation.js';
import { SEECHEN_WEBPAGE_CONFIG } from './config/app-config.js';
import { SEECHEN_I18N } from './services/i18n-service.js';
import { SEECHEN_LANGUAGE } from './services/language-service.js';
import { logger } from './util/logger.js';

let languageCleanup = null;

/** Refreshes persistent components after a committed language change. */
function refreshShellLanguage() {
    SEECHEN_NAVIGATION.refresh();
    SEECHEN_FOOTER.refresh();
}

export const SEECHEN_SHELL_MANAGER = {
    /**
     * Loads and renders persistent Shell components.
     * @param {!Object} initialRoute
     * @return {!Promise<void>}
     */
    async render(initialRoute) {
        await SEECHEN_I18N.loadNamespaces(SEECHEN_WEBPAGE_CONFIG.APP_SHELL.I18N);
        await Promise.all([
            SEECHEN_NAVIGATION.render(initialRoute),
            SEECHEN_FOOTER.render(initialRoute),
        ]);

        languageCleanup?.();
        languageCleanup = SEECHEN_LANGUAGE.subscribe(
            refreshShellLanguage,
            {
                sender: 'ShellManager',
                scope: 'APP:SHELL',
            },
        );
        logger.info('Application Shell rendered.');
    },

    /**
     * Passes current route state to persistent Shell components.
     * @param {!Object} routeResult
     */
    updateRoute(routeResult) {
        SEECHEN_NAVIGATION.update(routeResult);
        SEECHEN_FOOTER.update(routeResult);
    },

    /**
     * Destroys all persistent Shell components.
     */
    destroy() {
        languageCleanup?.();
        languageCleanup = null;
        SEECHEN_FOOTER.destroy();
        SEECHEN_NAVIGATION.destroy();
        logger.info('Application Shell destroyed.');
    },
};
