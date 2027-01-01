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
 * @fileoverview Event broker for managing SeeChen Website listeners.
 */

import { logger } from '../util/logger.js';

const DEFAULT_SENDER = 'Unknown';
const DEFAULT_SCOPE = 'GLOBAL';

/** Each registration owns its cancellation, including all scheduled calls. */
class ClassEventAgent {
    #events = new Map();

    #subscribe(eventName, listener, options, mode, wait) {
        const sender = typeof options === 'string' ? options : options?.sender;
        const scope = options?.scope || DEFAULT_SCOPE;
        const listeners = this.#events.get(eventName) || new Set();
        const subscription = {listener, scope, mode, wait, timers: new Set(), lastRun: null};
        listeners.add(subscription);
        this.#events.set(eventName, listeners);
        logger.debug(`Event ${eventName} registered by ${sender || DEFAULT_SENDER}`);
        return () => this.#remove(eventName, subscription);
    }

    #cancelTimers(subscription) {
        for (const timer of subscription.timers) clearTimeout(timer);
        subscription.timers.clear();
    }

    #remove(eventName, subscription) {
        const listeners = this.#events.get(eventName);
        if (!listeners?.delete(subscription)) return;
        this.#cancelTimers(subscription);
        if (!listeners.size) this.#events.delete(eventName);
    }

    on(eventName, listener, options) {
        return this.#subscribe(eventName, listener, options, 'on');
    }

    once(eventName, listener, options) {
        return this.#subscribe(eventName, listener, options, 'once');
    }

    delay(eventName, listener, wait = 1000, options) {
        return this.#subscribe(eventName, listener, options, 'delay', wait);
    }

    throttle(eventName, listener, wait = 300, options) {
        return this.#subscribe(eventName, listener, options, 'throttle', wait);
    }

    debounce(eventName, listener, wait = 300, options) {
        return this.#subscribe(eventName, listener, options, 'debounce', wait);
    }

    /** New subscriptions wait for the next emission. Removed ones stop immediately. */
    emit(eventName, data, sender = DEFAULT_SENDER) {
        const listeners = this.#events.get(eventName);
        if (!listeners) return;

        for (const subscription of [...listeners]) {
            if (!listeners.has(subscription)) continue;
            // Remove first so a reentrant emit cannot deliver this listener twice.
            if (subscription.mode === 'once') this.#remove(eventName, subscription);
            const invoke = () => {
                try {
                    subscription.listener(data);
                } catch (error) {
                    logger.error(`Error in listener for ${eventName} emitted by ${sender}`, error);
                }
            };
            this.#dispatch(subscription, invoke);
        }
    }

    #dispatch(subscription, invoke) {
        const {mode, timers, wait, lastRun} = subscription;
        if (mode === 'on' || mode === 'once') {
            invoke();
            return;
        }

        let delay = wait;
        if (mode === 'debounce') this.#cancelTimers(subscription);
        if (mode === 'throttle') {
            const now = Date.now();
            if (lastRun === null || now - lastRun >= wait) {
                this.#cancelTimers(subscription);
                subscription.lastRun = now;
                invoke();
                return;
            }
            if (timers.size) return;
            delay = wait - (now - lastRun);
        }

        const timer = setTimeout(() => {
            timers.delete(timer);
            if (mode === 'throttle') subscription.lastRun = Date.now();
            invoke();
        }, delay);
        timers.add(timer);
    }

    off(eventName, listener) {
        for (const subscription of this.#events.get(eventName) || []) {
            if (subscription.listener === listener) this.#remove(eventName, subscription);
        }
    }

    cancelDelay(eventName) {
        for (const subscription of this.#events.get(eventName) || []) {
            this.#cancelTimers(subscription);
        }
    }

    clear(eventName) {
        for (const subscription of this.#events.get(eventName) || []) {
            this.#remove(eventName, subscription);
        }
    }

    clearScope(scope) {
        for (const [name, listeners] of this.#events) {
            for (const subscription of listeners) {
                if (subscription.scope === scope) this.#remove(name, subscription);
            }
        }
    }
}

export const EventAgent = new ClassEventAgent();
