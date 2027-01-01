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
 * @fileoverview Paginated Travel photo wall with stable-column filtering.
 */

import { TRAVEL_CONFIG } from '../config/travel-config.js';
import { getFilterLabel, getPhotoTitle, getTravelPath } from './travel-presentation.js';
import { mountSeeChenTravelPhotoViewer } from
    './travel-photo-viewer.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';
import { logger } from '../util/logger.js';

const {
    COMPACT_ENTER_SCROLL_PX,
    COMPACT_EXIT_SCROLL_PX,
    COMPACT_REVEAL_DISTANCE_PX,
    FILTER_FADE_MS,
    PANEL_MOTION_MS,
} = TRAVEL_CONFIG.GALLERY;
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
    ERROR: '[data-seechen-travel-gallery-error]',
    FILTER: '[data-seechen-gallery-filter]',
    RETRY: '[data-seechen-gallery-retry]',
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

/** Keep one destination in the filtered sequence while a route is loading. */
export class TravelPhotoNavigation {
    constructor(replace) {
        this.replace = replace;
        this.reset();
    }

    reset() {
        this.current = null;
        this.pending = null;
    }

    move(direction) {
        if (!this.current) return;
        const index = (this.pending?.index ?? this.current.index) + direction;
        if (index >= 0 && index < this.current.total) return this.goTo(index);
    }

    select(photoId) {
        const target = this.current?.related.find(item => item.id === photoId);
        if (target) return this.goTo(target.index);
    }

    async goTo(index) {
        // Once the new photo is visible, input can advance it immediately
        // even if the map is still finishing the previous route transition.
        if (this.pending?.from === this.current) {
            this.pending.index = index;
            return;
        }

        const destination = {index, from: this.current};
        this.pending = destination;
        try {
            while (this.current.index !== destination.index) {
                destination.from = this.current;
                const {related, previousId, nextId, index: from} = this.current;
                // A long burst may extend past the available related previews.
                const target = related.find(item => item.index === destination.index);
                const id = target?.id ?? (destination.index < from ? previousId : nextId);
                if (!id) break;
                const result = await this.replace(id);
                if (this.pending !== destination || result.status !== 'ready' ||
                    this.current.detail.id !== id) break;
            }
        } catch (error) {
            logger.error('Travel photo navigation failed.', error);
        } finally {
            if (this.pending === destination) this.pending = null;
        }
    }
}

class SeeChenTravelGallery {
    /**
     * @param {!Object} options
     * @param {!Element} options.root
     * @param {!Element} options.pageRoot
     * @param {function(string, Object=): !Promise<*>} options.onNavigate
     * @param {function(string): !Promise<*>} options.onBack
     */
    constructor({root, pageRoot, onNavigate, onBack, onRetry}) {
        this.root = root;
        this.pageRoot = pageRoot;
        root.style.setProperty('--seechen-motion-drawer', `${PANEL_MOTION_MS}ms`);
        this.onNavigate = onNavigate;
        this.onBack = onBack;
        this.onRetry = onRetry;
        this.areas = getRequiredElement(root, SELECTOR.AREAS);
        this.columns = getRequiredElement(root, SELECTOR.COLUMNS);
        this.count = getRequiredElement(root, SELECTOR.COUNT);
        this.empty = getRequiredElement(root, SELECTOR.EMPTY);
        this.error = getRequiredElement(root, SELECTOR.ERROR);
        this.loading = getRequiredElement(root, SELECTOR.LOADING);
        this.scroll = getRequiredElement(root, SELECTOR.SCROLL);
        this.sentinel = getRequiredElement(root, SELECTOR.SENTINEL);
        this.tags = getRequiredElement(root, SELECTOR.TAGS);
        this.title = getRequiredElement(root, SELECTOR.TITLE);
        this.abortController = null;
        this.columnCount = 0;
        this.compactAnimations = new Set();
        this.filterTimers = new Map();
        this.gallery = null;
        this.batch = null;
        this.unfilteredBatch = null;
        this.itemElements = new Map();
        this.retryMore = false;
        this.pageState = null;
        this.photos = new TravelPhotoNavigation(id =>
            this.onNavigate(this.getPhotoRoute(id), {replace: true}),
        );
        this.openerId = '';
        this.activePhotoId = '';
        this.pendingPhotoId = '';
        this.pendingPhotoOrigin = null;
        this.detailAbortController = null;
        this.detailRevision = 0;
        this.selectedArea = '';
        this.selectedTags = new Set();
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
            onNavigate: direction => this.photos.move(direction),
            onSelect: photoId => this.photos.select(photoId),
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
                rootMargin: TRAVEL_CONFIG.GALLERY.PREFETCH_MARGIN,
                threshold: 0,
            },
        );
    }

    /**
     * Returns the number of visual columns for the current panel width.
     * @return {number}
     */
    getColumnCount() {
        const width = this.root.clientWidth;
        return 1 + TRAVEL_CONFIG.GALLERY.COLUMN_BREAKPOINTS_PX
            .filter(breakpoint => width >= breakpoint).length;
    }

    /** Keeps existing photo nodes while assigning them to responsive columns. */
    rebuildColumns() {
        const nextCount = this.getColumnCount();

        if (nextCount === this.columnCount && this.columns.children.length) {
            return;
        }

        const focused = this.columns.contains(document.activeElement) ?
            document.activeElement : null;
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
        focused?.focus({preventScroll: true});
    }

    /** @param {!ResizeObserverEntry} entries */
    handleResize(entries) {
        if (entries.length) {
            this.rebuildColumns();
        }
    }

    canLoadMore() {
        return this.isOpen && this.batch?.nextCursor != null && !this.pageState.photoId &&
            !this.abortController && this.error.hidden;
    }

    /** Re-arm after a batch, including when the wall is shorter than the viewport. */
    observeNextPage() {
        if (this.canLoadMore()) {
            this.intersectionObserver.observe(this.sentinel);
        }
    }

    /** @param {!Array<!IntersectionObserverEntry>} entries */
    handleIntersection(entries) {
        if (
            this.canLoadMore() &&
            entries.some(entry => entry.isIntersecting)
        ) {
            this.refreshFilterState(true);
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
                    easing: TRAVEL_CONFIG.MOTION_EASING,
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

        const retry = event.target.closest(SELECTOR.RETRY);
        if (retry) {
            if (this.pageState.galleryFailed) {
                retry.disabled = true;
                this.onRetry()
                    .catch(error => logger.error('Travel album retry failed.', error))
                    .finally(() => { retry.disabled = false; });
            } else {
                this.refreshFilterState(this.retryMore);
            }
            return;
        }

        const photo = event.target.closest('[data-seechen-gallery-id]');

        if (photo && !photo.inert && this.root.contains(photo)) {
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

        this.openerId = '';
        logger.debug(
            `Travel gallery filter changed: ${type}/${value || 'all'}`,
        );
        this.refreshFilterState();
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
        return getFilterLabel(type, value, `TRAVEL_${this.pageState.location.area.ID}`);
    }

    /** Keep the same buttons while their availability changes. */
    renderFilterControls({areas, tags}) {
        this.areas.replaceChildren(...areas.map(({value}) =>
            this.createFilterControl('area', value),
        ));
        this.tags.replaceChildren(...tags.map(({value}) =>
            this.createFilterControl('tag', value),
        ));
    }

    getSelection() {
        return {area: this.selectedArea, tags: [...this.selectedTags]};
    }

    /**
     * Transitions one node through opacity and zero-size states.
     * @param {!HTMLElement} element
     * @param {boolean} collapsed
     */
    setCollapsed(element, collapsed) {
        if (element.dataset.seechenGalleryCollapsed === String(collapsed)) return;

        element.inert = collapsed;
        if (element instanceof HTMLButtonElement) element.disabled = collapsed;
        const oldTimer = this.filterTimers.get(element);

        if (oldTimer !== undefined) {
            window.clearTimeout(oldTimer);
            this.filterTimers.delete(element);
        }

        element.dataset.seechenGalleryCollapsed = String(collapsed);

        if (!collapsed) {
            element.classList.remove('is-filter-collapsed');
            window.requestAnimationFrame(() => {
                if (!element.inert) {
                    element.classList.remove('is-filter-hiding');
                }
            });
            return;
        }

        element.classList.add('is-filter-hiding');
        const timerId = window.setTimeout(() => {
            this.filterTimers.delete(element);

            element.classList.add('is-filter-collapsed');
        }, FILTER_FADE_MS);

        this.filterTimers.set(element, timerId);
    }

    updateFilterControls(batch) {
        this.root.querySelectorAll(SELECTOR.FILTER).forEach(control => {
            const isArea = control.dataset.seechenGalleryFilter === 'area';
            const value = control.dataset.seechenGalleryValue;
            const active = isArea ? this.selectedArea === value : this.selectedTags.has(value);
            const options = isArea ? batch.areas : batch.tags;
            const available = options.find(option => option.value === value)?.available;
            control.classList.toggle('is-active', active);
            control.setAttribute('aria-pressed', String(active));
            this.setCollapsed(control, !available && !active);
        });
    }

    /** Translate both the thumbnail and the action without replacing its button. */
    updateItemLabel(figure) {
        const title = getPhotoTitle(
            `TRAVEL_${this.pageState.location.area.ID}`,
            figure.dataset.seechenGalleryId,
        );
        figure.querySelector('img').alt = title;
        figure.querySelector('button').setAttribute(
            'aria-label',
            SEECHEN_I18N.format('TRAVEL', 'PHOTO_OPEN', {title}),
        );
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
     * @return {!HTMLElement}
     */
    createItemElement(item) {
        const figure = document.createElement('figure');
        const media = document.createElement('button');
        const image = document.createElement('img');
        const loading = document.createElement('div');

        figure.className = 'seechen-travel__gallery-item is-loading';
        figure.inert = true;
        figure.dataset.seechenGalleryCollapsed = 'true';
        figure.classList.add('is-filter-hiding', 'is-filter-collapsed');
        figure.dataset.seechenGalleryId = item.id;
        figure.dataset.seechenGalleryOrder = String(item.order);
        media.className = 'seechen-travel__gallery-media';
        media.type = 'button';

        image.className = 'seechen-travel__gallery-image';
        image.src = item.preview;
        image.loading = 'lazy';
        image.decoding = 'async';
        loading.className = 'seechen-travel__gallery-image-loading';
        loading.setAttribute('aria-hidden', 'true');
        loading.append(this.createLoadingDots());
        image.addEventListener('load', () => {
            const ratio = image.naturalWidth / image.naturalHeight;

            figure.dataset.seechenGalleryShape = ratio > TRAVEL_CONFIG.GALLERY.LANDSCAPE_RATIO ?
                'landscape' :
                ratio < TRAVEL_CONFIG.GALLERY.PORTRAIT_RATIO ? 'portrait' : 'square';
            figure.classList.remove('is-loading');
        }, {once: true});
        image.addEventListener('error', () => {
            figure.classList.remove('is-loading');
            figure.classList.add('is-error');
            logger.warn(`Travel gallery image failed: ${item.preview}`);
        }, {once: true});
        media.append(image, loading);
        figure.append(media);
        this.updateItemLabel(figure);
        return figure;
    }

    /** Place new thumbnails by their stable display order, preserving existing nodes. */
    appendItems(items) {
        this.rebuildColumns();
        for (const item of items) {
            if (this.itemElements.has(item.id)) continue;

            const figure = this.createItemElement(item);
            const column = this.columns.children[(item.order - 1) % this.columnCount];
            let previous = column.lastElementChild;
            while (previous && Number(previous.dataset.seechenGalleryOrder) > item.order) {
                previous = previous.previousElementSibling;
            }
            column.insertBefore(figure, previous ? previous.nextSibling : column.firstChild);
            this.itemElements.set(item.id, figure);
        }
    }

    /** @param {string} photoId @return {string} */
    getPhotoRoute(photoId) {
        const location = this.pageState.location;

        return getTravelPath(location.area, location.subdivision, photoId);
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
        const figure = this.itemElements.get(photoId);
        if (!figure || figure.inert) return;

        this.openerId = photoId;
        this.pendingPhotoId = photoId;
        this.pendingPhotoOrigin = this.getPhotoOrigin(source);
        this.onNavigate(this.getPhotoRoute(photoId)).catch((error) => {
            this.pendingPhotoId = '';
            this.pendingPhotoOrigin = null;
            logger.error('Travel photo navigation failed.', error);
        });
    }

    /** Returns to the current subdivision without creating another entry. */
    closePhoto() {
        if (!this.pageState?.location.subdivision) {
            return;
        }

        const {area, subdivision} = this.pageState.location;
        const path = getTravelPath(area, subdivision);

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
        const focusPhotoId = this.openerId || activePhotoId;
        const origin = useSource ?
            this.getPhotoOriginById(activePhotoId) :
            null;

        const revision = ++this.detailRevision;
        this.detailAbortController?.abort();
        this.detailAbortController = null;
        this.pendingPhotoId = '';
        this.pendingPhotoOrigin = null;
        this.photos.reset();
        this.viewer.setLoading(false);
        const closing = this.viewer.close({origin});
        this.pageRoot.classList.remove('is-photo-open');

        if (clearSession) this.openerId = '';

        if (restoreFocus && activePhotoId) {
            closing.then(() => {
                if (this.destroyed || revision !== this.detailRevision) return;
                this.itemElements.get(focusPhotoId)
                    ?.querySelector('button')
                    ?.focus({preventScroll: true});
            });
        }
    }

    /** The repository returns the detail and neighbors for the current selection. */
    async showPhoto(photoId, routeSignal) {
        if (!photoId) {
            this.closeViewer();
            return;
        }

        const revision = ++this.detailRevision;
        this.detailAbortController?.abort();
        this.detailAbortController = new AbortController();
        const signal = AbortSignal.any([routeSignal, this.detailAbortController.signal]);
        this.viewer.setLoading(!this.activePhotoId);
        const photo = await this.gallery.getPhoto(photoId, {
            ...this.getSelection(),
            relatedLimit: TRAVEL_CONFIG.PHOTO.RELATED_LIMIT,
            signal,
        });
        if (signal.aborted || revision !== this.detailRevision) return;
        if (!photo) {
            this.closeViewer();
            return;
        }

        const {area, subdivision} = this.pageState.location;
        const {detail, related, index, total} = photo;
        const opensFromThumbnail = this.pendingPhotoId === photoId;
        const origin = opensFromThumbnail ? this.pendingPhotoOrigin : null;
        const replacesOpenPhoto = Boolean(this.activePhotoId);
        const direction = Math.sign(index - (this.photos.current?.index ?? index));
        this.photos.current = photo;
        this.openerId ||= photoId;

        this.pendingPhotoId = '';
        this.pendingPhotoOrigin = null;
        this.setActivePhotoSource(photoId);

        this.pageRoot.classList.add('is-photo-open');
        this.viewer.show({
            detail,
            namespace: `TRAVEL_${area.ID}`,
            areaKey: area.NAME_KEY,
            subdivisionKey: subdivision.NAME_KEY,
            index,
            total,
            hasPrevious: Boolean(photo.previousId),
            hasNext: Boolean(photo.nextId),
            related,
            origin,
            replacesOpenPhoto,
            direction,
        });
        this.detailAbortController = null;
    }

    updateCount() {
        const {count, total} = this.batch;
        this.count.textContent = SEECHEN_I18N.format(
            'TRAVEL', 'GALLERY_PHOTO_COUNT', {count, total},
        );
    }

    /** Only commit a cursor after its thumbnails are available. */
    showBatch(result, more = false) {
        this.appendItems(result.items);
        this.batch = more ?
            {...result, items: [...this.batch.items, ...result.items]} : result;
        if (!this.selectedArea && !this.selectedTags.size) this.unfilteredBatch = this.batch;
        this.updateFilterControls(result);
        this.updateCount();
        this.count.hidden = false;
        this.empty.hidden = result.count !== 0;
        for (const item of result.items) {
            this.setCollapsed(this.itemElements.get(item.id), false);
        }
    }

    async refreshFilterState(more = false) {
        if (!this.gallery) return;

        this.intersectionObserver.unobserve(this.sentinel);
        this.abortController?.abort();
        const controller = new AbortController();
        const {signal} = controller;
        this.abortController = controller;
        this.error.hidden = true;
        this.loading.hidden = false;
        if (!more) {
            // Do not let a stale selection accept input during a slow request.
            this.itemElements.forEach(element => this.setCollapsed(element, true));
            this.updateFilterControls(this.unfilteredBatch);
            this.empty.hidden = true;
            this.count.hidden = true;
        }
        try {
            const restore = !more && !this.selectedArea && !this.selectedTags.size;
            const result = restore ? this.unfilteredBatch : await this.gallery.list({
                ...this.getSelection(),
                cursor: more ? this.batch.nextCursor : null,
                signal,
            });
            if (!signal.aborted) this.showBatch(result, more);
        } catch (error) {
            if (signal.aborted) return;
            this.retryMore = more;
            this.error.hidden = false;
            logger.error('Travel gallery batch failed.', error);
        } finally {
            if (!signal.aborted) {
                this.abortController = null;
                this.loading.hidden = true;
                this.observeNextPage();
            }
        }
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
        this.filterTimers.forEach((timerId) => {
            window.clearTimeout(timerId);
        });
        this.filterTimers.clear();
        this.intersectionObserver.unobserve(this.sentinel);
        this.retryMore = false;
        this.error.hidden = true;
        this.gallery = null;
        this.batch = null;
        this.unfilteredBatch = null;
        this.itemElements.clear();
        this.selectedArea = '';
        this.selectedTags.clear();
        this.columnCount = 0;
        this.lastScrollTop = 0;
        this.revealScrollDistance = 0;
        this.setCompact(false);
        this.areas.replaceChildren();
        this.tags.replaceChildren();
        this.columns.replaceChildren();
        this.empty.hidden = true;
        this.loading.hidden = true;
        this.scroll.scrollTop = 0;
    }

    /** Leave only the visible controls in the keyboard navigation order. */
    setPanelOpen(open) {
        if (!open || !this.isOpen) this.root.inert = !open;
        this.isOpen = open;
        this.root.classList.toggle('is-open', open);
        this.pageRoot.classList.toggle('is-gallery-open', open);
        this.pageRoot.querySelectorAll('[data-seechen-map-control]').forEach(control => {
            control.inert = open;
        });
        if (!open) {
            // Stop requests at the start of the exit, before the panel finishes fading.
            this.intersectionObserver.unobserve(this.sentinel);
            this.abortController?.abort();
            this.detailAbortController?.abort();
            this.gallery = null;
        }
    }

    /**
     * Opens, replaces, or closes the gallery for one Travel route.
     * @param {!Object} pageState
     * @param {!AbortSignal} signal
     * @return {!Promise<void>}
     */
    async update(pageState, signal) {
        this.pageState = pageState;
        const panelRevision = ++this.panelRevision;
        const subdivision = pageState.location.subdivision;

        if (!subdivision || (!pageState.gallery && !pageState.galleryFailed)) {
            if (!this.isOpen) {
                this.setPanelOpen(false);
                this.root.hidden = true;
                this.reset();
                return;
            }

            this.setPanelOpen(false);
            this.setCompact(false);
            this.scroll.scrollTop = 0;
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

        if (pageState.galleryFailed) {
            this.reset();
            this.count.hidden = true;
            this.error.hidden = false;
        } else if (this.gallery !== pageState.gallery) {
            this.reset();
            this.gallery = pageState.gallery;
            this.renderFilterControls(this.gallery.first);
            this.showBatch(this.gallery.first);
        }

        this.title.textContent = SEECHEN_I18N.t(
            `TRAVEL_${pageState.location.area.ID}`,
            subdivision.NAME_KEY,
        );
        const requiresEntrance = this.root.hidden || !this.isOpen;

        if (requiresEntrance) {
            this.root.classList.remove('is-open');
            this.root.hidden = false;
            this.root.getBoundingClientRect();
            await waitForRenderFrame();

            if (
                panelRevision !== this.panelRevision ||
                this.destroyed || signal.aborted
            ) {
                return;
            }
        }

        this.root.hidden = false;
        this.setPanelOpen(true);
        if (pageState.galleryFailed) return;
        this.observeNextPage();
        await this.showPhoto(pageState.photoId, signal);
        logger.info(`Travel gallery opened: ${subdivision.ID}`);
    }

    /** Refreshes runtime text owned by this component. */
    refreshLanguage() {
        if (!this.pageState?.location.subdivision) {
            return;
        }

        this.title.textContent = SEECHEN_I18N.t(
            `TRAVEL_${this.pageState.location.area.ID}`,
            this.pageState.location.subdivision.NAME_KEY,
        );
        if (!this.gallery) return;
        this.updateCount();
        this.itemElements.forEach(figure => this.updateItemLabel(figure));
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
        this.setPanelOpen(false);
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
        update(pageState, signal) {
            return gallery.update(pageState, signal);
        },
        refreshLanguage() {
            gallery.refreshLanguage();
        },
        destroy() {
            gallery.destroy();
        },
    };
}
