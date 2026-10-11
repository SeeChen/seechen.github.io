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
 * @fileoverview Travel page lifecycle, geography state, and map HUD.
 */

import { router } from '../core/route.js';
import { vDom } from '../core/vDom.js';
import { mountSeeChenTravelGallery } from
    '../components/travel-gallery.js';
import { mountSeeChenTravelMap } from '../components/travel-map.js';
import { SeeChenTravelMapRepository } from '../repositories/travel-map-repository.js';
import {
    resolveTravelRoute,
    SeeChenTravelAreaRepository,
    SeeChenTravelRepository,
} from '../repositories/travel-repository.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';
import {
    findSeeChenLayoutSlot,
    setSeeChenLayoutSlotChildren,
} from '../util/layout.js';
import { logger } from '../util/logger.js';
import { isNonEmptyString } from '../util/type.js';

const BACK_ACTION             = 'travel-back';
const BACK_SLOT               = 'travel-back';
const GALLERY_SLOT            = 'travel-gallery';
const MAP_NOTICE_ACTION       = 'open-map-notice';
const MAP_CANVAS_SLOT         = 'travel-map-canvas';
const MAP_SLOT                = 'travel-map';
const NOTICE_SLOT             = 'travel-notice';
const TITLE_SLOT              = 'travel-title';
const TRACE_SLOT              = 'travel-trace';
const TRACE_INDICATOR_CLASS   = 'seechen-travel__trace-indicator';
const TRACE_LINK_SELECTOR     = '[data-seechen-travel-route]';
const TRACE_ENTRY_DURATION_MS = 900;
const TRACE_EXIT_DURATION_MS  = 280;
const TRACE_STAGGER_MS        = 70;
const TITLE_RESTORE_DELAY_MS  = 100;
const PHOTO_ID_PATTERN        = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

let interactionCleanup = null;
let galleryController = null;
let mapController = null;
let routeUpdateController = null;
let titleController = null;

/**
 * Resolves a route photo only after its subdivision index is available.
 * @param {*} rawPhotoId
 * @param {!Object} location
 * @param {?Object} galleryFilters
 * @return {string}
 */
function resolvePhotoId(rawPhotoId, location, galleryFilters) {
    if (!rawPhotoId) {
        return '';
    }

    if (
        !isNonEmptyString(rawPhotoId) ||
        !PHOTO_ID_PATTERN.test(rawPhotoId) ||
        !location.valid ||
        !location.subdivision ||
        !galleryFilters?.itemsById.has(rawPhotoId)
    ) {
        logger.warn(`Travel photo route could not be resolved: ${rawPhotoId}`);
        return '';
    }

    return rawPhotoId;
}

/**
 * Gets the i18n key shown by the committed map location.
 * @param {!Object} location
 * @return {string}
 */
function getLocationTitleKey(location) {
    if (!location.valid) {
        return location.reason === 'AREA_NOT_FOUND' ?
            'MAP_INVALID_AREA' :
            'MAP_INVALID_SUBDIVISION';
    }

    if (location.subdivision) {
        return location.subdivision.NAME_KEY;
    }

    if (location.area) {
        return location.area.NAME_KEY;
    }

    return 'MAP_WORLD';
}

/**
 * Gets the translation namespace for one committed location.
 * @param {!Object} location
 * @return {string}
 */
function getLocationNamespace(location) {
    return location.subdivision && location.area ?
        `TRAVEL_${location.area.ID}` :
        'TRAVEL';
}

/**
 * Creates one route fallback link for the map HUD.
 * @param {string} routePath
 * @param {string} titleKey
 * @param {boolean} isCurrent
 * @param {string=} areaId
 * @return {!Object}
 */
function createTraceLinkLayout(
    routePath,
    titleKey,
    isCurrent,
    areaId = '',
    namespace = 'TRAVEL',
) {
    const classNames = ['seechen-travel__trace-link'];
    const props = {
        class: '',
        href: routePath,
        'data-seechen-route': routePath,
        'data-seechen-travel-route': routePath,
        'data-seechen-travel-title-key': titleKey,
        'data-seechen-travel-namespace': namespace,
    };

    if (areaId) {
        props['data-seechen-travel-area'] = areaId;
    }

    if (isCurrent) {
        classNames.push('seechen-travel__trace-link--current');
        props['aria-current'] = 'location';
    }

    props.class = classNames.join(' ');

    return {
        tag: 'a',
        props,
        lang: namespace,
        children: [titleKey],
    };
}

/**
 * Creates the links relevant to the current route level.
 * @param {!Object} pageState
 * @return {!Array<!Object>}
 */
function createTraceLinks(pageState) {
    const {
        areaCatalog,
        geography,
        location,
        worldCatalog,
    } = pageState;

    if (!location.area) {
        return geography.areas
            .filter((area) => {
                return (
                    worldCatalog.areasById.get(area.ID)?.PHOTO_COUNT || 0
                ) > 0;
            })
            .map((area) => {
                return createTraceLinkLayout(
                    `/travel/${area.ID}`,
                    area.NAME_KEY,
                    false,
                    area.ID,
                );
            });
    }

    const subdivisionLinks = location.area.SUBDIVISIONS
        .filter((subdivision) => {
            const catalogEntry = areaCatalog?.subdivisionsById.get(
                subdivision.ID,
            );

            return (catalogEntry?.PHOTO_COUNT || 0) > 0;
        })
        .map((subdivision) => {
            return createTraceLinkLayout(
                `/travel/${location.area.ID}/${subdivision.SLUG}`,
                subdivision.NAME_KEY,
                subdivision.ID === location.subdivision?.ID,
                '',
                `TRAVEL_${location.area.ID}`,
            );
        });

    return subdivisionLinks;
}

/**
 * Applies canonical Travel state to the page-owned layout clone.
 * @param {!Object} layout
 * @param {!Object} pageState
 * @return {!Object}
 */
function populateTravelLayout(layout, pageState) {
    const back = findSeeChenLayoutSlot(layout, BACK_SLOT);
    const gallery = findSeeChenLayoutSlot(layout, GALLERY_SLOT);
    const map = findSeeChenLayoutSlot(layout, MAP_SLOT);
    const mapCanvas = findSeeChenLayoutSlot(layout, MAP_CANVAS_SLOT);
    const notice = findSeeChenLayoutSlot(layout, NOTICE_SLOT);
    const title = findSeeChenLayoutSlot(layout, TITLE_SLOT);
    const trace = findSeeChenLayoutSlot(layout, TRACE_SLOT);

    if (
        !back ||
        !gallery ||
        !map ||
        !mapCanvas ||
        !notice ||
        !title ||
        !trace
    ) {
        throw new Error('Required Travel HUD layout slot not found.');
    }

    map.props['aria-label'] = SEECHEN_I18N.t(
        'TRAVEL',
        'MAP_ARIA_LABEL',
    );
    mapCanvas.props['aria-label'] = SEECHEN_I18N.t(
        'TRAVEL',
        'MAP_CANVAS_ARIA_LABEL',
    );
    back.props['aria-label'] = SEECHEN_I18N.t('TRAVEL', 'MAP_BACK');
    back.props['aria-hidden'] = pageState.location.area ?
        'false' :
        'true';
    back.props.tabindex = pageState.location.area ? '0' : '-1';
    back.props.title = SEECHEN_I18N.t('TRAVEL', 'MAP_BACK');
    notice.props['aria-label'] = SEECHEN_I18N.t(
        'TRAVEL',
        'MAP_NOTICE_ARIA_LABEL',
    );
    notice.props.title = SEECHEN_I18N.t(
        'TRAVEL',
        'MAP_NOTICE_ACTION',
    );
    title.lang = getLocationNamespace(pageState.location);
    title.children = [getLocationTitleKey(pageState.location)];
    trace.props['aria-label'] = SEECHEN_I18N.t(
        'TRAVEL',
        'MAP_TRACE_ARIA_LABEL',
    );
    layout.props['data-seechen-travel-view'] =
        pageState.location.view.toLowerCase();

    if (pageState.location.area) {
        layout.props['data-seechen-area-id'] = pageState.location.area.ID;
    }

    if (pageState.location.subdivision) {
        layout.props['data-seechen-subdivision-id'] =
            pageState.location.subdivision.ID;
    }

    setSeeChenLayoutSlotChildren(
        layout,
        TRACE_SLOT,
        createTraceLinks(pageState),
    );

    return layout;
}

/**
 * Gets a delegated trace link from an interaction target.
 * @param {*} target
 * @param {!Element} root
 * @return {?Element}
 */
function getTraceLink(target, root) {
    if (!(target instanceof Element)) {
        return null;
    }

    const link = target.closest(TRACE_LINK_SELECTOR);
    return link && root.contains(link) ? link : null;
}

/**
 * Checks whether an interaction stays within the same delegated link.
 * @param {!Element} link
 * @param {*} relatedTarget
 * @return {boolean}
 */
function containsRelatedTarget(link, relatedTarget) {
    return relatedTarget instanceof Node && link.contains(relatedTarget);
}

/**
 * Updates the visual title without committing route state.
 * @param {!Element} root
 * @param {string} namespace
 * @param {string} titleKey
 */
function previewTitle(root, namespace, titleKey) {
    const title = root.querySelector('[data-seechen-travel-title]');

    if (!title || !isNonEmptyString(titleKey)) {
        return;
    }

    const nextTitle = SEECHEN_I18N.t(namespace, titleKey);

    if (title.textContent === nextTitle) {
        return;
    }

    title.textContent = nextTitle;

    if (
        typeof title.animate === 'function' &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
        title.animate(
            [
                {
                    opacity: 0.35,
                    transform: 'translateY(0.25rem)',
                },
                {
                    opacity: 1,
                    transform: 'translateY(0)',
                },
            ],
            {
                duration: 180,
                easing: 'ease-out',
            },
        );
    }
}

/**
 * Restores the title owned by committed route state.
 * @param {!Element} root
 * @param {!Object} pageState
 */
function restoreCommittedTitle(root, pageState) {
    previewTitle(
        root,
        getLocationNamespace(pageState.location),
        getLocationTitleKey(pageState.location),
    );
}

/**
 * Registers delegated HUD interactions for one mounted Travel page.
 * @param {!Element} root
 * @param {!Object} pageState
 */
function registerInteractions(root, pageState) {
    interactionCleanup?.();

    let titleRestoreTimerId = null;
    const cancelTitleRestore = () => {
        if (titleRestoreTimerId === null) {
            return;
        }

        window.clearTimeout(titleRestoreTimerId);
        titleRestoreTimerId = null;
    };
    const scheduleTitleRestore = () => {
        cancelTitleRestore();
        titleRestoreTimerId = window.setTimeout(() => {
            titleRestoreTimerId = null;
            restoreCommittedTitle(root, pageState);
        }, TITLE_RESTORE_DELAY_MS);
    };
    const handlePointerOver = (event) => {
        const link = getTraceLink(event.target, root);

        if (!link || containsRelatedTarget(link, event.relatedTarget)) {
            return;
        }

        cancelTitleRestore();
        previewTitle(
            root,
            link.dataset.seechenTravelNamespace || 'TRAVEL',
            link.dataset.seechenTravelTitleKey,
        );
    };
    const handlePointerOut = (event) => {
        const link = getTraceLink(event.target, root);

        if (!link || containsRelatedTarget(link, event.relatedTarget)) {
            return;
        }

        scheduleTitleRestore();
    };
    const handleFocusIn = (event) => {
        const link = getTraceLink(event.target, root);

        if (link) {
            cancelTitleRestore();
            previewTitle(
                root,
                link.dataset.seechenTravelNamespace || 'TRAVEL',
                link.dataset.seechenTravelTitleKey,
            );
        }
    };
    const handleFocusOut = (event) => {
        const link = getTraceLink(event.target, root);

        if (link && !containsRelatedTarget(link, event.relatedTarget)) {
            scheduleTitleRestore();
        }
    };
    const handleClick = (event) => {
        if (!(event.target instanceof Element)) {
            return;
        }

        const action = event.target.closest('[data-seechen-action]');

        if (action?.dataset.seechenAction === MAP_NOTICE_ACTION) {
            logger.info(
                'Travel map notice requested; Dialog presentation is reserved.',
            );
            return;
        }

        if (action?.dataset.seechenAction === BACK_ACTION) {
            const path = pageState.location.subdivision &&
                pageState.location.area ?
                `/travel/${pageState.location.area.ID}` :
                '/travel';

            router.back(path).catch((error) => {
                logger.error('Travel back navigation failed.', error);
            });
            return;
        }

        if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }

        const link = getTraceLink(event.target, root);

        if (!link) {
            return;
        }

        event.preventDefault();
        const path = link.dataset.seechenRoute;

        if (mapController?.navigate(path)) {
            return;
        }

        router.navigate(path).catch((error) => {
            logger.error('Travel trace navigation failed.', error);
        });
    };

    root.addEventListener('pointerover', handlePointerOver);
    root.addEventListener('pointerout', handlePointerOut);
    root.addEventListener('focusin', handleFocusIn);
    root.addEventListener('focusout', handleFocusOut);
    root.addEventListener('click', handleClick);

    interactionCleanup = () => {
        cancelTitleRestore();
        root.removeEventListener('pointerover', handlePointerOver);
        root.removeEventListener('pointerout', handlePointerOut);
        root.removeEventListener('focusin', handleFocusIn);
        root.removeEventListener('focusout', handleFocusOut);
        root.removeEventListener('click', handleClick);
        interactionCleanup = null;
    };

    return {
        preview(namespace, titleKey) {
            cancelTitleRestore();
            previewTitle(root, namespace, titleKey);
        },
        restore() {
            scheduleTitleRestore();
        },
    };
}

/**
 * Loads one route's geography, lazy country catalog, and gallery index.
 * @param {!Object} routeResult
 * @param {!AbortSignal} signal
 * @param {?Object=} previousState
 * @return {!Promise<!Object>}
 */
async function loadTravelState(routeResult, signal, previousState = null) {
    const geographyPath = routeResult.data?.GEOGRAPHY;

    if (!isNonEmptyString(geographyPath)) {
        throw new Error('Travel route requires DATA.GEOGRAPHY.');
    }

    const repository = new SeeChenTravelRepository(geographyPath);
    const geography = previousState?.geography ||
        await repository.load({signal});
    const location = resolveTravelRoute(geography, routeResult.params);
    const boundaryPath = location.valid && location.area ?
        location.area.BOUNDARY :
        geography.worldBoundary;
    const mapRepository = new SeeChenTravelMapRepository();
    const areaRepository = new SeeChenTravelAreaRepository();
    const worldCatalog = previousState?.worldCatalog ||
        await areaRepository.loadWorld(geography, {signal});
    let areaCatalog = null;
    let gallery = null;
    let galleryFilters = null;
    let galleryPage = null;

    if (location.valid && location.area) {
        await SEECHEN_I18N.loadNamespace(
            `TRAVEL_${location.area.ID}`,
            '',
            location.area.I18N_PATH,
        );
        const isSameArea =
            previousState?.location.area?.ID === location.area.ID;

        areaCatalog = isSameArea ?
            previousState.areaCatalog :
            await areaRepository.loadArea(location.area, {signal});

        if (location.subdivision) {
            const isSameSubdivision =
                previousState?.location.subdivision?.ID ===
                location.subdivision.ID;

            if (isSameSubdivision) {
                gallery = previousState.gallery;
                galleryFilters = previousState.galleryFilters;
                galleryPage = previousState.galleryPage;
            } else {
                gallery = await areaRepository.loadGallery(
                    location.subdivision,
                    areaCatalog,
                    {signal},
                );

                if (gallery) {
                    [galleryFilters, galleryPage] = await Promise.all([
                        areaRepository.loadGalleryFilters(gallery, {signal}),
                        gallery.pages.length > 0 ?
                            areaRepository.loadGalleryPage(
                                gallery,
                                1,
                                {signal},
                            ) :
                            null,
                    ]);
                }
            }
        }
    }

    const photoId = resolvePhotoId(
        routeResult.params?.photoId,
        location,
        galleryFilters,
    );

    const mapData = previousState?.boundaryPath === boundaryPath ?
        previousState.mapData :
        await mapRepository.load(boundaryPath, {signal});

    if (!location.valid) {
        logger.warn(
            `Travel route could not be resolved: ${routeResult.originalPath}`,
        );
    } else {
        const areaId = location.area?.ID || 'WORLD';
        const subdivisionId = location.subdivision?.ID || '';
        const locationId = subdivisionId ?
            `${areaId}/${subdivisionId}` :
            areaId;

        logger.info(`Travel route resolved: ${locationId}`);
    }

    return {
        geography,
        location,
        boundaryPath,
        mapData,
        worldCatalog,
        areaCatalog,
        gallery,
        galleryFilters,
        galleryPage,
        photoId,
    };
}

/**
 * Replaces MY TRACE with the original staggered entry rhythm.
 * @param {!Element} trace
 * @param {!Array<!Object>} linkLayouts
 * @param {boolean} animate
 * @return {!Promise<void>}
 */
async function updateTrace(trace, linkLayouts, animate) {
    const reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
    ).matches;
    const oldLinks = [...trace.querySelectorAll(TRACE_LINK_SELECTOR)];

    trace.getAnimations({subtree: true}).forEach((animation) => {
        animation.cancel();
    });

    if (animate && !reducedMotion && oldLinks.length > 0) {
        await Promise.all(oldLinks.map((link) => {
            return link.animate(
                [
                    {opacity: 1},
                    {opacity: 0},
                ],
                {
                    duration: TRACE_EXIT_DURATION_MS,
                    easing: 'ease-in',
                    fill: 'forwards',
                },
            ).finished.catch(() => undefined);
        }));
    }

    const links = linkLayouts.map((layout) => {
        return vDom.render(vDom.create(layout));
    });
    const indicator = document.createElement('span');

    indicator.className = TRACE_INDICATOR_CLASS;
    indicator.setAttribute('aria-hidden', 'true');
    trace.replaceChildren(indicator, ...links);
    updateTraceIndicator(trace, false);

    if (!animate || reducedMotion) {
        return;
    }

    await Promise.all(links.map((link, index) => {
        return link.animate(
            [
                {
                    opacity: 0,
                    transform: 'translateX(2rem)',
                },
                {
                    opacity: 1,
                    transform: 'translateX(0)',
                },
            ],
            {
                delay: index * TRACE_STAGGER_MS,
                duration: TRACE_ENTRY_DURATION_MS,
                easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
                fill: 'both',
            },
        ).finished.catch(() => undefined);
    }));
}

/**
 * Moves the shared trace selection without rebuilding its links.
 * @param {!Element} trace
 * @param {boolean=} animate
 */
function updateTraceIndicator(trace, animate = true) {
    const indicator = trace.querySelector(`.${TRACE_INDICATOR_CLASS}`);
    const current = trace.querySelector(
        '.seechen-travel__trace-link--current',
    );

    if (!indicator) {
        return;
    }

    if (!current) {
        indicator.dataset.seechenVisible = 'false';
        return;
    }

    if (!animate) {
        indicator.style.transition = 'none';
    }

    indicator.style.width = `${current.offsetWidth}px`;
    indicator.style.height = `${current.offsetHeight}px`;
    indicator.style.transform =
        `translate(${current.offsetLeft}px, ${current.offsetTop}px)`;
    indicator.dataset.seechenVisible = 'true';

    if (!animate) {
        window.requestAnimationFrame(() => {
            indicator.style.removeProperty('transition');
        });
    }
}

/**
 * Applies one same-country route selection to the existing trace links.
 * @param {!Element} trace
 * @param {!Array<!Object>} linkLayouts
 * @return {boolean}
 */
function updateTraceSelection(trace, linkLayouts) {
    const links = [...trace.querySelectorAll(TRACE_LINK_SELECTOR)];
    const layoutsByRoute = new Map(
        linkLayouts.map((layout) => {
            return [layout.props['data-seechen-travel-route'], layout];
        }),
    );

    if (
        links.length !== linkLayouts.length ||
        links.some((link) => {
            return !layoutsByRoute.has(link.dataset.seechenTravelRoute);
        })
    ) {
        return false;
    }

    links.forEach((link) => {
        const layout = layoutsByRoute.get(link.dataset.seechenTravelRoute);
        const isCurrent = layout.props['aria-current'] === 'location';

        link.classList.toggle(
            'seechen-travel__trace-link--current',
            isCurrent,
        );

        if (isCurrent) {
            link.setAttribute('aria-current', 'location');
        } else {
            link.removeAttribute('aria-current');
        }
    });
    updateTraceIndicator(trace);
    return true;
}

/**
 * Updates route-owned HUD without replacing the mounted map.
 * @param {!Element} root
 * @param {!Object} pageState
 * @param {{animateTrace: boolean=, preserveTrace: boolean=}=} options
 * @return {!Promise<void>}
 */
async function updateTravelHud(root, pageState, options = {}) {
    const back = root.querySelector('[data-seechen-action="travel-back"]');
    const title = root.querySelector('[data-seechen-travel-title]');
    const trace = root.querySelector('[data-seechen-slot="travel-trace"]');

    if (!back || !title || !trace) {
        throw new Error('Mounted Travel HUD elements were not found.');
    }

    const location = pageState.location;

    title.textContent = SEECHEN_I18N.t(
        getLocationNamespace(location),
        getLocationTitleKey(location),
    );
    back.setAttribute(
        'aria-hidden',
        location.area ? 'false' : 'true',
    );
    back.tabIndex = location.area ? 0 : -1;
    root.dataset.seechenTravelView = location.view.toLowerCase();

    if (location.area) {
        root.dataset.seechenAreaId = location.area.ID;
    } else {
        delete root.dataset.seechenAreaId;
    }

    if (location.subdivision) {
        root.dataset.seechenSubdivisionId = location.subdivision.ID;
    } else {
        delete root.dataset.seechenSubdivisionId;
    }

    const traceLayouts = createTraceLinks(pageState);
    const wasUpdatedInPlace = options.preserveTrace === true &&
        updateTraceSelection(trace, traceLayouts);

    if (!wasUpdatedInPlace) {
        await updateTrace(
            trace,
            traceLayouts,
            options.animateTrace === true,
        );
    }
}

export default {
    /**
     * Loads Travel geography and resolves human-readable route aliases.
     * @param {!Object} routeResult
     * @param {!Object} lifecycleContext
     * @return {!Promise<!Object>}
     */
    async load(routeResult, lifecycleContext) {
        return loadTravelState(routeResult, lifecycleContext.signal);
    },

    /**
     * Injects resolved Travel state into the JSON layout.
     * @param {!Object} layout
     * @param {!Object} routeResult
     * @param {!Object} pageState
     * @return {!Object}
     */
    transformLayout(layout, routeResult, pageState) {
        return populateTravelLayout(layout, pageState);
    },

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

        titleController = registerInteractions(root, pageState);

        const galleryRoot = root.querySelector(
            '[data-seechen-travel-gallery]',
        );

        if (!galleryRoot) {
            throw new Error('Mounted Travel gallery element was not found.');
        }

        galleryController?.destroy();
        galleryController = mountSeeChenTravelGallery({
            root: galleryRoot,
            pageRoot: root,
            onNavigate(path, options) {
                return router.navigate(path, options);
            },
            onBack(path) {
                return router.back(path);
            },
        });
        mapController?.destroy();
        mapController = mountSeeChenTravelMap({
            root: mapRoot,
            canvas: mapCanvas,
            mapData: pageState.mapData,
            geography: pageState.geography,
            location: pageState.location,
            worldCatalog: pageState.worldCatalog,
            areaCatalog: pageState.areaCatalog,
            onPreview(namespace, titleKey) {
                if (titleKey) {
                    titleController?.preview(namespace, titleKey);
                } else {
                    titleController?.restore();
                }
            },
            onNavigate(path) {
                return router.navigate(path);
            },
        });
        await updateTravelHud(root, pageState);
        await galleryController.update(pageState);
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
     * @return {!Promise<!Object>}
     */
    async updateRoute(
        previousRoute,
        nextRoute,
        pageState,
        lifecycleContext,
    ) {
        routeUpdateController?.abort();
        routeUpdateController = new AbortController();
        const controller = routeUpdateController;
        let nextState;

        try {
            nextState = await loadTravelState(
                nextRoute,
                controller.signal,
                pageState,
            );
        } catch (error) {
            if (controller.signal.aborted) {
                return pageState;
            }

            throw error;
        }

        if (
            controller.signal.aborted ||
            !lifecycleContext.isActive()
        ) {
            return pageState;
        }

        const root = document.querySelector('[data-seechen-page="travel"]');
        const isSameArea =
            pageState.location.area?.ID &&
            pageState.location.area.ID === nextState.location.area?.ID;
        const trace = root?.querySelector(
            '[data-seechen-slot="travel-trace"]',
        );
        let traceUpdate = Promise.resolve();

        if (trace) {
            if (isSameArea) {
                updateTraceSelection(trace, createTraceLinks(nextState));
            } else {
                traceUpdate = updateTrace(
                    trace,
                    createTraceLinks(nextState),
                    true,
                );
            }
        }

        await Promise.all([
            mapController.update({
                mapData: nextState.mapData,
                geography: nextState.geography,
                location: nextState.location,
                worldCatalog: nextState.worldCatalog,
                areaCatalog: nextState.areaCatalog,
            }),
            galleryController?.update(nextState),
            traceUpdate,
        ]);

        if (
            controller.signal.aborted ||
            !lifecycleContext.isActive()
        ) {
            return pageState;
        }

        if (!root) {
            return pageState;
        }

        await updateTravelHud(root, nextState, {
            animateTrace: false,
            preserveTrace: Boolean(trace),
        });
        titleController = registerInteractions(root, nextState);
        return nextState;
    },

    /**
     * Refreshes dynamically loaded Travel HUD translations.
     * @param {!Object} change
     * @param {!Object} pageState
     */
    async refreshLanguage(change, pageState) {
        const root = document.querySelector('[data-seechen-page="travel"]');

        if (root) {
            await updateTravelHud(root, pageState);
            galleryController?.refreshLanguage();
            titleController = registerInteractions(root, pageState);
        }
    },

    /** Releases page-owned Travel interactions. */
    unmount() {
        routeUpdateController?.abort();
        routeUpdateController = null;
        galleryController?.destroy();
        galleryController = null;
        mapController?.destroy();
        mapController = null;
        titleController = null;
        interactionCleanup?.();
        logger.debug('Travel page unmounted.');
    },
};
