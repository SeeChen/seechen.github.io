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
 * @fileoverview Runtime application context for SeeChen Website.
 */

export const SEECHEN_WEBPAGE_CONTEXT = {
    LANGUAGE: {
        CURRENT: '',
        TRANSLATIONS: {},
    },

    PAGE: {
        CURRENT: null,
        CURRENT_ROUTE: null,
        CURRENT_VDOM: null,
        CURRENT_REGION: '',
        STATE: null,
        ABORT_CONTROLLER: null,
        EVENT_SCOPE: '',
    },

    REGIONS: {
        ELEMENTS: {},
        CURRENT_VDOM: {},
    },

    COMPONENTS: {
        REGISTERED: {},
    },
};
