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
 * @fileoverview Dependency-free orthographic Travel map renderer.
 */

import { resolveTravelMapFeature } from '../repositories/travel-repository.js';
import { logger } from '../util/logger.js';

const AUTO_ROTATE_DELAY_MS            = 3000;
const AUTO_ROTATE_SPEED               = 2.4;
const AREA_MAX_SCALE_RATIO            = 40;
const BASE_LAYER_FADE_DURATION_MS     = 500;
const BASE_RADIUS_RATIO               = 0.39;
const CAMERA_TRANSITION_DURATION_MS   = 720;
const DEFAULT_WORLD_LATITUDE          = 24;
const DEFAULT_WORLD_LONGITUDE         = 105;
const DETAIL_LAYER_REVEAL_DURATION_MS = 250;
const DRAG_LATITUDE_FACTOR            = 0.16;
const DRAG_LONGITUDE_FACTOR           = 0.2;
const FRICTION                        = 0.94;
const GLOBE_MAX_SCALE                 = 5;
const GLOBE_MIN_SCALE                 = 0.9;
const GLOBE_ZOOM_STEP                 = 0.3;
const MAP_TRANSITION_DURATION_MS      = 240;
const MAX_AREA_SCALE                  = 1200;
const MAX_DEVICE_PIXEL_RATIO          = 2;
const MAX_LATITUDE                    = 82;
const METEOR_MAX_DELAY_MS             = 12000;
const METEOR_MIN_DELAY_MS             = 6000;
const METEOR_DURATION_MS              = 900;
const MIN_AREA_SCALE                  = 1.2;
const MIN_POINTER_TRAVEL              = 5;
const PLANAR_FIT_HEIGHT_RATIO         = 0.82;
const PLANAR_FIT_WIDTH_RATIO          = 0.86;
const PROJECTION_MORPH_DURATION_MS     = 900;
const SCALE_EASING                    = 0.18;
const SMALL_FEATURE_DEGREES           = 2;
const SMALL_FEATURE_HIT_RADIUS        = 14;
const STAR_COUNT                      = 280;
const TARGET_FRAME_DURATION_MS        = 1000 / 30;
const TWO_PI                          = Math.PI * 2;

/**
 * Clamps a number to an inclusive range.
 * @param {number} value
 * @param {number} minimum
 * @param {number} maximum
 * @return {number}
 */
function clamp(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
}

/**
 * Converts degrees to radians.
 * @param {number} degrees
 * @return {number}
 */
function toRadians(degrees) {
    return degrees * Math.PI / 180;
}

/**
 * Converts radians to degrees.
 * @param {number} radians
 * @return {number}
 */
function toDegrees(radians) {
    return radians * 180 / Math.PI;
}

/**
 * Wraps longitude to [-180, 180).
 * @param {number} longitude
 * @return {number}
 */
function wrapLongitude(longitude) {
    return ((longitude + 540) % 360) - 180;
}

/**
 * Gets the shortest signed angular delta.
 * @param {number} start
 * @param {number} end
 * @return {number}
 */
function getLongitudeDelta(start, end) {
    return wrapLongitude(end - start);
}

/**
 * Applies the emphasized map-camera easing curve.
 * @param {number} progress
 * @return {number}
 */
function easeInOutCubic(progress) {
    return progress < 0.5 ?
        4 * progress ** 3 :
        1 - ((-2 * progress + 2) ** 3) / 2;
}

/**
 * Creates a deterministic pseudo-random number generator.
 * @param {number} seed
 * @return {function(): number}
 */
function createSeededRandom(seed) {
    let value = seed >>> 0;

    return () => {
        value = (value * 1664525 + 1013904223) >>> 0;
        return value / 4294967296;
    };
}

/**
 * Creates one prepared spherical point.
 * @param {!Array<number>} position
 * @return {!Object}
 */
function preparePoint(position) {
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
function calculateGeometryMetrics(polygons) {
    let vectorX = 0;
    let vectorY = 0;
    let vectorZ = 0;
    let pointCount = 0;
    let minimumLongitude = Infinity;
    let maximumLongitude = -Infinity;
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
                minimumLatitude = Math.min(minimumLatitude, position[1]);
                maximumLatitude = Math.max(maximumLatitude, position[1]);
            });
        });
    });

    const horizontalMagnitude = Math.hypot(vectorX, vectorY);
    return {
        longitude: wrapLongitude(toDegrees(Math.atan2(vectorY, vectorX))),
        latitude: toDegrees(Math.atan2(vectorZ, horizontalMagnitude)),
        longitudeSpan: maximumLongitude - minimumLongitude,
        latitudeSpan: maximumLatitude - minimumLatitude,
        pointCount,
    };
}

/**
 * Prepares one feature for repeated projection.
 * @param {!Object} feature
 * @return {!Object}
 */
function prepareFeature(feature) {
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

    for (
        let currentIndex = 0, previousIndex = ring.length - 1;
        currentIndex < ring.length;
        previousIndex = currentIndex++
    ) {
        const current = ring[currentIndex];
        const previous = ring[previousIndex];
        const currentLongitude = longitude +
            getLongitudeDelta(longitude, current.longitude);
        const previousLongitude = longitude +
            getLongitudeDelta(longitude, previous.longitude);
        const crossesLatitude =
            (current.latitude > latitude) !==
            (previous.latitude > latitude);

        if (!crossesLatitude) {
            continue;
        }

        const crossingLongitude =
            (
                (previousLongitude - currentLongitude) *
                (latitude - current.latitude)
            ) /
            (previous.latitude - current.latitude) +
            currentLongitude;

        if (longitude < crossingLongitude) {
            isInside = !isInside;
        }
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
function isPointInFeature(longitude, latitude, feature) {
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
        return `/travel/${area.ID}`;
    }

    const subdivision = area.SUBDIVISIONS.find((item) => {
        return item.ID === target.subdivisionId;
    });

    return subdivision ?
        `/travel/${area.ID}/${subdivision.SLUG}` :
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
function createInteractiveTargets(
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
                (worldCatalog.areasById.get(target.areaId)?.PHOTO_COUNT || 0) >
                    0;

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
            .filter((subdivision) => {
                const entry = areaCatalog?.subdivisionsById.get(
                    subdivision.ID,
                );

                return (entry?.PHOTO_COUNT || 0) > 0;
            })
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
            route: `/travel/${location.area.ID}/${subdivision.SLUG}`,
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
function getCurrentFeatureId(mapData, location) {
    if (mapData.level === 'AREA') {
        return location.area?.ID || '';
    }

    return location.subdivision?.ID || '';
}

class SeeChenTravelMap {
    /**
     * @param {!Object} options
     */
    constructor(options) {
        this.root = options.root;
        this.canvas = options.canvas;
        this.mapData = options.mapData;
        this.geography = options.geography;
        this.location = options.location;
        this.worldCatalog = options.worldCatalog;
        this.areaCatalog = options.areaCatalog || null;
        this.onPreview = options.onPreview;
        this.onNavigate = options.onNavigate;
        this.context = this.canvas.getContext('2d', {
            alpha: false,
            desynchronized: true,
        });

        if (!this.context) {
            throw new Error('Travel map requires a 2D Canvas context.');
        }

        this.features = [];
        this.featuresById = new Map();
        this.interactiveTargets = new Map();
        this.currentFeatureId = '';
        this.random = createSeededRandom(0x5eece);
        this.stars = this.createStars();
        this.meteor = null;
        this.nextMeteorAt = performance.now() +
            METEOR_MIN_DELAY_MS +
            this.random() *
            (METEOR_MAX_DELAY_MS - METEOR_MIN_DELAY_MS);
        this.markerPositions = new Map();
        this.hoveredFeatureId = '';
        this.width = 1;
        this.height = 1;
        this.radius = 1;
        this.defaultLongitude = DEFAULT_WORLD_LONGITUDE;
        this.defaultLatitude = DEFAULT_WORLD_LATITUDE;
        this.defaultScale = 1;
        this.minimumScale = GLOBE_MIN_SCALE;
        this.maximumScale = GLOBE_MAX_SCALE;
        this.longitude = this.defaultLongitude;
        this.latitude = this.defaultLatitude;
        this.scale = this.defaultScale;
        this.targetScale = this.defaultScale;
        this.velocityLongitude = 0;
        this.velocityLatitude = 0;
        this.lastFrameAt = 0;
        this.lastRenderedAt = 0;
        this.lastInteractionAt = performance.now();
        this.animationFrameId = null;
        this.cameraTransition = null;
        this.pendingWorldFeatureId = '';
        this.worldReturnView = null;
        this.pointer = null;
        this.pointers = new Map();
        this.pinch = null;
        this.layerTransition = null;
        this.sceneTransition = null;
        this.isDestroyed = false;
        this.isDocumentVisible = !document.hidden;
        this.reducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches;
        this.resizeObserver = new ResizeObserver(() => {
            this.resize();
        });
        this.cleanups = [];
        this.colors = this.readColors();
        this.graticules = this.createGraticules();
        this.applyMapState(options);
        this.configureDefaultView();
        this.longitude = this.defaultLongitude;
        this.latitude = this.defaultLatitude;
    }

    /**
     * Applies route-owned geography without replacing the Canvas instance.
     * @param {!Object} options
     */
    applyMapState(options) {
        this.mapData = options.mapData;
        this.geography = options.geography;
        this.location = options.location;
        this.worldCatalog = options.worldCatalog;
        this.areaCatalog = options.areaCatalog || null;
        this.features = this.mapData.features.map(prepareFeature);
        this.featuresById = new Map(
            this.features.map((feature) => [feature.id, feature]),
        );
        this.interactiveTargets = createInteractiveTargets(
            this.mapData,
            this.geography,
            this.location,
            this.worldCatalog,
            this.areaCatalog,
        );
        this.currentFeatureId = getCurrentFeatureId(
            this.mapData,
            this.location,
        );
        this.hoveredFeatureId = '';
        this.markerPositions.clear();
    }

    /**
     * Captures route-owned map and camera state for an in-place layer swap.
     * @return {!Object}
     */
    captureMapState() {
        return {
            mapData: this.mapData,
            geography: this.geography,
            location: this.location,
            worldCatalog: this.worldCatalog,
            areaCatalog: this.areaCatalog,
            features: this.features,
            featuresById: this.featuresById,
            interactiveTargets: this.interactiveTargets,
            currentFeatureId: this.currentFeatureId,
            hoveredFeatureId: this.hoveredFeatureId,
            markerPositions: new Map(this.markerPositions),
            defaultLongitude: this.defaultLongitude,
            defaultLatitude: this.defaultLatitude,
            defaultScale: this.defaultScale,
            minimumScale: this.minimumScale,
            maximumScale: this.maximumScale,
            longitude: this.longitude,
            latitude: this.latitude,
            scale: this.scale,
            targetScale: this.targetScale,
        };
    }

    /**
     * Restores a previously captured route-owned map and camera state.
     * @param {!Object} state
     */
    restoreMapState(state) {
        Object.assign(this, state);
    }

    /**
     * Prepares another route level without exposing it to the current frame.
     * @param {!Object} options
     * @return {!Object}
     */
    prepareMapState(options) {
        const currentState = this.captureMapState();

        this.applyMapState(options);
        this.configureDefaultView();

        if (this.mapData.level === 'SUBDIVISION') {
            this.defaultScale = this.calculateAreaScale();
            this.minimumScale = Math.max(
                MIN_AREA_SCALE,
                this.defaultScale * 0.72,
            );
            this.maximumScale = Math.min(
                MAX_AREA_SCALE,
                this.defaultScale * AREA_MAX_SCALE_RATIO,
            );
        } else {
            this.defaultScale = 1;
            this.minimumScale = GLOBE_MIN_SCALE;
            this.maximumScale = GLOBE_MAX_SCALE;
        }

        this.longitude = this.defaultLongitude;
        this.latitude = this.defaultLatitude;
        this.scale = this.defaultScale;
        this.targetScale = this.defaultScale;
        this.applyCommittedFeatureView();

        const preparedState = this.captureMapState();

        this.restoreMapState(currentState);
        return preparedState;
    }

    /**
     * Reads Travel map design tokens.
     * @return {!Object}
     */
    readColors() {
        const styles = window.getComputedStyle(this.root);
        const read = (name, fallback) => {
            return styles.getPropertyValue(name).trim() || fallback;
        };

        return {
            space: read('--seechen-travel-map-space', '#040807'),
            ocean: read('--seechen-travel-map-ocean', '#0a1817'),
            oceanLight: read('--seechen-travel-map-ocean-light', '#173633'),
            atmosphere: read(
                '--seechen-travel-map-atmosphere',
                'rgba(87, 165, 143, 0.3)',
            ),
            land: read(
                '--seechen-travel-map-land',
                'rgba(207, 216, 220, 0.12)',
            ),
            border: read(
                '--seechen-travel-map-border',
                'rgba(217, 238, 228, 0.3)',
            ),
            visited: read('--seechen-travel-map-visited', '#39745a'),
            visitedBorder: read(
                '--seechen-travel-map-visited-border',
                '#9fc8b5',
            ),
            hover: read('--seechen-travel-map-hover', '#8aa542'),
            current: read('--seechen-travel-map-current', '#d3ad55'),
            grid: read(
                '--seechen-travel-map-grid',
                'rgba(217, 238, 228, 0.08)',
            ),
            star: read('--seechen-travel-map-star', '#f5f7f8'),
        };
    }

    /**
     * Creates deterministic star coordinates.
     * @return {!Array<!Object>}
     */
    createStars() {
        return Array.from({length: STAR_COUNT}, () => {
            return {
                x: this.random(),
                y: this.random(),
                size: 0.35 + this.random() * 1.35,
                alpha: 0.25 + this.random() * 0.7,
                phase: this.random() * TWO_PI,
                speed: 0.0004 + this.random() * 0.001,
            };
        });
    }

    /**
     * Creates latitude and longitude guide lines.
     * @return {!Array<!Array<!Object>>}
     */
    createGraticules() {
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

    /**
     * Configures initial center and scale constraints.
     */
    configureDefaultView() {
        const targetFeatures = this.mapData.level === 'AREA' ?
            [...this.interactiveTargets.keys()]
                .map((featureId) => this.featuresById.get(featureId))
                .filter(Boolean) :
            this.features;
        const metrics = calculateGeometryMetrics(
            targetFeatures.flatMap((feature) => {
                return feature.polygons.map((polygon) => {
                    return polygon.map((ring) => {
                        return ring.map((point) => {
                            return [point.longitude, point.latitude];
                        });
                    });
                });
            }),
        );

        if (this.mapData.level === 'AREA') {
            this.defaultLongitude = Number.isFinite(metrics.longitude) ?
                metrics.longitude :
                DEFAULT_WORLD_LONGITUDE;
            this.defaultLatitude = Number.isFinite(metrics.latitude) ?
                metrics.latitude :
                DEFAULT_WORLD_LATITUDE;
            return;
        }

        this.defaultLongitude = Number.isFinite(metrics.longitude) ?
            metrics.longitude :
            0;
        this.defaultLatitude = Number.isFinite(metrics.latitude) ?
            metrics.latitude :
            0;
    }

    /**
     * Registers one listener and its deterministic cleanup.
     * @param {!EventTarget} target
     * @param {string} eventName
     * @param {Function} listener
     * @param {*=} options
     */
    listen(target, eventName, listener, options = undefined) {
        target.addEventListener(eventName, listener, options);
        this.cleanups.push(() => {
            target.removeEventListener(eventName, listener, options);
        });
    }

    /**
     * Mounts map interaction and rendering.
     * @return {Function}
     */
    mount() {
        this.bindInteractions();
        this.resizeObserver.observe(this.root);
        this.resize();

        if (this.mapData.level === 'AREA' && !this.reducedMotion) {
            this.lastInteractionAt = performance.now() - AUTO_ROTATE_DELAY_MS;
            logger.debug('Travel world auto-rotation started.');
        }

        this.scheduleFrame();

        logger.info(
            `Travel map mounted with ${this.interactiveTargets.size} ` +
            'lit features.',
        );
        return () => {
            this.destroy();
        };
    }

    /**
     * Binds Canvas, controls, and document lifecycle events.
     */
    bindInteractions() {
        this.listen(this.canvas, 'pointerdown', (event) => {
            this.handlePointerDown(event);
        });
        this.listen(this.canvas, 'pointermove', (event) => {
            this.handlePointerMove(event);
        });
        this.listen(this.canvas, 'pointerup', (event) => {
            this.handlePointerUp(event);
        });
        this.listen(this.canvas, 'pointercancel', (event) => {
            this.handlePointerCancel(event);
        });
        this.listen(this.canvas, 'pointerleave', () => {
            this.handlePointerLeave();
        });
        this.listen(this.canvas, 'wheel', (event) => {
            this.handleWheel(event);
        }, {passive: false});
        this.listen(this.canvas, 'keydown', (event) => {
            this.handleKeyDown(event);
        });
        this.listen(document, 'visibilitychange', () => {
            this.handleVisibilityChange();
        });
    }

    /**
     * Updates Canvas backing dimensions and map fitting.
     */
    resize() {
        const bounds = this.root.getBoundingClientRect();
        const previousDefaultScale = this.defaultScale;
        const scaleRatio = previousDefaultScale > 0 ?
            this.scale / previousDefaultScale :
            1;
        const devicePixelRatio = Math.min(
            window.devicePixelRatio || 1,
            MAX_DEVICE_PIXEL_RATIO,
        );

        this.width = Math.max(1, bounds.width);
        this.height = Math.max(1, bounds.height);
        this.radius = Math.max(
            1,
            Math.min(this.width, this.height) * BASE_RADIUS_RATIO,
        );
        this.canvas.width = Math.round(this.width * devicePixelRatio);
        this.canvas.height = Math.round(this.height * devicePixelRatio);
        this.canvas.style.width = `${this.width}px`;
        this.canvas.style.height = `${this.height}px`;
        this.context.setTransform(
            devicePixelRatio,
            0,
            0,
            devicePixelRatio,
            0,
            0,
        );

        if (this.mapData.level === 'SUBDIVISION') {
            this.defaultScale = this.calculateAreaScale();
            this.minimumScale = Math.max(
                MIN_AREA_SCALE,
                this.defaultScale * 0.72,
            );
            this.maximumScale = Math.min(
                MAX_AREA_SCALE,
                this.defaultScale * AREA_MAX_SCALE_RATIO,
            );
            this.scale = clamp(
                this.defaultScale * scaleRatio,
                this.minimumScale,
                this.maximumScale,
            );
        } else {
            this.defaultScale = 1;
            this.minimumScale = GLOBE_MIN_SCALE;
            this.maximumScale = GLOBE_MAX_SCALE;
            this.scale = clamp(
                this.defaultScale * scaleRatio,
                this.minimumScale,
                this.maximumScale,
            );
        }

        this.targetScale = this.scale;
        this.applyCommittedFeatureView();
        this.render(performance.now());
    }

    /**
     * Calculates the scale that fits one country's subdivision geometry.
     * @return {number}
     */
    calculateAreaScale() {
        let minimumX = Infinity;
        let maximumX = -Infinity;
        let minimumY = Infinity;
        let maximumY = -Infinity;
        const longitudeFactor = Math.max(
            0.2,
            Math.cos(toRadians(this.defaultLatitude)),
        );

        this.features.forEach((feature) => {
            feature.polygons.forEach((polygon) => {
                polygon.forEach((ring) => {
                    ring.forEach((point) => {
                        const x = getLongitudeDelta(
                            this.defaultLongitude,
                            point.longitude,
                        ) * longitudeFactor;

                        minimumX = Math.min(minimumX, x);
                        maximumX = Math.max(maximumX, x);
                        minimumY = Math.min(minimumY, point.latitude);
                        maximumY = Math.max(maximumY, point.latitude);
                    });
                });
            });
        });

        const width = Math.max(0.001, maximumX - minimumX);
        const height = Math.max(0.001, maximumY - minimumY);
        return clamp(
            Math.min(
                this.width * PLANAR_FIT_WIDTH_RATIO / width,
                this.height * PLANAR_FIT_HEIGHT_RATIO / height,
            ),
            MIN_AREA_SCALE,
            MAX_AREA_SCALE,
        );
    }

    /**
     * Fits a committed subdivision while retaining the country context.
     */
    applyCommittedFeatureView() {
        const view = this.getCommittedView();

        if (!view) {
            return;
        }

        this.longitude = view.longitude;
        this.latitude = view.latitude;
        this.scale = view.scale;
        this.targetScale = view.scale;
    }

    /**
     * Gets the stable planar camera for the committed route.
     * @return {?Object}
     */
    getCommittedView() {
        if (this.mapData.level !== 'SUBDIVISION') {
            return null;
        }

        if (!this.currentFeatureId) {
            return {
                longitude: this.defaultLongitude,
                latitude: this.defaultLatitude,
                scale: this.defaultScale,
            };
        }

        const feature = this.featuresById.get(this.currentFeatureId);

        if (!feature) {
            return null;
        }

        const longitudeFactor = Math.max(
            0.2,
            Math.cos(toRadians(this.defaultLatitude)),
        );
        const longitudeSpan = Math.max(
            0.1,
            feature.metrics.longitudeSpan * longitudeFactor,
        );
        const latitudeSpan = Math.max(0.1, feature.metrics.latitudeSpan);
        const featureScale = Math.min(
            this.width * PLANAR_FIT_WIDTH_RATIO / longitudeSpan,
            this.height * PLANAR_FIT_HEIGHT_RATIO / latitudeSpan,
        );

        return {
            longitude: feature.metrics.longitude,
            latitude: feature.metrics.latitude,
            scale: clamp(
                featureScale,
                this.minimumScale,
                this.maximumScale,
            ),
        };
    }

    /**
     * Creates a projection function for one camera center.
     * @param {number} longitude
     * @param {number} latitude
     * @return {function(!Object): !Object}
     */
    createProjection(longitude, latitude) {
        const longitudeRadians = toRadians(longitude);
        const latitudeRadians = toRadians(latitude);
        const sineCenterLongitude = Math.sin(longitudeRadians);
        const cosineCenterLongitude = Math.cos(longitudeRadians);
        const sineCenterLatitude = Math.sin(latitudeRadians);
        const cosineCenterLatitude = Math.cos(latitudeRadians);

        return (point) => {
            const cosineDelta =
                point.cosineLongitude * cosineCenterLongitude +
                point.sineLongitude * sineCenterLongitude;
            const sineDelta =
                point.sineLongitude * cosineCenterLongitude -
                point.cosineLongitude * sineCenterLongitude;

            return {
                x: point.cosineLatitude * sineDelta,
                y:
                    cosineCenterLatitude * point.sineLatitude -
                    sineCenterLatitude * point.cosineLatitude * cosineDelta,
                z:
                    sineCenterLatitude * point.sineLatitude +
                    cosineCenterLatitude * point.cosineLatitude * cosineDelta,
            };
        };
    }

    /**
     * Clips one projected ring against the visible hemisphere.
     * @param {!Array<!Object>} ring
     * @param {Function} projection
     * @return {!Array<!Object>}
     */
    projectVisibleRing(ring, projection) {
        const projected = ring.map(projection);
        const clipped = [];
        let previous = projected[projected.length - 1];
        let previousVisible = previous.z >= 0;

        projected.forEach((current) => {
            const currentVisible = current.z >= 0;

            if (currentVisible !== previousVisible) {
                const ratio = previous.z / (previous.z - current.z);
                clipped.push({
                    x: previous.x + (current.x - previous.x) * ratio,
                    y: previous.y + (current.y - previous.y) * ratio,
                    z: 0,
                });
            }

            if (currentVisible) {
                clipped.push(current);
            }

            previous = current;
            previousVisible = currentVisible;
        });

        return clipped;
    }

    /**
     * Adds one clipped feature to the active Canvas path.
     * @param {!Object} feature
     * @param {Function} projection
     * @return {boolean}
     */
    addFeaturePath(feature, projection) {
        if (this.mapData.level === 'SUBDIVISION') {
            return this.addPlanarFeaturePath(feature);
        }

        let hasPath = false;
        const radius = this.radius * this.scale;
        const centerX = this.width / 2;
        const centerY = this.height / 2;

        feature.polygons.forEach((polygon) => {
            polygon.forEach((ring) => {
                const visibleRing = this.projectVisibleRing(ring, projection);

                if (visibleRing.length < 3) {
                    return;
                }

                this.context.moveTo(
                    centerX + visibleRing[0].x * radius,
                    centerY - visibleRing[0].y * radius,
                );

                visibleRing.slice(1).forEach((point) => {
                    this.context.lineTo(
                        centerX + point.x * radius,
                        centerY - point.y * radius,
                    );
                });
                this.context.closePath();
                hasPath = true;
            });
        });

        return hasPath;
    }

    /**
     * Adds one country-level feature using a local planar projection.
     * @param {!Object} feature
     * @return {boolean}
     */
    addPlanarFeaturePath(feature) {
        let hasPath = false;
        const centerX = this.width / 2;
        const centerY = this.height / 2;
        const longitudeFactor = Math.max(
            0.2,
            Math.cos(toRadians(this.defaultLatitude)),
        );

        feature.polygons.forEach((polygon) => {
            polygon.forEach((ring) => {
                if (ring.length < 3) {
                    return;
                }

                const project = (point) => {
                    return {
                        x:
                            centerX +
                            getLongitudeDelta(
                                this.longitude,
                                point.longitude,
                            ) *
                            longitudeFactor *
                            this.scale,
                        y:
                            centerY -
                            (point.latitude - this.latitude) *
                            this.scale,
                    };
                };
                const first = project(ring[0]);

                this.context.moveTo(first.x, first.y);
                ring.slice(1).forEach((point) => {
                    const projected = project(point);
                    this.context.lineTo(projected.x, projected.y);
                });
                this.context.closePath();
                hasPath = true;
            });
        });

        return hasPath;
    }

    /**
     * Creates a screen-space projection between the saved globe and country.
     * @param {!Object} worldView
     * @param {number} progress
     * @return {function(!Object): !Object}
     */
    createProjectionMorph(worldView, progress) {
        const sphericalProjection = this.createProjection(
            worldView.longitude,
            worldView.latitude,
        );
        const sphericalRadius = this.radius * worldView.scale;
        const planarLongitudeFactor = Math.max(
            0.2,
            Math.cos(toRadians(this.defaultLatitude)),
        );
        const centerX = this.width / 2;
        const centerY = this.height / 2;

        return (point) => {
            const sphericalPoint = sphericalProjection(point);
            const sphericalDistance = Math.max(
                0.000001,
                Math.hypot(sphericalPoint.x, sphericalPoint.y),
            );
            const sphericalVisibilityScale = sphericalPoint.z < 0 ?
                1 / sphericalDistance :
                1;
            const sphericalX =
                centerX +
                sphericalPoint.x *
                sphericalVisibilityScale *
                sphericalRadius;
            const sphericalY =
                centerY -
                sphericalPoint.y *
                sphericalVisibilityScale *
                sphericalRadius;
            const planarX =
                centerX +
                getLongitudeDelta(this.longitude, point.longitude) *
                planarLongitudeFactor *
                this.scale;
            const planarY =
                centerY -
                (point.latitude - this.latitude) *
                this.scale;

            return {
                x: sphericalX + (planarX - sphericalX) * progress,
                y: sphericalY + (planarY - sphericalY) * progress,
            };
        };
    }

    /**
     * Adds one feature using a projection that already returns Canvas points.
     * @param {!Object} feature
     * @param {Function} projection
     * @return {boolean}
     */
    addScreenFeaturePath(feature, projection) {
        let hasPath = false;

        feature.polygons.forEach((polygon) => {
            polygon.forEach((ring) => {
                if (ring.length < 3) {
                    return;
                }

                const projectedRing = ring.map(projection);

                this.context.moveTo(
                    projectedRing[0].x,
                    projectedRing[0].y,
                );
                projectedRing.slice(1).forEach((point) => {
                    this.context.lineTo(point.x, point.y);
                });
                this.context.closePath();
                hasPath = true;
            });
        });

        return hasPath;
    }

    /**
     * Draws one country feature during a projection morph.
     * @param {!Object} feature
     * @param {Function} projection
     * @param {string} fillStyle
     * @param {string} strokeStyle
     * @param {number} lineWidth
     */
    drawProjectionFeature(
        feature,
        projection,
        fillStyle,
        strokeStyle,
        lineWidth,
    ) {
        this.context.beginPath();

        if (!this.addScreenFeaturePath(feature, projection)) {
            return;
        }

        this.context.fillStyle = fillStyle;
        this.context.fill('evenodd');
        this.context.strokeStyle = strokeStyle;
        this.context.lineWidth = lineWidth;
        this.context.stroke();
    }

    /**
     * Draws detailed country geometry between spherical and planar projection.
     * @param {!Object} worldView
     * @param {number} progress
     */
    drawProjectionFeatures(worldView, progress) {
        const projection = this.createProjectionMorph(worldView, progress);

        this.markerPositions.clear();
        this.features.forEach((feature) => {
            if (this.interactiveTargets.has(feature.id)) {
                return;
            }

            this.drawProjectionFeature(
                feature,
                projection,
                this.colors.land,
                this.colors.border,
                0.55,
            );
        });

        this.features.forEach((feature) => {
            if (!this.interactiveTargets.has(feature.id)) {
                return;
            }

            let fillStyle = this.colors.visited;

            if (feature.id === this.currentFeatureId) {
                fillStyle = this.colors.current;
            }

            if (feature.id === this.hoveredFeatureId) {
                fillStyle = this.colors.hover;
            }

            this.drawProjectionFeature(
                feature,
                projection,
                fillStyle,
                this.colors.visitedBorder,
                feature.id === this.hoveredFeatureId ? 1.5 : 1,
            );
        });
    }

    /**
     * Draws the star field and current meteor.
     * @param {number} timestamp
     */
    drawSpace(timestamp) {
        const context = this.context;

        context.fillStyle = this.colors.space;
        context.fillRect(0, 0, this.width, this.height);
        context.fillStyle = this.colors.star;

        this.stars.forEach((star) => {
            const twinkle = this.reducedMotion ?
                1 :
                0.7 + Math.sin(timestamp * star.speed + star.phase) * 0.3;

            context.globalAlpha = star.alpha * twinkle;
            context.beginPath();
            context.arc(
                star.x * this.width,
                star.y * this.height,
                star.size,
                0,
                TWO_PI,
            );
            context.fill();
        });
        context.globalAlpha = 1;

        if (this.reducedMotion) {
            return;
        }

        this.updateMeteor(timestamp);

        if (!this.meteor) {
            return;
        }

        const progress = clamp(
            (timestamp - this.meteor.startedAt) / METEOR_DURATION_MS,
            0,
            1,
        );
        const x = this.meteor.startX + this.meteor.distance * progress;
        const y = this.meteor.startY + this.meteor.distance * 0.34 * progress;
        const gradient = context.createLinearGradient(
            x,
            y,
            x - this.meteor.length,
            y - this.meteor.length * 0.34,
        );

        gradient.addColorStop(0, this.colors.star);
        gradient.addColorStop(1, 'transparent');
        context.globalAlpha = Math.sin(progress * Math.PI) * 0.8;
        context.strokeStyle = gradient;
        context.lineWidth = 1.2;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(
            x - this.meteor.length,
            y - this.meteor.length * 0.34,
        );
        context.stroke();
        context.globalAlpha = 1;
    }

    /**
     * Advances or creates the occasional meteor.
     * @param {number} timestamp
     */
    updateMeteor(timestamp) {
        if (
            this.meteor &&
            timestamp - this.meteor.startedAt >= METEOR_DURATION_MS
        ) {
            this.meteor = null;
            this.nextMeteorAt = timestamp +
                METEOR_MIN_DELAY_MS +
                this.random() *
                (METEOR_MAX_DELAY_MS - METEOR_MIN_DELAY_MS);
        }

        if (!this.meteor && timestamp >= this.nextMeteorAt) {
            this.meteor = {
                startedAt: timestamp,
                startX: this.width * (0.05 + this.random() * 0.55),
                startY: this.height * (0.05 + this.random() * 0.25),
                distance: this.width * (0.18 + this.random() * 0.14),
                length: this.width * 0.08,
            };
        }
    }

    /**
     * Draws the ocean sphere and atmospheric edge.
     */
    drawGlobeBase() {
        const context = this.context;
        const globeScale = this.mapData.level === 'AREA' ?
            this.scale :
            1;
        const radius = this.radius * globeScale;
        const centerX = this.width / 2;
        const centerY = this.height / 2;
        const glow = context.createRadialGradient(
            centerX,
            centerY,
            Math.max(0, radius * 0.82),
            centerX,
            centerY,
            radius * 1.08,
        );
        const ocean = context.createRadialGradient(
            centerX - radius * 0.24,
            centerY - radius * 0.28,
            Math.max(0, radius * 0.05),
            centerX,
            centerY,
            radius,
        );

        glow.addColorStop(0, 'transparent');
        glow.addColorStop(0.88, this.colors.atmosphere);
        glow.addColorStop(1, 'transparent');
        context.fillStyle = glow;
        context.beginPath();
        context.arc(centerX, centerY, radius * 1.08, 0, TWO_PI);
        context.fill();

        ocean.addColorStop(0, this.colors.oceanLight);
        ocean.addColorStop(1, this.colors.ocean);
        context.fillStyle = ocean;
        context.beginPath();
        context.arc(centerX, centerY, radius, 0, TWO_PI);
        context.fill();
    }

    /**
     * Draws projected graticules on the visible hemisphere.
     * @param {Function} projection
     */
    drawGraticules(projection) {
        const context = this.context;
        const globeScale = this.mapData.level === 'AREA' ?
            this.scale :
            1;
        const radius = this.radius * globeScale;
        const centerX = this.width / 2;
        const centerY = this.height / 2;

        context.strokeStyle = this.colors.grid;
        context.lineWidth = 0.6;

        this.graticules.forEach((line) => {
            let hasActivePath = false;

            context.beginPath();
            line.forEach((point) => {
                const projected = projection(point);

                if (projected.z < 0) {
                    hasActivePath = false;
                    return;
                }

                const x = centerX + projected.x * radius;
                const y = centerY - projected.y * radius;

                if (!hasActivePath) {
                    context.moveTo(x, y);
                    hasActivePath = true;
                } else {
                    context.lineTo(x, y);
                }
            });
            context.stroke();
        });
    }

    /**
     * Draws one feature with its resolved state.
     * @param {!Object} feature
     * @param {Function} projection
     * @param {string} fillStyle
     * @param {string} strokeStyle
     * @param {number} lineWidth
     */
    drawFeature(
        feature,
        projection,
        fillStyle,
        strokeStyle,
        lineWidth,
    ) {
        this.context.beginPath();

        if (!this.addFeaturePath(feature, projection)) {
            return;
        }

        this.context.fillStyle = fillStyle;
        this.context.fill('evenodd');
        this.context.strokeStyle = strokeStyle;
        this.context.lineWidth = lineWidth;
        this.context.stroke();
    }

    /**
     * Draws all map features and small lit-location markers.
     * @param {Function} projection
     */
    drawFeatures(projection) {
        this.markerPositions.clear();

        this.features.forEach((feature) => {
            if (this.interactiveTargets.has(feature.id)) {
                return;
            }

            this.drawFeature(
                feature,
                projection,
                this.colors.land,
                this.colors.border,
                0.55,
            );
        });

        this.features.forEach((feature) => {
            if (!this.interactiveTargets.has(feature.id)) {
                return;
            }

            let fillStyle = this.colors.visited;

            if (feature.id === this.currentFeatureId) {
                fillStyle = this.colors.current;
            }

            if (feature.id === this.hoveredFeatureId) {
                fillStyle = this.colors.hover;
            }

            this.drawFeature(
                feature,
                projection,
                fillStyle,
                this.colors.visitedBorder,
                feature.id === this.hoveredFeatureId ? 1.5 : 1,
            );
            this.drawSmallFeatureMarker(feature, projection, fillStyle);
        });
    }

    /**
     * Draws a discoverability marker for tiny lit countries.
     * @param {!Object} feature
     * @param {Function} projection
     * @param {string} fillStyle
     */
    drawSmallFeatureMarker(feature, projection, fillStyle) {
        if (
            this.mapData.level !== 'AREA' ||
            Math.max(
                feature.metrics.longitudeSpan,
                feature.metrics.latitudeSpan,
            ) >= SMALL_FEATURE_DEGREES
        ) {
            return;
        }

        const projected = projection(preparePoint([
            feature.metrics.longitude,
            feature.metrics.latitude,
        ]));

        if (projected.z < 0) {
            return;
        }

        const radius = this.radius * this.scale;
        const x = this.width / 2 + projected.x * radius;
        const y = this.height / 2 - projected.y * radius;

        this.markerPositions.set(feature.id, {
            x,
            y,
            radius: SMALL_FEATURE_HIT_RADIUS,
        });
        this.context.fillStyle = fillStyle;
        this.context.strokeStyle = this.colors.visitedBorder;
        this.context.lineWidth = 1;
        this.context.beginPath();
        this.context.arc(x, y, 3.5, 0, TWO_PI);
        this.context.fill();
        this.context.beginPath();
        this.context.arc(x, y, 7, 0, TWO_PI);
        this.context.stroke();
    }

    /**
     * Renders one complete map frame.
     * @param {number} timestamp
     */
    render(timestamp) {
        if (this.isDestroyed) {
            return;
        }

        this.drawSpace(timestamp);

        if (this.layerTransition) {
            return;
        }

        const transitionProgress = this.sceneTransition ?
            clamp(
                (
                    timestamp - this.sceneTransition.startedAt
                ) / this.sceneTransition.duration,
                0,
                1,
            ) :
            1;
        const easedProgress = easeInOutCubic(transitionProgress);

        this.context.save();
        this.context.globalAlpha = easedProgress;
        this.drawCurrentMap();
        this.context.restore();

        if (this.sceneTransition) {
            const transition = this.sceneTransition;

            this.context.save();
            this.context.globalAlpha = 1 - easedProgress;
            this.context.drawImage(
                transition.snapshot,
                0,
                0,
                transition.snapshot.width,
                transition.snapshot.height,
                0,
                0,
                this.width,
                this.height,
            );
            this.context.restore();

            if (transitionProgress >= 1) {
                this.sceneTransition = null;
                transition.resolve();
            }
        }
    }

    /**
     * Draws the current world or planar country map.
     */
    drawCurrentMap() {
        const projection = this.createProjection(
            this.longitude,
            this.latitude,
        );

        if (this.mapData.level === 'AREA') {
            this.drawGlobeBase();
            this.drawGraticules(projection);
        }

        this.drawFeatures(projection);
    }

    /**
     * Schedules the next animation frame.
     */
    scheduleFrame() {
        if (
            this.isDestroyed ||
            !this.isDocumentVisible ||
            this.animationFrameId !== null
        ) {
            return;
        }

        this.animationFrameId = window.requestAnimationFrame((timestamp) => {
            this.animationFrameId = null;
            this.handleAnimationFrame(timestamp);
        });
    }

    /**
     * Advances map motion and renders at a controlled frame rate.
     * @param {number} timestamp
     */
    handleAnimationFrame(timestamp) {
        const delta = this.lastFrameAt ?
            Math.min(50, timestamp - this.lastFrameAt) :
            TARGET_FRAME_DURATION_MS;

        this.lastFrameAt = timestamp;
        this.updateMotion(timestamp, delta);

        if (
            this.reducedMotion ||
            timestamp - this.lastRenderedAt >= TARGET_FRAME_DURATION_MS
        ) {
            this.render(timestamp);
            this.lastRenderedAt = timestamp;
        }

        if (!this.reducedMotion || this.hasActiveMotion()) {
            this.scheduleFrame();
        }
    }

    /**
     * Checks whether a reduced-motion frame is still required.
     * @return {boolean}
     */
    hasActiveMotion() {
        return Boolean(
            this.cameraTransition ||
            this.layerTransition ||
            this.sceneTransition ||
            this.pointer ||
            this.pinch ||
            Math.abs(this.targetScale - this.scale) > 0.001 ||
            Math.abs(this.velocityLongitude) > 0.001 ||
            Math.abs(this.velocityLatitude) > 0.001,
        );
    }

    /**
     * Advances camera movement, inertia, and idle world rotation.
     * @param {number} timestamp
     * @param {number} delta
     */
    updateMotion(timestamp, delta) {
        if (this.cameraTransition) {
            this.updateCameraTransition(timestamp);
            return;
        }

        const scaleDifference = this.targetScale - this.scale;

        if (Math.abs(scaleDifference) > 0.001) {
            const easing = 1 - (1 - SCALE_EASING) ** (delta / 16.67);
            this.scale += scaleDifference * easing;
        } else {
            this.scale = this.targetScale;
        }

        if (!this.pointer) {
            this.longitude = wrapLongitude(
                this.longitude + this.velocityLongitude,
            );
            this.latitude = clamp(
                this.latitude + this.velocityLatitude,
                -MAX_LATITUDE,
                MAX_LATITUDE,
            );

            const friction = FRICTION ** (delta / (1000 / 60));

            this.velocityLongitude *= friction;
            this.velocityLatitude *= friction;

            if (Math.abs(this.velocityLongitude) < 0.001) {
                this.velocityLongitude = 0;
            }

            if (Math.abs(this.velocityLatitude) < 0.001) {
                this.velocityLatitude = 0;
            }
        }

        if (
            this.mapData.level === 'AREA' &&
            !this.pendingWorldFeatureId &&
            !this.pointer &&
            this.velocityLongitude === 0 &&
            this.velocityLatitude === 0 &&
            timestamp - this.lastInteractionAt >= AUTO_ROTATE_DELAY_MS
        ) {
            this.longitude = wrapLongitude(
                this.longitude +
                AUTO_ROTATE_SPEED * delta / 1000,
            );
        }
    }

    /**
     * Advances a route-owned camera movement.
     * @param {number} timestamp
     */
    updateCameraTransition(timestamp) {
        const transition = this.cameraTransition;
        const progress = clamp(
            (timestamp - transition.startedAt) / transition.duration,
            0,
            1,
        );
        const eased = easeInOutCubic(progress);

        this.longitude = wrapLongitude(
            transition.fromLongitude +
            transition.longitudeDelta * eased,
        );
        this.latitude =
            transition.fromLatitude +
            (transition.toLatitude - transition.fromLatitude) * eased;
        this.scale =
            transition.fromScale +
            (transition.toScale - transition.fromScale) * eased;
        this.targetScale = this.scale;

        if (progress < 1) {
            return;
        }

        this.cameraTransition = null;
        transition.resolve();
    }

    /**
     * Animates the active map camera to one exact view.
     * @param {!Object} view
     * @param {number=} duration
     * @return {!Promise<void>}
     */
    startCameraTransition(
        view,
        duration = CAMERA_TRANSITION_DURATION_MS,
    ) {
        this.cameraTransition?.resolve();
        this.cameraTransition = null;
        this.velocityLongitude = 0;
        this.velocityLatitude = 0;
        this.targetScale = this.scale;

        if (this.reducedMotion || duration <= 0) {
            this.longitude = view.longitude;
            this.latitude = view.latitude;
            this.scale = view.scale;
            this.targetScale = view.scale;
            this.render(performance.now());
            return Promise.resolve();
        }

        const transitionPromise = new Promise((resolve) => {
            this.cameraTransition = {
                startedAt: performance.now(),
                duration,
                fromLongitude: this.longitude,
                fromLatitude: this.latitude,
                fromScale: this.scale,
                longitudeDelta: getLongitudeDelta(
                    this.longitude,
                    view.longitude,
                ),
                toLatitude: view.latitude,
                toScale: view.scale,
                resolve,
            };
        });

        this.scheduleFrame();
        return transitionPromise;
    }

    /**
     * Copies the exact current Canvas frame for a layer exchange.
     * @return {!HTMLCanvasElement}
     */
    createSnapshot() {
        this.render(performance.now());

        const snapshot = document.createElement('canvas');

        snapshot.width = this.canvas.width;
        snapshot.height = this.canvas.height;
        snapshot.getContext('2d').drawImage(this.canvas, 0, 0);
        return snapshot;
    }

    /**
     * Creates one transparent Canvas above the mounted map.
     * @param {string} layerName
     * @return {!Object}
     */
    createTransitionLayer(layerName) {
        const layer = document.createElement('canvas');
        const context = layer.getContext('2d');
        const devicePixelRatio = this.canvas.width / this.width;

        if (!context) {
            throw new Error('Travel map transition requires a 2D Canvas.');
        }

        layer.className =
            'seechen-travel__map-transition-layer ' +
            `seechen-travel__map-transition-layer--${layerName}`;
        layer.setAttribute('aria-hidden', 'true');
        layer.width = this.canvas.width;
        layer.height = this.canvas.height;
        layer.style.width = `${this.width}px`;
        layer.style.height = `${this.height}px`;
        context.setTransform(
            devicePixelRatio,
            0,
            0,
            devicePixelRatio,
            0,
            0,
        );

        return {context, layer};
    }

    /**
     * Renders one route state into a transparent transition Canvas.
     * @param {!Object} state
     * @param {string} layerName
     * @return {!HTMLCanvasElement}
     */
    createMapLayer(state, layerName) {
        const transitionLayer = this.createTransitionLayer(layerName);
        const layer = transitionLayer.layer;
        const layerContext = transitionLayer.context;
        const activeState = this.captureMapState();
        const activeContext = this.context;

        try {
            this.restoreMapState(state);
            this.context = layerContext;
            this.drawCurrentMap();
        } finally {
            this.context = activeContext;
            this.restoreMapState(activeState);
        }

        return layer;
    }

    /**
     * Draws a country transition frame without exposing its route state.
     * @param {!HTMLCanvasElement} layer
     * @param {!Object} countryState
     * @param {!Object} worldView
     * @param {number} progress
     */
    drawProjectionLayer(
        layer,
        countryState,
        worldView,
        progress,
    ) {
        const layerContext = layer.getContext('2d');
        const activeState = this.captureMapState();
        const activeContext = this.context;

        if (!layerContext) {
            return;
        }

        try {
            this.restoreMapState(countryState);
            this.context = layerContext;
            this.context.clearRect(0, 0, this.width, this.height);
            this.drawProjectionFeatures(worldView, progress);
        } finally {
            this.context = activeContext;
            this.restoreMapState(activeState);
        }
    }

    /**
     * Morphs detailed country geometry between globe and planar projection.
     * @param {!HTMLCanvasElement} layer
     * @param {!Object} countryState
     * @param {!Object} worldView
     * @param {number} fromProgress
     * @param {number} toProgress
     * @return {!Promise<void>}
     */
    animateProjectionLayer(
        layer,
        countryState,
        worldView,
        fromProgress,
        toProgress,
    ) {
        const transition = this.layerTransition;

        this.drawProjectionLayer(
            layer,
            countryState,
            worldView,
            fromProgress,
        );

        if (
            !transition ||
            this.reducedMotion ||
            PROJECTION_MORPH_DURATION_MS <= 0
        ) {
            this.drawProjectionLayer(
                layer,
                countryState,
                worldView,
                toProgress,
            );
            return Promise.resolve();
        }

        return new Promise((resolve) => {
            const startedAt = performance.now();

            transition.projectionResolve = resolve;

            const drawFrame = (timestamp) => {
                if (
                    this.layerTransition !== transition ||
                    this.isDestroyed
                ) {
                    resolve();
                    return;
                }

                const elapsedProgress = clamp(
                    (
                        timestamp - startedAt
                    ) / PROJECTION_MORPH_DURATION_MS,
                    0,
                    1,
                );
                const easedProgress = easeInOutCubic(elapsedProgress);
                const projectionProgress =
                    fromProgress +
                    (toProgress - fromProgress) * easedProgress;

                this.drawProjectionLayer(
                    layer,
                    countryState,
                    worldView,
                    projectionProgress,
                );

                if (elapsedProgress < 1) {
                    transition.projectionFrameId =
                        window.requestAnimationFrame(drawFrame);
                    return;
                }

                transition.projectionFrameId = null;
                transition.projectionResolve = null;
                resolve();
            };

            transition.projectionFrameId =
                window.requestAnimationFrame(drawFrame);
        });
    }

    /**
     * Animates one map layer's opacity and tracks deterministic cleanup.
     * @param {!HTMLCanvasElement} layer
     * @param {number} fromOpacity
     * @param {number} toOpacity
     * @param {number} duration
     * @return {!Promise<void>}
     */
    async animateMapLayer(
        layer,
        fromOpacity,
        toOpacity,
        duration,
    ) {
        layer.style.opacity = String(fromOpacity);

        if (this.reducedMotion || duration <= 0) {
            layer.style.opacity = String(toOpacity);
            return;
        }

        const animation = layer.animate(
            [
                {opacity: fromOpacity},
                {opacity: toOpacity},
            ],
            {
                duration,
                easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
                fill: 'forwards',
            },
        );

        this.layerTransition?.animations.add(animation);

        try {
            await animation.finished;
        } catch (error) {
            if (error.name !== 'AbortError') {
                logger.warn('Travel map layer animation was interrupted.');
            }
        } finally {
            layer.style.opacity = String(toOpacity);
            this.layerTransition?.animations.delete(animation);
            animation.cancel();
        }
    }

    /**
     * Removes all temporary map layers and active opacity animations.
     */
    cancelLayerTransition() {
        if (!this.layerTransition) {
            return;
        }

        this.layerTransition.animations.forEach((animation) => {
            animation.cancel();
        });
        if (this.layerTransition.projectionFrameId !== null) {
            window.cancelAnimationFrame(
                this.layerTransition.projectionFrameId,
            );
        }
        this.layerTransition.projectionResolve?.();
        this.layerTransition.layers.forEach((layer) => {
            layer.remove();
        });
        this.layerTransition = null;
    }

    /**
     * Exchanges world and country layers through one continuous projection.
     * @param {!Object} fromState
     * @param {!Object} toState
     * @param {'forward'|'reverse'} direction
     * @return {!Promise<void>}
     */
    async startLayerTransition(fromState, toState, direction) {
        this.cancelLayerTransition();

        if (this.reducedMotion) {
            this.restoreMapState(toState);
            this.render(performance.now());
            return;
        }

        const isForward = direction === 'forward';
        const worldState = isForward ? fromState : toState;
        const countryState = isForward ? toState : fromState;
        const worldView = {
            longitude: worldState.longitude,
            latitude: worldState.latitude,
            scale: worldState.scale,
        };
        const worldLayer = this.createMapLayer(worldState, 'world');
        const countryLayer = this.createTransitionLayer('country').layer;
        const transition = {
            animations: new Set(),
            layers: [worldLayer, countryLayer],
            projectionFrameId: null,
            projectionResolve: null,
        };

        worldLayer.style.opacity = isForward ? '1' : '0';
        countryLayer.style.opacity = isForward ? '0' : '1';
        this.drawProjectionLayer(
            countryLayer,
            countryState,
            worldView,
            isForward ? 0 : 1,
        );
        this.root.append(worldLayer, countryLayer);
        this.layerTransition = transition;
        this.render(performance.now());
        this.scheduleFrame();

        const isActive = () => {
            return this.layerTransition === transition && !this.isDestroyed;
        };

        if (isForward) {
            await this.animateMapLayer(
                countryLayer,
                0,
                1,
                DETAIL_LAYER_REVEAL_DURATION_MS,
            );
            if (!isActive()) {
                return;
            }

            await this.animateMapLayer(
                worldLayer,
                1,
                0,
                BASE_LAYER_FADE_DURATION_MS,
            );
            if (!isActive()) {
                return;
            }

            await this.animateProjectionLayer(
                countryLayer,
                countryState,
                worldView,
                0,
                1,
            );
        } else {
            await this.animateProjectionLayer(
                countryLayer,
                countryState,
                worldView,
                1,
                0,
            );
            if (!isActive()) {
                return;
            }

            await this.animateMapLayer(
                worldLayer,
                0,
                1,
                DETAIL_LAYER_REVEAL_DURATION_MS,
            );
            if (!isActive()) {
                return;
            }

            await this.animateMapLayer(
                countryLayer,
                1,
                0,
                BASE_LAYER_FADE_DURATION_MS,
            );
        }

        if (!isActive()) {
            return;
        }

        this.restoreMapState(toState);
        this.cancelLayerTransition();
        this.render(performance.now());
    }

    /**
     * Crossfades one aligned snapshot with the active map layer.
     * @param {!HTMLCanvasElement} snapshot
     * @return {!Promise<void>}
     */
    startSceneTransition(snapshot) {
        this.sceneTransition?.resolve();
        this.sceneTransition = null;

        if (this.reducedMotion) {
            this.render(performance.now());
            return Promise.resolve();
        }

        const transitionPromise = new Promise((resolve) => {
            this.sceneTransition = {
                snapshot,
                startedAt: performance.now(),
                duration: MAP_TRANSITION_DURATION_MS,
                resolve,
            };
        });

        this.scheduleFrame();
        return transitionPromise;
    }

    /**
     * Records user activity and suppresses idle auto-rotation.
     */
    markInteraction() {
        this.lastInteractionAt = performance.now();
    }

    /**
     * Gets Canvas-local pointer coordinates.
     * @param {!PointerEvent|!WheelEvent} event
     * @return {!Object}
     */
    getEventPoint(event) {
        const bounds = this.canvas.getBoundingClientRect();
        return {
            x: event.clientX - bounds.left,
            y: event.clientY - bounds.top,
        };
    }

    /**
     * Starts one drag operation.
     * @param {!PointerEvent} event
     */
    handlePointerDown(event) {
        if (
            event.button !== 0 ||
            this.pendingWorldFeatureId ||
            this.cameraTransition ||
            this.layerTransition ||
            this.sceneTransition
        ) {
            return;
        }

        const point = this.getEventPoint(event);

        this.canvas.setPointerCapture(event.pointerId);
        this.pointers.set(event.pointerId, point);

        if (this.pointers.size >= 2) {
            const points = [...this.pointers.values()].slice(0, 2);

            this.pointer = null;
            this.pinch = {
                distance: Math.max(
                    1,
                    Math.hypot(
                        points[1].x - points[0].x,
                        points[1].y - points[0].y,
                    ),
                ),
                scale: this.targetScale,
            };
            this.velocityLongitude = 0;
            this.velocityLatitude = 0;
            this.markInteraction();
            this.scheduleFrame();
            return;
        }

        this.pointer = {
            id: event.pointerId,
            startX: point.x,
            startY: point.y,
            previousX: point.x,
            previousY: point.y,
            travelled: 0,
        };
        this.velocityLongitude = 0;
        this.velocityLatitude = 0;
        this.markInteraction();
        this.scheduleFrame();
    }

    /**
     * Rotates or previews the map for one pointer move.
     * @param {!PointerEvent} event
     */
    handlePointerMove(event) {
        if (this.layerTransition) {
            return;
        }

        const point = this.getEventPoint(event);

        if (this.pointers.has(event.pointerId)) {
            this.pointers.set(event.pointerId, point);
        }

        if (this.pinch && this.pointers.size >= 2) {
            const points = [...this.pointers.values()].slice(0, 2);
            const distance = Math.max(
                1,
                Math.hypot(
                    points[1].x - points[0].x,
                    points[1].y - points[0].y,
                ),
            );

            this.targetScale = clamp(
                this.pinch.scale * distance / this.pinch.distance,
                this.minimumScale,
                this.maximumScale,
            );
            this.markInteraction();
            this.scheduleFrame();
            return;
        }

        if (!this.pointer || this.pointer.id !== event.pointerId) {
            this.updateHoveredFeature(point);
            return;
        }

        const deltaX = point.x - this.pointer.previousX;
        const deltaY = point.y - this.pointer.previousY;
        const scale = Math.max(1, this.scale);

        this.pointer.travelled += Math.hypot(deltaX, deltaY);
        this.pointer.previousX = point.x;
        this.pointer.previousY = point.y;
        if (this.mapData.level === 'AREA') {
            this.longitude = wrapLongitude(
                this.longitude - deltaX * DRAG_LONGITUDE_FACTOR / scale,
            );
            this.latitude = clamp(
                this.latitude + deltaY * DRAG_LATITUDE_FACTOR / scale,
                -MAX_LATITUDE,
                MAX_LATITUDE,
            );
            this.velocityLongitude =
                -deltaX * DRAG_LONGITUDE_FACTOR / scale;
            this.velocityLatitude =
                deltaY * DRAG_LATITUDE_FACTOR / scale;
        } else {
            const longitudeFactor = Math.max(
                0.2,
                Math.cos(toRadians(this.defaultLatitude)),
            );

            this.longitude = wrapLongitude(
                this.longitude - deltaX / (this.scale * longitudeFactor),
            );
            this.latitude = clamp(
                this.latitude + deltaY / this.scale,
                -MAX_LATITUDE,
                MAX_LATITUDE,
            );
            this.velocityLongitude =
                -deltaX / (this.scale * longitudeFactor);
            this.velocityLatitude = deltaY / this.scale;
        }
        this.setHoveredFeature('');
        this.markInteraction();
        this.scheduleFrame();
    }

    /**
     * Ends a drag or activates a lit map feature.
     * @param {!PointerEvent} event
     */
    handlePointerUp(event) {
        this.pointers.delete(event.pointerId);

        if (this.pinch) {
            this.canvas.releasePointerCapture(event.pointerId);

            if (this.pointers.size < 2) {
                this.pinch = null;
            }

            this.pointer = null;
            this.markInteraction();
            this.scheduleFrame();
            return;
        }

        if (!this.pointer || this.pointer.id !== event.pointerId) {
            return;
        }

        const point = this.getEventPoint(event);
        const shouldSelect = this.pointer.travelled < MIN_POINTER_TRAVEL;

        this.canvas.releasePointerCapture(event.pointerId);
        this.pointer = null;
        this.markInteraction();

        if (shouldSelect) {
            const featureId = this.findInteractiveFeature(point);

            if (featureId) {
                this.selectFeature(featureId);
                return;
            }
        }

        this.updateHoveredFeature(point);
        this.scheduleFrame();
    }

    /**
     * Cancels one active drag.
     * @param {!PointerEvent} event
     */
    handlePointerCancel(event) {
        this.pointers.delete(event.pointerId);

        if (this.pinch && this.pointers.size < 2) {
            this.pinch = null;
        }

        if (this.pointer?.id !== event.pointerId) {
            return;
        }

        this.pointer = null;
        this.velocityLongitude = 0;
        this.velocityLatitude = 0;
        this.scheduleFrame();
    }

    /**
     * Clears hover state when the pointer leaves the Canvas.
     */
    handlePointerLeave() {
        if (this.layerTransition) {
            return;
        }

        if (!this.pointer) {
            this.setHoveredFeature('');
        }
    }

    /**
     * Applies pointer-centered map scale changes.
     * @param {!WheelEvent} event
     */
    handleWheel(event) {
        event.preventDefault();

        if (this.pendingWorldFeatureId || this.layerTransition) {
            return;
        }

        const deltaModeMultiplier = event.deltaMode === 1 ?
            16 :
            event.deltaMode === 2 ?
                this.height :
                1;
        const normalizedDelta = clamp(
            event.deltaY * deltaModeMultiplier,
            -120,
            120,
        );
        const sensitivity = event.ctrlKey ? 0.004 : 0.0025;

        this.changeScale(-normalizedDelta * sensitivity);
    }

    /**
     * Handles keyboard rotation, scaling, reset, and center activation.
     * @param {!KeyboardEvent} event
     */
    handleKeyDown(event) {
        if (this.pendingWorldFeatureId || this.layerTransition) {
            event.preventDefault();
            return;
        }

        const rotationStep = 6 / Math.max(1, this.scale);
        let wasHandled = true;

        switch (event.key) {
            case 'ArrowLeft':
                this.longitude = wrapLongitude(
                    this.longitude - rotationStep,
                );
                break;
            case 'ArrowRight':
                this.longitude = wrapLongitude(
                    this.longitude + rotationStep,
                );
                break;
            case 'ArrowUp':
                this.latitude = clamp(
                    this.latitude + rotationStep,
                    -MAX_LATITUDE,
                    MAX_LATITUDE,
                );
                break;
            case 'ArrowDown':
                this.latitude = clamp(
                    this.latitude - rotationStep,
                    -MAX_LATITUDE,
                    MAX_LATITUDE,
                );
                break;
            case '+':
            case '=':
                this.changeScale(GLOBE_ZOOM_STEP);
                break;
            case '-':
            case '_':
                this.changeScale(-GLOBE_ZOOM_STEP);
                break;
            case '0':
            case 'Home':
                this.resetView();
                break;
            case 'Enter': {
                const featureId = this.findInteractiveFeature({
                    x: this.width / 2,
                    y: this.height / 2,
                });

                if (featureId) {
                    this.selectFeature(featureId);
                }
                break;
            }
            default:
                wasHandled = false;
        }

        if (!wasHandled) {
            return;
        }

        event.preventDefault();
        this.markInteraction();
        this.scheduleFrame();
    }

    /**
     * Pauses rendering when the document is hidden.
     */
    handleVisibilityChange() {
        this.isDocumentVisible = !document.hidden;
        this.lastFrameAt = 0;

        if (this.isDocumentVisible) {
            this.scheduleFrame();
        } else if (this.animationFrameId !== null) {
            window.cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
    }

    /**
     * Adjusts map scale within the current route-level constraints.
     * @param {number} delta
     */
    changeScale(delta) {
        const multiplier = Math.exp(delta);

        this.targetScale = clamp(
            this.targetScale * multiplier,
            this.minimumScale,
            this.maximumScale,
        );
        this.velocityLongitude = 0;
        this.velocityLatitude = 0;
        this.markInteraction();
        this.scheduleFrame();
    }

    /**
     * Restores the route-level map view.
     */
    resetView() {
        this.longitude = this.defaultLongitude;
        this.latitude = this.defaultLatitude;
        this.scale = this.defaultScale;
        this.targetScale = this.defaultScale;
        this.velocityLongitude = 0;
        this.velocityLatitude = 0;
        this.setHoveredFeature('');
        this.markInteraction();
        this.scheduleFrame();
    }

    /**
     * Converts a Canvas point back to longitude/latitude.
     * @param {!Object} point
     * @return {?Object}
     */
    invertPoint(point) {
        if (this.mapData.level === 'SUBDIVISION') {
            const longitudeFactor = Math.max(
                0.2,
                Math.cos(toRadians(this.defaultLatitude)),
            );

            return {
                longitude: wrapLongitude(
                    this.longitude +
                    (point.x - this.width / 2) /
                    (this.scale * longitudeFactor),
                ),
                latitude:
                    this.latitude -
                    (point.y - this.height / 2) / this.scale,
            };
        }

        const radius = this.radius * this.scale;
        const x = (point.x - this.width / 2) / radius;
        const y = (this.height / 2 - point.y) / radius;
        const distance = Math.hypot(x, y);

        if (distance > 1) {
            return null;
        }

        if (distance < 0.000001) {
            return {
                longitude: this.longitude,
                latitude: this.latitude,
            };
        }

        const angularDistance = Math.asin(distance);
        const sineAngularDistance = Math.sin(angularDistance);
        const cosineAngularDistance = Math.cos(angularDistance);
        const centerLatitude = toRadians(this.latitude);
        const latitude = Math.asin(
            cosineAngularDistance * Math.sin(centerLatitude) +
            (
                y *
                sineAngularDistance *
                Math.cos(centerLatitude)
            ) /
            distance,
        );
        const longitude = toRadians(this.longitude) + Math.atan2(
            x * sineAngularDistance,
            (
                distance *
                Math.cos(centerLatitude) *
                cosineAngularDistance
            ) -
            (
                y *
                Math.sin(centerLatitude) *
                sineAngularDistance
            ),
        );

        return {
            longitude: wrapLongitude(toDegrees(longitude)),
            latitude: toDegrees(latitude),
        };
    }

    /**
     * Finds the lit feature under one Canvas point.
     * @param {!Object} point
     * @return {string}
     */
    findInteractiveFeature(point) {
        for (const [featureId, marker] of this.markerPositions) {
            if (
                Math.hypot(point.x - marker.x, point.y - marker.y) <=
                marker.radius
            ) {
                return featureId;
            }
        }

        const geographicPoint = this.invertPoint(point);

        if (!geographicPoint) {
            return '';
        }

        for (const featureId of this.interactiveTargets.keys()) {
            const feature = this.featuresById.get(featureId);

            if (
                feature &&
                isPointInFeature(
                    geographicPoint.longitude,
                    geographicPoint.latitude,
                    feature,
                )
            ) {
                return featureId;
            }
        }

        return '';
    }

    /**
     * Updates the lit feature currently previewed by pointer.
     * @param {!Object} point
     */
    updateHoveredFeature(point) {
        this.setHoveredFeature(this.findInteractiveFeature(point));
    }

    /**
     * Commits hover state and title preview.
     * @param {string} featureId
     */
    setHoveredFeature(featureId) {
        if (featureId === this.hoveredFeatureId) {
            return;
        }

        this.hoveredFeatureId = featureId;
        this.canvas.dataset.seechenInteractive = featureId ? 'true' : 'false';

        const target = this.interactiveTargets.get(featureId);

        this.onPreview(
            target?.namespace || 'TRAVEL',
            target?.titleKey || '',
        );
        this.render(performance.now());
    }

    /**
     * Freezes the active view and navigates to one lit feature.
     * @param {string} featureId
     */
    selectFeature(featureId) {
        const target = this.interactiveTargets.get(featureId);
        const feature = this.featuresById.get(featureId);

        if (
            !target ||
            !feature ||
            this.cameraTransition ||
            this.layerTransition ||
            this.sceneTransition
        ) {
            return;
        }

        logger.info(`Travel map selected lit feature: ${featureId}`);
        this.markInteraction();

        this.velocityLongitude = 0;
        this.velocityLatitude = 0;
        this.targetScale = this.scale;

        if (this.mapData.level === 'AREA') {
            this.worldReturnView = {
                longitude: this.longitude,
                latitude: this.latitude,
                scale: this.scale,
            };
            this.pendingWorldFeatureId = featureId;
        }

        this.render(performance.now());

        Promise.resolve(this.onNavigate(target.route)).catch((error) => {
            this.pendingWorldFeatureId = '';
            this.worldReturnView = null;
            this.markInteraction();
            logger.error('Travel map route transition failed.', error);
        });
    }

    /**
     * Routes one external HUD selection through the same map interaction.
     * @param {string} route
     * @return {boolean}
     */
    navigateToRoute(route) {
        const entry = [...this.interactiveTargets.entries()].find(
            ([, target]) => target.route === route,
        );

        if (!entry) {
            return false;
        }

        this.selectFeature(entry[0]);
        return true;
    }

    /**
     * Moves the current planar country map without replacing its geometry.
     * @param {!Object} options
     * @return {!Promise<void>}
     */
    updatePlanarRoute(options) {
        this.location = options.location;
        this.areaCatalog = options.areaCatalog || null;
        this.currentFeatureId = getCurrentFeatureId(
            this.mapData,
            this.location,
        );
        this.interactiveTargets = createInteractiveTargets(
            this.mapData,
            this.geography,
            this.location,
            this.worldCatalog,
            this.areaCatalog,
        );
        this.hoveredFeatureId = '';
        this.markerPositions.clear();
        this.velocityLongitude = 0;
        this.velocityLatitude = 0;
        this.pointer = null;
        this.pointers.clear();
        this.pinch = null;

        const view = this.getCommittedView();

        if (!view || this.reducedMotion) {
            this.applyCommittedFeatureView();
            this.render(performance.now());
            return Promise.resolve();
        }

        logger.info(
            'Travel map camera moved to: ' +
            `${this.currentFeatureId || this.location.area.ID}`,
        );
        return this.startCameraTransition(view);
    }

    /**
     * Clears pointer-owned motion before a route-level transition.
     */
    clearRouteMotion() {
        this.cameraTransition?.resolve();
        this.cameraTransition = null;
        this.cancelLayerTransition();
        this.sceneTransition?.resolve();
        this.sceneTransition = null;
        this.pointer = null;
        this.pointers.clear();
        this.pinch = null;
        this.velocityLongitude = 0;
        this.velocityLatitude = 0;
        this.targetScale = this.scale;
    }

    /**
     * Reveals detailed country geometry on the globe, then unfolds it.
     * @param {!Object} options
     * @return {!Promise<void>}
     */
    async transitionWorldToPlanar(options) {
        const worldState = this.captureMapState();
        const planarState = this.prepareMapState(options);

        logger.debug(
            'Travel map projecting detailed country geometry onto the globe.',
        );
        await this.startLayerTransition(
            worldState,
            planarState,
            'forward',
        );
        this.pendingWorldFeatureId = '';
        this.markInteraction();
        logger.info(
            `Travel map projection unfolded: AREA -> ${this.mapData.level}`,
        );
    }

    /**
     * Folds detailed country geometry back onto the saved globe camera.
     * @param {!Object} options
     * @return {!Promise<void>}
     */
    async transitionPlanarToWorld(options) {
        const committedView = this.getCommittedView();

        if (committedView) {
            await this.startCameraTransition(committedView);
        }

        const planarState = this.captureMapState();
        const worldState = this.prepareMapState(options);
        const returnView = this.worldReturnView || {
            longitude: worldState.defaultLongitude,
            latitude: worldState.defaultLatitude,
            scale: worldState.defaultScale,
        };

        worldState.longitude = returnView.longitude;
        worldState.latitude = returnView.latitude;
        worldState.scale = returnView.scale;
        worldState.targetScale = returnView.scale;

        logger.debug(
            'Travel map folding detailed country geometry onto the globe.',
        );
        await this.startLayerTransition(
            planarState,
            worldState,
            'reverse',
        );
        this.pendingWorldFeatureId = '';
        this.worldReturnView = null;
        this.markInteraction();
        logger.info('Travel map projection folded: SUBDIVISION -> AREA');
    }

    /**
     * Transitions the mounted Canvas to another Travel route level.
     * @param {!Object} options
     * @return {!Promise<void>}
     */
    async update(options) {
        if (this.isDestroyed) {
            return;
        }

        const isSamePlanarArea =
            this.mapData.level === 'SUBDIVISION' &&
            options.mapData.level === 'SUBDIVISION' &&
            this.location.area?.ID === options.location.area?.ID;

        if (isSamePlanarArea) {
            await this.updatePlanarRoute(options);
            return;
        }

        const previousLevel = this.mapData.level;

        this.clearRouteMotion();

        if (
            previousLevel === 'AREA' &&
            options.mapData.level === 'SUBDIVISION'
        ) {
            await this.transitionWorldToPlanar(options);
            return;
        }

        if (
            previousLevel === 'SUBDIVISION' &&
            options.mapData.level === 'AREA'
        ) {
            await this.transitionPlanarToWorld(options);
            return;
        }

        const snapshot = this.createSnapshot();
        const nextState = this.prepareMapState(options);

        this.restoreMapState(nextState);
        await this.startSceneTransition(snapshot);
        logger.info(
            `Travel map transition: ${previousLevel} -> ${this.mapData.level}`,
        );
    }

    /**
     * Releases all map-owned browser resources.
     */
    destroy() {
        if (this.isDestroyed) {
            return;
        }

        this.isDestroyed = true;
        this.resizeObserver.disconnect();
        this.cleanups.splice(0).forEach((cleanup) => {
            cleanup();
        });

        if (this.animationFrameId !== null) {
            window.cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }

        this.cameraTransition?.resolve();
        this.cameraTransition = null;
        this.cancelLayerTransition();
        this.sceneTransition?.resolve();
        this.sceneTransition = null;
        this.pointer = null;
        this.pointers.clear();
        this.pinch = null;
        this.markerPositions.clear();
        this.onPreview('TRAVEL', '');
        logger.info('Travel map destroyed.');
    }
}

/**
 * Mounts one page-owned Travel map instance.
 * @param {!Object} options
 * @return {!Object}
 */
export function mountSeeChenTravelMap(options) {
    if (
        !(options.root instanceof HTMLElement) ||
        !(options.canvas instanceof HTMLCanvasElement) ||
        !options.mapData ||
        !options.geography ||
        !options.location ||
        !options.worldCatalog ||
        typeof options.onPreview !== 'function' ||
        typeof options.onNavigate !== 'function'
    ) {
        throw new TypeError('Travel map requires valid mount options.');
    }

    const map = new SeeChenTravelMap(options);
    const cleanup = map.mount();

    return Object.freeze({
        navigate(route) {
            return map.navigateToRoute(route);
        },
        update(nextOptions) {
            return map.update(nextOptions);
        },
        destroy() {
            cleanup();
        },
    });
}
