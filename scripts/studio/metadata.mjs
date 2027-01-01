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
 * @fileoverview Resolve the public entry list with the same router and localized metadata as the SPA.
 */

import {readFileSync} from 'node:fs';
import {SEECHEN_WEBPAGE_CONFIG as config} from '../../src/js/config/app-config.js';
import {articleMetadata, pageMetadata, projectMetadata} from '../../src/js/core/page-metadata.js';
import {normalizeArticleCatalog, selectArticles} from '../../src/js/repositories/articles-repository.js';
import {normalizeProjectCatalog} from '../../src/js/repositories/projects-repository.js';

const {manifest, paths, shells, articles, projects} = JSON.parse(readFileSync(0, 'utf8'));
const {SITE: site, ROUTER} = manifest;
const locale = config.LANGUAGE.DEFAULT;
const shell = shells[locale];

// Only initialize history in this short-lived process. Route aliases and parameters
// are resolved by the real router. Reserve stdout for the single JSON response.
console.log = console.error;
globalThis.window = {
    location: new URL('https://' + site.DOMAIN),
    history: {replaceState() {}},
    addEventListener() {},
};
const {router} = await import('../../src/js/core/route.js');
router.initialize(ROUTER);

const bySlug = items => new Map(items.map(item => [item.slug, item]));
const published = bySlug(selectArticles(normalizeArticleCatalog(articles), locale).items);
const stories = bySlug(normalizeProjectCatalog(projects).projects);

function resolve(path) {
    const route = router.matchRoute(path);
    if (route.isFallback || route.normalizedPath !== path) throw new Error('Invalid public route: ' + path);
    let detail;
    if (route.name === 'ARTICLE') {
        detail = articleMetadata(published.get(route.params.slug));
    } else if (route.name === 'PROJECT_STORY') {
        const {copy} = stories.get(route.params.slug);
        const translation = [locale, ...Object.keys(copy)].find(key => copy[key]?.story.length);
        detail = projectMetadata(copy[translation]);
    }
    const page = pageMetadata({site, route, shell, detail});
    const expected = new URL(path === '/' ? path : path + '/', window.location);
    if (!page.title || !page.description || page.url !== expected.href ||
        !/^https?:$/.test(new URL(page.image).protocol) || !page.type) {
        throw new Error('Invalid page metadata: ' + path);
    }
    return [path, page];
}

process.stdout.write(JSON.stringify(Object.fromEntries(paths.map(resolve))));
