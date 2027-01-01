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
 * @fileoverview Data contracts for Home, Projects, Travel and shared resources.
 */

// node --experimental-default-type=module --test scripts/tests/content.test.mjs

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

globalThis.window = {
    location: new URL('https://seechen.com/'),
    addEventListener() {},
    history: {replaceState() {}},
};

const {SEECHEN_WEBPAGE_CONFIG: config} = await import('../../src/js/config/app-config.js');
const {SEECHEN_RESOURCE: resource} = await import('../../src/js/services/resource.js');
const {SEECHEN_SITE_MANIFEST: site} = await import('../../src/js/repositories/site-manifest-repository.js');
const {loadHomeSections} = await import('../../src/js/repositories/home-repository.js');
const {listProjects, getProjectBySlug} = await import('../../src/js/repositories/projects-repository.js');
const {loadTravelPage} = await import('../../src/js/repositories/travel-page-repository.js');
const {openTravelGallery} = await import('../../src/js/repositories/travel-gallery-repository.js');

const read = path => readFile(new URL('../..' + path, import.meta.url), 'utf8');
const json = async path => JSON.parse(await read(path));
const manifest = await json(config.REGISTRY.SITE_MANIFEST);
const home = manifest.DATA.HOME;
const projects = manifest.DATA.PROJECTS.CATALOG;


// Behavior tests must stay valid when the owner removes or hides the demo projects.
function projectFixture() {
    const items = ['one', 'two', 'three'].map(id => ({
        id, slug: id, source: 'https://example.test/' + id,
        copy: Object.fromEntries(config.LANGUAGE.SUPPORTED.map(locale => [locale, {
            title: id, category: 'Test', summary: 'Summary', story: [{heading: 'Start', body: 'Body'}],
        }])),
    }));
    const fields = {CATEGORY_KEY: 'CATEGORY', TITLE_KEY: 'TITLE', DESCRIPTION_KEY: 'DESCRIPTION', LINK_TEXT_KEY: 'LINK'};
    const work = {MAX_VISIBLE: {MOBILE: 2, TABLET: 3, DESKTOP: 4}, ITEMS: [
        {...fields, ID: 'one', FROM_CATALOG: true},
        {...fields, ID: 'two', FROM_CATALOG: true, HREF: 'https://example.test/override'},
        {...fields, ID: 'local', HREF: 'https://example.test/local'},
    ]};
    const catalog = {items};
    const load = path => path === projects ? catalog : path === home.WORK_PROJECTS ? work : json(path);
    return {catalog, work, load};
}

test('static component and dictionary references exist and have no duplicates', () => {
    const {COMPONENTS_LAYOUT, LANGUAGE_PATH} = config.REGISTRY;
    const check = (references = [], registry) => {
        assert.ok(Array.isArray(references));
        assert.equal(new Set(references).size, references.length);
        for (const key of references) {
            assert.ok(typeof key === 'string' && key.trim() && Object.hasOwn(registry, key), key);
        }
    };
    check(config.APP_SHELL.I18N, LANGUAGE_PATH);
    for (const component of Object.values(COMPONENTS_LAYOUT)) {
        check(component.I18N, LANGUAGE_PATH);
    }
    for (const page of Object.values(config.PAGES)) {
        if (typeof page !== 'object') continue;
        check(page.COMPONENTS, COMPONENTS_LAYOUT);
        check(page.I18N, LANGUAGE_PATH);
    }
});

test('invalid routes block startup but a broken social link is isolated', async t => {
    const fixture = structuredClone(manifest);
    fixture.ROUTER = {};
    t.mock.method(resource, 'getJson', async () => fixture);
    await assert.rejects(site.get(), /ROUTER.ROUTES/);

    fixture.ROUTER = structuredClone(manifest.ROUTER);
    fixture.ROUTER.ROUTES.push(fixture.ROUTER.ROUTES[0]);
    await assert.rejects(site.get(), /unique NAME/);
    fixture.ROUTER.ROUTES.pop();
    fixture.ROUTER.PAGE_DEFAULTS.TRAVEL.NAVIGATION.VARIANT = 'UNKNOWN';
    await assert.rejects(site.get(), /navigation variant/);
    fixture.ROUTER = manifest.ROUTER;
    const viewport = Object.values(config.RESPONSIVE.VIEWPORT)[0];
    const item = {ID: 'sample', LABEL: 'Example', HREF: 'https://example.test/'};
    fixture.SOCIAL = {
        ITEMS: [null, {...item, HREF: ''}, {...item, ENABLED: false}, item],
        MAX_VISIBLE: {[viewport]: 0},
    };
    const {SOCIAL, ROUTER} = await site.get();
    assert.deepEqual(ROUTER.ROUTES, manifest.ROUTER.ROUTES.map(route => ({
        ...manifest.ROUTER.PAGE_DEFAULTS[route.PAGE], ...route,
    })));
    assert.deepEqual(SOCIAL.ITEMS, [item]);
    for (const name of Object.values(config.RESPONSIVE.VIEWPORT)) {
        assert.equal(SOCIAL.MAX_VISIBLE[name], name === viewport ? 0 : 1);
    }
});

test('a slow catalog and a failed section leave the other Home sections usable', async t => {
    const {catalog, work, load} = projectFixture();
    let release;
    const held = new Promise(resolve => { release = resolve; });
    const calls = [];
    let fail = true;
    t.mock.method(resource, 'getJson', async path => {
        calls.push(path);
        if (path === projects) await held;
        if (path === home.CURRENT_STATE && fail) throw new Error('Unavailable');
        if (path === home.YEAR_CHRONICLE) return {PLAYLIST: '/test/index.m3u8'};
        const card = {
            ID: 'example', TITLE_KEY: 'TITLE', ALT_KEY: 'ALT', DESCRIPTION_KEY: 'DESCRIPTION',
            IMAGE: '/test/example.png', ORDER: 1, ENABLED: {MOBILE: true, DESKTOP: false},
        };
        if (path === home.TRAVEL_HIGHLIGHTS) return {...await json(path), ITEMS: [{
            ...card, LOCATION_KEY: 'LOCATION', LINK_TEXT_KEY: 'LINK', HREF: '/travel',
            IMAGE_POSITION: {MOBILE: {HORIZONTAL: 'CENTER', VERTICAL: 'CENTER'}},
        }]};
        if (path === home.CURRENT_STATE) return {...await json(path), ITEMS: [{
            ...card, LABEL_KEY: 'LABEL', META_KEY: 'META', ICON: 'FOCUS', VARIANT: 'COMPACT',
            ENABLED: {...card.ENABLED, TABLET: true},
        }]};
        return load(path);
    });
    // The shell obtains the manifest before the first Home section request.
    await site.get();

    const sections = {};
    let published;
    const enriched = new Promise(resolve => { published = resolve; });
    const options = {
        signal: new AbortController().signal,
        images: manifest.SITE.IMAGES,
        onSection(name, content) {
            if (name === 'workProjects' && sections.workProjects) published();
            sections[name] = content;
        },
    };
    const linked = work.ITEMS.find(item => item.HREF && item.ENABLED !== false);
    const missing = work.ITEMS.find(item => !item.HREF && item.ENABLED !== false);
    const href = id => sections.workProjects.ITEMS.find(item => item.ID === id).HREF;
    await loadHomeSections(home, options);
    assert.ok(sections.travelHighlights.ITEMS.length);
    assert.ok(sections.yearChronicle.PLAYLIST);
    assert.equal(sections.currentState, null);
    assert.deepEqual(sections.workProjects.ITEMS.map(item => item.ID),
        work.ITEMS.filter(item => !item.FROM_CATALOG && item.ENABLED !== false).map(item => item.ID));
    assert.ok(!sections.workProjects.ITEMS.some(item => item.ID === missing.ID));
    const before = calls.length;
    fail = false;
    await loadHomeSections(home, {...options, section: 'currentState'});
    assert.deepEqual(calls.slice(before), [home.CURRENT_STATE]);
    assert.ok(sections.currentState.ITEMS.length);

    release();
    await enriched;
    assert.equal(href(missing.ID), catalog.items.find(item => item.id === missing.ID).source);
    assert.equal(href(linked.ID), linked.HREF);
});

test('malformed story text only affects the story in that locale', async t => {
    const {catalog} = projectFixture();
    const item = catalog.items.find(entry => Object.values(entry.copy).some(copy => copy.story?.length));
    const locale = Object.keys(item.copy).find(key => item.copy[key].story?.length);
    item.copy[locale].story[0].body = '';
    t.mock.method(resource, 'getJson', async path => path === projects ? catalog : json(path));
    const card = (await listProjects()).find(project => project.id === item.id);
    assert.equal(card.copy[locale].title, item.copy[locale].title);
    const detail = await getProjectBySlug(item.slug);
    assert.deepEqual(detail.copy[locale].story, []);
    for (const [key, copy] of Object.entries(item.copy)) {
        if (key !== locale) assert.deepEqual(detail.copy[key].story, copy.story || []);
    }
    assert.equal(await getProjectBySlug('no-such-project'), null);
});

test('unpublished Home work does not require display copy', async t => {
    const {work} = projectFixture();
    work.ITEMS = work.ITEMS.filter(item => !item.FROM_CATALOG);
    work.ITEMS.push({ID: 'draft', ENABLED: false});
    t.mock.method(resource, 'getContentJson', async () => work);
    const sections = {};
    await loadHomeSections(home, {
        signal: new AbortController().signal, section: 'workProjects',
        onSection(name, value) { sections[name] = value; },
    });
    assert.ok(sections.workProjects.ITEMS.length);
    assert.ok(!sections.workProjects.ITEMS.some(item => item.ID === 'draft'));
});

test('project publishing and optional links respect the entry boundary', async t => {
    const {catalog} = projectFixture();
    const [one, two, three] = catalog.items;
    one.enabled = false;
    two.order = 1;
    two.source = '';
    three.order = 2;
    catalog.featured = three.id;
    catalog.items = [one, two, three];
    t.mock.method(resource, 'getJson', json);
    t.mock.method(resource, 'getContentJson', async () => catalog);
    const items = await listProjects();
    assert.deepEqual(items.map(project => project.id), [three.id, two.id]);
    assert.ok(!items[1].source);
    assert.equal(await getProjectBySlug(one.slug), null);
    assert.equal((await getProjectBySlug(three.slug)).id, three.id);
});

test('project showcase follows catalog order, language, optional previews and the story return path', async t => {
    const {router} = await import('../../src/js/core/route.js');
    const {SEECHEN_I18N: i18n} = await import('../../src/js/services/i18n-service.js');
    const {SEECHEN_WEBPAGE_CONTEXT: context} = await import('../../src/js/core/app-context.js');
    const {findSeeChenLayoutSlot: slot} = await import('../../src/js/util/layout.js');
    const {default: page} = await import('../../src/js/pages/projects.js');
    const {catalog} = projectFixture();
    catalog.featured = 'three';
    catalog.items[0].presentation = 'route';
    for (const [locale, copy] of Object.entries(catalog.items[0].copy)) {
        copy.preview = {src: '/' + locale + '.png', alt: locale};
    }
    router.initialize(manifest.ROUTER);
    const route = router.matchRoute(router.pathFor('PROJECTS'));
    route.restore = {detailPath: router.pathFor('PROJECT_STORY', {slug: 'one'})};
    const initial = context.LANGUAGE.CURRENT;
    t.after(() => { context.LANGUAGE.CURRENT = initial; });
    t.mock.method(resource, 'getJson', json);
    t.mock.method(resource, 'getContentJson', async () => catalog);
    async function list(overrides = {}) {
        const layout = await json(config.REGISTRY.PAGES_LAYOUT[route.layout]);
        const state = await page.load(route, {});
        return page.transformLayout(layout, route, {...state, ...overrides});
    }
    for (const locale of config.LANGUAGE.SUPPORTED) {
        context.LANGUAGE.CURRENT = locale;
        await i18n.loadNamespace('PROJECTS', locale);
        const view = await list();
        const [stage, choices] = slot(view, 'entries').children;
        assert.equal(stage.props['data-slide'], undefined);
        assert.equal(stage.children[1].props['data-presentation'], 'route');
        const [cover, chapters] = stage.children[1].children;
        const [outline, prose] = chapters.children;
        assert.equal(outline.children.at(-1).props.href, route.restore.detailPath + '#' + prose.children[0].props.id);
        assert.deepEqual(stage.children.map(item => item.props.inert), [true, false, true]);
        assert.deepEqual(choices.children.map(button => button.props['aria-pressed']), ['false', 'true', 'false']);
        const image = cover.children[1].children.find(node => node.tag === 'img');
        assert.equal(image.props.src, '/' + locale + '.png');
        assert.equal(image.props.alt, locale);
        assert.equal(stage.children[0].children[0].children.length, 1);
        const arrows = slot(view, 'controls').children.filter(item => item.tag === 'button');
        assert.deepEqual(arrows.map(item => item.props['data-projects-index']), [0, 2]);
        assert.deepEqual(arrows.map(item => item.props['data-projects-step']), [-1, 1]);
    }
    const moved = await list({index: 2, slide: {from: 0, direction: 'previous'}});
    const [stage] = slot(moved, 'entries').children;
    assert.equal(stage.props['data-slide'], 'previous');
    assert.equal(stage.children[0].props['data-leaving'], true);
    assert.equal(stage.children[2].props.inert, false);
    catalog.items = catalog.items.slice(0, 1);
    const single = await list();
    assert.equal(slot(single, 'entries').children.length, 1);
    assert.equal(slot(single, 'controls').children?.length || 0, 0);
    catalog.featured = false;
    assert.equal(slot(await list(), 'entries').children[0].props.class, 'projects__card');
});

test('project themes follow presentation and incomplete or legacy data retains readable chapters', async t => {
    const {router} = await import('../../src/js/core/route.js');
    const {default: page} = await import('../../src/js/pages/projects.js');
    const {findSeeChenLayoutSlot: slot} = await import('../../src/js/util/layout.js');
    const {catalog} = projectFixture();
    const [first, second, third] = catalog.items;
    first.presentation = 'browser';
    second.presentation = 'architecture';
    third.presentation = 'process';
    for (const copy of Object.values(second.copy)) copy.preview = {title: 'Test', steps: 'invalid'};
    third.copy = {en_US: third.copy.en_US};
    router.initialize(manifest.ROUTER);
    t.mock.method(resource, 'getJson', json);
    t.mock.method(resource, 'getContentJson', async () => catalog);
    const route = router.matchRoute(router.pathFor('PROJECT_STORY', {slug: second.slug}));
    const state = await page.load(route, {});
    const layout = await json(config.REGISTRY.PAGES_LAYOUT[route.layout]);
    const [stage] = slot(page.transformLayout(layout, route, state), 'story').children;
    assert.match(stage.children[0].children[1].props.class, /amber-site/);
    for (const item of stage.children.slice(1)) {
        const story = item.children[1];
        assert.equal(story.props.class, 'projects__chapters');
        assert.equal(story.children[1].children[0].children[1].children[0], 'Body');
    }
    assert.equal(stage.children[2].children[1].props.lang, 'en-US');
});

test('standalone project reader shares ordered stories and skips cards without chapters', async t => {
    const {router} = await import('../../src/js/core/route.js');
    const {default: page} = await import('../../src/js/pages/projects.js');
    const {findSeeChenLayoutSlot: slot} = await import('../../src/js/util/layout.js');
    const {catalog} = projectFixture();
    for (const copy of Object.values(catalog.items[1].copy)) delete copy.story;
    router.initialize(manifest.ROUTER);
    t.mock.method(resource, 'getJson', json);
    t.mock.method(resource, 'getContentJson', async () => catalog);
    for (const [slug, index] of [['three', 1], ['two', -1], ['unknown', -1]]) {
        const route = router.matchRoute(router.pathFor('PROJECT_STORY', {slug}));
        const state = await page.load(route, {});
        assert.deepEqual(state.items.map(item => item.slug), ['one', 'three']);
        assert.equal(state.index, index);
        const layout = await json(config.REGISTRY.PAGES_LAYOUT[route.layout]);
        const view = page.transformLayout(layout, route, state);
        const [first] = slot(view, 'story').children;
        if (index === -1) assert.equal(first.children[0], 'MISSING');
        else assert.equal(first.children[index].props.inert, false);
    }
});

async function albumFixture() {
    const geography = await json(manifest.DATA.TRAVEL.GEOGRAPHY);
    const area = geography.AREAS.find(region => region.SUBDIVISIONS.length);
    const sub = area.SUBDIVISIONS[0];
    const region = await json(area.INDEX);
    const entry = region.SUBDIVISIONS.find(row => row.ID === sub.ID);
    const params = {areaId: area.ID, subdivisionId: sub.SLUG, photoId: 'test-item'};
    const ID = params.photoId;
    const TAGS = ['test'];
    const base = '/public/data/album-test';
    const page = base + '/pages/0001.json';
    const detail = base + '/detail.json';
    const filters = base + '/filters.json';
    const world = await json(geography.AREA_INDEX);
    const counts = world.AREAS.find(row => row.ID === area.ID);
    counts.PHOTO_COUNT += 1 - entry.PHOTO_COUNT;
    if (!counts.AVAILABLE_SUBDIVISIONS.includes(sub.ID)) counts.AVAILABLE_SUBDIVISIONS.push(sub.ID);
    entry.PHOTO_COUNT = 1;
    entry.INDEX = base + '/index.json';
    const resources = new Map([
        [geography.AREA_INDEX, world], [area.INDEX, region],
        [entry.INDEX, {SUBDIVISION_ID: sub.ID, TOTAL: 1, PAGE_SIZE: 1, FILTERS: filters, PAGES: [page]}],
        [filters, {SUBDIVISION_ID: sub.ID, ITEMS: [{ID, ORDER: 1, PAGE: 1, AREA: sub.SLUG, TAGS}]}],
        [page, {PAGE: 1, ITEMS: [{ID, TAGS, PREVIEW: 'preview.avif', DETAIL: detail}]}],
        [detail, {ID, TITLE_KEY: 'PHOTO_TEST', TAGS, IMAGE: 'photo.avif', CAPTURED_AT: '',
            CAMERA: {MODEL: '', LENS: '', FOCAL_LENGTH: '', APERTURE: '', SHUTTER_SPEED: '', ISO: null}}],
    ]);
    return {params, page, load: async path => resources.get(path) || json(path)};
}

test('an unavailable initial album keeps the map and can retry the current photo', async t => {
    const {params, page, load} = await albumFixture();
    const options = {signal: new AbortController().signal, onArea() {}};
    let offline = true;
    t.mock.method(resource, 'getJson', json);
    t.mock.method(resource, 'getContentJson', async path => {
        if (offline && path === page) throw new Error('Offline');
        return load(path);
    });
    const first = await loadTravelPage(params, options);
    assert.ok(first.mapData && first.galleryFailed);
    offline = false;
    const next = await loadTravelPage(params, {...options, previous: first});
    assert.equal(next.mapData, first.mapData);
    assert.equal(next.photoId, params.photoId);
    assert.ok(next.gallery.first.items.length);
});

test('a filtered batch can span files, fail, retry and navigate without raw file metadata', async () => {
    const signal = new AbortController().signal;
    const items = ['a', 'b', 'c', 'd'].map((ID, index) => ({
        ID, ORDER: index + 1, PAGE: index < 2 ? 1 : 2,
        AREA: index < 2 ? 'north' : 'south',
        TAGS: index % 2 ? ['day'] : ['night'],
    }));
    const requested = [];
    let broken = true;
    const repo = {
        async loadGallery() { return {total: 4, pageSize: 2, pages: ['one', 'two']}; },
        async loadGalleryFilters() {
            return {
                items, itemsById: new Map(items.map(item => [item.ID, item])),
                areas: ['north', 'south'], tags: ['day', 'night'],
            };
        },
        async loadGalleryPage(gallery, page) {
            requested.push(page);
            const batch = items.filter(item => item.PAGE === page).map(item => ({
                ID: item.ID, PREVIEW: item.ID + '.jpg', TAGS: item.TAGS,
            }));
            if (page === 2 && broken) batch[1].TAGS = [];
            return {page, items: batch};
        },
    };
    const gallery = await openTravelGallery(repo, {}, {}, signal);
    const ids = result => result.items.map(item => item.id);
    assert.deepEqual(ids(gallery.first), ['a', 'b']);
    assert.deepEqual(requested, [1]);
    const options = {signal, tags: ['night']};
    await assert.rejects(gallery.list(options), /metadata mismatch/);
    broken = false;
    const filtered = await gallery.list(options);
    assert.deepEqual(ids(filtered), ['a', 'c']);
    assert.equal(filtered.nextCursor, null);
    assert.equal(filtered.tags.find(tag => tag.value === 'day').available, false);
    assert.deepEqual(filtered.items[1], {id: 'c', order: 3, preview: 'c.jpg'});
    const next = await gallery.list({cursor: gallery.first.nextCursor, signal});
    assert.deepEqual(ids(next), ['c', 'd']);
    assert.equal(next.nextCursor, null);
    const photo = await gallery.getPhoto('c', {...options, relatedLimit: 1});
    assert.equal(photo.previousId, 'a');
    assert.equal(photo.nextId, undefined);
    assert.equal(photo.total, 2);
    assert.equal(photo.related[0].id, 'a');
    assert.equal(photo.detail.image, 'c.jpg');
    assert.deepEqual(requested, [1, 2, 2]);
    await assert.rejects(gallery.list({signal: AbortSignal.abort()}), {name: 'AbortError'});
});

test('the same data contracts work locally and under an API path prefix', async t => {
    const {params, load} = await albumFixture();
    const baseUrl = 'https://api.example.test/v1';
    const requests = [];
    t.mock.method(globalThis, 'fetch', async url => {
        requests.push(url);
        const path = url.startsWith(baseUrl) ? url.slice(baseUrl.length) : url;
        return new Response(JSON.stringify(await load(path)));
    });
    async function snapshot() {
        const signal = new AbortController().signal;
        const sections = {};
        await loadHomeSections(home, {
            signal, section: 'currentState', images: manifest.SITE.IMAGES,
            onSection(name, value) { sections[name] = value; },
        });
        const catalog = await listProjects(signal);
        const state = await loadTravelPage(params, {signal, onArea() {}});
        const photo = await state.gallery.getPhoto(params.photoId, {
            signal, relatedLimit: 2,
        });
        assert.ok(photo.detail.titleKey);
        return {sections, catalog, batch: state.gallery.first, photo};
    }

    await site.get();
    requests.length = 0;
    const local = await snapshot();
    const localRequests = requests.splice(0);
    const readContent = resource.getContentJson;
    t.mock.method(resource, 'getContentJson', (path, options) =>
        readContent(path, {...options, baseUrl}),
    );
    assert.deepEqual(await snapshot(), local);
    assert.deepEqual(requests.sort(), localRequests.map(path => baseUrl + path).sort());
    await resource.getJson(config.REGISTRY.SITE_MANIFEST);
    assert.equal(requests.at(-1), config.REGISTRY.SITE_MANIFEST);
});

test('a disabled automatic or preview feature needs no extra player settings', async () => {
    const {normalizePlayerConfig} = await import('../../src/js/components/media-player.js');
    const config = {
        WATERMARK: '/test/watermark.png', CONTROL_ARTWORK: '/test/control.png', PLAYBACK_RATES: [1],
        CONTROLS: {HIDE_DELAY_MS: 1000, DOUBLE_CLICK_DELAY_MS: 200, VOLUME_PANEL_HIDE_DELAY_MS: 100},
    };
    config.PREVIEW = {ENABLED: false};
    config.AUTOPLAY = {ENABLED: false};
    const player = normalizePlayerConfig(config);
    assert.equal(player.preview.enabled, false);
    assert.equal(player.autoPlay.enabled, false);
    config.AUTOPLAY.ENABLED = true;
    assert.throws(() => normalizePlayerConfig(config), /auto-play/);
    config.AUTOPLAY.ENABLED = false;
    config.PREVIEW.ENABLED = true;
    assert.throws(() => normalizePlayerConfig(config), /preview/);
});

test('configured locales accept browser and cookie aliases without changing the default', async () => {
    const {UserLanguage} = await import('../../src/js/util/language.js');
    const language = new UserLanguage();
    for (const [alias, locale] of Object.entries(config.LANGUAGE.ALIASES)) {
        assert.equal(language.normalizeLocale(alias.toUpperCase().replaceAll('-', '_')), locale);
    }
    assert.equal(language.normalizeLocale('ZH-sg'), 'zh_CN');
    assert.equal(language.normalizeLocale('zh-Hans-CN'), 'zh_CN');
    assert.equal(language.normalizeLocale('not-configured'), config.LANGUAGE.DEFAULT);
    const cookie = config.LANGUAGE.COOKIE;
    globalThis.document = {cookie: 'other' + cookie + '=en_US; ' + cookie + '=zh-SG'};
    try {
        assert.equal(language.getLanguage(), 'zh_CN');
        assert.ok(document.cookie.startsWith(cookie + '=zh_CN;'));
    } finally {
        delete globalThis.document;
    }
});

test('a disabled project stays hidden on Home even with a custom link', async t => {
    const {catalog, work} = projectFixture();
    const linked = work.ITEMS.find(item => item.FROM_CATALOG && item.HREF);
    catalog.items.find(item => item.id === linked.ID).enabled = false;
    catalog.featured = false;
    t.mock.method(resource, 'getJson', json);
    t.mock.method(resource, 'getContentJson', async path => path === projects ? catalog : work);
    const snapshots = [];
    let resolve;
    const done = new Promise(complete => { resolve = complete; });
    await loadHomeSections(home, {
        signal: new AbortController().signal, section: 'workProjects',
        onSection(name, value) {
            snapshots.push(value.ITEMS);
            if (snapshots.length === 2) resolve();
        },
    });
    await done;
    assert.ok(snapshots.every(items => !items.some(item => item.ID === linked.ID)));
    assert.ok(snapshots[1].some(item => !item.FROM_CATALOG));
    assert.ok((await listProjects()).every(item => !item.featured));
});

test('the current release and all shared image and translation references resolve', async t => {
    t.mock.method(resource, 'getJson', json);
    const {RELEASE, RELEASES, SITE, DATA} = await site.get();
    assert.equal(RELEASE.ID, manifest.CURRENT_RELEASE);
    const releases = new Set(RELEASES.map(item => item.ID));
    assert.equal(releases.size, RELEASES.length);
    const about = await json(DATA.ABOUT.CONTENT);
    for (const section of about.sections) {
        if (section.portrait?.imageRef) assert.ok(SITE.IMAGES[section.portrait.imageRef]);
        for (const item of section.items || []) {
            if (item.releaseId) assert.ok(releases.has(item.releaseId));
        }
    }
    const current = await json(home.CURRENT_STATE);
    for (const item of current.ITEMS) {
        if (item.IMAGE_KEY) assert.ok(SITE.IMAGES[item.IMAGE_KEY]);
    }
    for (const src of Object.values(SITE.IMAGES)) assert.ok((await read(src)).length);
    for (const locale of config.LANGUAGE.SUPPORTED) {
        const shell = await json('/public/i18n/general/shell/' + locale + '.json');
        for (const release of RELEASES) {
            assert.ok(shell[release.LOCALIZED_NAME_KEY]);
            assert.ok(shell[release.DESCRIPTION_KEY]);
        }
    }
});

test('a catalog outage preserves independent Home projects and exposes a local retry', async t => {
    t.mock.method(resource, 'getJson', json);
    await site.get();
    const {load} = projectFixture();
    t.mock.method(resource, 'getContentJson', async path => {
        if (path === projects) throw new Error('Offline');
        return load(path);
    });
    const sections = [];
    await loadHomeSections(home, {
        signal: new AbortController().signal, section: 'workProjects',
        onSection(name, value) { sections.push(value); },
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(sections.at(-1).catalogFailed);
    assert.ok(sections.at(-1).ITEMS.length);
    assert.ok(sections.at(-1).ITEMS.every(item => !item.FROM_CATALOG));
});

test('visible disabled menu entries stay non-interactive in the shared layout', async () => {
    const {menuItem} = await import('../../src/js/components/menu-item.js');
    const route = {NAME: 'SAMPLE', PATH: '/sample', ENABLED: false};
    const disabled = menuItem(route, 'menu', route.NAME);
    assert.equal(disabled.tag, 'div');
    assert.equal(disabled.props['aria-disabled'], 'true');
    assert.ok(!disabled.props.href && !disabled.props['data-seechen-route'] && !disabled.props['aria-current']);
    const active = menuItem({...route, ENABLED: true}, 'menu', route.NAME);
    assert.equal(active.props.href, route.PATH);
    assert.equal(active.props['aria-current'], 'page');
});
