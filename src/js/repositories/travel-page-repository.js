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
 * @fileoverview Travel data loading and reuse across map and gallery routes.
 */

import { SEECHEN_SITE_MANIFEST } from './site-manifest-repository.js';
import { openTravelGallery } from './travel-gallery-repository.js';
import { SeeChenTravelMapRepository } from './travel-map-repository.js';
import {
    resolveTravelRoute,
    SeeChenTravelAreaRepository,
    SeeChenTravelRepository,
} from './travel-repository.js';
import { logger } from '../util/logger.js';

const maps = new SeeChenTravelMapRepository();
const areas = new SeeChenTravelAreaRepository();

/** Reuse only the current route's data. Another subdivision owns a new gallery. */
async function loadAreaContent(location, previous, signal) {
    const {area, subdivision} = location;
    if (!location.valid || !area) return {areaCatalog: null, gallery: null};

    const sameArea = previous?.areaCatalog?.areaId === area.ID;
    const areaCatalog = sameArea ?
        previous.areaCatalog : await areas.loadArea(area, {signal});
    if (!subdivision) return {areaCatalog, gallery: null};
    if (sameArea && !previous.galleryFailed && previous.location.subdivision?.ID === subdivision.ID) {
        return {areaCatalog, gallery: previous.gallery};
    }
    try {
        const gallery = await openTravelGallery(areas, subdivision, areaCatalog, signal);
        return {areaCatalog, gallery};
    } catch (error) {
        signal.throwIfAborted();
        logger.warn('Travel album unavailable.', error);
        return {areaCatalog, gallery: null, galleryFailed: true};
    }
}

/** Start independent resources as soon as we know which area is active. */
export async function loadTravelPage(params, {previous, signal, onArea}) {
    const {DATA} = await SEECHEN_SITE_MANIFEST.get();
    const geography = previous?.geography ||
        await new SeeChenTravelRepository(DATA.TRAVEL.GEOGRAPHY).load({signal});
    signal.throwIfAborted();
    const requested = resolveTravelRoute(geography, params);
    const area = requested.valid ? requested.area : null;
    const boundaryPath = area ? area.BOUNDARY : geography.worldBoundary;
    const [worldCatalog, mapData, {areaCatalog, gallery, galleryFailed = false}] = await Promise.all([
        previous?.worldCatalog || areas.loadWorld(geography, {signal}),
        previous?.boundaryPath === boundaryPath ?
            previous.mapData : maps.load(boundaryPath, {signal}),
        loadAreaContent(requested, previous, signal),
        onArea(area),
    ]);
    signal.throwIfAborted();

    // Empty albums are known only after loading the area, independently of the map.
    const location = requested.subdivision && !gallery && !galleryFailed ?
        resolveTravelRoute(geography, params, areaCatalog.availableSubdivisionIds) : requested;
    const photoId = gallery?.hasPhoto(params.photoId) ? params.photoId : '';
    const photoMissing = Boolean(location.valid && location.subdivision && params.photoId && !photoId && !galleryFailed);
    if (!location.valid || photoMissing) {
        logger.warn('Travel location or photo could not be resolved.', params);
    }
    return {geography, location, boundaryPath, mapData, worldCatalog, areaCatalog, gallery, galleryFailed, photoId, photoMissing};
}
