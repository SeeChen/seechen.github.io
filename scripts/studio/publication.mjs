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
 * @fileoverview Reader visibility, rendered links and local media for static exports.
 */

import {readFileSync} from 'node:fs';
import {articleDocument, normalizeArticleCatalog, selectArticles} from '../../src/js/repositories/articles-repository.js';
import {normalizeProjectCatalog} from '../../src/js/repositories/projects-repository.js';
import {loadAboutPage} from '../../src/js/repositories/about-repository.js';
import {SEECHEN_SITE_MANIFEST} from '../../src/js/repositories/site-manifest-repository.js';
import {
    resolveTravelRoute, SeeChenTravelRepository, SeeChenTravelAreaRepository,
} from '../../src/js/repositories/travel-repository.js';
import {renderMarkdown} from '../../src/js/components/markdown.js';
import {SEECHEN_WEBPAGE_CONFIG as config} from '../../src/js/config/app-config.js';
import {SEECHEN_WEBPAGE_CONTEXT as context} from '../../src/js/core/app-context.js';
import {SEECHEN_I18N as i18n} from '../../src/js/services/i18n-service.js';
import {SEECHEN_RESOURCE as resource} from '../../src/js/services/resource.js';
import {logger} from '../../src/js/util/logger.js';

// Reader repositories may only open files inventoried by the isolated snapshot.
const data = JSON.parse(readFileSync(0, 'utf8'));
const paths = new Set(data.paths.map(name => '/' + name));
resource.getJson = async path => {
    if (!paths.has(path)) throw new Error('Missing snapshot resource: ' + path);
    return JSON.parse(readFileSync('.' + path, 'utf8').replace(/^\uFEFF/, ''));
};
logger.debug = logger.info = () => {}; // Reserve stdout for the publication result.
const {DATA, ROUTER, SITE} = await SEECHEN_SITE_MANIFEST.get();
globalThis.window = {
    location: new URL('https://' + SITE.DOMAIN),
    history: {replaceState() {}},
    addEventListener() {},
};
const {router} = await import('../../src/js/core/route.js');
const {getTravelPath} = await import('../../src/js/components/travel-presentation.js');
const {aboutContent} = await import('../../src/js/components/about-content.js');
router.initialize(ROUTER);
const geography = await new SeeChenTravelRepository(DATA.TRAVEL.GEOGRAPHY).load();
const world = await new SeeChenTravelAreaRepository().loadWorld(geography);

// Keep the original file format. Derived reader fields never enter the catalog.
function articlesForSite(source) {
    const catalog = normalizeArticleCatalog(source);
    const {collections, items} = catalog;
    const visible = new Map(items.map(item => [item.slug, item]));
    const selected = source.items.filter(item => visible.has(item.slug)).map(item => {
        const {memberships, locales} = visible.get(item.slug);
        const record = {...item, collections: memberships.map(group => group.id),
            copy: Object.fromEntries(locales.map(locale => [locale, item.copy[locale]]))};
        if ('related' in item) {
            const {related} = selectArticles(catalog, locales[0], null, item.slug);
            record.related = related.map(article => article.slug);
        }
        return record;
    });
    for (const entry of [source, ...collections]) {
        if (entry.featured && !visible.has(entry.featured)) delete entry.featured;
    }
    return {...source, collections, items: selected};
}

function projectsForSite(source, projects) {
    const visible = new Map(projects.map(item => [item.id, item.copy]));
    if (source.featured && !visible.has(source.featured)) delete source.featured;
    // Keep authored theme fields but never generate a deep link for rejected chapters.
    const items = source.items.filter(item => visible.has(item.id)).map(item => {
        const copy = {};
        for (const [locale, translation] of Object.entries(visible.get(item.id))) {
            copy[locale] = {...item.copy[locale]};
            if (!translation.story.length) delete copy[locale].story;
        }
        return {...item, copy};
    });
    return {...source, items};
}

// Resolve aliases with the same router and geography as the reader. The exporter
// checks the canonical target against the actual directory entries it will write.
function reference(source, url, base, image = false) {
    if (!url || url.startsWith('#')) return;
    const target = new URL(url, new URL(base, window.location));
    if (!/^https?:$/.test(target.protocol) ||
        target.host.replace(/^www\./, '') !== window.location.host.replace(/^www\./, '')) return;
    const entry = {url, path: target.pathname};
    const route = router.matchRoute(target.pathname);
    if (!image && !route.isFallback) {
        if (route.page === 'TRAVEL') {
            const location = resolveTravelRoute(geography, route.params, world.availableSubdivisionIds);
            entry.route = location.valid ?
                getTravelPath(location.area, location.subdivision, route.params.photoId) : null;
        } else {
            entry.route = router.pathFor(route.name, route.params);
        }
    }
    (links[source] ??= []).push(entry);
}

function collect(source, nodes, base) {
    for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        if (node.tag === 'img') reference(source, node.props.src, base, true);
        if (node.tag === 'a') reference(source, node.props.href, base);
        if (node.children) collect(source, node.children, base);
    }
}

const articles = articlesForSite(data.articles);
const {projects: visible} = normalizeProjectCatalog(data.projects);
const projects = projectsForSite(data.projects, visible);
const {GFM: gfm, MATH: math} = config.MARKDOWN;
const links = {};
for (const item of articles.items) {
    for (const [locale, {path}] of Object.entries(item.copy)) {
        if (data.bodies[path] !== undefined && !links[path]) {
            links[path] = [];
            const blocks = renderMarkdown(data.bodies[path], {path, gfm, math});
            if (!blocks.length) throw new Error('Empty article body: ' + path);
            collect(path, blocks, path);
        }
        const document = articleDocument({...item, locale});
        if (document) reference(path, document.href, path);
    }
}

// Inspect the reader's translated prose and images, including nested sections.
if (router.getRouteByName('ABOUT')?.ENABLED !== false) {
    const {LANGUAGE_PATH, PAGES_LAYOUT} = config.REGISTRY;
    const about = await loadAboutPage();
    const aboutLayout = await resource.getJson(PAGES_LAYOUT.ABOUT);
    for (const locale of config.LANGUAGE.SUPPORTED) {
        context.LANGUAGE.CURRENT = locale;
        await i18n.loadNamespaces(['ABOUT', 'MARKDOWN', 'SHELL']);
        const view = aboutContent(structuredClone(aboutLayout), about);
        const source = LANGUAGE_PATH.ROOT + '/' + LANGUAGE_PATH.ABOUT + '/' + locale + '.json';
        collect(source, [view], router.pathFor('ABOUT'));
    }
}

// Project themes store article destinations as slugs rather than URLs.
for (const project of visible) {
    for (const [locale, copy] of Object.entries(project.copy)) {
        if (!copy.story.length) continue;
        const source = DATA.PROJECTS.CATALOG + '#' + project.slug + '/' + locale;
        const targets = [copy.architecture?.article];
        for (const part of copy.story) {
            targets.push(part.article);
            if (part.scene === 'links') targets.push(part.example?.slug);
        }
        for (const slug of targets) {
            if (slug) reference(source, router.pathFor('ARTICLE', {slug}), '/');
        }
    }
}

// A catalog-backed Home link disappears when its project is hidden.
const published = new Set(visible.map(item => item.id));
for (const source of [DATA.HOME.WORK_PROJECTS, DATA.HOME.TRAVEL_HIGHLIGHTS]) {
    const {ITEMS} = await resource.getJson(source);
    for (const item of ITEMS) {
        if (item?.ENABLED === false || (item?.FROM_CATALOG && !published.has(item.ID))) continue;
        if (item?.ENABLED && typeof item.ENABLED === 'object' && !Object.values(item.ENABLED).some(Boolean)) continue;
        const path = item?.HREF || (item?.AREA_ID && getTravelPath({ID: item.AREA_ID},
            item.SUBDIVISION_SLUG ? {SLUG: item.SUBDIVISION_SLUG} : null));
        if (path) reference(source + '#' + item.ID, path, router.pathFor('HOME'));
    }
}
process.stdout.write(JSON.stringify({articles, projects, links}));
