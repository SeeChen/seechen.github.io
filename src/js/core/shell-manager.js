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
 * @fileoverview Persistent application Shell lifecycle manager.
 */

import { SEECHEN_FOOTER } from '../components/footer.js';
import { SEECHEN_NAVIGATION } from '../components/navigation.js';
import { SEECHEN_LANGUAGE } from '../services/language-service.js';
import { logger } from '../util/logger.js';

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
