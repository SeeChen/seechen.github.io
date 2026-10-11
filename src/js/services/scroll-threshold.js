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
 * @fileoverview Shared scroll-threshold state service for SeeChen Website.
 */

import { logger } from '../util/logger.js';

export const SEECHEN_SCROLL_POSITION = Object.freeze({
    BEFORE: 'BEFORE',
    AFTER: 'AFTER',
});

const SUBSCRIPTIONS = new Set();

let animationFrameId = null;
let isListening = false;

/**
 * Validates threshold options.
 * @param {!Object} options
 */
function validateOptions(options) {
    if (
        !options ||
        !Number.isFinite(options.collapseAt) ||
        !Number.isFinite(options.expandAt) ||
        options.expandAt < 0 ||
        options.collapseAt <= options.expandAt
    ) {
        throw new TypeError('Scroll thresholds must define a valid hysteresis range.');
    }
}

/**
 * Resolves initial threshold state from the current scroll position.
 * @param {!Object} options
 * @return {string}
 */
function resolveInitialPosition(options) {
    return window.scrollY >= options.collapseAt ?
        SEECHEN_SCROLL_POSITION.AFTER :
        SEECHEN_SCROLL_POSITION.BEFORE;
}

/**
 * Resolves the next state while preserving the hysteresis gap.
 * @param {!Object} subscription
 * @return {string}
 */
function resolveNextPosition(subscription) {
    if (
        subscription.position === SEECHEN_SCROLL_POSITION.BEFORE &&
        window.scrollY >= subscription.collapseAt
    ) {
        return SEECHEN_SCROLL_POSITION.AFTER;
    }

    if (
        subscription.position === SEECHEN_SCROLL_POSITION.AFTER &&
        window.scrollY <= subscription.expandAt
    ) {
        return SEECHEN_SCROLL_POSITION.BEFORE;
    }

    return subscription.position;
}

/**
 * Evaluates all subscriptions once per animation frame.
 */
function evaluateSubscriptions() {
    animationFrameId = null;

    [...SUBSCRIPTIONS].forEach((subscription) => {
        const nextPosition = resolveNextPosition(subscription);

        if (nextPosition === subscription.position) {
            return;
        }

        subscription.position = nextPosition;

        try {
            subscription.listener(nextPosition);
        } catch (error) {
            logger.error('Scroll-threshold listener failed.', error);
        }
    });
}

/**
 * Schedules one shared threshold evaluation.
 */
function handleScroll() {
    if (animationFrameId !== null) {
        return;
    }

    animationFrameId = window.requestAnimationFrame(evaluateSubscriptions);
}

/**
 * Starts the shared passive scroll listener.
 */
function startListening() {
    if (isListening) {
        return;
    }

    window.addEventListener('scroll', handleScroll, { passive: true });
    isListening = true;
}

/**
 * Stops native work after the final subscriber leaves.
 */
function stopListeningWhenIdle() {
    if (!isListening || SUBSCRIPTIONS.size > 0) {
        return;
    }

    window.removeEventListener('scroll', handleScroll);

    if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    }

    isListening = false;
}

export const SEECHEN_SCROLL_THRESHOLD = {
    /**
     * Gets the current initial state for threshold options.
     * @param {!Object} options
     * @return {string}
     */
    getPosition(options) {
        validateOptions(options);
        return resolveInitialPosition(options);
    },

    /**
     * Subscribes to discrete threshold state changes.
     * @param {!Object} options
     * @param {Function} listener
     * @return {Function}
     */
    subscribe(options, listener) {
        validateOptions(options);

        if (typeof listener !== 'function') {
            throw new TypeError('Scroll-threshold listener must be a function.');
        }

        const subscription = {
            collapseAt: options.collapseAt,
            expandAt: options.expandAt,
            listener,
            position: resolveInitialPosition(options),
        };

        SUBSCRIPTIONS.add(subscription);
        startListening();

        return () => {
            SUBSCRIPTIONS.delete(subscription);
            stopListeningWhenIdle();
        };
    },
};
