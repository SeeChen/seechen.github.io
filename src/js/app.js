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
 * @fileoverview Main application bootstrap for SeeChen Website.
 */

import { SEECHEN_COMPONENTS } from './core/component-registry.js';
import { SEECHEN_PAGE_MANAGER } from './core/page-manager.js';
import { router } from './core/route.js';
import { SEECHEN_SHELL_MANAGER } from './core/shell-manager.js';
import { SEECHEN_SITE_MANIFEST } from './repositories/site-manifest-repository.js';
import { SEECHEN_LANGUAGE } from './services/language-service.js';
import { logger } from './util/logger.js';

/**
 * Starts the website application.
 * @return {!Promise<void>}
 */
async function bootstrapSeeChenApp() {
    logger.info(`Website URL: ${window.location.href}`);

    SEECHEN_LANGUAGE.initialize();
    SEECHEN_PAGE_MANAGER.initialize();
    await SEECHEN_COMPONENTS.register('LOADING_DOT');
    await SEECHEN_PAGE_MANAGER.navigate({
        page: 'LOADING',
        layout: 'LOADING',
        region: 'LOADING',
    });

    const manifest = await SEECHEN_SITE_MANIFEST.get();

    router.initialize(manifest.ROUTER);
    const initialRoute = router.matchRoute(window.location.pathname);
    await SEECHEN_SHELL_MANAGER.render(initialRoute);

    router.setRouteHandler(async (routeResult) => {
        SEECHEN_SHELL_MANAGER.updateRoute(routeResult);
        await SEECHEN_PAGE_MANAGER.navigate(routeResult);
    });

    await router.route(window.location.pathname);
}

window.addEventListener('load', () => {
    bootstrapSeeChenApp().catch((error) => {
        logger.error('Failed to bootstrap SeeChen Website.', error);
    });
});
