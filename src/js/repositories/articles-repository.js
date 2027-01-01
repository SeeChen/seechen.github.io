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
 * @fileoverview Article catalog visibility, localized selection and Markdown loading.
 */

import { SEECHEN_RESOURCE } from '../services/resource.js';
import { SEECHEN_DEFAULT_LOCALE, SEECHEN_SUPPORTED_LOCALES } from '../util/language.js';
import { logger } from '../util/logger.js';
import { isNonEmptyString } from '../util/type.js';
import { SEECHEN_SITE_MANIFEST } from './site-manifest-repository.js';
import { destination, markdownBody } from '../components/markdown/syntax.js';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The catalog contains metadata only. A list never downloads article bodies. */
export async function loadArticleCatalog(signal) {
    const {DATA} = await SEECHEN_SITE_MANIFEST.get();
    const catalog = await SEECHEN_RESOURCE.getContentJson(DATA.ARTICLES.CATALOG, {signal});
    return normalizeArticleCatalog(catalog);
}

/** The reader and Studio use the same visibility and translation rules. */
export function normalizeArticleCatalog(catalog) {
    if (!Array.isArray(catalog?.collections) || !Array.isArray(catalog.items)) {
        throw new TypeError('Expected article collections and items.');
    }

    const ids = new Set();
    const collections = catalog.collections.filter(group => {
        if (group?.enabled === false) return false;
        if (!isNonEmptyString(group?.id) || !slugPattern.test(group.id) ||
            !isNonEmptyString(group.labelKey) || ids.has(group.id)) {
            logger.warn('Skipping an incomplete or duplicate article collection.', group?.id);
            return false;
        }
        ids.add(group.id);
        return true;
    }).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const slugs = new Set();
    const items = [];
    for (const item of catalog.items) {
        if (item?.enabled === false) continue;
        if (!isNonEmptyString(item?.slug) || !slugPattern.test(item.slug) || slugs.has(item.slug) ||
            !Array.isArray(item.collections) || !datePattern.test(item.published)) {
            logger.warn('Skipping an incomplete or duplicate article.', item?.slug);
            continue;
        }
        const memberships = collections.filter(group => item.collections.includes(group.id));
        if (!memberships.length) continue;

        // Keep title, summary, cover description and body in the same language.
        const locales = SEECHEN_SUPPORTED_LOCALES.filter(locale => {
            const copy = item.copy?.[locale];
            return copy && [copy.title, copy.summary, copy.path].every(isNonEmptyString);
        });
        if (!locales.length) continue;
        slugs.add(item.slug);
        const updated = datePattern.test(item.updated) ? item.updated : undefined;
        items.push({...item, memberships, locales, updated});
    }
    items.sort((a, b) => b.published.localeCompare(a.published));
    return {collections, items, featured: catalog.featured};
}

/** Project the same catalog after a filter or language change, without mutating it. */
export function selectArticles(catalog, preferred, collectionId, slug) {
    const collections = catalog.collections.map(group => ({
        ...group,
        count: catalog.items.filter(item => item.collections.includes(group.id)).length,
    }));
    const current = slug && catalog.items.find(item => item.slug === slug);
    const selected = collections.find(group => group.id === collectionId &&
        (!current || current.collections.includes(group.id)));
    function localized(item) {
        const locale = [preferred, SEECHEN_DEFAULT_LOCALE, ...item.locales]
            .find(value => item.locales.includes(value));
        const {title, summary, path, coverAlt} = item.copy[locale];
        return {...item, locale, title, summary, path, coverAlt};
    }
    const items = catalog.items.filter(item => !selected || item.collections.includes(selected.id)).map(localized);
    const related = [];
    if (Array.isArray(current?.related)) {
        const visible = new Map(catalog.items.map(item => [item.slug, item]));
        for (const id of new Set(current.related)) {
            if (id !== slug && visible.has(id)) related.push(localized(visible.get(id)));
        }
    }

    const featured = selected ? selected.featured : catalog.featured;
    const index = items.findIndex(item => item.slug === featured);
    if (index > 0) items.unshift(items.splice(index, 1)[0]);
    return {collections, total: catalog.items.length, selected, items, related};
}

/** External reading material follows the same web URL rules as prose links. */
export function articleDocument(item) {
    const source = item.copy[item.locale].document;
    if (source === undefined) return;
    const href = isNonEmptyString(source?.href) && destination(source.href, false, {});
    if (isNonEmptyString(source?.label) && href && /^https?:\/\//i.test(href)) {
        return {label: source.label.trim(), href};
    }
    logger.warn('Skipping invalid article document.', item.slug, item.locale);
}

export async function readArticle(path, signal) {
    const markdown = await SEECHEN_RESOURCE.getContentText(path, {signal});
    if (typeof markdown !== 'string' || !isNonEmptyString(markdownBody(markdown))) {
        throw new Error('Empty article body.');
    }
    return {markdown, path: SEECHEN_RESOURCE.getContentUrl(path)};
}
