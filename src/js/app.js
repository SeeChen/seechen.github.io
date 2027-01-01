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
 * @fileoverview Main application bootstrap for SeeChen Website.
 */

import { SEECHEN_WEBPAGE_CONTEXT } from './core/app-context.js';
import { SEECHEN_PAGE_MANAGER } from './core/page-manager.js';
import { router } from './core/route.js';
import { SEECHEN_SHELL_MANAGER } from './shell-manager.js';
import { SEECHEN_SITE_MANIFEST } from './repositories/site-manifest-repository.js';
import { SEECHEN_I18N } from './services/i18n-service.js';
import { SEECHEN_LANGUAGE } from './services/language-service.js';
import { logger } from './util/logger.js';

/** Keep the template symbols usable even if the first dictionary is offline. */
function translateLoadError() {
    document.querySelectorAll('[data-seechen-message]').forEach(element => {
        const key = element.dataset.seechenMessage;
        if (SEECHEN_I18N.has('LOADING', key)) {
            element.textContent = SEECHEN_I18N.t('LOADING', key);
        }
    });
}

function showLoadError(region, retry) {
    const template = document.getElementById('seechenLoadError');
    const panel = template.content.firstElementChild.cloneNode(true);
    const button = panel.querySelector('button');

    button.addEventListener('click', () => {
        button.disabled = true;
        retry();
    }, {once: true});
    SEECHEN_PAGE_MANAGER.renderError(region, panel);
    translateLoadError();
    button.focus();
}

/** Commits history and the shared shell only for the winning navigation. */
async function renderRoute(route, commitHistory) {
    let committed = false;
    const commit = () => {
        committed = true;
        commitHistory?.();
        SEECHEN_SHELL_MANAGER.updateRoute(route);
    };

    try {
        const rendered = await SEECHEN_PAGE_MANAGER.navigate(route, commit);
        return rendered ? 'ready' : 'cancelled';
    } catch (error) {
        // A failed preparation or in-place update still owns its retry URL.
        if (!committed) {
            commit();
        }
        logger.error(`Failed to render route: ${route.name}`, error);
        showLoadError('BODY', () => router.route(router.currentPath()));
        return 'error';
    }
}

/**
 * Starts the website application.
 * @return {!Promise<void>}
 */
async function bootstrapSeeChenApp() {
    logger.info(`Website URL: ${window.location.href}`);

    SEECHEN_LANGUAGE.initialize();
    SEECHEN_LANGUAGE.subscribe(translateLoadError);
    SEECHEN_PAGE_MANAGER.initialize();
    await SEECHEN_I18N.loadNamespace('LOADING');
    await SEECHEN_PAGE_MANAGER.navigate({
        page: 'LOADING',
        layout: 'LOADING',
        region: 'LOADING',
    });

    const manifest = await SEECHEN_SITE_MANIFEST.get();
    SEECHEN_WEBPAGE_CONTEXT.SITE = manifest.SITE;
    logger.setSiteDomain(manifest.SITE.DOMAIN);

    router.initialize(manifest.ROUTER);
    const initialRoute = router.matchRoute(router.currentPath());
    await SEECHEN_SHELL_MANAGER.render(initialRoute);

    router.setRouteHandler(renderRoute);
    await router.route(router.currentPath());
}

window.addEventListener('load', () => {
    bootstrapSeeChenApp().catch(async (error) => {
        logger.error('Failed to bootstrap SeeChen Website.', error);
        await SEECHEN_PAGE_MANAGER.destroy();
        SEECHEN_SHELL_MANAGER.destroy();
        document.getElementById('componentContainer').hidden = true;
        showLoadError('LOADING', () => window.location.reload());
    });
});
