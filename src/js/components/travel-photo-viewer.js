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

/** @fileoverview Route-aware Travel photo detail presentation. */

import { TRAVEL_CONFIG } from '../config/travel-config.js';
import { getFilterLabel, getPhotoTitle } from './travel-presentation.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';
import { logger } from '../util/logger.js';

const {SWIPE_THRESHOLD_PX, PHOTO_MOTION_MS, PHOTO_REPLACE_MS, PHOTO_RETRACT_MS} = TRAVEL_CONFIG.PHOTO;
const SELECTOR = Object.freeze({
    DATE: '[data-seechen-travel-photo-date]',
    DESCRIPTION: '[data-seechen-travel-photo-description]',
    IMAGE: '[data-seechen-travel-photo-image]',
    LOADING: '[data-seechen-travel-photo-loading]',
    LOCATION: '[data-seechen-travel-photo-location]',
    OUTGOING_IMAGE: '[data-seechen-travel-photo-outgoing-image]',
    POSITION: '[data-seechen-travel-photo-position]',
    RELATED: '[data-seechen-travel-photo-related]',
    RELATED_SECTION: '[data-seechen-travel-photo-related-section]',
    SCROLL: '[data-seechen-travel-photo-scroll]',
    SPEC_LIST: '[data-seechen-travel-photo-spec-list]',
    SPECS: '[data-seechen-travel-photo-specs]',
    TAGS: '[data-seechen-travel-photo-tags]',
    TITLE: '[data-seechen-travel-photo-title]',
});

/**
 * Returns one required viewer descendant.
 * @param {!Element} root
 * @param {string} selector
 * @return {!Element}
 */
function getRequiredElement(root, selector) {
    const element = root.querySelector(selector);

    if (!element) {
        throw new Error(`Travel photo viewer element not found: ${selector}`);
    }

    return element;
}

class SeeChenTravelPhotoViewer {
    /**
     * @param {!Object} options
     * @param {!Element} options.root
     * @param {function(): void} options.onBack
     * @param {function(number): void} options.onNavigate
     * @param {function(string): void} options.onSelect
     * @param {function(): void} options.onCloseComplete
     */
    constructor({root, onBack, onNavigate, onSelect, onCloseComplete}) {
        this.root = root;
        root.style.setProperty('--seechen-photo-motion', `${PHOTO_MOTION_MS}ms`);
        this.onBack = onBack;
        this.onNavigate = onNavigate;
        this.onSelect = onSelect;
        this.onCloseComplete = onCloseComplete;
        this.date = getRequiredElement(root, SELECTOR.DATE);
        this.description = getRequiredElement(root, SELECTOR.DESCRIPTION);
        this.image = getRequiredElement(root, SELECTOR.IMAGE);
        this.loading = getRequiredElement(root, SELECTOR.LOADING);
        this.location = getRequiredElement(root, SELECTOR.LOCATION);
        this.outgoingImage = getRequiredElement(root, SELECTOR.OUTGOING_IMAGE);
        this.position = getRequiredElement(root, SELECTOR.POSITION);
        this.related = getRequiredElement(root, SELECTOR.RELATED);
        this.relatedSection = getRequiredElement(root, SELECTOR.RELATED_SECTION);
        this.scroll = getRequiredElement(root, SELECTOR.SCROLL);
        this.specList = getRequiredElement(root, SELECTOR.SPEC_LIST);
        this.specs = getRequiredElement(root, SELECTOR.SPECS);
        this.tags = getRequiredElement(root, SELECTOR.TAGS);
        this.title = getRequiredElement(root, SELECTOR.TITLE);
        this.current = null;
        this.isOpen = false;
        this.pointerStart = null;
        this.cancelCloseDelay = null;
        this.imageAnimation = null;
        this.outgoingAnimation = null;
        this.presentationRevision = 0;

        this.handleClick = this.handleClick.bind(this);
        this.handleKeydown = this.handleKeydown.bind(this);
        this.handlePointerDown = this.handlePointerDown.bind(this);
        this.handlePointerEnd = this.handlePointerEnd.bind(this);
        this.root.addEventListener('click', this.handleClick);
        this.handleCancel = event => {
            event.preventDefault();
            if (this.isOpen) this.onBack();
        };
        this.root.addEventListener('cancel', this.handleCancel);
        this.root.addEventListener('pointerdown', this.handlePointerDown);
        this.root.addEventListener('pointerup', this.handlePointerEnd);
        this.root.addEventListener('pointercancel', this.handlePointerEnd);
    }

    /** @param {!MouseEvent} event */
    handleClick(event) {
        if (!(event.target instanceof Element)) {
            return;
        }

        const action = event.target.closest('[data-seechen-photo-action]');

        if (!action) {
            if (
                event.target === this.root ||
                event.target === this.scroll ||
                event.target.matches(
                    '.seechen-travel__photo-figure, ' +
                    '.seechen-travel__photo-media',
                )
            ) {
                this.onBack();
            }
            return;
        }

        if (!this.root.contains(action)) {
            return;
        }

        switch (action.dataset.seechenPhotoAction) {
            case 'back':
                this.onBack();
                break;
            case 'previous':
                this.onNavigate(-1);
                break;
            case 'next':
                this.onNavigate(1);
                break;
            case 'select':
                this.onSelect(action.dataset.seechenPhotoId || '');
                break;
            default:
                break;
        }
    }

    /** @param {!KeyboardEvent} event */
    handleKeydown(event) {
        if (!this.isOpen) {
            return;
        }

        if (event.key === 'Tab') {
            const buttons = [...this.root.querySelectorAll('button:enabled')]
                .filter(button => button.getClientRects().length > 0);
            const first = buttons[0];
            const last = buttons.at(-1);
            const boundary = event.shiftKey ? first : last;
            if (first && (document.activeElement === boundary ||
                document.activeElement === this.root || !this.root.contains(document.activeElement))) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            }
        } else if (event.key === 'Escape') {
            event.preventDefault();
            this.onBack();
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            this.onNavigate(-1);
        } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            this.onNavigate(1);
        }
    }

    /** @param {!PointerEvent} event */
    handlePointerDown(event) {
        this.pointerStart = null;
        if (event.pointerType === 'mouse' || !event.isPrimary ||
            !event.target.closest('[data-seechen-photo-swipe]')) {
            return;
        }

        this.pointerStart = {id: event.pointerId, x: event.clientX, y: event.clientY};
    }

    /** @param {!PointerEvent} event */
    handlePointerEnd(event) {
        const start = this.pointerStart;
        if (!start || start.id !== event.pointerId) {
            return;
        }

        this.pointerStart = null;
        if (event.type === 'pointercancel') return;

        const deltaX = event.clientX - start.x;
        const deltaY = event.clientY - start.y;

        if (
            Math.abs(deltaX) >= SWIPE_THRESHOLD_PX &&
            Math.abs(deltaX) > Math.abs(deltaY)
        ) {
            this.onNavigate(deltaX < 0 ? 1 : -1);
        }
    }

    /** @param {boolean} visible */
    setLoading(visible) {
        this.root.classList.toggle('is-loading', visible);
        this.loading.setAttribute('aria-hidden', String(!visible));
    }

    /** Cancels a previous shared-element or replacement animation. */
    cancelImageAnimation() {
        this.imageAnimation?.cancel();
        this.outgoingAnimation?.cancel();
        this.imageAnimation = null;
        this.outgoingAnimation = null;
        this.outgoingImage.hidden = true;
        this.outgoingImage.removeAttribute('src');
    }

    /** @return {boolean} */
    prefersReducedMotion() {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    /**
     * Builds a FLIP transform between a viewport source and the large image.
     * @param {!Object} origin
     * @param {!DOMRect} target
     * @return {string}
     */
    getOriginTransform(origin, target) {
        const translateX = origin.left - target.left;
        const translateY = origin.top - target.top;
        const scaleX = origin.width / target.width;
        const scaleY = origin.height / target.height;

        return `translate(${translateX}px, ${translateY}px) ` +
            `scale(${scaleX}, ${scaleY})`;
    }

    /**
     * Runs one image animation and clears completed presentation effects.
     * @param {!Array<!Object>} keyframes
     * @param {number} duration
     */
    animateImage(keyframes, duration) {
        this.cancelImageAnimation();

        if (this.prefersReducedMotion()) {
            return;
        }

        const animation = this.image.animate(keyframes, {
            duration,
            easing: TRAVEL_CONFIG.MOTION_EASING,
            fill: 'both',
        });

        this.imageAnimation = animation;
        animation.finished.then(() => {
            if (this.imageAnimation === animation && this.isOpen) {
                animation.cancel();
                this.imageAnimation = null;
            }
        }).catch(() => undefined);
    }

    /** @param {?Object} origin */
    animateOpen(origin) {
        const target = this.image.getBoundingClientRect();

        if (
            origin &&
            target.width > 0 &&
            target.height > 0
        ) {
            this.animateImage(
                [
                    {
                        transformOrigin: 'top left',
                        transform: this.getOriginTransform(origin, target),
                        borderRadius: origin.borderRadius || '0',
                    },
                    {
                        transformOrigin: 'top left',
                        transform: 'translate(0, 0) scale(1, 1)',
                        borderRadius: '0',
                    },
                ],
                PHOTO_MOTION_MS,
            );
            return;
        }

        this.animateImage(
            [
                {opacity: 0, transform: 'scale(0.96)'},
                {opacity: 1, transform: 'scale(1)'},
            ],
            PHOTO_MOTION_MS,
        );
    }

    /** Preserves the current frame while its replacement image loads. */
    prepareReplacement() {
        const source = this.image.currentSrc || this.image.src;

        if (!source) {
            return;
        }

        this.outgoingImage.src = source;
        this.outgoingImage.hidden = false;
    }

    /** Slides adjacent photos in the direction of route navigation. */
    animateReplacement(direction) {
        const normalizedDirection = direction < 0 ? -1 : 1;
        const distance = Math.min(window.innerWidth * 0.12, 144);

        if (this.prefersReducedMotion() || this.outgoingImage.hidden) {
            this.outgoingImage.hidden = true;
            this.outgoingImage.removeAttribute('src');
            return;
        }

        const incomingAnimation = this.image.animate(
            [
                {
                    opacity: 0,
                    transform: `translateX(${normalizedDirection * distance}px) ` +
                        'scale(0.985)',
                },
                {opacity: 1, transform: 'translateX(0) scale(1)'},
            ],
            {
                duration: PHOTO_REPLACE_MS,
                easing: TRAVEL_CONFIG.MOTION_EASING,
                fill: 'both',
            },
        );
        const outgoingAnimation = this.outgoingImage.animate(
            [
                {opacity: 1, transform: 'translateX(0) scale(1)'},
                {
                    opacity: 0,
                    transform: `translateX(${-normalizedDirection * distance}px) ` +
                        'scale(0.985)',
                },
            ],
            {
                duration: PHOTO_REPLACE_MS,
                easing: TRAVEL_CONFIG.MOTION_EASING,
                fill: 'both',
            },
        );

        this.imageAnimation = incomingAnimation;
        this.outgoingAnimation = outgoingAnimation;
        Promise.allSettled([
            incomingAnimation.finished,
            outgoingAnimation.finished,
        ]).then(() => {
            if (
                this.imageAnimation !== incomingAnimation ||
                this.outgoingAnimation !== outgoingAnimation
            ) {
                return;
            }

            incomingAnimation.cancel();
            outgoingAnimation.cancel();
            this.imageAnimation = null;
            this.outgoingAnimation = null;
            this.outgoingImage.hidden = true;
            this.outgoingImage.removeAttribute('src');
        });
    }

    /** @param {?Object} origin */
    animateClose(origin) {
        const target = this.image.getBoundingClientRect();

        if (!origin || target.width <= 0 || target.height <= 0) {
            this.animateImage(
                [
                    {opacity: 1, transform: 'scale(1)'},
                    {opacity: 0, transform: 'scale(0.98)'},
                ],
                PHOTO_MOTION_MS,
            );
            return;
        }

        this.animateImage(
            [
                {
                    transformOrigin: 'top left',
                    transform: 'translate(0, 0) scale(1, 1)',
                    borderRadius: '0',
                },
                {
                    transformOrigin: 'top left',
                    transform: this.getOriginTransform(origin, target),
                    borderRadius: origin.borderRadius || '0',
                },
            ],
            PHOTO_MOTION_MS,
        );
    }

    /** @param {!Object} detail @return {!Array<!Array<string>>} */
    getSpecs(detail) {
        const camera = detail.camera || {};
        return Object.entries(TRAVEL_CONFIG.PHOTO.CAMERA_FIELDS)
            .filter(([field]) => camera[field] || camera[field] === 0)
            .map(([field, key]) => [key, String(camera[field])]);
    }

    /** Renders text that may change when the active language changes. */
    renderText() {
        if (!this.current) {
            return;
        }

        const {detail, namespace, areaKey, subdivisionKey, index, total} = this.current;
        this.position.textContent = SEECHEN_I18N.format('TRAVEL', 'PHOTO_POSITION', {
            index: index + 1,
            total,
        });
        this.location.textContent = SEECHEN_I18N.format('TRAVEL', 'PHOTO_LOCATION', {
            subdivision: SEECHEN_I18N.t(namespace, subdivisionKey),
            area: SEECHEN_I18N.t('TRAVEL', areaKey),
        });
        this.date.textContent = detail.capturedAt;
        this.date.hidden = !detail.capturedAt;
        this.title.textContent = getPhotoTitle(namespace, detail.id, detail.titleKey);
        this.description.textContent = detail.descriptionKey ?
            SEECHEN_I18N.t(namespace, detail.descriptionKey) :
            SEECHEN_I18N.t('TRAVEL', 'PHOTO_DESCRIPTION_UNAVAILABLE');
        this.image.alt = getPhotoTitle(namespace, detail.id);
        this.tags.replaceChildren(...detail.tags.map((tag) => {
            const item = document.createElement('span');
            item.textContent = getFilterLabel('tag', tag);
            return item;
        }));
        this.tags.hidden = detail.tags.length === 0;
        for (const button of this.related.children) {
            button.querySelector('span').textContent = getPhotoTitle(
                namespace,
                button.dataset.seechenPhotoId,
            );
        }

        [
            ['previous', 'PHOTO_PREVIOUS'],
            ['next', 'PHOTO_NEXT'],
        ].forEach(([action, key]) => {
            const control = this.root.querySelector(
                `[data-seechen-photo-action="${action}"]`,
            );
            const label = SEECHEN_I18N.t('TRAVEL', key);

            control?.setAttribute('aria-label', label);
            control?.setAttribute('title', label);
        });

        const specs = this.getSpecs(detail);

        this.specList.replaceChildren(...specs.flatMap(([key, value]) => {
            const term = document.createElement('dt');
            const description = document.createElement('dd');

            term.textContent = SEECHEN_I18N.t('TRAVEL', key);
            description.textContent = value;
            return [term, description];
        }));
        this.specs.hidden = specs.length === 0;
    }

    /** Renders related previews from the current filtered browsing sequence. */
    renderRelated() {
        const related = this.current?.related || [];

        this.related.replaceChildren(...related.map((item) => {
            const button = document.createElement('button');
            const image = document.createElement('img');
            const label = document.createElement('span');

            button.className = 'seechen-travel__photo-related-item';
            button.type = 'button';
            button.dataset.seechenPhotoAction = 'select';
            button.dataset.seechenPhotoId = item.id;
            image.src = item.preview;
            image.alt = '';
            image.loading = 'lazy';
            image.decoding = 'async';
            button.append(image, label);
            return button;
        }));
        this.relatedSection.hidden = related.length === 0;
    }

    /**
     * Opens or replaces the active detail without rebuilding the shell.
     * @param {!Object} presentation
     */
    show(presentation) {
        this.pointerStart = null;
        this.cancelCloseDelay?.();
        this.cancelImageAnimation();

        const revision = ++this.presentationRevision;
        const replacesOpenPhoto =
            presentation.replacesOpenPhoto && this.isOpen;
        let revealed = false;

        if (replacesOpenPhoto) {
            this.prepareReplacement();
        }

        this.current = presentation;
        this.root.classList.remove('is-image-error');
        this.setLoading(!replacesOpenPhoto);
        this.renderRelated();
        this.renderText();

        const previous = this.root.querySelector(
            '[data-seechen-photo-action="previous"]',
        );
        const next = this.root.querySelector(
            '[data-seechen-photo-action="next"]',
        );

        previous.disabled = !presentation.hasPrevious;
        next.disabled = !presentation.hasNext;

        if (!this.isOpen) {
            this.root.hidden = false;
            this.root.inert = false;
            if (!this.root.open) this.root.showModal();
            // Clicking a non-focusable image can move keyboard events to the document.
            document.addEventListener('keydown', this.handleKeydown);
            this.root.getBoundingClientRect();
            this.isOpen = true;
            this.root.classList.add('is-open');
        }

        this.scroll.scrollTop = 0;
        const reveal = () => {
            if (
                revealed ||
                revision !== this.presentationRevision ||
                !this.isOpen
            ) {
                return;
            }

            revealed = true;
            this.root.classList.remove('is-image-error');
            this.setLoading(false);
            window.requestAnimationFrame(() => {
                if (revision !== this.presentationRevision || !this.isOpen) {
                    return;
                }

                if (replacesOpenPhoto) {
                    this.animateReplacement(presentation.direction || 1);
                } else {
                    this.animateOpen(presentation.origin || null);
                }
            });
        };

        this.image.onload = reveal;
        this.image.onerror = () => {
            if (
                revealed ||
                revision !== this.presentationRevision ||
                !this.isOpen
            ) {
                return;
            }

            revealed = true;
            this.cancelImageAnimation();
            this.setLoading(false);
            this.root.classList.add('is-image-error');
            logger.warn(`Travel detail image failed: ${presentation.detail.image}`);
        };
        this.image.src = presentation.detail.image;

        if (this.image.complete && this.image.naturalWidth > 0) {
            window.requestAnimationFrame(reveal);
        }

        this.root.querySelector('[data-seechen-photo-action="back"]')?.focus({
            preventScroll: true,
        });
        logger.info(`Travel photo viewer opened: ${presentation.detail.id}`);
    }

    /** Restore the image's resting position before measuring its path back to the thumbnail. */
    async close(options = {}) {
        if (!this.isOpen) {
            if (this.root.hidden) this.onCloseComplete();
            return;
        }

        const revision = ++this.presentationRevision;
        const reduced = this.prefersReducedMotion();
        this.isOpen = false;
        document.removeEventListener('keydown', this.handleKeydown);
        this.pointerStart = null;
        this.root.inert = true;
        const offset = this.scroll.scrollTop;
        if (offset > 0 && !reduced) {
            const start = performance.now();
            let elapsed = 0;
            while (elapsed < PHOTO_RETRACT_MS) {
                const now = await new Promise(resolve => window.requestAnimationFrame(resolve));
                if (revision !== this.presentationRevision) return;
                elapsed = Math.max(0, now - start);
                const remaining = Math.max(0, 1 - elapsed / PHOTO_RETRACT_MS);
                this.scroll.scrollTop = offset * remaining ** 3;
            }
        }

        this.scroll.scrollTop = 0;
        this.animateClose(options.origin || null);
        this.root.classList.remove('is-open');
        // The gallery can focus a thumbnail only after the native modal closes.
        if (!reduced) {
            await new Promise(resolve => {
                const timer = window.setTimeout(resolve, PHOTO_MOTION_MS);
                this.cancelCloseDelay = () => {
                    window.clearTimeout(timer);
                    this.cancelCloseDelay = null;
                    resolve();
                };
            });
            if (revision !== this.presentationRevision) return;
            this.cancelCloseDelay = null;
        }
        this.root.close();
        this.root.hidden = true;
        this.current = null;
        this.cancelImageAnimation();
        this.onCloseComplete();
        logger.info('Travel photo viewer closed.');
    }

    refreshLanguage() {
        this.renderText();
    }

    destroy() {
        if (this.root.open) this.root.close();
        this.cancelCloseDelay?.();

        this.root.removeEventListener('click', this.handleClick);
        this.root.removeEventListener('cancel', this.handleCancel);
        if (this.isOpen) document.removeEventListener('keydown', this.handleKeydown);
        this.root.removeEventListener('pointerdown', this.handlePointerDown);
        this.root.removeEventListener('pointerup', this.handlePointerEnd);
        this.root.removeEventListener('pointercancel', this.handlePointerEnd);
        this.image.onload = null;
        this.image.onerror = null;
        this.cancelImageAnimation();
        this.presentationRevision++;
        this.pointerStart = null;
        this.isOpen = false;
        this.root.classList.remove('is-open');
        this.root.classList.remove('is-image-error');
        this.root.hidden = true;
        this.setLoading(false);
        this.current = null;
        this.onCloseComplete();
    }
}

/** @param {!Object} options @return {!Object} */
export function mountSeeChenTravelPhotoViewer(options) {
    const viewer = new SeeChenTravelPhotoViewer(options);

    return {
        close(options) {
            return viewer.close(options);
        },
        destroy() {
            viewer.destroy();
        },
        refreshLanguage() {
            viewer.refreshLanguage();
        },
        setLoading(visible) {
            viewer.setLoading(visible);
        },
        show(presentation) {
            viewer.show(presentation);
        },
    };
}
