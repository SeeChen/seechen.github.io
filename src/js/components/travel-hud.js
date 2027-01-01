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
 * @fileoverview Travel map controls, location display and route breadcrumbs.
 */

import { TRAVEL_CONFIG } from '../config/travel-config.js';
import { getTravelPath } from './travel-presentation.js';
import { cancelDisclosureExit, exitDisclosure } from './disclosure-motion.js';
import { router } from '../core/route.js';
import { vDom } from '../core/vDom.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';
import { findSeeChenLayoutSlot } from '../util/layout.js';
import { isPlainClick } from '../util/page-link.js';
import { logger } from '../util/logger.js';
import { isNonEmptyString } from '../util/type.js';

const BACK_ACTION             = 'travel-back';
const MAP_NOTICE_ACTION       = 'open-map-notice';
const TRACE_INDICATOR_CLASS   = 'seechen-travel__trace-indicator';
const TRACE_LINK_SELECTOR     = '[data-seechen-travel-route]';
const {
    TRACE_ENTRY_DURATION_MS,
    TRACE_EXIT_DURATION_MS,
    TRACE_STAGGER_MS,
    TITLE_RESTORE_DELAY_MS,
    TITLE_PREVIEW_MS,
} = TRAVEL_CONFIG.HUD;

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
            .filter(area => worldCatalog.availableAreaIds.has(area.ID))
            .map((area) => {
                return createTraceLinkLayout(
                    getTravelPath(area),
                    area.NAME_KEY,
                    false,
                    area.ID,
                );
            });
    }

    const subdivisionLinks = location.area.SUBDIVISIONS
        .filter(subdivision => areaCatalog?.availableSubdivisionIds.has(subdivision.ID))
        .map((subdivision) => {
            return createTraceLinkLayout(
                getTravelPath(location.area, subdivision),
                subdivision.NAME_KEY,
                subdivision.ID === location.subdivision?.ID,
                '',
                `TRAVEL_${location.area.ID}`,
            );
        });

    return subdivisionLinks;
}

/** Only static labels belong to the layout. The HUD owns its live slots. */
export function populateTravelLayout(layout) {
    for (const [name, labels] of Object.entries(TRAVEL_CONFIG.HUD.LABELS)) {
        const slot = findSeeChenLayoutSlot(layout, name);
        if (!slot) throw new Error(`Travel HUD slot not found: ${name}`);

        for (const [attribute, key] of Object.entries(labels)) {
            slot.props[attribute] = SEECHEN_I18N.t('TRAVEL', key);
        }
    }
    return layout;
}

/**
 * Gets a delegated trace link from an interaction target.
 * @param {*} target
 * @param {!Element} root
 * @return {?Element}
 */
export function getTraceLink(target, root) {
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
                duration: TITLE_PREVIEW_MS,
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
 * @param {!Object} lifecycle
 * @param {!Object} view
 */
export function attachTravelHud(root, lifecycle, view) {
    const {signal} = lifecycle;
    const notice = root.querySelector('.seechen-travel__notice-dialog');
    // Engines without overlay transitions remove the top layer immediately.
    if (!CSS.supports('overlay: auto')) {
        const dismiss = event => {
            event.preventDefault();
            exitDisclosure(notice, () => notice.close());
        };
        notice.addEventListener('cancel', dismiss, {signal});
        notice.addEventListener('submit', dismiss, {signal});
        notice.addEventListener('close', () => {
            if (!notice.open) cancelDisclosureExit(notice);
        }, {signal});
        signal.addEventListener('abort', () => cancelDisclosureExit(notice), {once: true});
    }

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
            restoreCommittedTitle(root, lifecycle.state);
        }, TITLE_RESTORE_DELAY_MS);
    };
    const previewLink = (event) => {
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
    const leaveLink = (event) => {
        const link = getTraceLink(event.target, root);

        if (!link || containsRelatedTarget(link, event.relatedTarget)) {
            return;
        }

        scheduleTitleRestore();
    };
    const handleClick = (event) => {
        if (!(event.target instanceof Element)) {
            return;
        }

        const action = event.target.closest('[data-seechen-action]');

        if (action?.dataset.seechenAction === MAP_NOTICE_ACTION) {
            cancelDisclosureExit(notice);
            if (notice.open) {
                notice.querySelector('button').focus({preventScroll: true});
                return;
            }
            // Pointer activation in WebKit need not focus the button. Give the
            // native dialog a consistent return target before entering the top layer.
            action.focus({preventScroll: true});
            notice.showModal();
            return;
        }

        if (action?.dataset.seechenAction === BACK_ACTION) {
            const {area, subdivision} = lifecycle.state.location;
            const path = getTravelPath(subdivision ? area : null);

            router.back(path).catch((error) => {
                logger.error('Travel back navigation failed.', error);
            });
            return;
        }

        if (!isPlainClick(event)) {
            return;
        }

        const link = getTraceLink(event.target, root);

        if (!link) {
            return;
        }

        event.preventDefault();
        const path = link.dataset.seechenRoute;

        if (view.map?.navigate(path)) {
            return;
        }

        router.navigate(path).catch((error) => {
            logger.error('Travel trace navigation failed.', error);
        });
    };

    root.addEventListener('pointerover', previewLink, {signal});
    root.addEventListener('focusin', previewLink, {signal});
    root.addEventListener('pointerout', leaveLink, {signal});
    root.addEventListener('focusout', leaveLink, {signal});
    root.addEventListener('click', handleClick, {signal});
    signal.addEventListener('abort', cancelTitleRestore, {once: true});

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
 * Replaces MY TRACE with the original staggered entry rhythm.
 * @param {!Element} trace
 * @param {!Array<!Object>} linkLayouts
 * @param {boolean} animate
 * @param {AbortSignal=} signal
 * @return {!Promise<void>}
 */
async function updateTrace(trace, linkLayouts, animate, signal) {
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
                },
            ).finished.catch(() => undefined);
        }));
        // A newer route may have kept these links while the exit was running.
        signal?.throwIfAborted();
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

    // The links already belong to the new route. Their entrance does not delay history.
    links.forEach((link, index) => {
        link.animate(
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
                fill: 'backwards',
            },
        );
    });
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
        const label = SEECHEN_I18N.t(layout.lang, layout.children[0]);

        if (link.textContent !== label) link.textContent = label;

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

/** Reuse the focused links when possible, including after interrupted transitions. */
export function updateTraceLinks(root, state, animate = false, signal) {
    const trace = root.querySelector('[data-seechen-slot="travel-trace"]');
    const links = createTraceLinks(state);
    if (!animate && updateTraceSelection(trace, links)) return;
    return updateTrace(trace, links, animate, signal);
}

/** Commit the title and map controls once the route has finished transitioning. */
export function updateMapLocation(root, {location, photoMissing, gallery}) {
    const back = root.querySelector('[data-seechen-slot="travel-back"]');
    const title = root.querySelector('[data-seechen-travel-title]');

    if (!back || !title) {
        throw new Error('Mounted Travel HUD elements were not found.');
    }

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

    // Only the visible surface should announce a missing photo.
    const message = photoMissing ? SEECHEN_I18N.t('TRAVEL', 'PHOTO_NOT_FOUND') : '';
    root.querySelector('[data-seechen-slot="travel-map-status"]').textContent = gallery ? '' : message;
    root.querySelector('[data-seechen-slot="travel-gallery-status"]').textContent = gallery ? message : '';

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
}
