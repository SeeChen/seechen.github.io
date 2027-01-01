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
 * @fileoverview Travel page lifecycle and nested route transitions.
 */

import { router } from '../core/route.js';
import { getTravelPath } from '../components/travel-presentation.js';
import { mountSeeChenTravelGallery } from
    '../components/travel-gallery.js';
import { mountSeeChenTravelMap } from '../components/travel-map.js';
import { loadTravelPage } from '../repositories/travel-page-repository.js';
import {
    attachTravelHud,
    getTraceLink,
    populateTravelLayout,
    updateMapLocation,
    updateTraceLinks,
} from '../components/travel-hud.js';
import { logger } from '../util/logger.js';

/** Declare route-specific translations while the repository prepares the view. */
function loadTravelState(route, lifecycleContext, signal, previous) {
    return loadTravelPage(route.params, {
        signal,
        previous,
        onArea(area) {
            return lifecycleContext.loadRouteNamespaces(
                area ? {[`TRAVEL_${area.ID}`]: area.I18N_PATH} : {},
            );
        },
    });
}

export default {
    metadata(route, {location, photoId, galleryFailed}) {
        if (!location.valid || galleryFailed || (route.params.photoId && !photoId)) return null;
        return {path: getTravelPath(location.area, location.subdivision, photoId)};
    },

    /**
     * Loads Travel geography and resolves human-readable route aliases.
     * @param {!Object} routeResult
     * @param {!Object} lifecycleContext
     * @return {!Promise<!Object>}
     */
    async load(routeResult, lifecycleContext) {
        return loadTravelState(routeResult, lifecycleContext, lifecycleContext.signal);
    },

    transformLayout: populateTravelLayout,

    /**
     * Registers Travel HUD interactions after the page is committed.
     * @param {!Object} routeResult
     * @param {!Object} pageState
     * @param {!Object} lifecycleContext
     */
    async mount(routeResult, pageState, lifecycleContext) {
        const root = lifecycleContext.isActive() ?
            document.querySelector('[data-seechen-page="travel"]') :
            null;

        if (!root) {
            throw new Error('Mounted Travel page root was not found.');
        }

        const mapRoot = root.querySelector('[data-seechen-travel-map]');
        const mapCanvas = root.querySelector(
            '[data-seechen-travel-map-canvas]',
        );

        if (!mapRoot || !mapCanvas) {
            throw new Error('Mounted Travel map elements were not found.');
        }

        const view = {};
        pageState.view = view;
        view.title = attachTravelHud(root, lifecycleContext, view);

        const galleryRoot = root.querySelector(
            '[data-seechen-travel-gallery]',
        );

        if (!galleryRoot) {
            throw new Error('Mounted Travel gallery element was not found.');
        }

        view.gallery = mountSeeChenTravelGallery({
            root: galleryRoot,
            pageRoot: root,
            onNavigate(path, options) {
                return router.navigate(path, options);
            },
            onBack(path) {
                return router.back(path);
            },
            onRetry() {
                return router.navigate(router.currentPath(), {replace: true});
            },
        });
        view.map = mountSeeChenTravelMap({
            root: mapRoot,
            canvas: mapCanvas,
            mapData: pageState.mapData,
            geography: pageState.geography,
            location: pageState.location,
            worldCatalog: pageState.worldCatalog,
            areaCatalog: pageState.areaCatalog,
            onPreview(namespace, titleKey) {
                if (titleKey) {
                    view.title?.preview(namespace, titleKey);
                } else {
                    view.title?.restore();
                }
            },
            onNavigate(path) {
                return router.navigate(path);
            },
        });
        updateMapLocation(root, pageState);
        await updateTraceLinks(root, pageState);
        await view.gallery.update(pageState, lifecycleContext.signal);
        logger.debug('Travel page mounted with Canvas map renderer.');
    },

    /**
     * Keeps one Travel Canvas mounted across its nested routes.
     * @param {!Object} previousRoute
     * @param {!Object} nextRoute
     * @return {boolean}
     */
    canUpdateRoute(previousRoute, nextRoute) {
        return previousRoute.page === 'TRAVEL' && nextRoute.page === 'TRAVEL';
    },

    /**
     * Loads and presents a nested Travel route without remounting the page.
     * @param {!Object} previousRoute
     * @param {!Object} nextRoute
     * @param {!Object} pageState
     * @param {!Object} lifecycleContext
     * @param {!AbortSignal} signal
     * @return {!Promise<!Object>}
     */
    async updateRoute(
        previousRoute,
        nextRoute,
        pageState,
        lifecycleContext,
        signal,
    ) {
        const root = document.querySelector('[data-seechen-page="travel"]');
        root.querySelector('.seechen-travel__notice-dialog[open]')?.close();

        const nextState = await loadTravelState(
            nextRoute, lifecycleContext, signal, pageState,
        );

        if (signal.aborted || !lifecycleContext.isActive()) {
            return pageState;
        }

        const {view} = pageState;
        nextState.view = view;
        const isSameArea =
            pageState.location.area?.ID &&
            pageState.location.area.ID === nextState.location.area?.ID;

        await Promise.all([
            view.map.update({
                mapData: nextState.mapData,
                geography: nextState.geography,
                location: nextState.location,
                worldCatalog: nextState.worldCatalog,
                areaCatalog: nextState.areaCatalog,
            }, signal),
            view.gallery.update(nextState, signal),
            updateTraceLinks(root, nextState, !isSameArea, signal),
        ]);

        if (signal.aborted || !lifecycleContext.isActive()) {
            return pageState;
        }

        updateMapLocation(root, nextState);
        return nextState;
    },

    /**
     * Refreshes dynamically loaded Travel HUD translations.
     * @param {!Object} change
     * @param {!Object} pageState
     */
    async refreshLanguage(change, pageState, {signal}) {
        const {view} = pageState;
        const root = document.querySelector('[data-seechen-page="travel"]');

        if (root) {
            updateMapLocation(root, pageState);
            await updateTraceLinks(root, pageState);
            if (signal.aborted) return;
            view.gallery.refreshLanguage();
            const focused = getTraceLink(document.activeElement, root);
            if (focused) {
                view.title?.preview(
                    focused.dataset.seechenTravelNamespace,
                    focused.dataset.seechenTravelTitleKey,
                );
            }
        }
    },

    /** Releases page-owned Travel interactions. */
    unmount(state) {
        state?.view?.gallery?.destroy();
        state?.view?.map?.destroy();
    },
};
