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
 * @fileoverview Plain metadata shared by the static exporter and browser navigation.
 */

function imageUrl(value, origin) {
    if (typeof value !== 'string' || !/^(?:\/(?![\/\\])|https?:\/\/)/i.test(value)) return '';
    try {
        return new URL(value, origin).href;
    } catch {
        return '';
    }
}

// The localized article path points to Markdown, never to the public reader.
export function articleMetadata(item) {
    return {title: item.title, summary: item.summary, image: item.shareImage || item.cover?.src};
}

export function projectMetadata(copy) {
    return {title: copy.title, summary: copy.summary, image: copy.preview?.shareImage || copy.preview?.src};
}

/** Return unescaped text. HTML escaping belongs to the serializer, not the content. */
export function pageMetadata({site, route, shell, detail}) {
    const origin = 'https://' + site.DOMAIN + '/';
    const missing = route.isFallback || route.name === 'NOT_FOUND' || detail === null;
    const key = missing ? 'NOT_FOUND' : route.title?.KEY || 'MENU_' + (route.activeMenu || route.name);
    const label = (!missing && detail?.title) || shell[key] || site.NAME;
    const title = shell.DOCUMENT_TITLE.replace(/\{(title|site)\}/g, (_, name) =>
        name === 'title' ? label : site.NAME);
    const description = (!missing && detail?.summary) || shell[key + '_DESCRIPTION'] || shell.MENU_HOME_DESCRIPTION;
    const path = (detail?.path || route.normalizedPath || '/').split(/[?#]/, 1)[0];
    const canonical = new URL(origin);
    canonical.pathname = path.replace(/\/+$/, '') + '/';
    const image = (!missing && imageUrl(detail?.image, origin)) || imageUrl(site.IMAGES?.SHARE, origin);
    const type = !missing && route.name === 'ARTICLE' ? 'article' : 'website';
    return {title, description, url: missing ? '' : canonical.href, image, type};
}
