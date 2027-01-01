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
 * @fileoverview Home travel carousel controls, transitions and lifecycle cleanup.
 */

import { HOME_CONFIG } from '../config/home-config.js';

const TRAVEL_CAROUSEL_SELECTOR  = '[data-seechen-travel-carousel]';
const TRAVEL_TRACK_SELECTOR     = '[data-seechen-travel-track]';
const TRAVEL_CARD_SELECTOR      = '[data-seechen-travel-highlight]';
const TRAVEL_CONTROL_SELECTOR   = '.seechen-home__travel-dot[data-seechen-travel-index]';
const TRAVEL_DIRECTION_SELECTOR = '[data-seechen-travel-direction]';

/**
 * Enables native Travel carousel navigation and active pagination.
 * @param {string=} returnId Highlight to restore on history return.
 * @return {Function}
 */
export function attachTravelCarousel(returnId) {
    const carousel = document.querySelector(TRAVEL_CAROUSEL_SELECTOR);
    const track    = carousel?.querySelector(TRAVEL_TRACK_SELECTOR);
    const cards    = track ? [...track.querySelectorAll(TRAVEL_CARD_SELECTOR)] : [];
    const controls = carousel ?
        [...carousel.querySelectorAll(TRAVEL_CONTROL_SELECTOR)] : [];
    const directionControls = carousel ?
        [...carousel.querySelectorAll(TRAVEL_DIRECTION_SELECTOR)] : [];

    if (!carousel || !track || cards.length === 0) {
        return () => {};
    }

    let activeIndex = -1;
    let destination = null;

    /**
     * Reflects the current card in every pagination control.
     * @param {number} index
     */
    function setActiveIndex(index) {

        if (index < 0 || index >= cards.length || index === activeIndex) {
            return;
        }

        activeIndex = index;
        controls.forEach((control, controlIndex) => {
            const isActive = controlIndex === activeIndex;
            control.classList.toggle('is-active', isActive);

            if (isActive) {
                control.setAttribute('aria-current', 'true');
            } else {
                control.removeAttribute('aria-current');
            }
        });

        directionControls.forEach((control) => {
            const direction = Number(
                control.dataset.seechenTravelDirection,
            );
            const isDisabled = direction < 0 ?
                activeIndex === 0 :
                activeIndex === cards.length - 1;

            control.disabled = isDisabled;
            control.setAttribute('aria-disabled', String(isDisabled));
        });

        carousel.classList.toggle(
            'has-previous',
            activeIndex > 0,
        );

        carousel.classList.toggle(
            'has-next',
            activeIndex < cards.length - 1,
        );
    }

    /**
     * Scrolls one card to the center of the Travel track.
     * @param {number} index
     * @param {boolean=} restore
     */
    function moveTo(index, restore = false) {
        if (index < 0 || index >= cards.length) {
            return;
        }

        const reducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches;

        destination = index;
        setActiveIndex(index);
        const centeredOffset = cards[index].offsetLeft -
            (track.clientWidth - cards[index].offsetWidth) / 2;
        track.scrollTo({
            top: 0,
            left: Math.max(0, centeredOffset),
            behavior: restore || reducedMotion ? 'instant' : 'smooth',
        });
    }

    /** Handles a click on any configured pagination dot. */
    function handleControlClick(event) {
        const directionControl = event.target.closest(
            TRAVEL_DIRECTION_SELECTOR,
        );

        if (directionControl && carousel.contains(directionControl)) {
            moveTo(
                activeIndex +
                Number(directionControl.dataset.seechenTravelDirection),
            );
            return;
        }

        const control = event.target.closest(TRAVEL_CONTROL_SELECTOR);

        if (!control || !carousel.contains(control)) {
            return;
        }

        moveTo(Number(control.dataset.seechenTravelIndex));
    }

    /** Supports focused left and right carousel navigation. */
    function handleTrackKeydown(event) {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
            event.shiftKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) {
            return;
        }

        const direction = event.key === 'ArrowRight' ? 1 : -1;
        const targetIndex = Math.min(
            cards.length - 1,
            Math.max(0, activeIndex + direction),
        );

        if (targetIndex !== activeIndex) {
            event.preventDefault();
            moveTo(targetIndex);
        }
    }

    // Ignore cards passing through the viewport on the way to a chosen dot.
    // Native dragging and wheel input take over immediately.
    function releaseDestination() {
        destination = null;
    }

    const observer = new IntersectionObserver((entries) => {
        const visibleEntry = entries
            .filter(entry => entry.isIntersecting && entry.intersectionRatio > .5)
            .sort((first, second) => {
                return second.intersectionRatio - first.intersectionRatio;
            })[0];

        if (!visibleEntry) {
            return;
        }

        const index = Number(visibleEntry.target.dataset.seechenTravelIndex);
        if (destination !== null && destination !== index) return;
        releaseDestination();
        setActiveIndex(index);
    }, {
        root: track,
        threshold: HOME_CONFIG.TRAVEL_CAROUSEL_THRESHOLDS,
    });

    const origin = returnId && cards.find(card => card.dataset.seechenTravelHighlight === returnId);
    if (origin) {
        moveTo(cards.indexOf(origin), true);
        if (document.activeElement === document.body) {
            origin.querySelector('a[href]')?.focus({preventScroll: true});
        }
    } else {
        setActiveIndex(0);
    }
    cards.forEach((card) => observer.observe(card));
    carousel.addEventListener('click', handleControlClick);
    track.addEventListener('keydown', handleTrackKeydown);
    track.addEventListener('pointerdown', releaseDestination);
    track.addEventListener('wheel', releaseDestination, {passive: true});
    track.addEventListener('scrollend', releaseDestination);

    return () => {
        observer.disconnect();
        carousel.removeEventListener('click', handleControlClick);
        track.removeEventListener('keydown', handleTrackKeydown);
        track.removeEventListener('pointerdown', releaseDestination);
        track.removeEventListener('wheel', releaseDestination);
        track.removeEventListener('scrollend', releaseDestination);
    };
}
