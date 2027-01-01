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
 * @fileoverview Travel links and localized filter and photo labels.
 */

import { router } from '../core/route.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';

/** Stable IDs address content. Only the manifest specifies the URL structure. */
export function getTravelPath(area, subdivision, photoId) {
    if (!area) return router.pathFor('TRAVEL');
    const params = {areaId: area.ID};
    if (!subdivision) return router.pathFor('TRAVEL_AREA', params);
    params.subdivisionId = subdivision.SLUG;
    if (!photoId) return router.pathFor('TRAVEL_SUBDIVISION', params);
    return router.pathFor('TRAVEL_PHOTO', {...params, photoId});
}

function keyFor(id) {
    return id.replace(/-/g, '_').toUpperCase();
}

export function getFilterLabel(type, value, namespace = 'TRAVEL') {
    const key = `GALLERY_${keyFor(type)}_${keyFor(value)}`;
    return SEECHEN_I18N.t(type === 'area' ? namespace : 'TRAVEL', key);
}

export function getPhotoTitle(namespace, id, titleKey = '') {
    const key = titleKey || `PHOTO_${keyFor(id)}`;
    return SEECHEN_I18N.has(namespace, key) ?
        SEECHEN_I18N.t(namespace, key) :
        SEECHEN_I18N.t('TRAVEL', 'PHOTO_UNTITLED');
}
