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
 * @fileoverview Compatibility with Travel bookmarks and preferences from the previous site.
 */

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {SEECHEN_WEBPAGE_CONFIG as config} from '../../src/js/config/app-config.js';
import {UserLanguage} from '../../src/js/util/language.js';

globalThis.window = {
    location: new URL('https://example.test/'),
    addEventListener() {},
    history: {
        replaceState(state, title, path) {
            this.state = state;
            if (path) window.location = new URL(path, window.location);
        },
        pushState(state, title, path) { this.replaceState(state, title, path); },
    },
};
const {router} = await import('../../src/js/core/route.js');
const {SEECHEN_RESOURCE: resource} = await import('../../src/js/services/resource.js');
const {normalizeGeography, resolveTravelRoute} = await import('../../src/js/repositories/travel-repository.js');
const {loadTravelPage} = await import('../../src/js/repositories/travel-page-repository.js');
const json = async path => JSON.parse(await readFile(new URL('../..' + path, import.meta.url), 'utf8'));
const manifest = await json(config.REGISTRY.SITE_MANIFEST);
const source = await json(manifest.DATA.TRAVEL.GEOGRAPHY);
const geography = normalizeGeography(source);
router.initialize(manifest.ROUTER);

test('Amber imports the old language once and leaves the rollback cookie readable', t => {
    const language = new UserLanguage();
    const key = config.LANGUAGE.COOKIE;
    assert.notEqual(key, 'userLanguage');
    t.after(() => { delete globalThis.document; });
    for (const [old, expected, next] of [['zh', 'zh_CN', 'en_US'], ['en', 'en_US', 'zh_CN']]) {
        const jar = new Map([['otheruserLanguage', 'en'], ['userLanguage', old]]);
        globalThis.document = {
            get cookie() { return [...jar].map(pair => pair.join('=')).join('; '); },
            set cookie(value) { jar.set(...value.split(';')[0].split('=')); },
        };
        assert.equal(language.getLanguage(), expected);
        assert.equal(jar.get(key), expected);
        language.setLanguage(next);
        assert.equal(language.getLanguage(), next);
        assert.equal(jar.get('userLanguage'), old);
        jar.set(key, 'unrecognized');
        assert.equal(language.getLanguage(), expected);
    }
});

test('only the 34 former Travel bookmarks can return to a parent map when albums are empty', () => {
    // The legacy site is absent from both release archives.
    const old = {
        CN: 'BeiJing ChongQing FuJian GuangDong GuangXi GuiZhou HeBei HeNan HongKong HuNan HuBei JiangSu ' +
            'JiangXi Macau InnerMongolia NingXia ShaanXi SiChuan ShanDong ShangHai ShanXi TianJin YunNan ZheJiang',
        MY: 'Johor Pinang Selangor KL Labuan',
        SG: 'Central NorthEast NorthWest SouthEast SouthWest',
    };
    for (const [areaId, names] of Object.entries(old)) {
        for (const name of names.split(' ')) {
            const path = '/Travel/' + areaId.toLowerCase() + '/' + name.toUpperCase() + '/?from=old#map';
            const route = router.matchRoute(path);
            const location = resolveTravelRoute(geography, route.params, new Set());
            assert.equal(location.view, 'AREA', path);
            assert.equal(location.area.ID, areaId);
            assert.equal(location.subdivision, null);
            assert.equal(route.search, '?from=old');
        }
    }
    for (const path of ['CN/NoSuchPlace', 'CN/Labuan', 'MY/HeBei', 'XX/Central']) {
        const route = router.matchRoute('/travel/' + path);
        assert.equal(resolveTravelRoute(geography, route.params, new Set()).valid, false, path);
    }
});

test('existing and newly published albums take precedence over old parent fallbacks', () => {
    const copy = structuredClone(source);
    const area = copy.AREAS.find(item => item.ID === 'CN');
    area.LEGACY_SUBDIVISIONS.push('TestRegion');
    const empty = normalizeGeography(copy);
    const params = {areaId: 'CN', subdivisionId: 'TestRegion'};
    assert.equal(resolveTravelRoute(empty, params).view, 'AREA');
    assert.equal(resolveTravelRoute(empty, {...params, areaId: 'china'}).valid, false);
    assert.equal(resolveTravelRoute(empty, {...params, photoId: 'fake'}).valid, false);
    area.SUBDIVISIONS.push({ID: 'CN-TST', SLUG: 'test-region', NAME_KEY: 'TEST', ALIASES: ['testregion']});
    const updated = normalizeGeography(copy);
    for (const [path, id] of [['CN/BeiJing', 'CN-BJ'], ['MY/KL', 'MY-14'], ['CN/TestRegion', 'CN-TST']]) {
        const route = router.matchRoute('/travel/' + path);
        const live = resolveTravelRoute(updated, route.params, new Set([id]));
        assert.equal(live.subdivision.ID, id);
        assert.equal(resolveTravelRoute(updated, route.params, new Set()).view, 'AREA');
    }
    area.LEGACY_SUBDIVISIONS = ['bad/segment'];
    assert.throws(() => normalizeGeography(copy), /CN.*LEGACY_SUBDIVISIONS/);
});

test('an encoded bookmark survives navigation and loads the parent without an empty gallery', async t => {
    const area = source.AREAS.find(item => item.ID === 'MY');
    const catalog = await json(area.INDEX);
    catalog.SUBDIVISIONS.find(item => item.ID === 'MY-01').PHOTO_COUNT = 0;
    t.mock.method(resource, 'getJson', json);
    t.mock.method(resource, 'getContentJson', async path => path === area.INDEX ? catalog : json(path));
    const address = '/travel/MY/%4aohor?source=older%20site#map';
    const route = await router.navigate(address);
    assert.equal(window.location.href, 'https://example.test' + address);
    assert.equal(router.currentPath(), address.split('#')[0]);
    const options = {signal: new AbortController().signal, onArea() {}};
    const state = await loadTravelPage(route.params, options);
    assert.equal(state.location.view, 'AREA');
    assert.equal(state.boundaryPath, area.BOUNDARY);
    assert.equal(state.gallery, null);
    const photo = await loadTravelPage({...route.params, photoId: 'unknown'}, {...options, previous: state});
    assert.equal(photo.location.view, 'SUBDIVISION');
    assert.equal(photo.photoId, '');
});
