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
 * @fileoverview Travel geography loading, validation, and route resolution.
 */

import { SEECHEN_RESOURCE } from '../services/resource.js';
import { logger } from '../util/logger.js';
import {
    freezeSeeChenObject,
    isNonEmptyString,
    isPlainObject,
} from '../util/type.js';

const AREA_ID_PATTERN        = /^[A-Z]{2}$/;
const NUMERIC_CODE_PATTERN   = /^\d{3}$/;
const SUBDIVISION_ID_PATTERN = /^[A-Z]{2}-[A-Z0-9]{1,3}$/;
const SLUG_PATTERN           = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const SEECHEN_TRAVEL_VIEW = Object.freeze({
    WORLD: 'WORLD',
    AREA: 'AREA',
    SUBDIVISION: 'SUBDIVISION',
    INVALID: 'INVALID',
});

/**
 * Normalizes a human-readable URL segment for alias lookup.
 * @param {*} value
 * @return {string}
 */
function normalizeAlias(value) {
    if (!isNonEmptyString(value)) {
        return '';
    }

    return value
        .normalize('NFKC')
        .trim()
        .toLowerCase()
        .replace(/[\s_]+/g, '-')
        .replace(/-+/g, '-');
}

/**
 * Adds aliases while rejecting ambiguous routing data.
 * @param {!Map<string, *>} aliases
 * @param {!Array<string>} values
 * @param {*} target
 * @param {string} label
 */
function registerAliases(aliases, values, target, label) {
    values.forEach((value) => {
        const alias = normalizeAlias(value);

        if (!alias) {
            throw new TypeError(`${label} contains an empty alias.`);
        }

        const existing = aliases.get(alias);

        if (existing && existing !== target) {
            throw new TypeError(`${label} alias is ambiguous: ${value}`);
        }

        aliases.set(alias, target);
    });
}

/**
 * Validates one subdivision and returns an immutable normalized value.
 * @param {!Object} subdivision
 * @param {string} areaId
 * @return {!Object}
 */
function normalizeSubdivision(subdivision, areaId) {
    if (
        !isPlainObject(subdivision) ||
        !isNonEmptyString(subdivision.ID) ||
        !SUBDIVISION_ID_PATTERN.test(subdivision.ID) ||
        !subdivision.ID.startsWith(`${areaId}-`) ||
        !isNonEmptyString(subdivision.SLUG) ||
        !SLUG_PATTERN.test(subdivision.SLUG) ||
        !isNonEmptyString(subdivision.NAME_KEY) ||
        !Array.isArray(subdivision.ALIASES)
    ) {
        throw new TypeError(
            `Travel subdivision for ${areaId} requires a valid ISO ID, ` +
            'slug, aliases, and NAME_KEY.',
        );
    }

    return freezeSeeChenObject({
        ID: subdivision.ID,
        SLUG: subdivision.SLUG,
        ALIASES: [...subdivision.ALIASES],
        NAME_KEY: subdivision.NAME_KEY,
    });
}

/**
 * Validates one area and builds its subdivision alias index.
 * @param {!Object} area
 * @return {!Object}
 */
function normalizeArea(area) {
    if (
        !isPlainObject(area) ||
        !isNonEmptyString(area.ID) ||
        !AREA_ID_PATTERN.test(area.ID) ||
        !isNonEmptyString(area.NUMERIC_CODE) ||
        !NUMERIC_CODE_PATTERN.test(area.NUMERIC_CODE) ||
        !isNonEmptyString(area.SLUG) ||
        !SLUG_PATTERN.test(area.SLUG) ||
        !isNonEmptyString(area.NAME_KEY) ||
        !isNonEmptyString(area.BOUNDARY) ||
        !isNonEmptyString(area.INDEX) ||
        !isNonEmptyString(area.I18N_PATH) ||
        !Array.isArray(area.ALIASES) ||
        !Array.isArray(area.SUBDIVISIONS) ||
        area.SUBDIVISIONS.length === 0
    ) {
        throw new TypeError(
            'Each Travel area requires ISO alpha-2 and numeric codes, a ' +
            'slug, aliases, NAME_KEY, BOUNDARY, INDEX, I18N_PATH, and ' +
            'SUBDIVISIONS.',
        );
    }

    const {LEGACY_SUBDIVISIONS: legacy = []} = area;
    if (!Array.isArray(legacy) || legacy.some(name => !isNonEmptyString(name) || !/^[a-z]+$/i.test(name))) {
        throw new TypeError(`Travel area ${area.ID} has invalid LEGACY_SUBDIVISIONS.`);
    }
    const subdivisions = area.SUBDIVISIONS.map((subdivision) => {
        return normalizeSubdivision(subdivision, area.ID);
    });
    const subdivisionAliases = new Map();

    subdivisions.forEach((subdivision) => {
        registerAliases(
            subdivisionAliases,
            [
                subdivision.ID,
                subdivision.ID.slice(area.ID.length + 1),
                subdivision.SLUG,
                ...subdivision.ALIASES,
            ],
            subdivision,
            `Travel subdivision ${subdivision.ID}`,
        );
    });

    return {
        value: freezeSeeChenObject({
            ID: area.ID,
            NUMERIC_CODE: area.NUMERIC_CODE,
            SLUG: area.SLUG,
            ALIASES: [...area.ALIASES],
            LEGACY_SUBDIVISIONS: legacy.map(name => name.toLowerCase()),
            NAME_KEY: area.NAME_KEY,
            BOUNDARY: area.BOUNDARY,
            INDEX: area.INDEX,
            I18N_PATH: area.I18N_PATH,
            SUBDIVISIONS: subdivisions,
        }),
        subdivisionAliases,
    };
}

/**
 * Validates the world-level compact availability index.
 * @param {*} config
 * @param {!Object} geography
 * @return {!Object}
 */
function normalizeWorldCatalog(config, geography) {
    if (!isPlainObject(config) || !Array.isArray(config.AREAS)) {
        throw new TypeError('Travel world catalog requires AREAS.');
    }

    const areaIds = new Set();
    const availableSubdivisionIds = new Set();
    const areas = config.AREAS.map((area) => {
        const geographyArea = geography.areasById.get(area?.ID);
        const configuredSubdivisionIds = Array.isArray(
            area?.AVAILABLE_SUBDIVISIONS,
        ) ?
            area.AVAILABLE_SUBDIVISIONS :
            [];

        if (
            !isPlainObject(area) ||
            !isNonEmptyString(area.ID) ||
            !AREA_ID_PATTERN.test(area.ID) ||
            !geographyArea ||
            areaIds.has(area.ID) ||
            !Number.isInteger(area.PHOTO_COUNT) ||
            area.PHOTO_COUNT < 0 ||
            !isNonEmptyString(area.INDEX) ||
            !Array.isArray(area.AVAILABLE_SUBDIVISIONS) ||
            new Set(configuredSubdivisionIds).size !==
                configuredSubdivisionIds.length ||
            area.AVAILABLE_SUBDIVISIONS.some((subdivisionId) => {
                return (
                    !isNonEmptyString(subdivisionId) ||
                    !SUBDIVISION_ID_PATTERN.test(subdivisionId) ||
                    !subdivisionId.startsWith(`${area.ID}-`) ||
                    availableSubdivisionIds.has(subdivisionId) ||
                    !geographyArea.SUBDIVISIONS.some((subdivision) => {
                        return subdivision.ID === subdivisionId;
                    })
                );
            })
        ) {
            throw new TypeError('Travel world catalog has an invalid area.');
        }

        areaIds.add(area.ID);
        area.AVAILABLE_SUBDIVISIONS.forEach((subdivisionId) => {
            availableSubdivisionIds.add(subdivisionId);
        });

        return freezeSeeChenObject({
            ID: area.ID,
            PHOTO_COUNT: area.PHOTO_COUNT,
            INDEX: area.INDEX,
            AVAILABLE_SUBDIVISIONS: [...area.AVAILABLE_SUBDIVISIONS],
        });
    });
    const areasById = new Map(
        areas.map((area) => {
            return [area.ID, area];
        }),
    );
    return freezeSeeChenObject({
        areas,
        areasById,
        availableAreaIds: new Set(areas.filter(area => area.PHOTO_COUNT > 0).map(area => area.ID)),
        availableSubdivisionIds,
    });
}

/**
 * Validates one lazy-loaded country subdivision catalog.
 * @param {*} config
 * @param {string} areaId
 * @return {!Object}
 */
function normalizeAreaCatalog(config, area) {
    const areaId = area.ID;

    if (
        !isPlainObject(config) ||
        config.AREA_ID !== areaId ||
        !Array.isArray(config.SUBDIVISIONS)
    ) {
        throw new TypeError(
            `Travel area catalog requires AREA_ID ${areaId} and SUBDIVISIONS.`,
        );
    }

    const subdivisionIds = new Set();
    const subdivisions = config.SUBDIVISIONS.map((subdivision) => {
        if (
            !isPlainObject(subdivision) ||
            !isNonEmptyString(subdivision.ID) ||
            !SUBDIVISION_ID_PATTERN.test(subdivision.ID) ||
            !subdivision.ID.startsWith(`${areaId}-`) ||
            subdivisionIds.has(subdivision.ID) ||
            !area.SUBDIVISIONS.some((item) => {
                return item.ID === subdivision.ID;
            }) ||
            !Number.isInteger(subdivision.PHOTO_COUNT) ||
            subdivision.PHOTO_COUNT < 0 ||
            (
                subdivision.PHOTO_COUNT > 0 &&
                !isNonEmptyString(subdivision.INDEX)
            )
        ) {
            throw new TypeError(
                `Travel area catalog ${areaId} has an invalid subdivision.`,
            );
        }

        subdivisionIds.add(subdivision.ID);
        return freezeSeeChenObject({
            ID: subdivision.ID,
            PHOTO_COUNT: subdivision.PHOTO_COUNT,
            INDEX: subdivision.INDEX || '',
        });
    });

    return freezeSeeChenObject({
        areaId,
        photoCount: subdivisions.reduce((total, subdivision) => {
            return total + subdivision.PHOTO_COUNT;
        }, 0),
        subdivisions,
        availableSubdivisionIds: new Set(subdivisions
            .filter(item => item.PHOTO_COUNT > 0)
            .map(item => item.ID)),
        subdivisionsById: new Map(
            subdivisions.map((subdivision) => {
                return [subdivision.ID, subdivision];
            }),
        ),
    });
}

/**
 * Validates one subdivision photo-wall index.
 * @param {*} config
 * @param {string} subdivisionId
 * @return {!Object}
 */
function normalizeGalleryIndex(config, subdivisionId) {
    if (
        !isPlainObject(config) ||
        config.SUBDIVISION_ID !== subdivisionId ||
        !Number.isInteger(config.TOTAL) ||
        config.TOTAL < 0 ||
        !Number.isInteger(config.PAGE_SIZE) ||
        config.PAGE_SIZE < 1 ||
        !isNonEmptyString(config.FILTERS) ||
        !Array.isArray(config.PAGES) ||
        config.PAGES.some((path) => !isNonEmptyString(path)) ||
        new Set(config.PAGES).size !== config.PAGES.length
    ) {
        throw new TypeError(
            `Travel gallery index is invalid: ${subdivisionId}`,
        );
    }

    return freezeSeeChenObject({
        subdivisionId,
        total: config.TOTAL,
        pageSize: config.PAGE_SIZE,
        filtersPath: config.FILTERS,
        pages: [...config.PAGES],
    });
}

/**
 * Validates the complete lightweight filter index for one photo wall.
 * @param {*} config
 * @param {!Object} gallery
 * @return {!Object}
 */
function normalizeGalleryFilters(config, gallery) {
    if (
        !isPlainObject(config) ||
        config.SUBDIVISION_ID !== gallery.subdivisionId ||
        !Array.isArray(config.ITEMS) ||
        config.ITEMS.length !== gallery.total
    ) {
        throw new TypeError(
            `Travel gallery filters are invalid: ${gallery.subdivisionId}`,
        );
    }

    const itemIds = new Set();
    const itemOrders = new Set();
    const areas = new Set();
    const tags = new Set();
    const items = config.ITEMS.map((item) => {
        if (
            !isPlainObject(item) ||
            !isNonEmptyString(item.ID) ||
            !SLUG_PATTERN.test(item.ID) ||
            itemIds.has(item.ID) ||
            !Number.isInteger(item.ORDER) ||
            item.ORDER < 1 ||
            itemOrders.has(item.ORDER) ||
            !Number.isInteger(item.PAGE) ||
            item.PAGE < 1 ||
            item.PAGE > gallery.pages.length ||
            !isNonEmptyString(item.AREA) ||
            !SLUG_PATTERN.test(item.AREA) ||
            !Array.isArray(item.TAGS) ||
            item.TAGS.length === 0 ||
            item.TAGS.some((tag) => {
                return !isNonEmptyString(tag) || !SLUG_PATTERN.test(tag);
            }) ||
            new Set(item.TAGS).size !== item.TAGS.length
        ) {
            throw new TypeError(
                `Travel gallery filter item is invalid: ${gallery.subdivisionId}`,
            );
        }

        itemIds.add(item.ID);
        itemOrders.add(item.ORDER);
        areas.add(item.AREA);
        item.TAGS.forEach((tag) => tags.add(tag));

        return freezeSeeChenObject({
            ID: item.ID,
            ORDER: item.ORDER,
            PAGE: item.PAGE,
            AREA: item.AREA,
            TAGS: [...item.TAGS],
        });
    }).sort((left, right) => left.ORDER - right.ORDER);

    if (items.some((item, index) => item.ORDER !== index + 1)) {
        throw new TypeError(
            `Travel gallery filter order is invalid: ${gallery.subdivisionId}`,
        );
    }

    return freezeSeeChenObject({
        subdivisionId: gallery.subdivisionId,
        items,
        itemsById: new Map(items.map((item) => [item.ID, item])),
        areas: [...areas].sort(),
        tags: [...tags].sort(),
    });
}

/**
 * Validates one paginated photo-wall response.
 * @param {*} config
 * @param {number} pageNumber
 * @return {!Object}
 */
function normalizeGalleryPage(config, pageNumber) {
    if (
        !isPlainObject(config) ||
        config.PAGE !== pageNumber ||
        !Array.isArray(config.ITEMS)
    ) {
        throw new TypeError(`Travel gallery page is invalid: ${pageNumber}`);
    }

    const itemIds = new Set();
    const items = config.ITEMS.map((item) => {
        if (
            !isPlainObject(item) ||
            !isNonEmptyString(item.ID) ||
            !SLUG_PATTERN.test(item.ID) ||
            itemIds.has(item.ID) ||
            !isNonEmptyString(item.PREVIEW) ||
            !Array.isArray(item.TAGS) ||
            item.TAGS.some((tag) => {
                return !isNonEmptyString(tag) || !SLUG_PATTERN.test(tag);
            }) ||
            new Set(item.TAGS).size !== item.TAGS.length ||
            (
                item.DETAIL !== undefined &&
                !isNonEmptyString(item.DETAIL)
            )
        ) {
            throw new TypeError(
                `Travel gallery page ${pageNumber} has an invalid item.`,
            );
        }

        itemIds.add(item.ID);
        return freezeSeeChenObject({
            ID: item.ID,
            PREVIEW: item.PREVIEW,
            TAGS: [...item.TAGS],
            DETAIL: item.DETAIL || '',
        });
    });

    return freezeSeeChenObject({
        page: pageNumber,
        items,
    });
}

/**
 * Validates one lazily loaded photo detail response.
 * @param {*} config
 * @param {string} photoId
 * @return {!Object}
 */
function normalizePhotoDetail(config, photoId) {
    const location = config?.LOCATION;
    const camera = config?.CAMERA;

    if (
        !isPlainObject(config) ||
        config.ID !== photoId ||
        !isNonEmptyString(config.TITLE_KEY) ||
        (config.DESCRIPTION_KEY != null && !isNonEmptyString(config.DESCRIPTION_KEY)) ||
        !isNonEmptyString(config.IMAGE) ||
        typeof config.CAPTURED_AT !== 'string' ||
        (location != null && (!isPlainObject(location) ||
            !Number.isFinite(location.LATITUDE) || !Number.isFinite(location.LONGITUDE))) ||
        !isPlainObject(camera) ||
        ['MODEL', 'LENS', 'FOCAL_LENGTH', 'APERTURE', 'SHUTTER_SPEED']
            .some((key) => typeof camera[key] !== 'string') ||
        !(camera.ISO === null || Number.isFinite(camera.ISO)) ||
        !Array.isArray(config.TAGS) ||
        config.TAGS.some((tag) => {
            return !isNonEmptyString(tag) || !SLUG_PATTERN.test(tag);
        }) ||
        new Set(config.TAGS).size !== config.TAGS.length
    ) {
        throw new TypeError(`Travel photo detail is invalid: ${photoId}`);
    }

    return freezeSeeChenObject({
        id: config.ID,
        titleKey: config.TITLE_KEY,
        descriptionKey: config.DESCRIPTION_KEY,
        image: config.IMAGE,
        capturedAt: config.CAPTURED_AT,
        location: location ? {
            latitude: location.LATITUDE,
            longitude: location.LONGITUDE,
        } : null,
        camera: {
            model: camera.MODEL,
            lens: camera.LENS,
            focalLength: camera.FOCAL_LENGTH,
            aperture: camera.APERTURE,
            shutterSpeed: camera.SHUTTER_SPEED,
            iso: camera.ISO,
        },
        tags: [...config.TAGS],
    });
}

/**
 * Gets a validated area or subdivision target.
 * @param {!Object} target
 * @param {!Map<string, !Object>} areasById
 * @return {!Object}
 */
function normalizeMapTarget(target, areasById) {
    if (!isPlainObject(target) || !isNonEmptyString(target.AREA_ID)) {
        throw new TypeError('Travel map member requires TARGET.AREA_ID.');
    }

    const area = areasById.get(target.AREA_ID);

    if (!area) {
        throw new TypeError(`Travel map target area not found: ${target.AREA_ID}`);
    }

    let subdivisionId = '';

    if (target.SUBDIVISION_ID !== undefined) {
        if (!isNonEmptyString(target.SUBDIVISION_ID)) {
            throw new TypeError('Travel map target SUBDIVISION_ID is invalid.');
        }

        const subdivision = area.SUBDIVISIONS.find((item) => {
            return item.ID === target.SUBDIVISION_ID;
        });

        if (!subdivision) {
            throw new TypeError(
                `Travel map target subdivision not found: ${target.SUBDIVISION_ID}`,
            );
        }

        subdivisionId = subdivision.ID;
    }

    return freezeSeeChenObject({
        areaId: area.ID,
        subdivisionId,
    });
}

/**
 * Builds map-feature targets with identity behavior for ungrouped areas.
 * @param {!Array<!Object>} groups
 * @param {!Map<string, !Object>} areasById
 * @return {!Map<string, !Object>}
 */
function normalizeMapGroups(groups, areasById) {
    if (!Array.isArray(groups)) {
        throw new TypeError('Travel geography requires MAP_GROUPS.');
    }

    const featureTargets = new Map();

    areasById.forEach((area) => {
        featureTargets.set(area.ID, freezeSeeChenObject({
            groupId: area.ID,
            areaId: area.ID,
            subdivisionId: '',
        }));
    });

    groups.forEach((group) => {
        if (
            !isPlainObject(group) ||
            !isNonEmptyString(group.ID) ||
            !areasById.has(group.ID) ||
            !Array.isArray(group.MEMBERS) ||
            group.MEMBERS.length === 0
        ) {
            throw new TypeError(
                'Each Travel map group requires a known ID and MEMBERS.',
            );
        }

        group.MEMBERS.forEach((member) => {
            if (
                !isPlainObject(member) ||
                !isNonEmptyString(member.FEATURE_ID) ||
                !AREA_ID_PATTERN.test(member.FEATURE_ID)
            ) {
                throw new TypeError(
                    `Travel map group ${group.ID} has an invalid feature.`,
                );
            }

            const target = normalizeMapTarget(member.TARGET, areasById);
            featureTargets.set(member.FEATURE_ID, freezeSeeChenObject({
                groupId: group.ID,
                ...target,
            }));
        });
    });

    return featureTargets;
}

/**
 * Validates Travel geography and creates page-owned lookup indexes.
 * @param {*} config
 * @return {!Object}
 */
export function normalizeGeography(config) {
    if (
        !isPlainObject(config) ||
        !isPlainObject(config.STANDARD) ||
        !isNonEmptyString(config.STANDARD.AREA) ||
        !isNonEmptyString(config.STANDARD.SUBDIVISION) ||
        !isNonEmptyString(config.STANDARD.UPDATED_AT) ||
        !isPlainObject(config.BOUNDARIES) ||
        !isNonEmptyString(config.BOUNDARIES.WORLD) ||
        !isNonEmptyString(config.AREA_INDEX) ||
        !Array.isArray(config.AREAS)
    ) {
        throw new TypeError(
            'Travel geography requires STANDARD, MAP_GROUPS, and AREAS.',
        );
    }

    const areas = [];
    const areasById = new Map();
    const areaAliases = new Map();
    const subdivisionAliases = new Map();

    config.AREAS.forEach((areaConfig) => {
        const normalized = normalizeArea(areaConfig);
        const area = normalized.value;

        if (areasById.has(area.ID)) {
            throw new TypeError(`Duplicate Travel area ID: ${area.ID}`);
        }

        areas.push(area);
        areasById.set(area.ID, area);
        subdivisionAliases.set(area.ID, normalized.subdivisionAliases);
        registerAliases(
            areaAliases,
            [area.ID, area.NUMERIC_CODE, area.SLUG, ...area.ALIASES],
            area,
            `Travel area ${area.ID}`,
        );
    });

    return {
        standard: freezeSeeChenObject({...config.STANDARD}),
        worldBoundary: config.BOUNDARIES.WORLD,
        areaIndex: config.AREA_INDEX,
        areas: freezeSeeChenObject(areas),
        areasById,
        areaAliases,
        subdivisionAliases,
        featureTargets: normalizeMapGroups(config.MAP_GROUPS, areasById),
    };
}

/**
 * Resolves URL aliases to canonical Travel page state.
 * @param {!Object} geography
 * @param {!Object=} params
 * @param {!Set<string>=} availableSubdivisionIds Published albums, once the catalog is loaded.
 * @return {!Object}
 */
export function resolveTravelRoute(geography, params = {}, availableSubdivisionIds) {
    const rawAreaId = params.areaId || '';
    const rawSubdivisionId = params.subdivisionId || '';

    if (!rawAreaId) {
        return freezeSeeChenObject({
            valid: true,
            view: SEECHEN_TRAVEL_VIEW.WORLD,
            area: null,
            subdivision: null,
        });
    }

    const area = geography.areaAliases.get(normalizeAlias(rawAreaId)) || null;

    if (!area) {
        return freezeSeeChenObject({
            valid: false,
            view: SEECHEN_TRAVEL_VIEW.INVALID,
            reason: 'AREA_NOT_FOUND',
            area: null,
            subdivision: null,
        });
    }

    const aliases = geography.subdivisionAliases.get(area.ID);
    const subdivision = aliases.get(normalizeAlias(rawSubdivisionId));
    // A published album always wins. Only the former site's country/name pairs
    // can fall back to the parent map, never a photo or an arbitrary unknown name.
    const legacyParent = !params.photoId && rawAreaId.toUpperCase() === area.ID &&
        isNonEmptyString(rawSubdivisionId) && area.LEGACY_SUBDIVISIONS.includes(rawSubdivisionId.toLowerCase()) &&
        (!subdivision || (availableSubdivisionIds && !availableSubdivisionIds.has(subdivision.ID)));
    if (!rawSubdivisionId || legacyParent) {
        return freezeSeeChenObject({
            valid: true,
            view: SEECHEN_TRAVEL_VIEW.AREA,
            area,
            subdivision: null,
        });
    }

    if (!subdivision) {
        return freezeSeeChenObject({
            valid: false,
            view: SEECHEN_TRAVEL_VIEW.INVALID,
            reason: 'SUBDIVISION_NOT_FOUND',
            area,
            subdivision: null,
        });
    }

    return freezeSeeChenObject({
        valid: true,
        view: SEECHEN_TRAVEL_VIEW.SUBDIVISION,
        area,
        subdivision,
    });
}

/**
 * Resolves one source-map feature to its configured Travel target.
 * @param {!Object} geography
 * @param {string} featureId
 * @return {?Object}
 */
export function resolveTravelMapFeature(geography, featureId) {
    if (!isNonEmptyString(featureId)) {
        return null;
    }

    return geography.featureTargets.get(featureId.trim().toUpperCase()) || null;
}

export class SeeChenTravelRepository {
    /**
     * @param {string} geographyPath
     */
    constructor(geographyPath) {
        if (!isNonEmptyString(geographyPath)) {
            throw new TypeError(
                'Travel repository requires a geography path.',
            );
        }

        this.geographyPath = geographyPath;
    }

    /**
     * Loads and validates the complete Travel geography index.
     * @param {{signal: ?AbortSignal=}=} options
     * @return {!Promise<!Object>}
     */
    async load(options = {}) {
        logger.debug(`Loading Travel geography: ${this.geographyPath}`);

        const config = await SEECHEN_RESOURCE.getContentJson(this.geographyPath, {
            signal: options.signal || null,
        });
        const geography = normalizeGeography(config);

        logger.info(
            `Travel geography loaded with ${geography.areas.length} areas.`,
        );
        return geography;
    }
}

export class SeeChenTravelAreaRepository {
    /**
     * Loads the compact index used by the world map and MY TRACE.
     * @param {!Object} geography
     * @param {{signal: ?AbortSignal=}=} options
     * @return {!Promise<!Object>}
     */
    async loadWorld(geography, options = {}) {
        if (
            !geography ||
            !isNonEmptyString(geography.areaIndex) ||
            !(geography.areasById instanceof Map)
        ) {
            throw new TypeError(
                'Travel area repository requires a world area index.',
            );
        }

        logger.debug(`Loading Travel world catalog: ${geography.areaIndex}`);
        const config = await SEECHEN_RESOURCE.getContentJson(geography.areaIndex, {
            signal: options.signal || null,
        });
        return normalizeWorldCatalog(config, geography);
    }

    /**
     * Loads one country's compact subdivision catalog.
     * @param {!Object} area
     * @param {{signal: ?AbortSignal=}=} options
     * @return {!Promise<!Object>}
     */
    async loadArea(area, options = {}) {
        if (!area || !isNonEmptyString(area.ID) || !isNonEmptyString(area.INDEX)) {
            throw new TypeError('Travel area repository requires an area index.');
        }

        logger.debug(`Loading Travel area catalog: ${area.INDEX}`);
        const config = await SEECHEN_RESOURCE.getContentJson(area.INDEX, {
            signal: options.signal || null,
        });
        return normalizeAreaCatalog(config, area);
    }

    /**
     * Loads one subdivision's paginated photo-wall index.
     * @param {!Object} subdivision
     * @param {!Object} areaCatalog
     * @param {{signal: ?AbortSignal=}=} options
     * @return {!Promise<?Object>}
     */
    async loadGallery(subdivision, areaCatalog, options = {}) {
        const catalogEntry = areaCatalog?.subdivisionsById.get(subdivision.ID);

        if (!catalogEntry || catalogEntry.PHOTO_COUNT === 0) {
            return null;
        }

        logger.debug(`Loading Travel gallery index: ${catalogEntry.INDEX}`);
        const config = await SEECHEN_RESOURCE.getContentJson(catalogEntry.INDEX, {
            signal: options.signal || null,
        });
        return normalizeGalleryIndex(config, subdivision.ID);
    }

    /**
     * Loads one page without fetching the rest of a subdivision gallery.
     * @param {!Object} gallery
     * @param {number} pageNumber
     * @param {{signal: ?AbortSignal=}=} options
     * @return {!Promise<!Object>}
     */
    async loadGalleryPage(gallery, pageNumber, options = {}) {
        if (
            !gallery ||
            !Number.isInteger(pageNumber) ||
            pageNumber < 1 ||
            pageNumber > gallery.pages.length
        ) {
            throw new RangeError('Travel gallery page is out of range.');
        }

        const path = gallery.pages[pageNumber - 1];

        logger.debug(`Loading Travel gallery page: ${path}`);
        const config = await SEECHEN_RESOURCE.getContentJson(path, {
            signal: options.signal || null,
        });
        return normalizeGalleryPage(config, pageNumber);
    }

    /**
     * Loads the complete lightweight filter index without image payloads.
     * @param {!Object} gallery
     * @param {{signal: ?AbortSignal=}=} options
     * @return {!Promise<!Object>}
     */
    async loadGalleryFilters(gallery, options = {}) {
        if (!gallery || !isNonEmptyString(gallery.filtersPath)) {
            throw new TypeError(
                'Travel area repository requires a gallery filter index.',
            );
        }

        logger.debug(
            `Loading Travel gallery filters: ${gallery.filtersPath}`,
        );
        const config = await SEECHEN_RESOURCE.getContentJson(gallery.filtersPath, {
            signal: options.signal || null,
        });
        return normalizeGalleryFilters(config, gallery);
    }

    /**
     * Loads one full photo record only when its detail view is requested.
     * @param {string} path
     * @param {string} photoId
     * @param {{signal: ?AbortSignal=}=} options
     * @return {!Promise<!Object>}
     */
    async loadPhotoDetail(path, photoId, options = {}) {
        if (
            !isNonEmptyString(path) ||
            !isNonEmptyString(photoId) ||
            !SLUG_PATTERN.test(photoId)
        ) {
            throw new TypeError('Travel photo detail request is invalid.');
        }

        logger.debug(`Loading Travel photo detail: ${path}`);
        const config = await SEECHEN_RESOURCE.getContentJson(path, {
            signal: options.signal || null,
        });

        return normalizePhotoDetail(config, photoId);
    }
}
