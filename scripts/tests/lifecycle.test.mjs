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
 * @fileoverview Page navigation, cancellation and cleanup tests.
 */

// Run from the repository root with Node 20+
// node --experimental-default-type=module --test scripts/tests/lifecycle.test.mjs

import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {test} from 'node:test';

globalThis.window = {
    location: new URL('https://seechen.com/'),
    scrollTo() {},
    addEventListener() {},
};

const {SEECHEN_WEBPAGE_CONFIG: config} = await import('../../src/js/config/app-config.js');
const {SEECHEN_COMPONENTS: components} = await import('../../src/js/core/component-registry.js');
const {SEECHEN_RESOURCE: resource} = await import('../../src/js/services/resource.js');
const {SEECHEN_PAGE_MANAGER: pages} = await import('../../src/js/core/page-manager.js');
const {vDom} = await import('../../src/js/core/vDom.js');
const {SEECHEN_REGION_MANAGER: regions} = await import('../../src/js/core/region-manager.js');
const {SEECHEN_WEBPAGE_CONTEXT: context} = await import('../../src/js/core/app-context.js');
const {EventAgent} = await import('../../src/js/middleware/eventAgent.js');
const {router} = await import('../../src/js/core/route.js');
const {SEECHEN_LAYOUT: layouts} = await import('../../src/js/repositories/layout-repository.js');
const {SEECHEN_I18N: i18n} = await import('../../src/js/services/i18n-service.js');

test('the response stream remains cancellable after headers', async t => {
    const server = createServer((request, response) => {
        response.write('[');
        const timer = setTimeout(() => response.end(']'), 1500);
        response.on('close', () => clearTimeout(timer));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => {
        server.close();
        server.closeAllConnections();
    });

    const path = 'http://127.0.0.1:' + server.address().port;
    const controller = new AbortController();
    const response = await resource.request(path, {signal: controller.signal});
    const bytes = response.arrayBuffer();
    controller.abort();
    await assert.rejects(bytes, {name: 'AbortError'});

    const timed = await resource.request(path, {timeoutMs: 300});
    await assert.rejects(timed.json(), {name: /^(AbortError|TimeoutError)$/});
});

test('only a committed navigation writes history, replay leaves it intact', async t => {
    const pushState = t.mock.fn();
    const replaceState = t.mock.fn();
    window.history = {pushState, replaceState};
    router.initialize({ROUTES: [
        {NAME: 'HOME', PAGE: 'HOME', PATH: '/'},
        {NAME: 'EXAMPLE', PAGE: 'EXAMPLE', PATH: '/example'},
    ]});
    router.setRouteHandler(() => 'cancelled');
    const cancelled = await router.navigate('/example');
    assert.equal(cancelled.status, 'cancelled');
    assert.equal(pushState.mock.callCount(), 0);

    router.setRouteHandler((route, commit) => {
        commit?.();
        return 'ready';
    });
    await router.navigate('/example');
    assert.equal(pushState.mock.calls[0].arguments[2], '/example');
    await router.route('/example');
    assert.equal(pushState.mock.callCount(), 1);
    assert.equal(replaceState.mock.callCount(), 1); // Initial history metadata.
});

test('returning from a detail restores the source position without losing other history state', async t => {
    const original = window.history;
    const history = {
        state: {custom: 7},
        scrollRestoration: 'auto',
        replaceState(value) { this.state = value; },
        pushState(value) { this.next = value; },
    };
    window.history = history;
    window.scrollY = 412;
    t.after(() => {
        window.history = original;
        delete window.scrollY;
    });
    router.initialize({ROUTES: [
        {NAME: 'INDEX', PAGE: 'INDEX', PATH: '/'},
        {NAME: 'ITEM', PAGE: 'INDEX', PATH: '/item/:slug'},
    ]});
    router.setRouteHandler((route, commit) => commit?.());
    await router.navigate('/item/first');
    assert.equal(history.scrollRestoration, 'manual');
    assert.equal(history.state.custom, 7);
    assert.deepEqual((await router.route('/', false)).restore, {scrollY: 412, detailPath: '/item/first'});
    assert.equal((await router.route('/item/first', false)).restore, undefined);
});

// Use any registered page with a script. The test supplies its own module and layout.
const scriptedPage = Object.keys(config.PAGES).find(key => config.PAGES[key].SCRIPT);
const route = name => ({page: scriptedPage, name});

// Use the real lifecycle and replace only the browser surface and page dependencies.
function setupPage(t, module) {
    const root = {dataset: {}, setAttribute(name, value) { this[name] = value; }};
    t.mock.method(regions, 'getRoot', () => root);
    t.mock.method(regions, 'render', () => {});
    t.mock.method(regions, 'replace', () => {});
    t.mock.method(regions, 'clear', () => {});
    t.mock.method(components, 'register', async () => {});
    t.mock.method(resource, 'loadModule', async () => module);
    t.mock.method(resource, 'loadStyle', async () => {});
    t.mock.method(i18n, 'loadNamespace', async () => {});
    t.mock.method(layouts, 'getPageLayout', async () => ({tag: 'main'}));
    t.after(() => pages.destroy());
    return root;
}

test('wait for the complete layout before replacing a readable page, even on a second click', async t => {
    let start, finish;
    const started = new Promise(resolve => { start = resolve; });
    const pending = new Promise(resolve => { finish = resolve; });
    const commits = [];
    let first;
    setupPage(t, {
        load(route) { return route.name; },
        transformLayout(layout, route, state) {
            if (state !== 'slow') return {tag: state};
            start();
            return pending;
        },
        mount(route, state, lifecycle) {
            if (state === 'list') first = lifecycle;
        },
    });
    const open = name => pages.navigate(route(name), () => commits.push(name));
    await open('list');
    const stale = open('slow');
    await started;
    assert.equal(first.isActive(), true);
    assert.equal(context.PAGE.CURRENT_ROUTE.name, 'list');
    assert.equal(regions.render.mock.callCount(), 1);
    await open('reader');
    finish({tag: 'obsolete'});
    assert.equal(await stale, false);
    assert.equal(first.signal.aborted, true);
    assert.deepEqual(commits, ['list', 'reader']);
    assert.deepEqual(regions.render.mock.calls.map(call => call.arguments[1].tag), commits);
});

test('a transition commits before its animation ends and is skipped for reduced motion', async t => {
    const root = setupPage(t, {});
    const start = t.mock.fn(swap => ({
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve().then(swap),
        finished: new Promise(() => {}),
    }));
    root.ownerDocument = {startViewTransition: start};
    let reduced = false;
    window.matchMedia = () => ({matches: reduced});
    t.after(() => { delete window.matchMedia; });
    await pages.navigate(route('first'));
    assert.equal(start.mock.callCount(), 0);
    assert.equal(await pages.navigate(route('second')), true);
    assert.equal(start.mock.callCount(), 1);
    reduced = true;
    assert.equal(await pages.navigate(route('third')), true);
    assert.equal(start.mock.callCount(), 1);
    assert.equal(context.PAGE.CURRENT_ROUTE.name, 'third');
});

test('revisiting a language cannot let an earlier response overwrite the latest one', async t => {
    const {SUPPORTED: [first, second]} = config.LANGUAGE;
    if (!second) return t.skip('Only one locale configured');
    const original = context.LANGUAGE.CURRENT;
    t.after(() => { context.LANGUAGE.CURRENT = original; });
    const pending = [];
    const rendered = [];
    setupPage(t, {
        transformLayout(layout, route, state, {signal}) {
            if (!state.mounted) return layout;
            return new Promise(resolve => pending.push({signal, resolve}));
        },
        load: () => ({mounted: false}),
        mount(route, state) { state.mounted = true; },
    });
    regions.render.mock.mockImplementation((region, node) => rendered.push(node.tag));
    // A mock loader may ignore cancellation, so verify commit order as well.
    t.mock.method(regions, 'update', (region, node) => rendered.push(node.tag));
    pages.initialize();
    await pages.navigate(route('reader'));
    const change = locale => {
        context.LANGUAGE.CURRENT = locale;
        EventAgent.emit('LANGUAGE_CHANGED', {locale});
    };
    change(first);
    change(second);
    change(first);
    pending[2].resolve({tag: 'article'});
    pending[1].resolve({tag: 'section'});
    pending[0].resolve({tag: 'aside'});
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(rendered, ['main', 'article']);
    assert.equal(pending[0].signal.aborted, true);
    assert.equal(pending[2].signal.aborted, false);
});

test('a superseded nested route cannot commit or abort the page', async t => {
    let release;
    const slow = new Promise(resolve => { release = resolve; });
    let firstSignal, lifecycle;
    const commits = [];
    const root = setupPage(t, {
        mount(route, state, context) { lifecycle = context; },
        canUpdateRoute: () => true,
        updateRoute(previous, next, state, lifecycle, signal) {
            if (next.name === 'slow') {
                firstSignal = signal;
                return slow;
            }
            return next.name;
        },
    });

    await pages.navigate(route('start'));
    const lifetime = lifecycle.signal;
    const pending = pages.navigate(route('slow'), () => commits.push('slow'));
    assert.equal(root['aria-busy'], 'true');
    await pages.navigate(route('fast'), () => commits.push('fast'));
    release('stale');
    assert.equal(await pending, false);
    assert.equal(firstSignal.aborted, true);
    assert.equal(lifetime.aborted, false);
    assert.equal(lifecycle.state, 'fast');
    assert.equal(context.PAGE.CURRENT_ROUTE.name, 'fast');
    assert.deepEqual(commits, ['fast']);
    assert.equal(root.dataset.seechenPageStatus, 'ready');
});

test('an in-place failure releases the page and can be retried', async t => {
    const unmount = t.mock.fn();
    let lifetime;
    const root = setupPage(t, {
        canUpdateRoute: () => true,
        mount(route, state, {signal}) { lifetime = signal; },
        updateRoute() { throw new Error('index unavailable'); },
        unmount,
    });
    await pages.navigate(route('start'));
    const target = route('area');
    await assert.rejects(pages.navigate(target), /index unavailable/);
    pages.renderError('BODY', {});
    assert.equal(root.dataset.seechenPageStatus, 'error');
    assert.equal(root['aria-busy'], 'false');
    assert.equal(context.PAGE.CURRENT_ROUTE, target);
    assert.equal(lifetime.aborted, true);
    assert.deepEqual(context.PAGE.I18N, []);
    assert.equal(unmount.mock.callCount(), 1);
    assert.equal(await pages.navigate(target), true);
    assert.equal(root.dataset.seechenPageStatus, 'ready');
});

test('an older asynchronous unmount cannot clear the next page', async t => {
    let start, finish;
    const started = new Promise(resolve => { start = resolve; });
    const cleanup = new Promise(resolve => { finish = resolve; });
    setupPage(t, {unmount() { start(); return cleanup; }});
    await pages.navigate(route('start'));
    const skipped = pages.navigate(route('skipped'));
    await started;
    const latest = pages.navigate(route('latest'));
    await new Promise(resolve => setImmediate(resolve));
    finish();
    assert.equal(await skipped, false);
    assert.equal(await latest, true);
    assert.equal(context.PAGE.CURRENT_ROUTE.name, 'latest');
});

test('component registration shares requests and a reset cannot restore a stale layout', async t => {
    const name = Object.keys(config.REGISTRY.COMPONENTS_LAYOUT)[0];
    const requests = [];
    t.mock.method(layouts, 'getComponentStylePath', () => '');
    t.mock.method(layouts, 'getComponentLayout', () =>
        new Promise(resolve => requests.push(resolve)),
    );
    t.after(() => components.clear());
    const stale = components.register(name);
    components.clear();
    const next = components.register(name);
    const shared = components.register(name);
    assert.equal(requests.length, 2);

    requests[0]({children: ['obsolete']});
    await stale;
    assert.equal(components.has(name), false);
    const node = {tag: 'div', component: name};
    assert.deepEqual(vDom.create(node).children, []);
    const layout = {children: ['current']};
    requests[1](layout);
    assert.equal(await next, layout);
    assert.equal(await shared, layout);
    assert.equal(components.get(name), layout);
    assert.deepEqual(vDom.create(node).children, layout.children);

    components.clear();
    assert.deepEqual(vDom.create(node).children, []);
});

test('a once listener can emit recursively and remove a sibling safely', t => {
    const event = 'REENTRANT';
    t.after(() => EventAgent.clear(event));
    const seen = [];
    const sibling = () => seen.push('removed');
    EventAgent.once(event, () => {
        seen.push('once');
        EventAgent.off(event, sibling);
        EventAgent.emit(event, 'nested');
    });
    EventAgent.on(event, sibling);
    const stop = EventAgent.on(event, value => seen.push(value));
    EventAgent.emit(event, 'outer');
    stop();
    stop();
    EventAgent.emit(event, 'later');
    assert.deepEqual(seen, ['once', 'nested', 'outer']);
});

test('unmount cancels timers and scoped subscriptions without removing app listeners', async t => {
    const event = 'TEST_SCOPE';
    t.after(() => EventAgent.clear(event));
    const seen = [];
    EventAgent.on(event, value => seen.push(value));
    setupPage(t, {
        mount(route, state, {eventScope}) {
            const scoped = {scope: eventScope};
            const record = value => seen.push('page-' + value);
            EventAgent.on(event, record, scoped);
            EventAgent.delay(event, record, 5, scoped);
            EventAgent.debounce(event, record, 5, scoped);
            EventAgent.throttle(event, record, 100, scoped);
        },
    });
    await pages.navigate(route('start'));
    EventAgent.emit(event, 1);
    EventAgent.emit(event, 2);
    await pages.destroy();
    EventAgent.emit(event, 3);
    await new Promise(resolve => setTimeout(resolve, 120));
    assert.deepEqual(seen, [1, 'page-1', 'page-1', 2, 'page-2', 3]);
    assert.equal(context.PAGE.CURRENT_ROUTE, null);
});

test('delay and debounce can be cancelled and used again', async t => {
    const event = 'TEST_TIMERS';
    t.after(() => EventAgent.clear(event));
    const delayed = [], debounced = [];
    EventAgent.delay(event, value => delayed.push(value), 1);
    EventAgent.debounce(event, value => debounced.push(value), 1);
    EventAgent.emit(event, 'cancel');
    EventAgent.cancelDelay(event);
    EventAgent.emit(event, 'first');
    EventAgent.emit(event, 'second');
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.deepEqual(delayed, ['first', 'second']);
    assert.deepEqual(debounced, ['second']);
});
