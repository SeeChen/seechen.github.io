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
 * @fileoverview Interactive areas and subdivisions on the Travel map.
 */

import { getTravelPath } from '../travel-presentation.js';
import { resolveTravelMapFeature } from '../../repositories/travel-repository.js';

/**
 * Resolves the canonical route for one configured map target.
 * @param {!Object} geography
 * @param {!Object} target
 * @return {string}
 */
function createTargetRoute(geography, target) {
    const area = geography.areasById.get(target.areaId);

    if (!area) {
        return '';
    }

    if (!target.subdivisionId) {
        return getTravelPath(area);
    }

    const subdivision = area.SUBDIVISIONS.find((item) => {
        return item.ID === target.subdivisionId;
    });

    return subdivision ?
        getTravelPath(area, subdivision) :
        '';
}

/**
 * Gets the translation namespace for one map target.
 * @param {!Object} mapData
 * @param {!Object} target
 * @return {string}
 */
function getTargetNamespace(mapData, target) {
    return mapData.level === 'AREA' ?
        'TRAVEL' :
        `TRAVEL_${target.areaId}`;
}

/**
 * Builds the strict set of lit map targets.
 * @param {!Object} mapData
 * @param {!Object} geography
 * @param {!Object} location
 * @param {!Object} worldCatalog
 * @param {?Object} areaCatalog
 * @return {!Map<string, !Object>}
 */
export function createInteractiveTargets(
    mapData,
    geography,
    location,
    worldCatalog,
    areaCatalog,
) {
    const targets = new Map();

    if (mapData.level === 'AREA') {
        mapData.features.forEach((feature) => {
            const target = resolveTravelMapFeature(geography, feature.id);

            if (!target) {
                return;
            }

            const isAvailable = target.subdivisionId ?
                worldCatalog.availableSubdivisionIds.has(
                    target.subdivisionId,
                ) :
                worldCatalog.availableAreaIds.has(target.areaId);

            if (!isAvailable) {
                return;
            }

            const route = createTargetRoute(geography, target);
            const titleKey = geography.areasById.get(target.areaId)?.NAME_KEY ||
                '';

            if (route && titleKey) {
                targets.set(feature.id, {
                    ...target,
                    route,
                    titleKey,
                    namespace: getTargetNamespace(mapData, target),
                });
            }
        });
        return targets;
    }

    if (!location.area) {
        return targets;
    }

    const subdivisionsById = new Map(
        location.area.SUBDIVISIONS
            .filter(subdivision => areaCatalog?.availableSubdivisionIds.has(subdivision.ID))
            .map((subdivision) => {
                return [subdivision.ID, subdivision];
            }),
    );

    mapData.features.forEach((feature) => {
        const subdivision = subdivisionsById.get(feature.id);

        if (!subdivision) {
            return;
        }

        targets.set(feature.id, {
            areaId: location.area.ID,
            subdivisionId: subdivision.ID,
            route: getTravelPath(location.area, subdivision),
            titleKey: subdivision.NAME_KEY,
            namespace: `TRAVEL_${location.area.ID}`,
        });
    });

    return targets;
}

/**
 * Gets the currently committed map feature ID.
 * @param {!Object} mapData
 * @param {!Object} location
 * @return {string}
 */
export function getCurrentFeatureId(mapData, location) {
    if (mapData.level === 'AREA') {
        return location.area?.ID || '';
    }

    return location.subdivision?.ID || '';
}
