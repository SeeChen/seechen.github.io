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
 * @fileoverview Presentation settings shared by Travel views and controllers.
 */

import { freezeSeeChenObject } from '../util/type.js';

/** Presentation settings shared by the Travel page and its controllers. */
export const TRAVEL_CONFIG = freezeSeeChenObject({
    MOTION_EASING: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    HUD: {
        TRACE_ENTRY_DURATION_MS: 900,
        TRACE_EXIT_DURATION_MS: 280,
        TRACE_STAGGER_MS: 70,
        TITLE_RESTORE_DELAY_MS: 100,
        TITLE_PREVIEW_MS: 180,
        LABELS: {
            'travel-map': {'aria-label': 'MAP_ARIA_LABEL'},
            'travel-map-canvas': {'aria-label': 'MAP_CANVAS_ARIA_LABEL'},
            'travel-back': {'aria-label': 'MAP_BACK', title: 'MAP_BACK'},
            'travel-notice': {
                'aria-label': 'MAP_NOTICE_ARIA_LABEL',
                title: 'MAP_NOTICE_ACTION',
            },
            'travel-trace': {'aria-label': 'MAP_TRACE_ARIA_LABEL'},
        },
    },
    GALLERY: {
        COLUMN_BREAKPOINTS_PX: [560, 840, 1120],
        PREFETCH_MARGIN: '240px 0px',
        COMPACT_ENTER_SCROLL_PX: 72,
        COMPACT_EXIT_SCROLL_PX: 16,
        COMPACT_REVEAL_DISTANCE_PX: 48,
        FILTER_FADE_MS: 220,
        PANEL_MOTION_MS: 680,
        LANDSCAPE_RATIO: 1.15,
        PORTRAIT_RATIO: 0.85,
    },
    PHOTO: {
        RELATED_LIMIT: 3,
        SWIPE_THRESHOLD_PX: 48,
        PHOTO_MOTION_MS: 520,
        PHOTO_RETRACT_MS: 280,
        PHOTO_REPLACE_MS: 360,
        CAMERA_FIELDS: {
            model: 'PHOTO_CAMERA',
            lens: 'PHOTO_LENS',
            focalLength: 'PHOTO_FOCAL_LENGTH',
            aperture: 'PHOTO_APERTURE',
            shutterSpeed: 'PHOTO_SHUTTER_SPEED',
            iso: 'PHOTO_ISO',
        },
    },
    MAP: {
        AUTO_ROTATE_DELAY_MS: 3000,
        AUTO_ROTATE_SPEED: 2.4,
        AREA_MAX_SCALE_RATIO: 40,
        BASE_LAYER_FADE_DURATION_MS: 500,
        BASE_RADIUS_RATIO: 0.39,
        CAMERA_TRANSITION_DURATION_MS: 720,
        DEFAULT_WORLD_LATITUDE: 24,
        DEFAULT_WORLD_LONGITUDE: 105,
        DETAIL_LAYER_REVEAL_DURATION_MS: 250,
        DRAG_LATITUDE_FACTOR: 0.16,
        DRAG_LONGITUDE_FACTOR: 0.2,
        FRICTION: 0.94,
        GLOBE_MAX_SCALE: 5,
        GLOBE_MIN_SCALE: 0.9,
        GLOBE_ZOOM_STEP: 0.3,
        MAP_TRANSITION_DURATION_MS: 240,
        MAX_AREA_SCALE: 1200,
        MAX_DEVICE_PIXEL_RATIO: 2,
        MAX_LATITUDE: 82,
        METEOR_MAX_DELAY_MS: 12000,
        METEOR_MIN_DELAY_MS: 6000,
        METEOR_DURATION_MS: 900,
        MIN_AREA_SCALE: 1.2,
        MIN_POINTER_TRAVEL: 5,
        PLANAR_FIT_HEIGHT_RATIO: 0.82,
        PLANAR_FIT_WIDTH_RATIO: 0.86,
        PROJECTION_MORPH_DURATION_MS: 900,
        SCALE_EASING: 0.18,
        SMALL_FEATURE_DEGREES: 2,
        SMALL_FEATURE_HIT_RADIUS: 14,
        STAR_COUNT: 280,
        TARGET_FRAME_DURATION_MS: 1000 / 30,
    },
});
