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

/** @fileoverview Route-aware Travel photo detail presentation. */

import { SEECHEN_I18N } from '../services/i18n-service.js';
import { logger } from '../util/logger.js';

const SWIPE_THRESHOLD_PX = 48;
const PHOTO_MOTION_MS = 520;
const PHOTO_REPLACE_MS = 360;
const PHOTO_MOTION_EASING = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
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

/** @param {string} value @return {string} */
function humanizeSlug(value) {
    return value.replace(/-/g, ' ').toUpperCase();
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
        this.closeTimerId = null;
        this.imageAnimation = null;
        this.outgoingAnimation = null;
        this.presentationRevision = 0;

        this.handleClick = this.handleClick.bind(this);
        this.handleKeydown = this.handleKeydown.bind(this);
        this.handlePointerDown = this.handlePointerDown.bind(this);
        this.handlePointerUp = this.handlePointerUp.bind(this);
        this.root.addEventListener('click', this.handleClick);
        this.root.addEventListener('keydown', this.handleKeydown);
        this.image.parentElement.addEventListener(
            'pointerdown',
            this.handlePointerDown,
        );
        this.image.parentElement.addEventListener(
            'pointerup',
            this.handlePointerUp,
        );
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

        if (event.key === 'Escape') {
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
        if (event.pointerType === 'mouse') {
            return;
        }

        this.pointerStart = {id: event.pointerId, x: event.clientX, y: event.clientY};
    }

    /** @param {!PointerEvent} event */
    handlePointerUp(event) {
        if (!this.pointerStart || this.pointerStart.id !== event.pointerId) {
            return;
        }

        const deltaX = event.clientX - this.pointerStart.x;
        const deltaY = event.clientY - this.pointerStart.y;

        this.pointerStart = null;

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
            easing: PHOTO_MOTION_EASING,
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
                easing: PHOTO_MOTION_EASING,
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
                easing: PHOTO_MOTION_EASING,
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

        return [
            ['PHOTO_CAMERA', camera.model || ''],
            ['PHOTO_LENS', camera.lens || ''],
            ['PHOTO_FOCAL_LENGTH', camera.focalLength || ''],
            ['PHOTO_APERTURE', camera.aperture || ''],
            ['PHOTO_SHUTTER_SPEED', camera.shutterSpeed || ''],
            ['PHOTO_ISO', Number.isFinite(camera.iso) ? String(camera.iso) : ''],
        ].filter((entry) => entry[1]);
    }

    /** Renders text that may change when the active language changes. */
    renderText() {
        if (!this.current) {
            return;
        }

        const {detail, namespace, locationLabel} = this.current;

        this.position.textContent =
            `${this.current.index + 1} / ${this.current.total}`;
        this.location.textContent = locationLabel;
        this.date.textContent = detail.capturedAt;
        this.date.hidden = !detail.capturedAt;
        this.title.textContent = detail.titleKey ?
            SEECHEN_I18N.t(namespace, detail.titleKey) :
            humanizeSlug(detail.id);
        this.description.textContent = detail.descriptionKey ?
            SEECHEN_I18N.t(namespace, detail.descriptionKey) :
            SEECHEN_I18N.t('TRAVEL', 'PHOTO_DESCRIPTION_UNAVAILABLE');
        this.image.alt = this.title.textContent;
        this.tags.replaceChildren(...detail.tags.map((tag) => {
            const item = document.createElement('span');
            const key = `GALLERY_TAG_${tag.replace(/-/g, '_').toUpperCase()}`;

            item.textContent = SEECHEN_I18N.has('TRAVEL', key) ?
                SEECHEN_I18N.t('TRAVEL', key) :
                humanizeSlug(tag);
            return item;
        }));
        this.tags.hidden = detail.tags.length === 0;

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
            label.textContent = humanizeSlug(item.id);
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
        if (this.closeTimerId !== null) {
            window.clearTimeout(this.closeTimerId);
            this.closeTimerId = null;
        }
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
        this.renderText();
        this.renderRelated();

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

    /** Closes the detail layer while leaving its gallery session mounted. */
    close(options = {}) {
        if (!this.isOpen) {
            this.onCloseComplete();
            return;
        }

        this.presentationRevision++;
        this.animateClose(options.origin || null);
        this.isOpen = false;
        this.root.classList.remove('is-open');
        this.closeTimerId = window.setTimeout(() => {
            this.closeTimerId = null;

            if (!this.isOpen) {
                this.root.hidden = true;
                this.current = null;
                this.cancelImageAnimation();
                this.onCloseComplete();
            }
        }, PHOTO_MOTION_MS);
        logger.info('Travel photo viewer closed.');
    }

    refreshLanguage() {
        this.renderText();
    }

    destroy() {
        if (this.closeTimerId !== null) {
            window.clearTimeout(this.closeTimerId);
            this.closeTimerId = null;
        }

        this.root.removeEventListener('click', this.handleClick);
        this.root.removeEventListener('keydown', this.handleKeydown);
        this.image.parentElement.removeEventListener(
            'pointerdown',
            this.handlePointerDown,
        );
        this.image.parentElement.removeEventListener(
            'pointerup',
            this.handlePointerUp,
        );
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
            viewer.close(options);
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
