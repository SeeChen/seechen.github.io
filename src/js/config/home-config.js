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
 * @fileoverview Presentation settings for Home sections and responsive views.
 */

import { freezeSeeChenObject } from '../util/type.js';
import { SEECHEN_WEBPAGE_CONFIG } from './app-config.js';

const {MOBILE, TABLET, DESKTOP} = SEECHEN_WEBPAGE_CONFIG.RESPONSIVE.VIEWPORT;

export const HOME_CONFIG = freezeSeeChenObject({
    CURRENT_STATE_ICONS: [
        'FOCUS', 'BUILD', 'LOCATION', 'JOURNEY', 'LENS', 'TRAVEL', 'STUDY', 'FOOD',
    ],
    CURRENT_STATE_VARIANTS: ['COMPACT', 'STANDARD'],
    TRAVEL_DISPLAY_MODE: {
        [MOBILE]: MOBILE,
        [TABLET]: DESKTOP,
        [DESKTOP]: DESKTOP,
    },
    TRAVEL_HORIZONTAL_POSITIONS: ['LEFT', 'CENTER', 'RIGHT'],
    TRAVEL_VERTICAL_POSITIONS: ['TOP', 'CENTER', 'BOTTOM'],
    TRAVEL_CAROUSEL_THRESHOLDS: [0.55, 0.7, 0.9],
});
