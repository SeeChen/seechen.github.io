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
 * @fileoverview Sky and backdrop rendering for the Travel globe.
 */

import { TRAVEL_CONFIG } from '../../config/travel-config.js';
import { clamp } from './geometry.js';

const {METEOR_DURATION_MS, METEOR_MAX_DELAY_MS, METEOR_MIN_DELAY_MS, STAR_COUNT} = TRAVEL_CONFIG.MAP;
const TWO_PI = Math.PI * 2;

/**
 * Creates a deterministic pseudo-random number generator.
 * @param {number} seed
 * @return {function(): number}
 */
function createSeededRandom(seed) {
    let value = seed >>> 0;

    return () => {
        value = (value * 1664525 + 1013904223) >>> 0;
        return value / 4294967296;
    };
}

/** The background animation has its own random sequence and timing. */
export class TravelSky {
    constructor() {
        this.random = createSeededRandom(0x5eece);
        this.stars = this.createStars();
        this.meteor = null;
        this.nextMeteorAt = performance.now() +
            METEOR_MIN_DELAY_MS +
            this.random() *
            (METEOR_MAX_DELAY_MS - METEOR_MIN_DELAY_MS);
    }

    /**
     * Creates deterministic star coordinates.
     * @return {!Array<!Object>}
     */
    createStars() {
        return Array.from({length: STAR_COUNT}, () => {
            return {
                x: this.random(),
                y: this.random(),
                size: 0.35 + this.random() * 1.35,
                alpha: 0.25 + this.random() * 0.7,
                phase: this.random() * TWO_PI,
                speed: 0.0004 + this.random() * 0.001,
            };
        });
    }

    /**
     * Draws the star field and current meteor.
     * @param {number} timestamp
     * @param {!CanvasRenderingContext2D} context
     * @param {number} width
     * @param {number} height
     * @param {!Object} colors
     * @param {boolean} reducedMotion
     */
    draw(timestamp, context, width, height, colors, reducedMotion) {
        context.fillStyle = colors.space;
        context.fillRect(0, 0, width, height);
        context.fillStyle = colors.star;

        this.stars.forEach((star) => {
            const twinkle = reducedMotion ?
                1 :
                0.7 + Math.sin(timestamp * star.speed + star.phase) * 0.3;

            context.globalAlpha = star.alpha * twinkle;
            context.beginPath();
            context.arc(
                star.x * width,
                star.y * height,
                star.size,
                0,
                TWO_PI,
            );
            context.fill();
        });
        context.globalAlpha = 1;

        if (reducedMotion) {
            return;
        }

        this.updateMeteor(timestamp, width, height);

        if (!this.meteor) {
            return;
        }

        const progress = clamp(
            (timestamp - this.meteor.startedAt) / METEOR_DURATION_MS,
            0,
            1,
        );
        const x = this.meteor.startX + this.meteor.distance * progress;
        const y = this.meteor.startY + this.meteor.distance * 0.34 * progress;
        const gradient = context.createLinearGradient(
            x,
            y,
            x - this.meteor.length,
            y - this.meteor.length * 0.34,
        );

        gradient.addColorStop(0, colors.star);
        gradient.addColorStop(1, 'transparent');
        context.globalAlpha = Math.sin(progress * Math.PI) * 0.8;
        context.strokeStyle = gradient;
        context.lineWidth = 1.2;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(
            x - this.meteor.length,
            y - this.meteor.length * 0.34,
        );
        context.stroke();
        context.globalAlpha = 1;
    }

    /**
     * Advances or creates the occasional meteor.
     * @param {number} timestamp
     * @param {number} width
     * @param {number} height
     */
    updateMeteor(timestamp, width, height) {
        if (
            this.meteor &&
            timestamp - this.meteor.startedAt >= METEOR_DURATION_MS
        ) {
            this.meteor = null;
            this.nextMeteorAt = timestamp +
                METEOR_MIN_DELAY_MS +
                this.random() *
                (METEOR_MAX_DELAY_MS - METEOR_MIN_DELAY_MS);
        }

        if (!this.meteor && timestamp >= this.nextMeteorAt) {
            this.meteor = {
                startedAt: timestamp,
                startX: width * (0.05 + this.random() * 0.55),
                startY: height * (0.05 + this.random() * 0.25),
                distance: width * (0.18 + this.random() * 0.14),
                length: width * 0.08,
            };
        }
    }
}
