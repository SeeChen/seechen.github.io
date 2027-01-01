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
 * @fileoverview Paginated Travel photo loading, filters and detail navigation.
 */

import { logger } from '../util/logger.js';

/**
 * One subdivision owns its index and the payloads it has fetched. Only this
 * adapter knows how a result window maps to one or more static page files.
 */
export async function openTravelGallery(repository, subdivision, catalog, signal) {
    const gallery = await repository.loadGallery(subdivision, catalog, {signal});
    if (!gallery) return null;

    const [filters, firstPage] = await Promise.all([
        repository.loadGalleryFilters(gallery, {signal}),
        gallery.pages.length ? repository.loadGalleryPage(gallery, 1, {signal}) : null,
    ]);
    signal.throwIfAborted();
    const payloads = new Map();
    const pageCounts = new Map();
    for (const item of filters.items) {
        pageCounts.set(item.PAGE, (pageCounts.get(item.PAGE) || 0) + 1);
    }

    function storePage(page) {
        // A bad response must not poison the cache for a later retry.
        if (page.items.length !== (pageCounts.get(page.page) || 0)) {
            throw new Error(`Incomplete Travel gallery page: ${page.page}`);
        }
        for (const item of page.items) {
            const metadata = filters.itemsById.get(item.ID);
            if (
                metadata?.PAGE !== page.page ||
                metadata.TAGS.length !== item.TAGS.length ||
                metadata.TAGS.some(tag => !item.TAGS.includes(tag))
            ) {
                throw new Error(`Travel gallery metadata mismatch: ${item.ID}`);
            }
        }
        for (const item of page.items) payloads.set(item.ID, item);
    }

    async function ensureItems(items, requestSignal) {
        const missing = items.filter(item => !payloads.has(item.ID));
        const pages = new Set(missing.map(item => item.PAGE));
        for (const pageNumber of pages) {
            requestSignal.throwIfAborted();
            const page = await repository.loadGalleryPage(gallery, pageNumber, {
                signal: requestSignal,
            });
            requestSignal.throwIfAborted();
            storePage(page);
        }
    }

    /** Return one batch and the available controls for this exact selection. */
    async function list({area = '', tags = [], cursor = null, signal}) {
        const start = cursor === null ? 0 : Number(cursor);
        const matches = select(filters.items, area, tags);
        if (!Number.isInteger(start) || start < 0 || start > matches.length) {
            throw new RangeError('Invalid Travel gallery cursor.');
        }

        const batch = matches.slice(start, start + gallery.pageSize);
        await ensureItems(batch, signal);
        signal.throwIfAborted();
        const end = start + batch.length;
        return {
            items: batch.map(item => ({
                id: item.ID,
                order: item.ORDER,
                preview: payloads.get(item.ID).PREVIEW,
            })),
            nextCursor: end < matches.length ? String(end) : null,
            count: matches.length,
            total: gallery.total,
            areas: filters.areas.map(value => ({
                value,
                available: filters.items.some(item => matchesFilters(item, value, tags)),
            })),
            tags: filters.tags.map(value => ({
                value,
                available: matches.some(item => item.TAGS.includes(value)),
            })),
        };
    }

    /** Navigation spans the whole selection, including photos outside the wall. */
    async function getPhoto(id, {area = '', tags = [], relatedLimit, signal}) {
        const target = filters.itemsById.get(id);
        if (!target) return null;

        // A direct link can address a valid photo outside a previous selection.
        const sequence = matchesFilters(target, area, tags) ?
            select(filters.items, area, tags) : filters.items;
        const index = sequence.indexOf(target);
        const neighbors = relatedItems(sequence, index, relatedLimit);
        await ensureItems([target], signal);
        const [detail, related] = await Promise.all([
            loadDetail(repository, payloads.get(id), signal),
            loadRelated(neighbors, signal),
        ]);
        signal.throwIfAborted();
        return {
            detail,
            related,
            index,
            total: sequence.length,
            previousId: sequence[index - 1]?.ID,
            nextId: sequence[index + 1]?.ID,
        };
    }

    async function loadRelated(neighbors, signal) {
        try {
            await ensureItems(neighbors.map(entry => entry.item), signal);
        } catch (error) {
            signal.throwIfAborted();
            logger.warn('Travel related previews unavailable.', error);
        }
        return neighbors.filter(({item}) => payloads.has(item.ID)).map(({item, index}) => ({
            id: item.ID,
            preview: payloads.get(item.ID).PREVIEW,
            index,
        }));
    }

    if (firstPage) storePage(firstPage);
    return {
        first: await list({signal}),
        list,
        getPhoto,
        hasPhoto: id => filters.itemsById.has(id),
    };
}

function matchesFilters(item, area, tags) {
    return (!area || item.AREA === area) && tags.every(tag => item.TAGS.includes(tag));
}

function select(items, area, tags) {
    return items.filter(item => matchesFilters(item, area, tags));
}

function relatedItems(items, index, limit) {
    const results = [];
    for (let offset = 1; results.length < limit && offset < items.length; offset++) {
        for (const next of [index + offset, index - offset]) {
            if (items[next]) results.push({item: items[next], index: next});
            if (results.length === limit) break;
        }
    }
    return results;
}

async function loadDetail(repository, item, signal) {
    if (item.DETAIL) {
        try {
            return await repository.loadPhotoDetail(item.DETAIL, item.ID, {signal});
        } catch (error) {
            signal.throwIfAborted();
            logger.warn(`Travel photo detail fallback used: ${item.ID}`, error);
        }
    }
    return {
        id: item.ID,
        titleKey: '',
        descriptionKey: '',
        image: item.PREVIEW,
        capturedAt: '',
        location: null,
        camera: {},
        tags: item.TAGS,
    };
}
