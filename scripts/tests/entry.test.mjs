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
 * @fileoverview SPA entry documents, route aliases and unknown route handling.
 */

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

const read = path => readFile(new URL('../../' + path, import.meta.url), 'utf8');
const manifest = JSON.parse(await read('public/config/site-manifest.json'));
const listeners = {};
globalThis.window = {
    addEventListener(name, callback) { listeners[name] = callback; },
    location: new URL('https://example.test/'),
    history: {
        replaceState(state, title, path) {
            this.state = state;
            if (path) window.location = new URL(path, window.location);
        },
        pushState(state, title, path) { this.replaceState(state, title, path); },
    },
};
const {router} = await import('../../src/js/core/route.js');
const {default: missing} = await import('../../src/js/pages/not-found.js');
const {findSeeChenLayoutSlot} = await import('../../src/js/util/layout.js');

test('Pages fallback and legacy SPA entry use the same root-relative document as home', async () => {
    const index = await read('index.html');
    for (const file of ['404.html', 'spa.html']) assert.equal(await read(file), index);
    assert.match(index, /<script src="\/src\/js\/app.js" type="module"/);
    for (const [, url] of index.matchAll(/(?:src|href)="([^"]+)"/g)) {
        assert.match(url, /^(?:\/|https:\/\/)/);
    }
});

test('legacy bookmarks reach configured views without losing the address', () => {
    router.initialize(manifest.ROUTER);
    for (const [name, paths] of Object.entries({
        HOME: ['/spa', '/SPA.htm', '/spa.html', '/home.html', '/index.htm', '/我的主页'],
        TRAVEL: ['/Lens', '/lens.html', '/我的旅游', '/Travel.htm'],
        PROJECTS: ['/Services', '/services.html', '/我的项目', '/project.htm', '/Projects'],
        ABOUT: ['/about.htm', '/关于'],
    })) {
        for (const path of paths) {
            const value = encodeURI(path);
            const result = router.matchRoute(value + '?lang=zh_CN');
            assert.equal(result.name, name);
            assert.equal(result.originalPath, value);
            assert.equal(result.search, '?lang=zh_CN');
        }
    }
});

test('directory URLs keep their address and share the same return target as SPA links', () => {
    router.initialize(manifest.ROUTER);
    for (const path of ['/articles', '/articles/one-transfer', '/projects', '/about']) {
        const directory = router.matchRoute(path + '/?collection=research');
        assert.equal(directory.originalPath, path + '/');
        assert.equal(directory.normalizedPath, router.matchRoute(path).normalizedPath);
        assert.equal(directory.search, '?collection=research');
    }
});

test('a cold deep link, back/forward and fragment-only changes retain reader state', async () => {
    const article = '/articles/one-transfer?collection=research';
    window.location = new URL(article + '#section', window.location.origin);
    window.history.state = {custom: true};
    router.initialize(manifest.ROUTER);
    assert.equal(window.location.hash, '#section');
    assert.equal(window.history.state.custom, true);
    const visits = [];
    router.setRouteHandler((route, commit) => {
        visits.push(route.name);
        commit?.();
    });
    await router.route(router.currentPath());
    const url = window.location;
    await router.navigate('/travel/MY/kuala-lumpur/photo/kuala-lumpur-nightfall');
    const next = window.location;
    window.location = url;
    listeners.popstate();
    window.location.hash = '#fn-1';
    listeners.popstate();
    window.location = next;
    listeners.popstate();
    assert.deepEqual(visits, ['ARTICLE', 'TRAVEL_PHOTO', 'ARTICLE', 'TRAVEL_PHOTO']);
    router.setRouteHandler(null);
});

test('the genuine 404 view uses the configured Home route', async () => {
    const config = structuredClone(manifest.ROUTER);
    config.ROUTES.find(r => r.NAME === 'HOME').PATH = '/start';
    router.initialize(config);
    const route = router.matchRoute('/unknown/404/?x=1');
    assert.equal(route.isFallback, true);
    assert.equal(route.page, 'NOT_FOUND');
    const layout = missing.transformLayout(JSON.parse(await read('public/layouts/pages/not-found.json')));
    assert.equal(findSeeChenLayoutSlot(layout, 'home').props.href, '/start');
});
