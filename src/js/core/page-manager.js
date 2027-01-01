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
 * @fileoverview Page lifecycle manager for SeeChen Website.
 */

import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
import { SEECHEN_WEBPAGE_CONTEXT } from './app-context.js';
import { pageMetadata } from './page-metadata.js';
import { SEECHEN_COMPONENTS } from './component-registry.js';
import { EventAgent } from '../middleware/eventAgent.js';
import { logger } from '../util/logger.js';
import { cloneSeeChenObject, isNonEmptyString } from '../util/type.js';
import { SEECHEN_LAYOUT } from '../repositories/layout-repository.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';
import { SEECHEN_LANGUAGE } from '../services/language-service.js';
import { SEECHEN_RESOURCE } from '../services/resource.js';
import { transitionPage } from './page-transition.js';
import { vDom } from './vDom.js';
import { SEECHEN_REGION_MANAGER } from './region-manager.js';

const PAGE_STATUS = Object.freeze({
    ERROR: 'ERROR',
    LOADING: 'LOADING',
    READY: 'READY',
});

const pageContext = SEECHEN_WEBPAGE_CONTEXT.PAGE;
let activePage = null;
let pendingNavigation = null;
let pendingUnmount = Promise.resolve();
let retainedRegion = '';
let languageCleanup = null;

/**
 * Gets page config by page name.
 * @param {string} pageName
 * @return {!Object}
 */
function getPageConfig(pageName) {
    const normalizedPageName = pageName.trim().toUpperCase();
    const pageConfig = SEECHEN_WEBPAGE_CONFIG.PAGES[normalizedPageName];

    if (!pageConfig) {
        throw new Error(`Unknown page config: ${normalizedPageName}`);
    }

    return pageConfig;
}

/** Page and component requirements are independent of the translation cache. */
function getPageNamespaces(config) {
    return [
        ...(config.I18N || []),
        ...(config.COMPONENTS || []).flatMap(SEECHEN_COMPONENTS.getNamespaces),
    ];
}

/**
 * Loads a page module when configured.
 * @param {!Object} pageConfig
 * @return {!Promise<?Object>}
 */
async function loadPageModule(pageConfig) {
    if (!isNonEmptyString(pageConfig.SCRIPT)) {
        return null;
    }

    const module = await SEECHEN_RESOURCE.loadModule(pageConfig.SCRIPT);
    return module.default || module;
}

/**
 * Resolves the layout name for a route and page config.
 * @param {!Object} routeResult
 * @param {!Object} pageConfig
 * @return {string}
 */
function resolveLayoutName(routeResult, pageConfig) {
    return routeResult.layout || pageConfig.LAYOUT || routeResult.page;
}

/**
 * Resolves the region name for a route and page config.
 * @param {!Object} routeResult
 * @param {!Object} pageConfig
 * @return {string}
 */
function resolveRegionName(routeResult, pageConfig) {
    return routeResult.region ||
        pageConfig.REGION ||
        SEECHEN_WEBPAGE_CONFIG.PAGES.DEFAULT_REGION;
}

/** The page owns its state and cancellation. Modules only receive its signal. */
function createPage(pageName, config, region, controller) {
    const page = {
        config,
        region,
        controller,
        namespaces: getPageNamespaces(config),
        routeNamespaces: [],
        state: null,
        languageRefresh: null,
        ready: false,
    };

    const isActive = () => activePage === page && !controller.signal.aborted;
    page.lifecycleContext = {
        eventScope: config.EVENT_SCOPE || `PAGE:${pageName}`,
        regionName: region,
        signal: controller.signal,
        get state() {
            return page.state;
        },
        isActive,
        // Route controls can become visible before an animated navigation commits.
        loadRouteNamespaces(paths) {
            if (controller.signal.aborted) return;
            page.routeNamespaces = Object.keys(paths);
            if (isActive()) pageContext.I18N = [...page.namespaces, ...page.routeNamespaces];
            return Promise.all(Object.entries(paths).map(([name, path]) =>
                SEECHEN_I18N.loadNamespace(name, '', path),
            ));
        },
        updateRegion(nextVDom) {
            if (!isActive()) return null;
            return SEECHEN_REGION_MANAGER.update(region, nextVDom);
        },
        // Reuse the mounted template for synchronous section and filter updates.
        renderLayout(build) {
            if (!isActive()) return;
            const layout = build(cloneSeeChenObject(page.layout));
            SEECHEN_REGION_MANAGER.update(region, vDom.create(layout));
        },
    };
    return page;
}

/**
 * Updates a page region's observable loading state.
 * @param {string} regionName
 * @param {string} status
 */
function setPageStatus(regionName, status) {
    const root = SEECHEN_REGION_MANAGER.getRoot(regionName);
    const normalizedStatus = status.toLowerCase();

    root.dataset.seechenPageStatus = normalizedStatus;
    root.setAttribute(
        'aria-busy',
        String(status === PAGE_STATUS.LOADING),
    );
}

/**
 * Stops the current page before navigating to another page.
 * @param {boolean=} clearRegion
 * @return {!Promise<void>}
 */
function destroyCurrentPage(clearRegion = true) {
    // A newer navigation must wait for the same cleanup before reusing the region.
    if (activePage) {
        const page = activePage;
        activePage = null;
        pendingUnmount = unmountPage(page, clearRegion);
    }
    return pendingUnmount;
}

/** Releases the previous page before any successor can take ownership. */
async function unmountPage(page, clearRegion) {
    page.controller.abort();

    try {
        await page.module?.unmount?.(page.state, page.lifecycleContext);
    } catch (error) {
        logger.error(`Failed to unmount page: ${pageContext.CURRENT_ROUTE.page}`, error);
    } finally {
        EventAgent.clearScope(page.lifecycleContext.eventScope);
        pageContext.CURRENT_ROUTE = null;
        pageContext.I18N = [];
        setPageStatus(page.region, PAGE_STATUS.READY);
        if (clearRegion) {
            SEECHEN_REGION_MANAGER.clear(page.region);
        } else {
            retainedRegion = page.region;
        }
    }
}

/**
 * Loads the resources required to render a page shell.
 * @param {!Object} page
 * @param {!Object} routeResult
 * @return {!Promise<void>}
 */
async function preparePage(page, routeResult) {
    const {config, namespaces, lifecycleContext} = page;
    const layoutName = resolveLayoutName(routeResult, config);
    const [module, layout] = await Promise.all([
        loadPageModule(config),
        SEECHEN_LAYOUT.getPageLayout(layoutName, lifecycleContext.signal),
        SEECHEN_I18N.loadNamespaces(namespaces),
        config.STYLE && SEECHEN_RESOURCE.loadStyle(config.STYLE),
        ...(config.COMPONENTS || []).map(name => SEECHEN_COMPONENTS.register(name)),
    ]);

    page.module = module;
    page.layout = layout;
}

/**
 * Removes a previous page region after the next shell is ready to render.
 * @param {string} nextRegion
 */
function releaseRetainedRegion(nextRegion) {
    if (retainedRegion && retainedRegion !== nextRegion) {
        SEECHEN_REGION_MANAGER.clear(retainedRegion);
    }

    retainedRegion = '';
}

/** Keeps the page lifetime separate from a cancellable nested route update. */
function canUpdatePage(page, route, config, region) {
    return page?.ready &&
        page.config === config &&
        page.region === region &&
        page.module?.canUpdateRoute?.(pageContext.CURRENT_ROUTE, route, page.state);
}

/** Finish data and layout work while the current page is still readable. */
async function mountPage(page, routeResult, onCommit) {
    const {region, lifecycleContext} = page;
    const {signal} = lifecycleContext;
    const preparedLocale = SEECHEN_LANGUAGE.getLocale();
    await preparePage(page, routeResult);
    if (signal.aborted) return;

    page.state = await page.module?.load?.(routeResult, lifecycleContext) ?? null;
    if (signal.aborted) return;

    const namespaces = [...page.namespaces, ...page.routeNamespaces];
    if (preparedLocale !== SEECHEN_LANGUAGE.getLocale()) {
        await SEECHEN_I18N.loadNamespaces(namespaces);
        if (signal.aborted) return;
    }
    let layout = page.layout;
    if (page.module?.transformLayout) {
        layout = await page.module.transformLayout(
            cloneSeeChenObject(layout), routeResult, page.state, lifecycleContext,
        );
        if (signal.aborted) return;
    }

    const tree = vDom.create(layout);
    let mounted;
    const swap = async () => {
        if (signal.aborted) return false;
        await destroyCurrentPage(false);
        if (signal.aborted) return false;

        SEECHEN_REGION_MANAGER.render(region, tree);
        releaseRetainedRegion(region);
        activePage = page;
        pageContext.CURRENT_ROUTE = routeResult;
        pageContext.I18N = namespaces;
        setPageStatus(region, PAGE_STATUS.LOADING);
        window.scrollTo({top: routeResult.restore?.scrollY ?? 0, left: 0, behavior: 'instant'});
        updateDocumentMetadata(routeResult);
        onCommit?.();

        // Attach controls now. Secondary content must not hold the browser snapshot.
        mounted = page.module?.mount?.(routeResult, page.state, lifecycleContext);
        return true;
    };

    if (activePage?.region === region) {
        const root = SEECHEN_REGION_MANAGER.getRoot(region);
        await transitionPage(root, pageContext.CURRENT_ROUTE, routeResult, swap);
    } else {
        await swap();
    }
    await mounted;
}

/** Reuse the exported entry's head nodes, including after a history traversal. */
function updateDocumentMetadata(route) {
    const {SITE: site, LANGUAGE} = SEECHEN_WEBPAGE_CONTEXT;
    const shell = LANGUAGE.TRANSLATIONS[SEECHEN_LANGUAGE.getLocale()]?.SHELL;
    if (!site || !shell) return;
    const detail = activePage ? activePage.module?.metadata?.(route, activePage.state) : null;
    const {title, description, url, image, type} = pageMetadata({site, route, shell, detail});
    document.title = title;
    function set(tag, field, key, value) {
        let node = document.head.querySelector(`${tag}[${field}="${key}"]`);
        if (!value) {
            node?.remove();
            return;
        }
        if (!node) {
            node = document.createElement(tag);
            node.setAttribute(field, key);
            document.head.append(node);
        }
        node.setAttribute(tag === 'link' ? 'href' : 'content', value);
    }
    set('meta', 'name', 'description', description);
    set('link', 'rel', 'canonical', url);
    for (const [key, value] of Object.entries({title, description, url, image, type})) {
        set('meta', 'property', 'og:' + key, value);
    }
}

/**
 * Rebuilds the active page from its original layout and current state.
 * @param {!Object} change
 * @return {!Promise<void>}
 */
async function refreshActivePageLanguage(change) {
    const page = activePage;

    if (!page?.ready) return;
    page.languageRefresh?.abort();
    page.languageRefresh = new AbortController();
    const signal = AbortSignal.any([page.controller.signal, page.languageRefresh.signal]);
    const refreshContext = {...page.lifecycleContext, signal};
    const route = pageContext.CURRENT_ROUTE;
    const stillCurrent = () => !signal.aborted && page.lifecycleContext.isActive() &&
        pageContext.CURRENT_ROUTE === route && SEECHEN_LANGUAGE.getLocale() === change.locale;

    let nextLayout = cloneSeeChenObject(page.layout);

    if (page.module?.transformLayout) {
        try {
            nextLayout = await page.module.transformLayout(nextLayout, route, page.state, refreshContext);
        } catch (error) {
            if (signal.aborted) return;
            throw error;
        }
    }

    if (!stillCurrent()) return;

    page.lifecycleContext.updateRegion(vDom.create(nextLayout));

    if (page.module?.refreshLanguage) {
        await page.module.refreshLanguage(change, page.state, refreshContext);
    }

    if (!stillCurrent()) return;

    updateDocumentMetadata(route);
    logger.info(`Page language refreshed: ${route.page}`);
}

/** Starts an isolated active-page refresh after a language event. */
function handleLanguageChange(change) {
    // The pending navigation will refresh its own final state before becoming ready.
    if (pendingNavigation) return;
    if (!activePage && pageContext.CURRENT_ROUTE) {
        updateDocumentMetadata(pageContext.CURRENT_ROUTE);
        return;
    }
    refreshActivePageLanguage(change).catch((error) => {
        logger.error('Failed to refresh the active page language.', error);
    });
}

export const SEECHEN_PAGE_MANAGER = {
    /** Registers the application-level language subscription once. */
    initialize() {
        if (languageCleanup) {
            return;
        }

        languageCleanup = SEECHEN_LANGUAGE.subscribe(
            handleLanguageChange,
            {
                sender: 'PageManager',
                scope: 'APP:PAGE_MANAGER',
            },
        );
    },

    /**
     * Commits a visible shell or completed in-place update. Only the current
     * navigation can report a failure to the application.
     * @param {!Object} routeResult
     * @param {Function=} onCommit
     * @return {!Promise<boolean>} False when superseded or destroyed.
     */
    async navigate(routeResult, onCommit) {
        pendingNavigation?.abort();
        activePage?.languageRefresh?.abort();
        const navigation = new AbortController();
        pendingNavigation = navigation;
        const {signal} = navigation;
        let locale = SEECHEN_LANGUAGE.getLocale();

        try {
            const config = getPageConfig(routeResult.page);
            const region = resolveRegionName(routeResult, config);
            setPageStatus(region, PAGE_STATUS.LOADING);

            const page = activePage;
            if (canUpdatePage(page, routeResult, config, region)) {
                const state = await page.module.updateRoute(
                    pageContext.CURRENT_ROUTE,
                    routeResult,
                    page.state,
                    page.lifecycleContext,
                    signal,
                );
                if (signal.aborted) {
                    return false;
                }

                page.state = state;
                pageContext.CURRENT_ROUTE = routeResult;
                updateDocumentMetadata(routeResult);
                onCommit?.();
            } else {
                // A successfully mounted page keeps this controller until unmount.
                const next = createPage(routeResult.page, config, region, navigation);
                await mountPage(next, routeResult, onCommit);
                if (signal.aborted) {
                    return false;
                }

                next.ready = true;
            }

            while (locale !== SEECHEN_LANGUAGE.getLocale()) {
                locale = SEECHEN_LANGUAGE.getLocale();
                await SEECHEN_I18N.loadNamespaces(pageContext.I18N, locale);
                if (signal.aborted) return false;
                await refreshActivePageLanguage({locale});
                if (signal.aborted) return false;
            }
            setPageStatus(region, PAGE_STATUS.READY);
            logger.info(`Page rendered: ${routeResult.page}`);
            return true;
        } catch (error) {
            if (pendingNavigation !== navigation) {
                return false;
            }

            navigation.abort();
            await destroyCurrentPage();
            if (pendingNavigation !== navigation) {
                return false;
            }

            pageContext.CURRENT_ROUTE = routeResult;
            updateDocumentMetadata(routeResult);
            throw error;
        } finally {
            if (pendingNavigation === navigation) {
                pendingNavigation = null;
            }
        }
    },

    /** Shows a self-contained error view without mounting a failed page. */
    renderError(region, panel) {
        releaseRetainedRegion(region);
        SEECHEN_REGION_MANAGER.replace(region, panel);
        setPageStatus(region, PAGE_STATUS.ERROR);
        retainedRegion = region;
    },

    /**
     * Destroys the current page lifecycle.
     * @return {!Promise<void>}
     */
    async destroy() {
        pendingNavigation?.abort();
        pendingNavigation = null;
        await destroyCurrentPage();
        pageContext.CURRENT_ROUTE = null;
        languageCleanup?.();
        languageCleanup = null;

        if (retainedRegion) {
            SEECHEN_REGION_MANAGER.clear(retainedRegion);
            retainedRegion = '';
        }
    },
};
