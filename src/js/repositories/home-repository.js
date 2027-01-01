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
 * @fileoverview Independent Home section loading, validation and retries.
 */

import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
import { HOME_CONFIG } from '../config/home-config.js';
import { SEECHEN_RESOURCE } from '../services/resource.js';
import { logger } from '../util/logger.js';
import { freezeSeeChenObject, isNonEmptyString, isPlainObject } from '../util/type.js';
import { getProjectSources } from './projects-repository.js';

const {
    CURRENT_STATE_ICONS, CURRENT_STATE_VARIANTS, TRAVEL_DISPLAY_MODE,
    TRAVEL_HORIZONTAL_POSITIONS, TRAVEL_VERTICAL_POSITIONS,
} = HOME_CONFIG;
const VIEWPORT_NAMES = Object.values(SEECHEN_WEBPAGE_CONFIG.RESPONSIVE.VIEWPORT);
const TRAVEL_MODES = [...new Set(Object.values(TRAVEL_DISPLAY_MODE))];
const CONTENT_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const WORK_PROJECT_TEXT_KEY_FIELDS = Object.freeze([
    'CATEGORY_KEY',
    'TITLE_KEY',
    'DESCRIPTION_KEY',
    'LINK_TEXT_KEY',
]);
const TRAVEL_TEXT_KEY_FIELDS = Object.freeze([
    'LOCATION_KEY',
    'TITLE_KEY',
    'DESCRIPTION_KEY',
    'ALT_KEY',
    'LINK_TEXT_KEY',
]);
const CURRENT_STATE_TEXT_KEY_FIELDS = Object.freeze([
    'LABEL_KEY',
    'TITLE_KEY',
    'META_KEY',
    'DESCRIPTION_KEY',
    'ALT_KEY',
]);

/** Validate shared content fields before applying each section's ordering rules. */
function visibleItems(config, name, textFields, modes = []) {
    if (!isPlainObject(config) || !Array.isArray(config.ITEMS)) {
        throw new TypeError(`Home ${name} requires an ITEMS array.`);
    }
    const limits = config.MAX_VISIBLE;
    if (!isPlainObject(limits) ||
        VIEWPORT_NAMES.some(key => !Number.isInteger(limits[key]) || limits[key] < 0)) {
        throw new TypeError(`Home ${name} requires non-negative viewport limits.`);
    }

    const ids = new Set();
    return config.ITEMS.filter(item => {
        if (item?.ENABLED === false || (modes.length &&
            modes.every(mode => item?.ENABLED?.[mode] === false))) return false;
        if (!isPlainObject(item) || !isNonEmptyString(item.ID) || ids.has(item.ID) ||
            textFields.some(field => !isNonEmptyString(item[field]))) {
            logger.warn('Skipping an incomplete or duplicate Home item.', name, item?.ID);
            return false;
        }
        ids.add(item.ID);
        return true;
    });
}

function normalizeWorkProjectConfig(config) {
    const items = visibleItems(config, 'Work', WORK_PROJECT_TEXT_KEY_FIELDS)
        .map(item => ({
            ...item,
            WEIGHT: Number.isFinite(item.WEIGHT) ? item.WEIGHT : 0,
            HREF: isNonEmptyString(item.HREF) ? item.HREF : undefined,
        }))
        .sort((a, b) => b.WEIGHT - a.WEIGHT);
    return freezeSeeChenObject({MAX_VISIBLE: config.MAX_VISIBLE, ITEMS: items});
}

function normalizeCards(config, name, fields, modes, validAppearance) {
    const items = visibleItems(config, name, fields, modes).filter(item => {
        if (CONTENT_ID_PATTERN.test(item.ID) && isNonEmptyString(item.IMAGE) &&
            Number.isFinite(item.ORDER) && isPlainObject(item.ENABLED) &&
            modes.every(mode => typeof item.ENABLED[mode] === 'boolean') &&
            validAppearance(item)) return true;
        logger.warn('Skipping an invalid Home card.', name, item.ID);
        return false;
    }).sort((a, b) => a.ORDER - b.ORDER);
    return freezeSeeChenObject({MAX_VISIBLE: config.MAX_VISIBLE, ITEMS: items});
}

function normalizeTravelHighlightConfig(config) {
    return normalizeCards(config, 'Travel', TRAVEL_TEXT_KEY_FIELDS, TRAVEL_MODES, item =>
        (isNonEmptyString(item.HREF) || isNonEmptyString(item.AREA_ID)) &&
        TRAVEL_MODES.every(mode => {
            if (!item.ENABLED[mode]) return true;
            const position = item.IMAGE_POSITION?.[mode];
            return TRAVEL_HORIZONTAL_POSITIONS.includes(position?.HORIZONTAL) &&
                TRAVEL_VERTICAL_POSITIONS.includes(position?.VERTICAL);
        }));
}

function normalizeCurrentStateConfig(config, images) {
    const items = config.ITEMS.map(item => item?.IMAGE_KEY ?
        {...item, IMAGE: images[item.IMAGE_KEY]} : item);
    config = {...config, ITEMS: items};
    return normalizeCards(config, 'Current State', CURRENT_STATE_TEXT_KEY_FIELDS,
        VIEWPORT_NAMES, item => CURRENT_STATE_ICONS.includes(item.ICON) &&
            CURRENT_STATE_VARIANTS.includes(item.VARIANT));
}

/** The media player validates playback-specific settings when it attaches. */
function requireYearChronicleConfig(config) {
    if (!isPlainObject(config)) throw new TypeError('Home year chronicle requires a config.');
    return freezeSeeChenObject(config);
}

const sections = {
    workProjects: ['WORK_PROJECTS', normalizeWorkProjectConfig],
    travelHighlights: ['TRAVEL_HIGHLIGHTS', normalizeTravelHighlightConfig],
    currentState: ['CURRENT_STATE', normalizeCurrentStateConfig],
    yearChronicle: ['YEAR_CHRONICLE', requireYearChronicleConfig],
};

/** A linked item is public only once its catalog entry has been published. */
async function addCatalogProjects(work, signal, onSection) {
    const sources = await getProjectSources(signal);
    if (signal.aborted) return;
    const items = work.ITEMS.filter(item => !item.FROM_CATALOG || sources.has(item.ID))
        .map(item => item.FROM_CATALOG && !item.HREF ? {...item, HREF: sources.get(item.ID)} : item);
    onSection('workProjects', freezeSeeChenObject({...work, ITEMS: items}));
}

/**
 * Publish each section independently. A null value is a local failure and can
 * be retried without fetching the other sections or resetting their controls.
 */
export async function loadHomeSections(paths, {signal, onSection, section, images = {}, visibility = {}}) {
    const names = section ? [section] : Object.keys(sections);
    await Promise.all(names.map(async name => {
        const [key, normalize] = sections[name];
        if (visibility[key] === false) return;
        let content;
        try {
            const response = await SEECHEN_RESOURCE.getContentJson(paths[key], {signal});
            content = normalize(response, images);
        } catch (error) {
            signal.throwIfAborted();
            logger.warn(`Home section unavailable: ${name}`, error);
            content = null;
        }

        signal.throwIfAborted();
        if (name === 'workProjects' && content?.ITEMS.some(item => item.FROM_CATALOG)) {
            const items = content.ITEMS.filter(item => !item.FROM_CATALOG);
            const standalone = freezeSeeChenObject({...content, ITEMS: items});
            onSection(name, standalone);
            addCatalogProjects(content, signal, onSection).catch(error => {
                if (signal.aborted) return;
                logger.warn('Home catalog projects unavailable.', error);
                onSection(name, freezeSeeChenObject({...standalone, catalogFailed: true}));
            });
        } else {
            onSection(name, content);
        }
    }));
}
