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
 * @fileoverview Paginated Travel photo wall with stable-column filtering.
 */

import { SeeChenTravelAreaRepository } from
    '../repositories/travel-repository.js';
import { mountSeeChenTravelPhotoViewer } from
    './travel-photo-viewer.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';
import { logger } from '../util/logger.js';

const COMPACT_ENTER_SCROLL_PX = 72;
const COMPACT_EXIT_SCROLL_PX = 16;
const COMPACT_REVEAL_DISTANCE_PX = 48;
const FILTER_FADE_MS = 220;
const PANEL_MOTION_MS = 680;
const SELECTOR = Object.freeze({
    AREAS: '[data-seechen-travel-gallery-areas]',
    COLUMNS: '[data-seechen-travel-gallery-columns]',
    COMPACT_ITEMS: [
        '.seechen-travel__gallery-back',
        '.seechen-travel__gallery-kicker',
        '.seechen-travel__gallery-title',
    ].join(','),
    COUNT: '[data-seechen-travel-gallery-count]',
    EMPTY: '[data-seechen-travel-gallery-empty]',
    FILTER: '[data-seechen-gallery-filter]',
    LOADING: '[data-seechen-travel-gallery-loading]',
    SCROLL: '[data-seechen-travel-gallery-scroll]',
    SENTINEL: '[data-seechen-travel-gallery-sentinel]',
    TAGS: '[data-seechen-travel-gallery-tags]',
    TITLE: '[data-seechen-travel-gallery-title]',
});

/**
 * Gets one required descendant.
 * @param {!Element} root
 * @param {string} selector
 * @return {!Element}
 */
function getRequiredElement(root, selector) {
    const element = root.querySelector(selector);

    if (!element) {
        throw new Error(`Travel gallery element not found: ${selector}`);
    }

    return element;
}

/**
 * Converts one stable data slug to an interface label.
 * @param {string} value
 * @return {string}
 */
function humanizeSlug(value) {
    return value.replace(/-/g, ' ').toUpperCase();
}

/**
 * Builds one conventional i18n key from a stable filter slug.
 * @param {string} type
 * @param {string} value
 * @return {string}
 */
function getFilterKey(type, value) {
    return `GALLERY_${type.toUpperCase()}_${value
        .replace(/-/g, '_')
        .toUpperCase()}`;
}

/**
 * Waits for one CSS panel transition without depending on transition events.
 * @return {!Promise<void>}
 */
function waitForPanelMotion() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return Promise.resolve();
    }

    return new Promise((resolve) => {
        window.setTimeout(resolve, PANEL_MOTION_MS);
    });
}

/**
 * Lets the browser commit one prepared panel state before it is animated.
 * @return {!Promise<void>}
 */
function waitForRenderFrame() {
    return new Promise((resolve) => {
        window.requestAnimationFrame(() => {
            resolve();
        });
    });
}

class SeeChenTravelGallery {
    /**
     * @param {!Object} options
     * @param {!Element} options.root
     * @param {!Element} options.pageRoot
     * @param {function(string, Object=): !Promise<*>} options.onNavigate
     * @param {function(string): !Promise<*>} options.onBack
     */
    constructor({root, pageRoot, onNavigate, onBack}) {
        this.root = root;
        this.pageRoot = pageRoot;
        this.onNavigate = onNavigate;
        this.onBack = onBack;
        this.areas = getRequiredElement(root, SELECTOR.AREAS);
        this.columns = getRequiredElement(root, SELECTOR.COLUMNS);
        this.count = getRequiredElement(root, SELECTOR.COUNT);
        this.empty = getRequiredElement(root, SELECTOR.EMPTY);
        this.loading = getRequiredElement(root, SELECTOR.LOADING);
        this.scroll = getRequiredElement(root, SELECTOR.SCROLL);
        this.sentinel = getRequiredElement(root, SELECTOR.SENTINEL);
        this.tags = getRequiredElement(root, SELECTOR.TAGS);
        this.title = getRequiredElement(root, SELECTOR.TITLE);
        this.repository = new SeeChenTravelAreaRepository();
        this.abortController = null;
        this.columnCount = 0;
        this.compactAnimations = new Set();
        this.filterRevision = 0;
        this.filterTimers = new Map();
        this.gallery = null;
        this.filters = null;
        this.itemElements = new Map();
        this.itemPayloads = new Map();
        this.loadedPages = new Map();
        this.pageState = null;
        this.browseSession = null;
        this.activePhotoId = '';
        this.pendingPhotoId = '';
        this.pendingPhotoOrigin = null;
        this.pendingPhotoDirection = 0;
        this.detailAbortController = null;
        this.detailRevision = 0;
        this.selectedArea = '';
        this.selectedTags = new Set();
        this.unfilteredPageCursor = 0;
        this.filteredVisibleLimit = 0;
        this.isLoading = false;
        this.isOpen = false;
        this.isCompact = false;
        this.destroyed = false;
        this.lastScrollTop = 0;
        this.panelRevision = 0;
        this.revealScrollDistance = 0;
        this.scrollFrameId = null;

        const viewerRoot = pageRoot.querySelector(
            '[data-seechen-travel-photo-viewer]',
        );

        if (!viewerRoot) {
            throw new Error('Mounted Travel photo viewer element was not found.');
        }

        this.viewer = mountSeeChenTravelPhotoViewer({
            root: viewerRoot,
            onBack: () => this.closePhoto(),
            onNavigate: (direction) => this.navigatePhoto(direction),
            onSelect: (photoId) => this.selectPhoto(photoId),
            onCloseComplete: () => this.clearActivePhotoSource(),
        });

        this.handleClick = this.handleClick.bind(this);
        this.handleIntersection = this.handleIntersection.bind(this);
        this.handleResize = this.handleResize.bind(this);
        this.handleScroll = this.handleScroll.bind(this);

        this.root.addEventListener('click', this.handleClick);
        this.scroll.addEventListener('scroll', this.handleScroll, {
            passive: true,
        });
        this.resizeObserver = new ResizeObserver(this.handleResize);
        this.resizeObserver.observe(this.root);
        this.intersectionObserver = new IntersectionObserver(
            this.handleIntersection,
            {
                root: this.scroll,
                rootMargin: '240px 0px',
                threshold: 0,
            },
        );
        this.intersectionObserver.observe(this.sentinel);
    }

    /**
     * Returns the number of visual columns for the current panel width.
     * @return {number}
     */
    getColumnCount() {
        if (this.root.clientWidth >= 1120) {
            return 4;
        }

        if (this.root.clientWidth >= 840) {
            return 3;
        }

        if (this.root.clientWidth >= 560) {
            return 2;
        }

        return 1;
    }

    /** Keeps existing photo nodes while assigning them to responsive columns. */
    rebuildColumns() {
        const nextCount = this.getColumnCount();

        if (nextCount === this.columnCount && this.columns.children.length) {
            return;
        }

        this.columnCount = nextCount;
        this.columns.style.setProperty(
            '--seechen-gallery-columns',
            String(nextCount),
        );
        const columns = Array.from({length: nextCount}, () => {
            const column = document.createElement('div');

            column.className = 'seechen-travel__gallery-column';
            return column;
        });
        const elements = [...this.itemElements.values()].sort((left, right) => {
            return Number(left.dataset.seechenGalleryOrder) -
                Number(right.dataset.seechenGalleryOrder);
        });

        elements.forEach((element) => {
            const order = Number(element.dataset.seechenGalleryOrder);

            columns[(order - 1) % nextCount].append(element);
        });
        this.columns.replaceChildren(...columns);
    }

    /** @param {!ResizeObserverEntry} entries */
    handleResize(entries) {
        if (entries.length) {
            this.rebuildColumns();
        }
    }

    /** @param {!Array<!IntersectionObserverEntry>} entries */
    handleIntersection(entries) {
        if (
            entries.some((entry) => entry.isIntersecting) &&
            this.isOpen &&
            !this.isLoading
        ) {
            this.loadMore().catch((error) => {
                logger.error('Travel gallery pagination failed.', error);
            });
        }
    }

    /** Collapses gallery context while preserving a compact route header. */
    handleScroll() {
        if (this.scrollFrameId !== null) {
            return;
        }

        this.scrollFrameId = window.requestAnimationFrame(() => {
            this.scrollFrameId = null;
            const scrollTop = Math.max(0, this.scroll.scrollTop);
            const delta = scrollTop - this.lastScrollTop;

            this.lastScrollTop = scrollTop;

            if (scrollTop <= COMPACT_EXIT_SCROLL_PX) {
                this.revealScrollDistance = 0;
                this.setCompact(false);
                return;
            }

            if (delta > 0) {
                this.revealScrollDistance = 0;

                if (scrollTop >= COMPACT_ENTER_SCROLL_PX) {
                    this.setCompact(true);
                }
                return;
            }

            if (delta < 0 && this.isCompact) {
                this.revealScrollDistance += Math.abs(delta);

                if (
                    this.revealScrollDistance >=
                    COMPACT_REVEAL_DISTANCE_PX
                ) {
                    this.revealScrollDistance = 0;
                    this.setCompact(false);
                }
            }
        });
    }

    /**
     * Applies the current gallery chrome density.
     * @param {boolean} compact
     */
    setCompact(compact) {
        if (this.isCompact === compact) {
            return;
        }

        this.compactAnimations.forEach((animation) => {
            animation.cancel();
        });
        this.compactAnimations.clear();
        const elements = [...this.root.querySelectorAll(
            SELECTOR.COMPACT_ITEMS,
        )];
        const previousBounds = new Map(elements.map((element) => {
            return [element, element.getBoundingClientRect()];
        }));

        this.isCompact = compact;
        this.root.classList.toggle('is-compact', compact);

        if (
            this.root.hidden ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
            return;
        }

        this.root.getBoundingClientRect();
        elements.forEach((element) => {
            const previous = previousBounds.get(element);
            const current = element.getBoundingClientRect();
            const deltaX = previous.left - current.left;
            const deltaY = previous.top - current.top;

            if (Math.abs(deltaX) < 0.5 && Math.abs(deltaY) < 0.5) {
                return;
            }

            const animation = element.animate(
                [
                    {transform: `translate(${deltaX}px, ${deltaY}px)`},
                    {transform: 'translate(0, 0)'},
                ],
                {
                    duration: PANEL_MOTION_MS,
                    easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
                },
            );

            this.compactAnimations.add(animation);
            animation.finished.catch(() => undefined).finally(() => {
                this.compactAnimations.delete(animation);
            });
        });
    }

    /**
     * Handles area and narrative filter controls.
     * @param {!MouseEvent} event
     */
    handleClick(event) {
        if (!(event.target instanceof Element)) {
            return;
        }

        const photo = event.target.closest('[data-seechen-gallery-id]');

        if (photo && this.root.contains(photo)) {
            this.openPhoto(
                photo.dataset.seechenGalleryId || '',
                photo.querySelector('.seechen-travel__gallery-image'),
            );
            return;
        }

        const control = event.target.closest(SELECTOR.FILTER);

        if (!control || control.disabled || !this.root.contains(control)) {
            return;
        }

        const type = control.dataset.seechenGalleryFilter;
        const value = control.dataset.seechenGalleryValue || '';

        if (type === 'area') {
            this.selectedArea = this.selectedArea === value ? '' : value;
        } else if (type === 'tag') {
            if (this.selectedTags.has(value)) {
                this.selectedTags.delete(value);
            } else {
                this.selectedTags.add(value);
            }
        } else {
            return;
        }

        this.browseSession = null;
        this.filteredVisibleLimit = this.gallery?.pageSize || 0;
        logger.debug(
            `Travel gallery filter changed: ${type}/${value || 'all'}`,
        );
        this.refreshFilterState().catch((error) => {
            logger.error('Travel gallery filtering failed.', error);
        });
    }

    /**
     * Creates one filter control.
     * @param {string} type
     * @param {string} value
     * @return {!HTMLButtonElement}
     */
    createFilterControl(type, value) {
        const control = document.createElement('button');

        control.className = 'seechen-travel__gallery-filter';
        control.type = 'button';
        control.dataset.seechenGalleryFilter = type;
        control.dataset.seechenGalleryValue = value;
        control.textContent = this.getFilterLabel(type, value);
        return control;
    }

    /**
     * Resolves filter text through the existing page i18n pipeline.
     * @param {string} type
     * @param {string} value
     * @return {string}
     */
    getFilterLabel(type, value) {
        const namespace = type === 'area' ?
            `TRAVEL_${this.pageState.location.area.ID}` :
            'TRAVEL';
        const key = getFilterKey(type, value);

        return SEECHEN_I18N.has(namespace, key) ?
            SEECHEN_I18N.t(namespace, key) :
            humanizeSlug(value);
    }

    /** Builds filter controls from the lightweight complete index. */
    renderFilterControls() {
        const areaControls = this.filters.areas.map((area) => {
            return this.createFilterControl('area', area);
        });
        const tagControls = this.filters.tags.map((tag) => {
            return this.createFilterControl('tag', tag);
        });

        this.areas.replaceChildren(...areaControls);
        this.tags.replaceChildren(...tagControls);
    }

    /**
     * Tests one catalog item against current or candidate filters.
     * @param {!Object} item
     * @param {string=} area
     * @param {!Set<string>=} tags
     * @return {boolean}
     */
    matches(item, area = this.selectedArea, tags = this.selectedTags) {
        return (
            (!area || item.AREA === area) &&
            [...tags].every((tag) => item.TAGS.includes(tag))
        );
    }

    /**
     * Transitions one node through opacity and zero-size states.
     * @param {!HTMLElement} element
     * @param {boolean} collapsed
     * @param {number} revision
     */
    setCollapsed(element, collapsed, revision) {
        const oldTimer = this.filterTimers.get(element);

        if (oldTimer !== undefined) {
            window.clearTimeout(oldTimer);
            this.filterTimers.delete(element);
        }

        element.dataset.seechenGalleryCollapsed = String(collapsed);

        if (!collapsed) {
            element.classList.remove('is-filter-collapsed');
            element.disabled = false;
            window.requestAnimationFrame(() => {
                if (
                    this.filterRevision === revision &&
                    element.dataset.seechenGalleryCollapsed === 'false'
                ) {
                    element.classList.remove('is-filter-hiding');
                }
            });
            return;
        }

        element.classList.add('is-filter-hiding');
        const timerId = window.setTimeout(() => {
            this.filterTimers.delete(element);

            if (
                this.filterRevision !== revision ||
                element.dataset.seechenGalleryCollapsed !== 'true'
            ) {
                return;
            }

            element.classList.add('is-filter-collapsed');

            if (element instanceof HTMLButtonElement) {
                element.disabled = true;
            }
        }, FILTER_FADE_MS);

        this.filterTimers.set(element, timerId);
    }

    /**
     * Updates control availability using exact full-index combinations.
     * @param {number} revision
     */
    updateFilterControls(revision) {
        this.root.querySelectorAll(SELECTOR.FILTER).forEach((control) => {
            const type = control.dataset.seechenGalleryFilter;
            const value = control.dataset.seechenGalleryValue || '';
            let active = false;
            let available = false;

            if (type === 'area') {
                active = this.selectedArea === value;
                available = this.filters.items.some((item) => {
                    return this.matches(item, value, this.selectedTags);
                });
            } else {
                active = this.selectedTags.has(value);
                const candidateTags = new Set(this.selectedTags);

                candidateTags.add(value);
                available = this.filters.items.some((item) => {
                    return this.matches(item, this.selectedArea, candidateTags);
                });
            }

            control.classList.toggle('is-active', active);
            control.setAttribute('aria-pressed', String(active));
            this.setCollapsed(control, !available && !active, revision);
        });
    }

    /**
     * Creates a loading-dot clone from the registered component.
     * @return {!Element}
     */
    createLoadingDots() {
        const template = this.loading.querySelector('.loading-dot');

        if (!template) {
            throw new Error('Travel gallery Loading Dot was not rendered.');
        }

        return template.cloneNode(true);
    }

    /**
     * Creates one stable photo item.
     * @param {!Object} item
     * @param {!Object} metadata
     * @return {!HTMLElement}
     */
    createItemElement(item, metadata) {
        const figure = document.createElement('figure');
        const media = document.createElement('button');
        const image = document.createElement('img');
        const loading = document.createElement('div');

        figure.className = 'seechen-travel__gallery-item is-loading';
        figure.dataset.seechenGalleryId = item.ID;
        figure.dataset.seechenGalleryOrder = String(metadata.ORDER);
        media.className = 'seechen-travel__gallery-media';
        media.type = 'button';
        media.setAttribute(
            'aria-label',
            `${SEECHEN_I18N.t('TRAVEL', 'PHOTO_OPEN')} ${humanizeSlug(item.ID)}`,
        );
        image.className = 'seechen-travel__gallery-image';
        image.src = item.PREVIEW;
        image.alt = humanizeSlug(item.ID);
        image.loading = 'lazy';
        image.decoding = 'async';
        loading.className = 'seechen-travel__gallery-image-loading';
        loading.setAttribute('aria-hidden', 'true');
        loading.append(this.createLoadingDots());
        image.addEventListener('load', () => {
            const ratio = image.naturalWidth / image.naturalHeight;

            figure.dataset.seechenGalleryShape = ratio > 1.15 ?
                'landscape' :
                ratio < 0.85 ? 'portrait' : 'square';
            figure.classList.remove('is-loading');
        }, {once: true});
        image.addEventListener('error', () => {
            figure.classList.remove('is-loading');
            figure.classList.add('is-error');
            logger.warn(`Travel gallery image failed: ${item.PREVIEW}`);
        }, {once: true});
        media.append(image, loading);
        figure.append(media);
        return figure;
    }

    /**
     * Inserts page payloads without replacing existing photo nodes.
     * @param {!Object} page
     */
    appendPage(page) {
        if (this.loadedPages.has(page.page)) {
            return;
        }

        this.loadedPages.set(page.page, page);
        page.items.forEach((item) => {
            const metadata = this.filters.itemsById.get(item.ID);

            if (!metadata) {
                throw new Error(
                    `Travel gallery filter metadata missing: ${item.ID}`,
                );
            }

            if (metadata.PAGE !== page.page) {
                throw new Error(
                    `Travel gallery page mismatch: ${item.ID}`,
                );
            }

            if (
                metadata.TAGS.length !== item.TAGS.length ||
                metadata.TAGS.some((tag) => !item.TAGS.includes(tag))
            ) {
                throw new Error(
                    `Travel gallery tag metadata mismatch: ${item.ID}`,
                );
            }

            this.itemElements.set(
                item.ID,
                this.createItemElement(item, metadata),
            );
            this.itemPayloads.set(item.ID, item);
        });
        this.rebuildColumns();
    }

    /**
     * Loads all source pages needed by one result batch.
     * @param {!Array<!Object>} items
     */
    async ensureResultPages(items) {
        const pages = [...new Set(items.map((item) => item.PAGE))]
            .filter((pageNumber) => !this.loadedPages.has(pageNumber))
            .sort((left, right) => left - right);

        if (!pages.length) {
            return;
        }

        this.abortController?.abort();
        const controller = new AbortController();

        this.abortController = controller;
        this.setLoading(true);

        try {
            for (const pageNumber of pages) {
                const page = await this.repository.loadGalleryPage(
                    this.gallery,
                    pageNumber,
                    {signal: controller.signal},
                );

                if (this.destroyed || controller.signal.aborted) {
                    return;
                }

                this.appendPage(page);
            }
        } catch (error) {
            if (controller.signal.aborted) {
                return;
            }

            throw error;
        } finally {
            if (!this.destroyed && this.abortController === controller) {
                this.abortController = null;
                this.setLoading(false);
            }
        }
    }

    /**
     * Gets all results in deterministic order.
     * @return {!Array<!Object>}
     */
    getMatchingItems() {
        return this.filters.items.filter((item) => this.matches(item));
    }

    /** @param {string} photoId @return {!Object} */
    createBrowseSession(photoId) {
        let items = this.getMatchingItems();

        if (!items.some((item) => item.ID === photoId)) {
            items = [...this.filters.items];
        }

        return {
            items,
            activeIndex: items.findIndex((item) => item.ID === photoId),
        };
    }

    /** @param {string} photoId @return {string} */
    getPhotoRoute(photoId) {
        const location = this.pageState.location;

        return `/travel/${location.area.ID}/${location.subdivision.SLUG}` +
            `/photo/${photoId}`;
    }

    /**
     * Captures one visible thumbnail in viewport coordinates.
     * @param {?Element} source
     * @return {?Object}
     */
    getPhotoOrigin(source) {
        if (!(source instanceof Element)) {
            return null;
        }

        const rect = source.getBoundingClientRect();

        if (
            rect.width <= 0 ||
            rect.height <= 0 ||
            rect.right <= 0 ||
            rect.bottom <= 0 ||
            rect.left >= window.innerWidth ||
            rect.top >= window.innerHeight
        ) {
            return null;
        }

        return {
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            borderRadius: window.getComputedStyle(source).borderRadius,
        };
    }

    /** @param {string} photoId @return {?Object} */
    getPhotoOriginById(photoId) {
        const source = this.itemElements.get(photoId)?.querySelector(
            '.seechen-travel__gallery-image',
        );

        return this.getPhotoOrigin(source || null);
    }

    /** Keeps the source footprint while the enlarged photo is visible. */
    setActivePhotoSource(photoId) {
        if (this.activePhotoId === photoId) {
            return;
        }

        this.clearActivePhotoSource();
        this.activePhotoId = photoId;
        this.itemElements.get(photoId)?.classList.add('is-photo-source');
    }

    /** Reveals the gallery source after the reverse transition finishes. */
    clearActivePhotoSource() {
        if (!this.activePhotoId) {
            return;
        }

        this.itemElements.get(this.activePhotoId)?.classList.remove(
            'is-photo-source',
        );
        this.activePhotoId = '';
    }

    /** Opens one clicked card through the canonical detail route. */
    openPhoto(photoId, source) {
        if (!photoId || !this.filters?.itemsById.has(photoId)) {
            return;
        }

        this.browseSession = this.createBrowseSession(photoId);
        this.pendingPhotoId = photoId;
        this.pendingPhotoOrigin = this.getPhotoOrigin(source);
        this.pendingPhotoDirection = 0;
        this.onNavigate(this.getPhotoRoute(photoId)).catch((error) => {
            this.pendingPhotoId = '';
            this.pendingPhotoOrigin = null;
            this.pendingPhotoDirection = 0;
            logger.error('Travel photo navigation failed.', error);
        });
    }

    /** Returns to the current subdivision without creating another entry. */
    closePhoto() {
        if (!this.pageState?.location.subdivision) {
            return;
        }

        const path = `/travel/${this.pageState.location.area.ID}/` +
            this.pageState.location.subdivision.SLUG;

        this.onBack(path).catch((error) => {
            logger.error('Travel photo back navigation failed.', error);
        });
    }

    /**
     * Cancels detail work and closes the viewer owned by this gallery.
     * @param {{clearSession: boolean, restoreFocus: boolean,
     *     useSource: boolean}=} options
     */
    closeViewer(options = {}) {
        const clearSession = options.clearSession || false;
        const restoreFocus = options.restoreFocus !== false;
        const useSource = options.useSource !== false;
        const activePhotoId = this.activePhotoId;
        const origin = useSource ?
            this.getPhotoOriginById(activePhotoId) :
            null;

        this.detailRevision++;
        this.detailAbortController?.abort();
        this.detailAbortController = null;
        this.pendingPhotoId = '';
        this.pendingPhotoOrigin = null;
        this.pendingPhotoDirection = 0;
        this.viewer.setLoading(false);
        this.viewer.close({origin});
        this.pageRoot.classList.remove('is-photo-open');

        if (clearSession) {
            this.browseSession = null;
        }

        if (restoreFocus && activePhotoId) {
            window.requestAnimationFrame(() => {
                this.itemElements.get(activePhotoId)
                    ?.querySelector('button')
                    ?.focus({preventScroll: true});
            });
        }
    }

    /** @param {number} direction */
    navigatePhoto(direction) {
        if (!this.browseSession) {
            return;
        }

        const nextIndex = this.browseSession.activeIndex + direction;
        const target = this.browseSession.items[nextIndex];

        if (!target) {
            return;
        }

        this.browseSession.activeIndex = nextIndex;
        this.pendingPhotoDirection = direction;
        this.onNavigate(this.getPhotoRoute(target.ID), {replace: true})
            .catch((error) => {
                this.pendingPhotoDirection = 0;
                logger.error('Travel adjacent photo navigation failed.', error);
            });
    }

    /** @param {string} photoId */
    selectPhoto(photoId) {
        const index = this.browseSession?.items.findIndex((item) => {
            return item.ID === photoId;
        }) ?? -1;

        if (index < 0) {
            return;
        }

        const activeIndex = this.browseSession.items.findIndex((item) => {
            return item.ID === this.activePhotoId;
        });

        this.browseSession.activeIndex = index;
        this.pendingPhotoDirection = Math.sign(index - activeIndex);
        this.onNavigate(this.getPhotoRoute(photoId), {replace: true})
            .catch((error) => {
                this.pendingPhotoDirection = 0;
                logger.error('Travel related photo navigation failed.', error);
            });
    }

    /** @param {number} activeIndex @return {!Array<!Object>} */
    getRelatedItems(activeIndex) {
        const related = [];
        const items = this.browseSession.items;

        for (let offset = 1; related.length < 3; offset++) {
            const after = items[activeIndex + offset];
            const before = items[activeIndex - offset];

            if (!after && !before) {
                break;
            }

            if (after) {
                related.push(after);
            }

            if (before && related.length < 3) {
                related.push(before);
            }
        }

        return related;
    }

    /** @param {!Object} payload @return {!Object} */
    createFallbackDetail(payload) {
        return {
            id: payload.ID,
            titleKey: '',
            descriptionKey: '',
            image: payload.PREVIEW,
            capturedAt: '',
            location: null,
            camera: {},
            tags: [...payload.TAGS],
        };
    }

    /** Loads and presents one route-selected photo. @param {string} photoId */
    async showPhoto(photoId) {
        if (!photoId || !this.filters?.itemsById.has(photoId)) {
            this.closeViewer();
            return;
        }

        if (
            !this.browseSession ||
            !this.browseSession.items.some((item) => item.ID === photoId)
        ) {
            this.browseSession = this.createBrowseSession(photoId);
        }

        const activeIndex = this.browseSession.items.findIndex((item) => {
            return item.ID === photoId;
        });
        const metadata = this.browseSession.items[activeIndex];
        const relatedMetadata = this.getRelatedItems(activeIndex);
        const revision = ++this.detailRevision;

        this.browseSession.activeIndex = activeIndex;
        this.detailAbortController?.abort();
        this.detailAbortController = new AbortController();
        const signal = this.detailAbortController.signal;

        this.viewer.setLoading(!this.activePhotoId);
        await this.ensureResultPages([metadata, ...relatedMetadata]);

        if (signal.aborted || revision !== this.detailRevision) {
            return;
        }

        const payload = this.itemPayloads.get(photoId);

        if (!payload) {
            throw new Error(`Travel photo payload was not loaded: ${photoId}`);
        }

        let detail = this.createFallbackDetail(payload);

        if (payload.DETAIL) {
            try {
                detail = await this.repository.loadPhotoDetail(
                    payload.DETAIL,
                    photoId,
                    {signal},
                );
            } catch (error) {
                if (signal.aborted) {
                    return;
                }

                logger.error(`Travel photo detail fallback used: ${photoId}`, error);
            }
        }

        if (signal.aborted || revision !== this.detailRevision) {
            return;
        }

        const area = this.pageState.location.area;
        const subdivision = this.pageState.location.subdivision;
        const namespace = `TRAVEL_${area.ID}`;
        const related = relatedMetadata.map((item) => {
            const itemPayload = this.itemPayloads.get(item.ID);

            return itemPayload ? {
                id: item.ID,
                preview: itemPayload.PREVIEW,
            } : null;
        }).filter(Boolean);
        const opensFromThumbnail = this.pendingPhotoId === photoId;
        const origin = opensFromThumbnail ? this.pendingPhotoOrigin : null;
        const replacesOpenPhoto = Boolean(this.activePhotoId);
        const previousIndex = this.browseSession.items.findIndex((item) => {
            return item.ID === this.activePhotoId;
        });
        const direction = this.pendingPhotoDirection ||
            Math.sign(activeIndex - previousIndex);

        this.pendingPhotoId = '';
        this.pendingPhotoOrigin = null;
        this.pendingPhotoDirection = 0;
        this.setActivePhotoSource(photoId);

        this.pageRoot.classList.add('is-photo-open');
        this.viewer.show({
            detail,
            namespace,
            locationLabel: `${SEECHEN_I18N.t(namespace, subdivision.NAME_KEY)} · ` +
                SEECHEN_I18N.t('TRAVEL', area.NAME_KEY),
            index: activeIndex,
            total: this.browseSession.items.length,
            hasPrevious: activeIndex > 0,
            hasNext: activeIndex < this.browseSession.items.length - 1,
            related,
            origin,
            replacesOpenPhoto,
            direction,
        });
        this.detailAbortController = null;
    }

    /**
     * Applies current filtering to stable DOM nodes.
     * @return {!Promise<void>}
     */
    async refreshFilterState() {
        if (!this.gallery || !this.filters) {
            return;
        }

        const revision = ++this.filterRevision;
        const matchingItems = this.getMatchingItems();
        const hasFilters = Boolean(
            this.selectedArea || this.selectedTags.size,
        );
        const visibleItems = hasFilters ?
            matchingItems.slice(0, this.filteredVisibleLimit) :
            this.filters.items.filter((item) => {
                return item.PAGE <= this.unfilteredPageCursor;
            });

        this.updateFilterControls(revision);
        await this.ensureResultPages(visibleItems);

        if (revision !== this.filterRevision || this.destroyed) {
            return;
        }

        const visibleIds = new Set(visibleItems.map((item) => item.ID));

        this.itemElements.forEach((element, itemId) => {
            this.setCollapsed(element, !visibleIds.has(itemId), revision);
        });
        this.empty.hidden = matchingItems.length !== 0;
        this.count.textContent =
            `${matchingItems.length} / ${this.gallery.total} ` +
            SEECHEN_I18N.t('TRAVEL', 'GALLERY_PHOTO_COUNT');
    }

    /** Loads the next unfiltered page or filtered result batch. */
    async loadMore() {
        if (!this.gallery || !this.filters) {
            return;
        }

        const hasFilters = Boolean(
            this.selectedArea || this.selectedTags.size,
        );

        if (hasFilters) {
            const matchingItems = this.getMatchingItems();

            if (this.filteredVisibleLimit >= matchingItems.length) {
                return;
            }

            this.filteredVisibleLimit += this.gallery.pageSize;
        } else {
            if (this.unfilteredPageCursor >= this.gallery.pages.length) {
                return;
            }

            this.unfilteredPageCursor++;
        }

        await this.refreshFilterState();
    }

    /**
     * Shows or hides the shared pagination loader.
     * @param {boolean} visible
     */
    setLoading(visible) {
        this.isLoading = visible;
        this.loading.hidden = !visible;
    }

    /** Clears one subdivision without replacing the gallery shell. */
    reset() {
        this.abortController?.abort();
        this.abortController = null;
        this.closeViewer({
            clearSession: true,
            restoreFocus: false,
            useSource: false,
        });
        this.pendingPhotoId = '';
        this.pendingPhotoOrigin = null;
        this.pendingPhotoDirection = 0;
        this.filterTimers.forEach((timerId) => {
            window.clearTimeout(timerId);
        });
        this.filterTimers.clear();
        this.filterRevision++;
        this.gallery = null;
        this.filters = null;
        this.itemElements.clear();
        this.itemPayloads.clear();
        this.loadedPages.clear();
        this.selectedArea = '';
        this.selectedTags.clear();
        this.unfilteredPageCursor = 0;
        this.filteredVisibleLimit = 0;
        this.columnCount = 0;
        this.lastScrollTop = 0;
        this.revealScrollDistance = 0;
        this.setCompact(false);
        this.areas.replaceChildren();
        this.tags.replaceChildren();
        this.columns.replaceChildren();
        this.empty.hidden = true;
        this.setLoading(false);
        this.scroll.scrollTop = 0;
    }

    /**
     * Opens, replaces, or closes the gallery for one Travel route.
     * @param {!Object} pageState
     * @return {!Promise<void>}
     */
    async update(pageState) {
        this.pageState = pageState;
        const panelRevision = ++this.panelRevision;
        const subdivision = pageState.location.subdivision;

        if (!subdivision || !pageState.gallery || !pageState.galleryFilters) {
            if (!this.isOpen) {
                this.pageRoot.classList.remove('is-gallery-open');
                this.root.classList.remove('is-open');
                this.root.hidden = true;
                this.reset();
                return;
            }

            this.isOpen = false;
            this.setCompact(false);
            this.scroll.scrollTop = 0;
            this.pageRoot.classList.remove('is-gallery-open');
            this.root.classList.remove('is-open');
            await waitForPanelMotion();

            if (
                panelRevision === this.panelRevision &&
                !this.isOpen
            ) {
                this.root.hidden = true;
                this.reset();
                logger.info('Travel gallery closed.');
            }
            return;
        }

        const isNewGallery =
            this.gallery?.subdivisionId !== pageState.gallery.subdivisionId;

        if (isNewGallery) {
            this.reset();
            this.gallery = pageState.gallery;
            this.filters = pageState.galleryFilters;
            this.unfilteredPageCursor = pageState.galleryPage?.page || 0;
            this.filteredVisibleLimit = pageState.gallery.pageSize;
            this.renderFilterControls();

            if (pageState.galleryPage) {
                this.appendPage(pageState.galleryPage);
            }
        }

        this.title.textContent = SEECHEN_I18N.t(
            `TRAVEL_${pageState.location.area.ID}`,
            subdivision.NAME_KEY,
        );
        await this.refreshFilterState();
        const requiresEntrance = this.root.hidden || !this.isOpen;

        if (requiresEntrance) {
            this.root.classList.remove('is-open');
            this.root.hidden = false;
            this.root.getBoundingClientRect();
            await waitForRenderFrame();

            if (
                panelRevision !== this.panelRevision ||
                this.destroyed
            ) {
                return;
            }
        }

        this.root.hidden = false;
        this.isOpen = true;
        this.pageRoot.classList.add('is-gallery-open');
        this.root.classList.add('is-open');
        await this.showPhoto(pageState.photoId || '');
        logger.info(`Travel gallery opened: ${subdivision.ID}`);
    }

    /** Refreshes runtime text owned by this component. */
    refreshLanguage() {
        if (!this.pageState?.location.subdivision || !this.gallery) {
            return;
        }

        this.title.textContent = SEECHEN_I18N.t(
            `TRAVEL_${this.pageState.location.area.ID}`,
            this.pageState.location.subdivision.NAME_KEY,
        );
        this.count.textContent =
            `${this.getMatchingItems().length} / ${this.gallery.total} ` +
            SEECHEN_I18N.t('TRAVEL', 'GALLERY_PHOTO_COUNT');
        this.root.querySelectorAll(SELECTOR.FILTER).forEach((control) => {
            control.textContent = this.getFilterLabel(
                control.dataset.seechenGalleryFilter,
                control.dataset.seechenGalleryValue,
            );
        });
        this.viewer.refreshLanguage();
    }

    /** Releases observers, requests, timers, and stable photo nodes. */
    destroy() {
        this.destroyed = true;
        this.panelRevision++;
        this.root.removeEventListener('click', this.handleClick);
        this.scroll.removeEventListener('scroll', this.handleScroll);

        if (this.scrollFrameId !== null) {
            window.cancelAnimationFrame(this.scrollFrameId);
            this.scrollFrameId = null;
        }

        this.compactAnimations.forEach((animation) => {
            animation.cancel();
        });
        this.compactAnimations.clear();

        this.resizeObserver.disconnect();
        this.intersectionObserver.disconnect();
        this.reset();
        this.viewer.destroy();
        this.pageRoot.classList.remove('is-gallery-open');
        this.pageRoot.classList.remove('is-photo-open');
        logger.debug('Travel gallery destroyed.');
    }
}

/**
 * Mounts a page-owned Travel photo wall.
 * @param {!Object} options
 * @return {!Object}
 */
export function mountSeeChenTravelGallery(options) {
    const gallery = new SeeChenTravelGallery(options);

    return {
        update(pageState) {
            return gallery.update(pageState);
        },
        refreshLanguage() {
            gallery.refreshLanguage();
        },
        destroy() {
            gallery.destroy();
        },
    };
}
