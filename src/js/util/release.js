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
 * @fileoverview Localized labels for site releases.
 */

import { SEECHEN_I18N } from '../services/i18n-service.js';

/** Use the caller's release, including historical entries, for every placeholder. */
export function formatRelease(namespace, key, release) {
    return SEECHEN_I18N.format(namespace, key, {
        version: release.VERSION,
        name: release.NAME,
        date: release.YEAR,
        year: String(release.YEAR).split('.')[0],
        localizedName: SEECHEN_I18N.t('SHELL', release.LOCALIZED_NAME_KEY),
    });
}
