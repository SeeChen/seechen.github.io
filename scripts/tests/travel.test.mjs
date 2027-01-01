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
 * @fileoverview Travel routing, photo gestures, gallery data and map geometry tests.
 */

// node --experimental-default-type=module --test scripts/tests/travel.test.mjs

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

globalThis.window = {
    location: new URL('https://example.test/'),
    history: {replaceState() {}},
    addEventListener() {},
};
globalThis.document = {documentElement: {}, cookie: ''};

const {SEECHEN_WEBPAGE_CONFIG: config} = await import('../../src/js/config/app-config.js');
const {SEECHEN_WEBPAGE_CONTEXT: context} = await import('../../src/js/core/app-context.js');
const {router} = await import('../../src/js/core/route.js');
const {SEECHEN_I18N: i18n} = await import('../../src/js/services/i18n-service.js');
const {SEECHEN_LANGUAGE: language} = await import('../../src/js/services/language-service.js');
const {SEECHEN_RESOURCE: resource} = await import('../../src/js/services/resource.js');
const {SeeChenTravelRepository, SeeChenTravelAreaRepository} =
    await import('../../src/js/repositories/travel-repository.js');
const {getFilterLabel, getPhotoTitle, getTravelPath} =
    await import('../../src/js/components/travel-presentation.js');
const {default: travel} = await import('../../src/js/pages/travel.js');
const {TravelPhotoNavigation} = await import('../../src/js/components/travel-gallery.js');
const {mountSeeChenTravelPhotoViewer} = await import('../../src/js/components/travel-photo-viewer.js');
const {findSeeChenLayoutSlot} = await import('../../src/js/util/layout.js');

async function localJson(path) {
    return JSON.parse(await readFile(new URL('../..' + path, import.meta.url), 'utf8'));
}

test('Travel links follow the configured path and encode each parameter', () => {
    router.initialize({ROUTES: [
        {NAME: 'HOME', PATH: '/'},
        {NAME: 'TRAVEL_PHOTO', PATH: '/album/:subdivisionId/:areaId/:photoId'},
    ]});
    const path = getTravelPath({ID: 'A'}, {SLUG: 'north'}, 'blue sky');
    assert.equal(path, '/album/north/A/blue%20sky');
    assert.deepEqual(router.matchRoute(path).params, {
        areaId: 'A', subdivisionId: 'north', photoId: 'blue sky',
    });
    assert.throws(() => router.pathFor('TRAVEL_PHOTO'), /parameter/);
});

test('a language switch follows the active dictionaries if navigation wins', async t => {
    const target = config.LANGUAGE.SUPPORTED.find(locale => locale !== config.LANGUAGE.DEFAULT);
    if (!target) return t.skip('Only one locale configured');
    const requests = [];
    t.after(() => { context.PAGE.I18N = []; });
    context.PAGE.I18N = ['TRAVEL', 'TRAVEL_PREVIOUS'];
    t.mock.method(i18n, 'loadNamespaces', async (names, locale) => {
        assert.equal(locale, requests.length < 2 ? target : config.LANGUAGE.DEFAULT);
        requests.push(names);
        if (requests.length === 1) {
            context.PAGE.I18N = ['TRAVEL', 'TRAVEL_NEXT'];
            throw new Error('Previous area is now unavailable');
        }
    });

    await language.setLocale(target);
    assert.equal(language.getLocale(), target);
    assert.deepEqual(requests[1], [...config.APP_SHELL.I18N, 'TRAVEL', 'TRAVEL_NEXT']);
    const nextPage = ['ANOTHER_PAGE'];
    context.PAGE.I18N = nextPage;
    await language.setLocale(config.LANGUAGE.DEFAULT);
    assert.deepEqual(requests[2], [...config.APP_SHELL.I18N, ...nextPage]);
});

test('the layout leaves live Travel slots to the HUD controller', async t => {
    t.mock.method(resource, 'getJson', localJson);
    await i18n.loadNamespaces(config.PAGES.TRAVEL.I18N);
    const layout = travel.transformLayout(await localJson(config.REGISTRY.PAGES_LAYOUT.TRAVEL));
    const trigger = findSeeChenLayoutSlot(layout, 'travel-notice');
    const dialog = findSeeChenLayoutSlot(layout, 'travel-map').children.find(node =>
        node.props?.id === trigger.props['aria-controls'],
    );
    assert.equal(dialog.tag, 'dialog');
    assert.equal(dialog.lang, 'TRAVEL');
    for (const name of ['travel-title', 'travel-trace', 'travel-gallery-status', 'travel-map-status']) {
        const slot = findSeeChenLayoutSlot(layout, name);
        assert.deepEqual(slot.children, [], name);
        if (name.endsWith('-status')) assert.equal(slot.props.role, 'status');
    }
});

test('only a resolved subdivision and a known missing photo warrant a link warning', async t => {
    const {loadTravelPage} = await import('../../src/js/repositories/travel-page-repository.js');
    const {SEECHEN_SITE_MANIFEST} = await import('../../src/js/repositories/site-manifest-repository.js');
    t.mock.method(SEECHEN_SITE_MANIFEST, 'get', async () => ({DATA: {}}));
    const area = {ID: 'XY', BOUNDARY: 'map', LEGACY_SUBDIVISIONS: ['coast']};
    const subdivision = {ID: 'XY-1'};
    const previous = {
        geography: {
            areaAliases: new Map([['xy', area]]),
            subdivisionAliases: new Map([['XY', new Map([['coast', subdivision]])]]),
            worldBoundary: 'map',
        },
        boundaryPath: 'map', mapData: {}, worldCatalog: {},
        areaCatalog: {areaId: area.ID, availableSubdivisionIds: new Set()},
        location: {subdivision},
        gallery: {hasPhoto: id => id === 'known'},
    };
    const load = (photoId, subdivisionId = 'coast') => loadTravelPage({areaId: 'XY', subdivisionId, photoId}, {
        previous, signal: new AbortController().signal, onArea() {},
    });
    const missing = await load('missing');
    assert.equal(missing.photoMissing, true);
    assert.equal(travel.metadata({params: {photoId: 'missing'}}, missing), null);
    assert.equal((await load('known')).photoMissing, false);
    assert.equal((await load('missing', 'unknown')).photoMissing, false);
    previous.gallery = null;
    assert.equal((await load('missing')).photoMissing, true);
    assert.equal((await load()).photoMissing, false);
    previous.galleryFailed = true;
    t.mock.method(SeeChenTravelAreaRepository.prototype, 'loadGallery', async () => { throw new Error('offline'); });
    const failed = await load('missing');
    assert.equal(failed.galleryFailed, true);
    assert.equal(failed.photoMissing, false);
});

test('only the photo surface and both toolbar arrows start photo swipes', async () => {
    const layout = await localJson(config.REGISTRY.PAGES_LAYOUT.TRAVEL);
    const surfaces = [];
    function visit(node) {
        const props = node.props || {};
        if ('data-seechen-travel-photo-viewer' in props) {
            assert.equal(node.tag, 'dialog');
            assert.ok(props['aria-labelledby']);
        }
        if ('data-seechen-photo-swipe' in props) {
            surfaces.push(props['data-seechen-photo-action'] || props.class);
        }
        for (const child of node.children || []) visit(child);
    }
    visit(layout);
    assert.deepEqual(surfaces.sort(), ['next', 'previous', 'seechen-travel__photo-media']);
});

test('photo swipes require a completed horizontal gesture from one primary pointer', () => {
    const listeners = new Map();
    const directions = [];
    const root = {
        style: {setProperty() {}},
        classList: {remove() {}, toggle() {}},
        querySelector: () => ({removeAttribute() {}, setAttribute() {}}),
        addEventListener: (type, fn) => listeners.set(type, fn),
        removeEventListener(type, fn) {
            assert.equal(listeners.get(type), fn);
            listeners.delete(type);
        },
    };
    const viewer = mountSeeChenTravelPhotoViewer({
        root, onNavigate: direction => directions.push(direction), onCloseComplete() {},
    });
    function pointer(type, clientX, options = {}) {
        listeners.get(type)({
            type, clientX, clientY: 0, pointerId: 1, pointerType: 'touch', isPrimary: true,
            target: {closest: selector => selector === '[data-seechen-photo-swipe]'},
            ...options,
        });
    }
    pointer('pointerdown', 100);
    pointer('pointerup', 0);
    pointer('pointerdown', 0);
    pointer('pointerup', 100);
    assert.deepEqual(directions, [1, -1]);

    for (const options of [
        {target: {closest: () => null}}, {pointerType: 'mouse'}, {isPrimary: false},
    ]) {
        pointer('pointerdown', 0, options);
        pointer('pointerup', 100);
    }
    pointer('pointerdown', 0);
    pointer('pointerup', 8);
    pointer('pointerdown', 0);
    pointer('pointerup', 100, {clientY: 120});
    pointer('pointerdown', 0);
    pointer('pointerup', 100, {pointerId: 2});
    pointer('pointercancel', 100);
    pointer('pointerup', 100);
    assert.deepEqual(directions, [1, -1]);
    viewer.destroy();
    assert.equal(listeners.size, 0);
});

test('the modal owns Escape and Tab after a photo click drops button focus', async t => {
    const original = globalThis.document;
    const originalWindow = globalThis.window;
    let finish;
    globalThis.window = {
        ...originalWindow,
        matchMedia: () => ({matches: false}),
        setTimeout(callback) { finish = callback; return 1; },
        clearTimeout() { finish = null; },
    };
    globalThis.document = new EventTarget();
    t.after(() => {
        globalThis.document = original;
        globalThis.window = originalWindow;
    });
    const button = () => ({
        getClientRects: () => [{}],
        focus() { document.activeElement = this; },
    });
    const first = button();
    const last = button();
    const root = Object.assign(new EventTarget(), {
        style: {setProperty() {}},
        classList: {add() {}, remove() {}, toggle() {}},
        getBoundingClientRect() {},
        showModal() { this.open = true; },
        close() { this.open = false; },
        contains: el => el === first || el === last,
        querySelectorAll: () => [first, last],
        querySelector: selector => selector.includes('"back"') ? first : {
            children: [], replaceChildren() {}, setAttribute() {}, removeAttribute() {},
            getBoundingClientRect: () => ({}),
            animate: () => ({finished: Promise.resolve(), cancel() {}}),
        },
    });
    let exits = 0;
    const viewer = mountSeeChenTravelPhotoViewer({
        root, onBack() { exits++; }, onCloseComplete() {},
    });
    const photo = {
        namespace: 'TRAVEL_CN', areaKey: 'CN', subdivisionKey: 'beijing',
        detail: {id: 'beijing-moonrise', tags: []}, total: 1, index: 0,
    };
    viewer.show(photo);
    assert.equal(root.open, true);
    function press(key, shiftKey = false) {
        document.dispatchEvent(Object.assign(new Event('keydown'), {key, shiftKey}));
    }
    document.activeElement = null;
    press('Tab');
    assert.equal(document.activeElement, first);
    press('Tab', true);
    assert.equal(document.activeElement, last);
    document.activeElement = root;
    press('Escape');
    assert.equal(exits, 1);
    const interrupted = viewer.close();
    viewer.show(photo);
    await interrupted;
    assert.equal(finish, null);
    assert.equal(root.open, true);
    const closing = viewer.close();
    assert.equal(root.open, true);
    finish();
    await closing;
    assert.equal(root.open, false);
    viewer.show(photo);
    const pending = viewer.close();
    viewer.destroy();
    await pending;
    assert.equal(finish, null);
    assert.equal(root.open, false);
    press('Escape');
    assert.equal(exits, 1);
});

function photoSequence(ids) {
    return ids.map((id, index) => ({
        detail: {id}, index, total: ids.length, related: [],
        previousId: ids[index - 1], nextId: ids[index + 1],
    }));
}

test('rapid photo commands use the requested index before and after the image changes', async () => {
    const photos = photoSequence(['a', 'b', 'c', 'd']);
    for (const shown of [false, true]) {
        const routes = [];
        const navigation = new TravelPhotoNavigation(async id => {
            routes.push(id);
            if (!shown) await Promise.resolve();
            navigation.current = photos.find(photo => photo.detail.id === id);
            return {status: 'ready'};
        });
        navigation.current = photos[1];
        const finished = navigation.move(1);
        const reverse = navigation.move(-1);
        const last = navigation.move(1);
        assert.deepEqual(routes, shown ? ['c', 'b', 'c'] : ['c']);
        await Promise.all([finished, reverse, last]);
        assert.equal(navigation.current, photos[2]);
    }
});

test('photo bursts respect boundaries, missing previews and explicit related selections', async () => {
    const photos = photoSequence(['a', 'b', 'c', 'd']);
    const navigation = new TravelPhotoNavigation(async id => {
        await Promise.resolve();
        navigation.current = photos.find(photo => photo.detail.id === id);
        return {status: 'ready'};
    });
    navigation.current = photos[0];
    const burst = navigation.move(1);
    navigation.move(1);
    navigation.move(1);
    navigation.move(1);
    navigation.move(-1);
    await burst;
    assert.equal(navigation.current, photos[2]);

    photos[2].related = [{id: 'a', index: 0}];
    const change = navigation.move(1);
    navigation.select('a');
    await change;
    assert.equal(navigation.current, photos[0]);
});

test('closing or cancelling a photo route discards queued steps', async () => {
    const photos = photoSequence(['a', 'b', 'c']);
    for (const close of [false, true]) {
        const routes = [];
        const navigation = new TravelPhotoNavigation(async id => {
            routes.push(id);
            await Promise.resolve();
            if (!close) navigation.current = photos[1];
            return {status: close ? 'ready' : 'cancelled'};
        });
        navigation.current = photos[0];
        const finished = navigation.move(1);
        navigation.move(1);
        if (close) navigation.reset();
        await finished;
        assert.deepEqual(routes, ['b']);
        assert.equal(navigation.pending, null);
    }
});

test('all configured gallery photos, filters and detail keys have translations', async t => {
    t.mock.method(resource, 'getJson', localJson);
    t.after(() => { context.LANGUAGE.CURRENT = config.LANGUAGE.DEFAULT; });
    const manifest = await localJson(config.REGISTRY.SITE_MANIFEST);
    const geography = await new SeeChenTravelRepository(manifest.DATA.TRAVEL.GEOGRAPHY).load();
    const repo = new SeeChenTravelAreaRepository();
    const hasText = (namespace, key) => assert.ok(
        i18n.has(namespace, key) && i18n.t(namespace, key).trim(),
        `${language.getLocale()} / ${namespace} / ${key}`,
    );
    for (const locale of config.LANGUAGE.SUPPORTED) {
        context.LANGUAGE.CURRENT = locale;
        await i18n.loadNamespaces(config.PAGES.TRAVEL.I18N);
        for (const key of ['MAP_NOTICE_ACTION', 'MAP_DISCLAIMER', 'MAP_NOTICE_CLOSE', 'PHOTO_NOT_FOUND']) {
            hasText('TRAVEL', key);
        }
        for (const area of geography.areas) {
            const namespace = 'TRAVEL_' + area.ID;
            const catalog = await repo.loadArea(area);
            hasText('TRAVEL', area.NAME_KEY);
            await i18n.loadNamespace(namespace, locale, area.I18N_PATH);
            for (const subdivision of area.SUBDIVISIONS) {
                if (!catalog.subdivisionsById.get(subdivision.ID)?.PHOTO_COUNT) continue;
                hasText(namespace, subdivision.NAME_KEY);
                const gallery = await repo.loadGallery(subdivision, catalog);
                const filters = await repo.loadGalleryFilters(gallery);
                for (const value of filters.areas) {
                    assert.doesNotMatch(getFilterLabel('area', value, namespace), /^GALLERY_AREA_/);
                }
                const tags = new Set(filters.tags);
                for (let n = 1; n <= gallery.pages.length; n++) {
                    const page = await repo.loadGalleryPage(gallery, n);
                    for (const item of page.items) {
                        const title = getPhotoTitle(namespace, item.ID);
                        assert.notEqual(title, i18n.t('TRAVEL', 'PHOTO_UNTITLED'), item.ID);
                        assert.ok(i18n.format('TRAVEL', 'PHOTO_OPEN', {title}).includes(title));
                        if (!item.DETAIL) continue;
                        const detail = await repo.loadPhotoDetail(item.DETAIL, item.ID);
                        if (detail.titleKey) hasText(namespace, detail.titleKey);
                        if (detail.descriptionKey) hasText(namespace, detail.descriptionKey);
                        detail.tags.forEach(tag => tags.add(tag));
                    }
                }
                for (const value of tags) {
                    assert.doesNotMatch(getFilterLabel('tag', value), /^GALLERY_TAG_/);
                }
            }
        }
    }
});

test('the map respects holes and the antimeridian without selecting the far side of the globe', async () => {
    const {prepareFeature, isPointInFeature} = await import('../../src/js/components/travel-map/geometry.js');
    const box = (a, b, h) => [[a, -h], [b, -h], [b, h], [a, h], [a, -h]];
    const feature = prepareFeature({polygons: [[box(170, -170, 10), box(174, 176, 1)]]});
    assert.equal(feature.metrics.longitudeSpan, 20);
    for (const longitude of [179, -179, 173]) assert.ok(isPointInFeature(longitude, 0, feature));
    for (const longitude of [0, 20, 175]) assert.ok(!isPointInFeature(longitude, 0, feature));
    assert.ok(!isPointInFeature(179, 16, feature));
});
