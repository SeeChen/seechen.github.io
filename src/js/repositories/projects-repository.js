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
 * @fileoverview Project catalog, translated stories and links shared with Home.
 */

import { SEECHEN_RESOURCE } from '../services/resource.js';
import { SEECHEN_SUPPORTED_LOCALES } from '../util/language.js';
import { logger } from '../util/logger.js';
import { isNonEmptyString, isPlainObject } from '../util/type.js';
import { SEECHEN_SITE_MANIFEST } from './site-manifest-repository.js';

function normalizeCopy(copy, id, locale) {
    if (!copy || ![copy.title, copy.summary, copy.category].every(isNonEmptyString)) {
        return null;
    }

    // A missing translation in a chapter must not invalidate the localized card.
    const story = Array.isArray(copy.story) && copy.story.every(section =>
        section && [section.heading, section.body].every(isNonEmptyString),
    ) ? copy.story : [];
    const {preview} = copy;
    const image = isNonEmptyString(preview?.src);
    const visual = image || isNonEmptyString(preview?.title) ? {
        ...preview,
        src: image ? preview.src : undefined,
        alt: isNonEmptyString(preview.alt) ? preview.alt : '',
        steps: Array.isArray(preview.steps) ? preview.steps.filter(isNonEmptyString) : [],
    } : undefined;
    const result = {...copy, story, preview: visual};
    if (copy.demo !== undefined) {
        const labels = isPlainObject(copy.demo) ? Object.values(copy.demo) : [];
        if (!labels.length || !labels.every(isNonEmptyString)) {
            logger.warn('Ignoring invalid project demo labels.', id, locale);
            delete result.demo;
        }
    }
    return result;
}

/** GET the ordered catalog. Static hosting and the API share this response shape. */
async function loadCatalog(signal) {
    const {DATA} = await SEECHEN_SITE_MANIFEST.get();
    const catalog = await SEECHEN_RESOURCE.getContentJson(DATA.PROJECTS.CATALOG, {signal});
    return normalizeProjectCatalog(catalog);
}

/** The reader and Studio use the same visibility and translation rules. */
export function normalizeProjectCatalog(catalog) {
    if (!Array.isArray(catalog?.items)) {
        throw new TypeError('Expected a project catalog with an items array.');
    }

    const slugs = new Set();
    const ids = new Set();
    const projects = [];
    for (const item of catalog.items) {
        if (item?.enabled === false) continue;
        if (!isNonEmptyString(item?.id) || !isNonEmptyString(item.slug) ||
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug) ||
            ids.has(item.id) || slugs.has(item.slug)) {
            logger.warn('Skipping an invalid or duplicate project.', item?.id);
            continue;
        }
        slugs.add(item.slug);
        ids.add(item.id);
        const copy = {};
        for (const locale of SEECHEN_SUPPORTED_LOCALES) {
            const translation = normalizeCopy(item.copy?.[locale], item.id, locale);
            if (translation) copy[locale] = translation;
        }
        if (!Object.keys(copy).length) continue;
        const tags = Array.isArray(item.tags) ? item.tags.filter(isNonEmptyString) : [];
        const wordmark = isNonEmptyString(item.wordmark) ? item.wordmark : undefined;
        const source = isNonEmptyString(item.source) && /^https?:\/\//i.test(item.source) &&
            URL.canParse(item.source) ? item.source : undefined;
        const order = Number.isFinite(item.order) ? item.order : 0;
        const presentation = isNonEmptyString(item.presentation) ? item.presentation : undefined;
        const project = {id: item.id, slug: item.slug, order, tags, source, wordmark, presentation, copy};
        if (item.journey !== undefined) {
            const {changeMinutes, directMinutes} = item.journey ?? {};
            if ([changeMinutes, directMinutes].every(value => Number.isFinite(value) && value > 0)) {
                project.journey = {changeMinutes, directMinutes};
            } else {
                logger.warn('Ignoring invalid project journey. Expected positive changeMinutes and directMinutes.', item.id);
            }
        }
        projects.push(project);
    }
    return {projects, featured: catalog.featured};
}

/** Includes published IDs even when the project has no source link. */
export async function getProjectSources(signal) {
    const {projects} = await loadCatalog(signal);
    return new Map(projects.map(item => [item.id, item.source]));
}

export async function listProjects(signal) {
    const {projects, featured} = await loadCatalog(signal);
    const items = projects.sort((a, b) => a.order - b.order);
    const index = items.findIndex(item => item.id === featured);
    if (index > 0) items.unshift(items.splice(index, 1)[0]);
    if (items.length && featured !== false) items[0].featured = true;
    return items;
}

export async function getProjectBySlug(slug, signal) {
    const {projects} = await loadCatalog(signal);
    return projects.find(project => project.slug === slug) || null;
}
