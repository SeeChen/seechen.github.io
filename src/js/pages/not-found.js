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
 * @fileoverview Localized fallback page for unknown routes.
 */

import { router } from '../core/route.js';
import { findSeeChenLayoutSlot } from '../util/layout.js';
import { isPlainClick } from '../util/page-link.js';
import { logger } from '../util/logger.js';

export default {
    transformLayout(layout) {
        findSeeChenLayoutSlot(layout, 'home').props.href = router.pathFor('HOME');
        return layout;
    },

    mount(route, state, {signal}) {
        const root = document.querySelector('[data-seechen-page="not-found"]');
        root.addEventListener('click', event => {
            const home = event.target.closest('a[href]');
            if (!home || !isPlainClick(event)) return;
            event.preventDefault();
            router.navigate(home.pathname).catch(error => logger.error('Home navigation failed.', error));
        }, {signal});
    },
};
