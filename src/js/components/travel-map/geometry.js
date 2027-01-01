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
 * @fileoverview Globe projection and geographic hit testing.
 */

/**
 * Clamps a number to an inclusive range.
 * @param {number} value
 * @param {number} minimum
 * @param {number} maximum
 * @return {number}
 */
export function clamp(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
}

/**
 * Converts degrees to radians.
 * @param {number} degrees
 * @return {number}
 */
export function toRadians(degrees) {
    return degrees * Math.PI / 180;
}

/**
 * Converts radians to degrees.
 * @param {number} radians
 * @return {number}
 */
export function toDegrees(radians) {
    return radians * 180 / Math.PI;
}

/**
 * Wraps longitude to [-180, 180).
 * @param {number} longitude
 * @return {number}
 */
export function wrapLongitude(longitude) {
    return ((longitude + 540) % 360) - 180;
}

/**
 * Gets the shortest signed angular delta.
 * @param {number} start
 * @param {number} end
 * @return {number}
 */
export function getLongitudeDelta(start, end) {
    return wrapLongitude(end - start);
}

/**
 * Applies the emphasized map-camera easing curve.
 * @param {number} progress
 * @return {number}
 */
export function easeInOutCubic(progress) {
    return progress < 0.5 ?
        4 * progress ** 3 :
        1 - ((-2 * progress + 2) ** 3) / 2;
}

/**
 * Creates one prepared spherical point.
 * @param {!Array<number>} position
 * @return {!Object}
 */
export function preparePoint(position) {
    const longitude = position[0];
    const latitude = position[1];
    const longitudeRadians = toRadians(longitude);
    const latitudeRadians = toRadians(latitude);
    const cosineLatitude = Math.cos(latitudeRadians);

    return {
        longitude,
        latitude,
        cosineLatitude,
        sineLatitude: Math.sin(latitudeRadians),
        cosineLongitude: Math.cos(longitudeRadians),
        sineLongitude: Math.sin(longitudeRadians),
    };
}

/**
 * Calculates a spherical centroid and approximate span.
 * @param {!Array<!Array<!Array<!Array<number>>>>} polygons
 * @return {!Object}
 */
export function calculateGeometryMetrics(polygons) {
    let vectorX = 0;
    let vectorY = 0;
    let vectorZ = 0;
    let pointCount = 0;
    let minimumLongitude = Infinity;
    let maximumLongitude = -Infinity;
    let minimumWrapped = Infinity;
    let maximumWrapped = -Infinity;
    let minimumLatitude = Infinity;
    let maximumLatitude = -Infinity;

    polygons.forEach((polygon) => {
        polygon.forEach((ring) => {
            ring.forEach((position) => {
                const longitudeRadians = toRadians(position[0]);
                const latitudeRadians = toRadians(position[1]);
                const cosineLatitude = Math.cos(latitudeRadians);

                vectorX += cosineLatitude * Math.cos(longitudeRadians);
                vectorY += cosineLatitude * Math.sin(longitudeRadians);
                vectorZ += Math.sin(latitudeRadians);
                pointCount += 1;
                minimumLongitude = Math.min(minimumLongitude, position[0]);
                maximumLongitude = Math.max(maximumLongitude, position[0]);
                const wrapped = position[0] < 0 ? position[0] + 360 : position[0];
                minimumWrapped = Math.min(minimumWrapped, wrapped);
                maximumWrapped = Math.max(maximumWrapped, wrapped);
                minimumLatitude = Math.min(minimumLatitude, position[1]);
                maximumLatitude = Math.max(maximumLatitude, position[1]);
            });
        });
    });

    const horizontalMagnitude = Math.hypot(vectorX, vectorY);
    return {
        longitude: wrapLongitude(toDegrees(Math.atan2(vectorY, vectorX))),
        latitude: toDegrees(Math.atan2(vectorZ, horizontalMagnitude)),
        longitudeSpan: Math.min(maximumLongitude - minimumLongitude, maximumWrapped - minimumWrapped),
        latitudeSpan: maximumLatitude - minimumLatitude,
        pointCount,
    };
}

/**
 * Prepares one feature for repeated projection.
 * @param {!Object} feature
 * @return {!Object}
 */
export function prepareFeature(feature) {
    const metrics = calculateGeometryMetrics(feature.polygons);

    return {
        ...feature,
        metrics,
        polygons: feature.polygons.map((polygon) => {
            return polygon.map((ring) => {
                return ring.map(preparePoint);
            });
        }),
    };
}

/**
 * Checks whether one geographic point is inside a ring.
 * @param {number} longitude
 * @param {number} latitude
 * @param {!Array<!Object>} ring
 * @return {boolean}
 */
function isPointInRing(longitude, latitude, ring) {
    let isInside = false;
    // Cast a northward ray. A jump at the opposite meridian is not an
    // intersection with this longitude, even when the signs differ.
    let previous = ring.at(-1);
    if (!previous) return false;
    let previousX = getLongitudeDelta(longitude, previous.longitude);
    for (const current of ring) {
        const x = getLongitudeDelta(longitude, current.longitude);
        if ((previousX > 0) !== (x > 0) && Math.abs(x - previousX) <= 180) {
            const ratio = previousX / (previousX - x);
            const crossing = previous.latitude + (current.latitude - previous.latitude) * ratio;
            if (latitude < crossing) isInside = !isInside;
        }
        previous = current;
        previousX = x;
    }

    return isInside;
}

/**
 * Checks whether one geographic point is inside a feature.
 * @param {number} longitude
 * @param {number} latitude
 * @param {!Object} feature
 * @return {boolean}
 */
export function isPointInFeature(longitude, latitude, feature) {
    return feature.polygons.some((polygon) => {
        if (!isPointInRing(longitude, latitude, polygon[0])) {
            return false;
        }

        return !polygon.slice(1).some((hole) => {
            return isPointInRing(longitude, latitude, hole);
        });
    });
}

/**
 * Creates latitude and longitude guide lines.
 * @return {!Array<!Array<!Object>>}
 */
export function createGraticules() {
    const lines = [];

    for (let latitude = -60; latitude <= 60; latitude += 30) {
        const line = [];

        for (let longitude = -180; longitude <= 180; longitude += 3) {
            line.push(preparePoint([longitude, latitude]));
        }

        lines.push(line);
    }

    for (let longitude = -150; longitude <= 180; longitude += 30) {
        const line = [];

        for (let latitude = -90; latitude <= 90; latitude += 3) {
            line.push(preparePoint([longitude, latitude]));
        }

        lines.push(line);
    }

    return lines;
}
