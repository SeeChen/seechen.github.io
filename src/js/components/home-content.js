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
 * @fileoverview Home layout populated from localized section data.
 */

import { getTravelPath } from './travel-presentation.js';
import { HOME_CONFIG } from '../config/home-config.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';
import { SEECHEN_RESPONSIVE } from '../services/responsive.js';
import { findSeeChenLayoutSlot, setSeeChenLayoutSlotChildren } from '../util/layout.js';
import { formatRelease } from '../util/release.js';

const HOME_NAMESPACE = 'HOME';
const WORK_PROJECT_SLOT = 'work-projects';

const TRAVEL_HIGHLIGHT_SLOT = 'travel-highlights';
const TRAVEL_CONTROLS_SLOT = 'travel-controls';
const TRAVEL_NAMESPACE = 'HOME_TRAVEL';
const CURRENT_STATE_SLOT = 'current-state';
const OPTIONAL_SECTIONS = new Map([
    ['seechenHomeTravel', 'TRAVEL_HIGHLIGHTS'],
    ['seechenHomeChronicle', 'YEAR_CHRONICLE'],
    ['seechenHomeNarrative', 'CURRENT_STATE'],
]);
const EXTERNAL_LINK_PATTERN = /^https?:/i;

/**
 * Creates one configured Work project layout.
 * @param {!Object} project
 * @return {!Object}
 */
function createWorkProjectLayout(project) {
    const title = SEECHEN_I18N.t(
        HOME_NAMESPACE,
        project.TITLE_KEY,
    );
    const linkText = SEECHEN_I18N.t(
        HOME_NAMESPACE,
        project.LINK_TEXT_KEY,
    );
    const linkProps = {
        class: 'seechen-home__work-project-link',
        href: project.HREF,
        'aria-label': SEECHEN_I18N.format(HOME_NAMESPACE, 'LINK_LABEL', {
            action: linkText, title,
        }),
    };

    if (EXTERNAL_LINK_PATTERN.test(project.HREF)) {
        linkProps.target = '_blank';
        linkProps.rel = 'noreferrer';
    }

    return {
        tag: 'div',
        props: {
            class: 'seechen-home__work-project',
            'data-seechen-project': project.ID,
        },
        lang: HOME_NAMESPACE,
        children: [
            {
                tag: 'p',
                props: {
                    class: 'seechen-home__work-project-category',
                },
                children: [project.CATEGORY_KEY],
            },
            {
                tag: 'p',
                props: {
                    class: 'seechen-home__work-project-title',
                },
                children: [project.TITLE_KEY],
            },
            {
                tag: 'p',
                props: {
                    class: 'seechen-home__work-project-description',
                },
                children: [project.DESCRIPTION_KEY],
            },
            ...(project.HREF ? [{
                tag: 'a',
                props: linkProps,
                children: [project.LINK_TEXT_KEY],
            }] : []),
        ],
    };
}

/**
 * Creates one configured Travel highlight card.
 * @param {!Object} highlight
 * @param {number} index
 * @param {string} displayMode
 * @return {!Object}
 */
function createTravelHighlightLayout(highlight, index, displayMode) {
    const title = SEECHEN_I18N.t(
        TRAVEL_NAMESPACE,
        highlight.TITLE_KEY,
    );
    const cardId = `seechenTravelHighlight-${highlight.ID}`;
    const imagePosition = highlight.IMAGE_POSITION[displayMode];
    const objectPosition = [
        imagePosition.HORIZONTAL,
        imagePosition.VERTICAL,
    ].map((position) => position.toLowerCase()).join(' ');

    return {
        tag: 'div',
        props: {
            id: cardId,
            class: 'seechen-home__travel-card',
            'data-seechen-travel-highlight': highlight.ID,
            'data-seechen-travel-index': index,
        },
        children: [
            {
                tag: 'img',
                props: {
                    class: 'seechen-home__travel-image',
                    src: highlight.IMAGE,
                    alt: SEECHEN_I18N.t(
                        TRAVEL_NAMESPACE,
                        highlight.ALT_KEY,
                    ),
                    loading: 'lazy',
                    decoding: 'async',
                    style: `object-position: ${objectPosition};`,
                },
                children: [],
            },
            {
                tag: 'div',
                props: {
                    class: 'seechen-home__travel-card-content',
                },
                lang: TRAVEL_NAMESPACE,
                children: [
                    {
                        tag: 'p',
                        props: {
                            class: 'seechen-home__travel-location',
                        },
                        children: [
                            {
                                tag: 'span',
                                props: {
                                    class: 'seechen-home__travel-location-icon',
                                    'aria-hidden': 'true',
                                },
                                children: [],
                            },
                            highlight.LOCATION_KEY,
                        ],
                    },
                    {
                        tag: 'h3',
                        props: {
                            class: 'seechen-home__travel-card-title',
                        },
                        children: [highlight.TITLE_KEY],
                    },
                    {
                        tag: 'p',
                        props: {
                            class: 'seechen-home__travel-description',
                        },
                        children: [highlight.DESCRIPTION_KEY],
                    },
                    {
                        tag: 'a',
                        props: {
                            class: 'seechen-home__travel-link',
                            href: highlight.HREF || getTravelPath(
                                {ID: highlight.AREA_ID},
                                highlight.SUBDIVISION_SLUG ? {SLUG: highlight.SUBDIVISION_SLUG} : null,
                            ),
                            'aria-label': SEECHEN_I18N.format(HOME_NAMESPACE, 'LINK_LABEL', {
                                action: SEECHEN_I18N.t(TRAVEL_NAMESPACE, highlight.LINK_TEXT_KEY),
                                title,
                            }),
                        },
                        children: [highlight.LINK_TEXT_KEY],
                    },
                ],
            },
        ],
    };
}

/**
 * Creates one accessible Travel pagination control.
 * @param {!Object} highlight
 * @param {number} index
 * @return {!Object}
 */
function createTravelPaginationLayout(highlight, index) {
    const title = SEECHEN_I18N.t(
        TRAVEL_NAMESPACE,
        highlight.TITLE_KEY,
    );

    return {
        tag: 'button',
        props: {
            class: index === 0 ?
                'seechen-home__travel-dot is-active' :
                'seechen-home__travel-dot',
            type: 'button',
            'data-seechen-travel-index': index,
            'aria-controls': `seechenTravelHighlight-${highlight.ID}`,
            'aria-label': title,
            'aria-current': index === 0 ? 'true' : undefined,
        },
        children: [],
    };
}

/**
 * Creates a desktop Travel direction control.
 * @param {number} direction
 * @param {string} labelKey
 * @param {string} symbol
 * @return {!Object}
 */
function createTravelDirectionLayout(direction, labelKey, symbol) {
    return {
        tag: 'button',
        props: {
            class: direction < 0 ?
                'seechen-home__travel-arrow seechen-home__travel-arrow--previous' :
                'seechen-home__travel-arrow seechen-home__travel-arrow--next',
            type: 'button',
            'data-seechen-travel-direction': direction,
            'aria-label': SEECHEN_I18N.t('HOME', labelKey),
        },
        children: [symbol],
    };
}

/**
 * Creates the desktop arrows and shared Travel pagination.
 * @param {!Array<!Object>} highlights
 * @return {!Array<!Object>}
 */
function createTravelControlsLayout(highlights) {
    if (highlights.length === 0) {
        return [];
    }

    return [
        createTravelDirectionLayout(-1, 'TRAVEL_PREVIOUS', '\u2190'),
        {
            tag: 'div',
            props: {
                class: 'seechen-home__travel-pagination',
            },
            children: highlights.map(createTravelPaginationLayout),
        },
        createTravelDirectionLayout(1, 'TRAVEL_NEXT', '\u2192'),
    ];
}

/**
 * Creates one configurable Current State card.
 * @param {!Object} item
 * @return {!Object}
 */
function createCurrentStateLayout(item, release) {
    return {
        tag: 'div',
        props: {
            class: 'seechen-home__state-card',
            role: 'listitem',
            'data-seechen-state': item.ID,
            'data-seechen-state-variant': item.VARIANT.toLowerCase(),
        },
        children: [
            {
                tag: 'div',
                props: {
                    class: 'seechen-home__state-marker',
                },
                children: [
                    {
                        tag: 'span',
                        props: {
                            class: 'seechen-home__state-icon ' +
                                'seechen-home__state-icon--' +
                                item.ICON.toLowerCase(),
                            'aria-hidden': 'true',
                        },
                        children: [],
                    },
                    {
                        tag: 'p',
                        props: {
                            class: 'seechen-home__state-label',
                        },
                        lang: HOME_NAMESPACE,
                        children: [item.LABEL_KEY],
                    },
                ],
            },
            {
                tag: 'img',
                props: {
                    class: 'seechen-home__state-image',
                    src: item.IMAGE,
                    alt: SEECHEN_I18N.t(
                        HOME_NAMESPACE,
                        item.ALT_KEY,
                    ),
                    loading: 'lazy',
                    decoding: 'async',
                },
                children: [],
            },
            {
                tag: 'div',
                props: {
                    class: 'seechen-home__state-copy',
                },
                children: [
                    {
                        tag: 'h3',
                        props: {
                            class: 'seechen-home__state-title',
                        },
                        children: [formatRelease(HOME_NAMESPACE, item.TITLE_KEY, release)],
                    },
                    {
                        tag: 'p',
                        props: {
                            class: 'seechen-home__state-meta',
                        },
                        lang: HOME_NAMESPACE,
                        children: [item.META_KEY],
                    },
                    {
                        tag: 'p',
                        props: {
                            class: 'seechen-home__state-description',
                        },
                        lang: HOME_NAMESPACE,
                        children: [item.DESCRIPTION_KEY],
                    },
                ],
            },
        ],
    };
}

/**
 * Gets one section's ordered items visible in the current viewport.
 * @param {!Object} config
 * @param {string} viewport
 * @param {?function(!Object): boolean=} isVisible
 * @return {!Array<!Object>}
 */
function getVisibleItems(config, viewport, isVisible = null) {
    if (!config) return [];
    const items = isVisible ? config.ITEMS.filter(isVisible) : config.ITEMS;
    return items.slice(0, config.MAX_VISIBLE[viewport]);
}

/** Use the same local error and retry controls in every Home section. */
function sectionError(section) {
    return {
        tag: 'div',
        props: {class: 'seechen-home__section-error', role: 'status'},
        children: [
            {tag: 'p', lang: HOME_NAMESPACE, children: ['SECTION_ERROR']},
            {
                tag: 'button',
                props: {type: 'button', 'data-seechen-retry-section': section},
                lang: 'LOADING',
                children: ['RETRY'],
            },
        ],
    };
}

/**
 * Populates responsive Home section data in a page-owned layout clone.
 * @param {!Object} layout
 * @param {!Object} pageState
 * @return {!Object}
 */
export function populateHomeLayout(layout, pageState) {
    const {site} = pageState;
    const name = site.EDITORIAL_NAME || site.NAME;
    setSeeChenLayoutSlotChildren(layout, 'name', [name]);
    setSeeChenLayoutSlotChildren(layout, 'domain', [site.DOMAIN]);
    findSeeChenLayoutSlot(layout, 'portrait').props['aria-label'] = name;
    findSeeChenLayoutSlot(layout, 'employer').props.alt = SEECHEN_I18N.t(HOME_NAMESPACE, 'EMPLOYER_ALT');
    layout.props.style = [
        site.IMAGES?.PORTRAIT && '--seechen-home-portrait: url(' + JSON.stringify(site.IMAGES.PORTRAIT) + ')',
        site.IMAGES?.WORKSPACE && '--seechen-home-workspace: url(' + JSON.stringify(site.IMAGES.WORKSPACE) + ')',
    ].filter(Boolean).join('; ');

    const viewport = SEECHEN_RESPONSIVE.getCurrentViewport();
    const displayMode = HOME_CONFIG.TRAVEL_DISPLAY_MODE[viewport];
    const projectLayouts = getVisibleItems(
        pageState.workProjects,
        viewport,
    ).map(createWorkProjectLayout);
    if (pageState.workProjects?.catalogFailed) projectLayouts.push(sectionError('workProjects'));
    const travelHighlights = getVisibleItems(
        pageState.travelHighlights,
        viewport,
        (highlight) => highlight.ENABLED[displayMode],
    );
    const travelLayouts = travelHighlights.map((highlight, index) => {
        return createTravelHighlightLayout(
            highlight,
            index,
            displayMode,
        );
    });
    const controlLayouts = createTravelControlsLayout(travelHighlights);
    const currentStateLayouts = getVisibleItems(
        pageState.currentState,
        viewport,
        (item) => item.ENABLED[viewport],
    ).map(item => createCurrentStateLayout(item, pageState.release));

    setSeeChenLayoutSlotChildren(
        layout,
        WORK_PROJECT_SLOT,
        pageState.workProjects === null ? [sectionError('workProjects')] : projectLayouts,
    );
    setSeeChenLayoutSlotChildren(
        layout,
        TRAVEL_HIGHLIGHT_SLOT,
        pageState.travelHighlights === null ? [sectionError('travelHighlights')] : travelLayouts,
    );
    setSeeChenLayoutSlotChildren(
        layout,
        TRAVEL_CONTROLS_SLOT,
        controlLayouts,
    );
    setSeeChenLayoutSlotChildren(
        layout,
        CURRENT_STATE_SLOT,
        pageState.currentState === null ? [sectionError('currentState')] : currentStateLayouts,
    );

    if (pageState.yearChronicle === null) {
        const player = findSeeChenLayoutSlot(layout, 'year-chronicle');
        delete player.component;
        player.children = [sectionError('yearChronicle')];
    }

    const projectSlot = findSeeChenLayoutSlot(layout, WORK_PROJECT_SLOT);
    projectSlot.props.style =
        `--seechen-work-project-count: ${projectLayouts.length || 1};`;

    const travelSlot = findSeeChenLayoutSlot(
        layout,
        TRAVEL_HIGHLIGHT_SLOT,
    );
    travelSlot.props['aria-label'] = SEECHEN_I18N.t(
        HOME_NAMESPACE,
        'TRAVEL_CAROUSEL_LABEL',
    );

    const currentStateSlot = findSeeChenLayoutSlot(
        layout,
        CURRENT_STATE_SLOT,
    );

    currentStateSlot.props['aria-label'] = SEECHEN_I18N.t(
        HOME_NAMESPACE,
        'NARRATIVE_REGION_LABEL',
    );
    currentStateSlot.props.style =
        `--seechen-state-count: ${currentStateLayouts.length || 1};`;

    if (site.HOME_SECTIONS) {
        layout.children = layout.children.filter(child =>
            site.HOME_SECTIONS[OPTIONAL_SECTIONS.get(child.props?.id)] !== false);
    }
    return layout;
}
