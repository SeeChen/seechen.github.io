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
 * @fileoverview Smooth section navigation service for SeeChen Website.
 */

const DEFAULT_TRANSITION_TIMEOUT = 900;
const POSITION_TOLERANCE = 2;
const SCROLL_MODE_ATTRIBUTE = 'data-seechen-section-scroll';

const SCROLL_MODE = Object.freeze({
    FREE: 'free',
    SNAP: 'snap',
});

const KEY_DIRECTION = Object.freeze({
    ArrowDown: 1,
    ArrowUp: -1,
    PageDown: 1,
    PageUp: -1,
});

/**
 * Returns the document scroll position for an element.
 * @param {!Element} element
 * @return {number}
 */
function getElementTop(element) {
    return element.getBoundingClientRect().top + window.scrollY;
}

/**
 * Finds the target nearest to the current scroll position.
 * @param {!Array<!Element>} targets
 * @return {number}
 */
function findCurrentIndex(targets) {
    let closestIndex = 0;
    let closestDistance = Number.POSITIVE_INFINITY;

    targets.forEach((target, index) => {
        const distance = Math.abs(getElementTop(target) - window.scrollY);

        if (distance < closestDistance) {
            closestIndex = index;
            closestDistance = distance;
        }
    });

    return closestIndex;
}

/**
 * Checks whether keyboard input belongs to an interactive control.
 * @param {?EventTarget} target
 * @return {boolean}
 */
function isInteractiveTarget(target) {
    return target instanceof Element && Boolean(target.closest(
        'a, button, input, select, textarea, [contenteditable="true"], ' +
        'audio, video, [role="button"], [data-seechen-media-player]',
    ));
}

/**
 * Normalizes and validates section targets.
 * @param {!Array<!Element>} targets
 * @return {!Array<!Element>}
 */
function normalizeTargets(targets) {
    if (!Array.isArray(targets)) {
        throw new TypeError('Section scroller targets must be an array.');
    }

    const normalizedTargets = targets.filter((target) => {
        return target instanceof Element;
    });

    if (normalizedTargets.length < 2) {
        throw new TypeError('Section scroller requires at least two targets.');
    }

    return normalizedTargets;
}

/**
 * Resolves an adjacent section without trapping final-target scrolling.
 * @param {!Array<!Element>} targets
 * @param {number} direction
 * @return {number}
 */
function resolveAdjacentIndex(targets, direction) {
    const currentIndex = findCurrentIndex(targets);
    const finalIndex = targets.length - 1;
    const finalTargetTop = getElementTop(targets[finalIndex]);

    if (
        currentIndex === finalIndex &&
        window.scrollY > finalTargetTop + POSITION_TOLERANCE
    ) {
        return -1;
    }

    const nextIndex = currentIndex + direction;
    return nextIndex >= 0 && nextIndex <= finalIndex ? nextIndex : -1;
}

export const SEECHEN_SECTION_SCROLLER = {
    /**
     * Attaches smooth section navigation to the current page lifecycle.
     * @param {{targets: !Array<!Element>, signal: (!AbortSignal|undefined)}} options
     * @return {Function}
     */
    attach(options) {
        const targets = normalizeTargets(options?.targets);
        const signal = options?.signal;
        const finalTargetIndex = targets.length - 1;
        const reducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        );
        let isAttached = true;
        let isTransitioning = false;
        let transitionTimeoutId = null;

        /**
         * Exposes the active scroll behavior to page styling.
         * @param {string} mode
         */
        function setScrollMode(mode) {
            if (
                document.documentElement.getAttribute(
                    SCROLL_MODE_ATTRIBUTE,
                ) === mode
            ) {
                return;
            }

            document.documentElement.setAttribute(
                SCROLL_MODE_ATTRIBUTE,
                mode,
            );
        }

        /** Keeps touch and programmatic scrolling aligned with the final target. */
        function synchronizeScrollMode() {
            const finalTargetTop = getElementTop(targets[finalTargetIndex]);
            setScrollMode(
                window.scrollY >= finalTargetTop - POSITION_TOLERANCE ?
                    SCROLL_MODE.FREE : SCROLL_MODE.SNAP,
            );
        }

        /** Releases the input lock after a completed transition. */
        function finishTransition() {
            if (transitionTimeoutId !== null) {
                window.clearTimeout(transitionTimeoutId);
                transitionTimeoutId = null;
            }

            isTransitioning = false;
        }

        /**
         * Moves to one registered target.
         * @param {number} targetIndex
         */
        function moveTo(targetIndex) {
            isTransitioning = true;
            setScrollMode(
                targetIndex === finalTargetIndex ?
                    SCROLL_MODE.FREE : SCROLL_MODE.SNAP,
            );
            window.scrollTo({
                top: Math.round(getElementTop(targets[targetIndex])),
                left: 0,
                behavior: reducedMotion.matches ? 'auto' : 'smooth',
            });

            if (reducedMotion.matches) {
                finishTransition();
                return;
            }

            transitionTimeoutId = window.setTimeout(
                finishTransition,
                DEFAULT_TRANSITION_TIMEOUT,
            );
        }

        /**
         * Moves by one section when a valid target exists.
         * @param {number} direction
         * @return {boolean}
         */
        function moveBy(direction) {
            const targetIndex = resolveAdjacentIndex(targets, direction);

            if (targetIndex < 0) {
                return false;
            }

            moveTo(targetIndex);
            return true;
        }

        /**
         * Converts a wheel gesture into one section transition.
         * @param {!WheelEvent} event
         */
        function handleWheel(event) {
            if (
                event.ctrlKey ||
                Math.abs(event.deltaY) <= Math.abs(event.deltaX)
            ) {
                return;
            }

            if (isTransitioning) {
                event.preventDefault();
                return;
            }

            const direction = Math.sign(event.deltaY);

            if (direction !== 0 && moveBy(direction)) {
                event.preventDefault();
            }
        }

        /**
         * Supports one-section keyboard navigation.
         * @param {!KeyboardEvent} event
         */
        function handleKeydown(event) {
            if (
                event.defaultPrevented ||
                event.metaKey ||
                event.ctrlKey ||
                event.altKey ||
                isInteractiveTarget(event.target)
            ) {
                return;
            }

            if (isTransitioning) {
                if (event.key in KEY_DIRECTION || event.key === 'Home') {
                    event.preventDefault();
                }

                return;
            }

            if (event.key === 'Home') {
                event.preventDefault();
                moveTo(0);
                return;
            }

            let direction = KEY_DIRECTION[event.key] || 0;

            if (event.key === ' ') {
                direction = event.shiftKey ? -1 : 1;
            }

            if (direction !== 0 && moveBy(direction)) {
                event.preventDefault();
            }
        }

        /** Removes all listeners and pending transition state. */
        function detach() {
            if (!isAttached) {
                return;
            }

            isAttached = false;
            finishTransition();
            document.documentElement.removeAttribute(SCROLL_MODE_ATTRIBUTE);
            window.removeEventListener('wheel', handleWheel);
            window.removeEventListener('keydown', handleKeydown);
            window.removeEventListener('scroll', synchronizeScrollMode);
            window.removeEventListener('scrollend', finishTransition);
            signal?.removeEventListener('abort', detach);
        }

        setScrollMode(
            findCurrentIndex(targets) === finalTargetIndex ?
                SCROLL_MODE.FREE : SCROLL_MODE.SNAP,
        );
        window.addEventListener('wheel', handleWheel, { passive: false });
        window.addEventListener('keydown', handleKeydown);
        window.addEventListener('scroll', synchronizeScrollMode, {
            passive: true,
        });
        window.addEventListener('scrollend', finishTransition);
        signal?.addEventListener('abort', detach, { once: true });

        return detach;
    },
};
