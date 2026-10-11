/**
 * seechen.github.io
 * https://github.com/SeeChen/seechen.github.io
 *
 * Copyright (C) 2024-2026 LEE SEE CHEN.
 *
 * This file is licensed under the GNU General Public License v3.0 (GPLv3).
 * You can redistribute it and/or modify it under the terms of the GPLv3.
 * For more details, see <https://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: GPL-3.0-only
 */

/**
 * @fileoverview Travel GeoJSON boundary loading and validation.
 */

import { SEECHEN_RESOURCE } from '../services/resource.js';
import { logger } from '../util/logger.js';
import {
    freezeSeeChenObject,
    isNonEmptyString,
    isPlainObject,
} from '../util/type.js';

const FEATURE_COLLECTION_TYPE = 'FeatureCollection';
const FEATURE_TYPE            = 'Feature';
const MULTI_POLYGON_TYPE      = 'MultiPolygon';
const POLYGON_TYPE            = 'Polygon';
const FEATURE_ID_PATTERN      = /^[A-Z0-9]{2,8}(?:-[A-Z0-9~]{1,5})?$/;
const MAP_LEVELS              = new Set(['AREA', 'SUBDIVISION']);

/**
 * Validates one longitude/latitude position.
 * @param {*} position
 * @param {string} featureId
 */
function validatePosition(position, featureId) {
    if (
        !Array.isArray(position) ||
        position.length < 2 ||
        !Number.isFinite(position[0]) ||
        !Number.isFinite(position[1]) ||
        position[0] < -180 ||
        position[0] > 180 ||
        position[1] < -90 ||
        position[1] > 90
    ) {
        throw new TypeError(
            `Travel map feature ${featureId} has an invalid position.`,
        );
    }
}

/**
 * Validates one closed polygon ring.
 * @param {*} ring
 * @param {string} featureId
 */
function validateRing(ring, featureId) {
    if (!Array.isArray(ring) || ring.length < 4) {
        throw new TypeError(
            `Travel map feature ${featureId} has an invalid polygon ring.`,
        );
    }

    ring.forEach((position) => {
        validatePosition(position, featureId);
    });
}

/**
 * Validates and normalizes Polygon or MultiPolygon coordinates.
 * @param {!Object} geometry
 * @param {string} featureId
 * @return {!Array<!Array<!Array<!Array<number>>>>}
 */
function normalizePolygons(geometry, featureId) {
    if (!isPlainObject(geometry) || !Array.isArray(geometry.coordinates)) {
        throw new TypeError(
            `Travel map feature ${featureId} requires valid geometry.`,
        );
    }

    let polygons;

    if (geometry.type === POLYGON_TYPE) {
        polygons = [geometry.coordinates];
    } else if (geometry.type === MULTI_POLYGON_TYPE) {
        polygons = geometry.coordinates;
    } else {
        throw new TypeError(
            `Travel map feature ${featureId} has unsupported geometry.`,
        );
    }

    if (polygons.length === 0) {
        throw new TypeError(
            `Travel map feature ${featureId} has no polygons.`,
        );
    }

    polygons.forEach((polygon) => {
        if (!Array.isArray(polygon) || polygon.length === 0) {
            throw new TypeError(
                `Travel map feature ${featureId} has an invalid polygon.`,
            );
        }

        polygon.forEach((ring) => {
            validateRing(ring, featureId);
        });
    });

    return polygons;
}

/**
 * Validates one map feature.
 * @param {*} feature
 * @return {!Object}
 */
function normalizeFeature(feature) {
    const properties = feature?.properties;
    const featureId = properties?.ID;

    if (
        !isPlainObject(feature) ||
        feature.type !== FEATURE_TYPE ||
        !isPlainObject(properties) ||
        !isNonEmptyString(featureId) ||
        !FEATURE_ID_PATTERN.test(featureId) ||
        !isNonEmptyString(properties.NAME)
    ) {
        throw new TypeError(
            'Each Travel map feature requires valid ID, NAME, and geometry.',
        );
    }

    return Object.freeze({
        id: featureId,
        name: properties.NAME,
        polygons: normalizePolygons(feature.geometry, featureId),
    });
}

/**
 * Validates one generated Travel boundary collection.
 * @param {*} collection
 * @return {!Object}
 */
function normalizeCollection(collection) {
    if (
        !isPlainObject(collection) ||
        collection.type !== FEATURE_COLLECTION_TYPE ||
        !isPlainObject(collection.SEECHEN) ||
        !MAP_LEVELS.has(collection.SEECHEN.LEVEL) ||
        !Array.isArray(collection.features) ||
        collection.features.length === 0
    ) {
        throw new TypeError(
            'Travel map source requires a generated FeatureCollection.',
        );
    }

    freezeSeeChenObject(collection);

    const features = collection.features.map(normalizeFeature);
    const featuresById = new Map();

    features.forEach((feature) => {
        if (featuresById.has(feature.id)) {
            throw new TypeError(
                `Duplicate Travel map feature ID: ${feature.id}`,
            );
        }

        featuresById.set(feature.id, feature);
    });

    return Object.freeze({
        level: collection.SEECHEN.LEVEL,
        source: collection.SEECHEN.SOURCE || '',
        features: Object.freeze(features),
        featuresById,
    });
}

export class SeeChenTravelMapRepository {
    /**
     * Loads and validates one Travel boundary source.
     * @param {string} path
     * @param {{signal: ?AbortSignal=}=} options
     * @return {!Promise<!Object>}
     */
    async load(path, options = {}) {
        if (!isNonEmptyString(path)) {
            throw new TypeError(
                'Travel map repository requires a boundary path.',
            );
        }

        logger.debug(`Loading Travel map boundaries: ${path}`);

        const collection = await SEECHEN_RESOURCE.getJson(path, {
            signal: options.signal || null,
        });
        const mapData = normalizeCollection(collection);

        logger.info(
            `Travel map loaded ${mapData.features.length} ` +
            `${mapData.level.toLowerCase()} features.`,
        );
        return mapData;
    }
}
