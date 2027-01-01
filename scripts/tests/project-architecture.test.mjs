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
 * @fileoverview Hermit localized chapters and theme fallback.
 */

import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createStage, entryPath, channels, exposure, lettering} from '../../src/js/components/projects/architecture-stage.js';
import assert from 'node:assert/strict';
globalThis.window = {
    addEventListener() {},
    location: new URL('https://example.test/'),
    history: {replaceState(state) { this.state = state; }},
};
const {router} = await import('../../src/js/core/route.js');
const manifest = JSON.parse(await readFile(new URL('../../public/config/site-manifest.json', import.meta.url)));
router.initialize(manifest.ROUTER);
const {render, preview, mount, sampleFilm, playbackSpeed} = await import('../../src/js/components/projects/architecture.js');

// Studio may publish a snapshot containing an entirely different set of projects.
const project = {slug: 'sample'};
const element = (tag, className, children, props) => ({tag, className, children, props});
const path = '/projects/' + project.slug;
const scenes = [
    'request', 'overview', 'entrances', 'gate', 'tree', 'leaves', 'weights', 'trouble', 'muscle',
    'trail', 'brain', 'node', 'edge', 'backup', 'dormant', 'tools', 'sleep', 'mouth', 'review',
    'records', 'queue', 'drift', 'trace', 'grave', 'reuse',
];
const labels = [
    'select', 'listen', 'mention', 'timer', 'event', 'batch', 'instant', 'authorized',
    'read', 'failed', 'log', 'memory', 'blocked',
];
const cues = ['entrances', 'tree', 'leaves', 'weights', 'trouble', 'drift', 'trace', 'grave'];
const groups = {
    tree: [
        'goal', 'locate', 'verify', 'report', 'read', 'compare', 'parent', 'root', 'recheck', 'approve',
        'old', 'sources', 'retain', 'note', 'log', 'dependency', 'range', 'score', 'keep', 'denied',
        'fresh', 'reporting', 'finished', 'server',
    ],
    brain: [
        'node', 'context', 'edge', 'confirmed', 'candidate', 'hitId', 'ruleId', 'faultId', 'paper', 'chapter', 'pointerRule', 'faultRule', 'priorCheck', 'question', 'finding', 'pendingEdge', 'confirmedEdge', 'removedEdge', 'pendingWhy', 'confirmedWhy', 'removedWhy', 'reverseNote', 'copyCheck', 'onlyPrimary', 'primary', 'backup', 'source', 'verified',
    ],
    grave: [
        'drift', 'confirm', 'route', 'claim', 'cleanup', 'archive', 'retained', 'resume', 'review',
        'proof', 'rule', 'proposal', 'log', 'state', 'weights', 'investigate', 'actions', 'humanOnly',
        'search', 'searched', 'goal', 'mismatch', 'located', 'signed', 'scored',
    ],
};

const entries = ['select', 'listen', 'timer', 'event'];
const terms = locale => (Object.fromEntries(Object.entries(groups).map(([name, keys]) =>
    [name, Object.fromEntries(keys.map(key => [key, locale + '-' + name + '-' + key]))])));
const demo = locale => Object.fromEntries([...labels, ...cues].map(key => [key, locale + '-' + key]));

function descendants(item) {
    return item.children ? [item, ...item.children.flatMap(descendants)] : [];
}

for (const locale of ['en_US', 'zh_CN']) {
    test('Hermit anchors address one continuous, freely scrolling stage in ' + locale, () => {
        const copy = {
            demo: demo(locale),
            architecture: {article: 'example-architecture', nodes: Array.from({length: 15}, (_, i) => locale + i), ...terms(locale)},
            story: scenes.map((scene, i) => ({scene, heading: locale + i, body: locale + '-' + i})),
            preview: {steps: ['a', 'b', 'c']},
        };
        const args = {project, copy, locale, element, path};
        const page = render(args);
        assert.ok(!Object.hasOwn(page.props, 'data-project-pages'));
        const nodes = descendants(page);
        const map = nodes.find(node => node.tag === 'canvas');
        const sections = nodes.filter(node => node.tag === 'section');
        const marks = nodes.filter(node => node.className.includes('hermit-mark'));
        assert.equal(marks.length, sections.length);
        assert.equal(nodes.filter(node => node.className === 'hermit-frame').length, 1);
        assert.ok(marks[2].props['data-duration'] > marks[4].props['data-duration']);
        assert.deepEqual(JSON.parse(map.props['data-demo']), copy.demo);
        assert.deepEqual(nodes.filter(node => node.tag === 'a').map(link => link.props.href),
            ['/articles/example-architecture']);
        assert.equal(nodes.find(node => node.tag === 'a').props['data-projects-route'], '');
        assert.equal(nodes.some(node => ['input', 'button', 'select', 'nav'].includes(node.tag)), false);
        assert.deepEqual(JSON.parse(map.props['data-architecture']).nodes, copy.architecture.nodes);
        for (const group of Object.keys(groups)) {
            const architecture = {...copy.architecture, [group]: {}};
            const partial = descendants(render({...args, copy: {...copy, architecture}}));
            const broken = group === 'grave' ? 'drift' : group;
            assert.match(partial.find(node => node.props?.['data-scene'] === broken).className, /hermit-fallback/);
            assert.ok(partial.find(node => node.props?.['data-scene'] === 'entrances').className.includes('hermit-step'));
        }
        assert.ok(preview(args));
        assert.equal(render(args).props.lang, locale.replace('_', '-'));
        assert.equal(sections.length, copy.story.length);
        for (const [i, section] of sections.entries()) {
            assert.match(marks[i].className, /\bprojects__chapter\b/);
            assert.equal(marks[i].props.id, 'project-sample-' + (i + 1));
            const children = descendants(section);
            assert.ok(children.some(node => node.children.includes(copy.story[i].heading)));
            assert.ok(children.some(node => node.children.includes(copy.story[i].body)));
            const key = copy.story[i].scene;
            if (cues.includes(key)) assert.ok(children.some(node => node.children.includes(copy.demo[key])));
        }
        assert.equal(render({...args, copy: {...copy, architecture: undefined}}), null);
        const shorter = render({...args, copy: {...copy, story: copy.story.slice(1)}});
        assert.equal(descendants(shorter).filter(node => node.tag === 'section').length, scenes.length - 1);
        for (const key of labels) {
            const sparse = {...copy, demo: {...copy.demo, [key]: ''}};
            assert.equal(render({...args, copy: sparse}), null);
        }
        assert.equal(preview({...args, copy: {...copy, preview: undefined}}), null);
    });
}

test('the optional player and devices preserve every existing fragment in both languages', () => {
    const names = scenes.toSpliced(scenes.indexOf('queue'), 0, 'devices');
    for (const locale of ['en_US', 'zh_CN']) {
        const copy = {
            demo: {...demo(locale), play: locale + ' play', pause: locale + ' pause', replay: locale + ' replay'},
            architecture: {nodes: Array(15).fill('node'), ...terms(locale)},
            story: names.map(scene => ({scene, heading: scene, body: scene})),
        };
        const nodes = descendants(render({project, copy, locale, element, path}));
        const buttons = nodes.filter(node => node.tag === 'button');
        assert.equal(buttons.length, 1);
        assert.equal(buttons[0].props['data-playback'], 'play');
        assert.equal(buttons[0].props['aria-label'], copy.demo.play);
        assert.equal(buttons[0].props.title, copy.demo.play);
        assert.deepEqual(nodes.filter(node => node.className?.includes('hermit-mark')).map(mark => mark.props.id),
            names.map(key => 'project-sample-' + (key === 'devices' ? key : scenes.indexOf(key) + 1)));
    }

    const speed = (position, phase) => playbackSpeed(names, {position, phase});
    for (const key of ['entrances', 'devices', 'grave']) {
        const i = names.indexOf(key);
        assert.ok(speed(i, 0) > speed(i, 1));
        assert.ok(speed(i + .5, 1) > speed(i, 0));
    }
});

test('incomplete diagrams leave the ordinary story available', () => {
    const story = scenes.map(scene => ({scene, heading: 'A', body: 'B'}));
    for (const nodes of [null, [], Array(15).fill(' ')]) {
        const copy = {story, demo: demo('en_US'), architecture: {nodes, ...terms('en_US')}};
        assert.equal(render({project, copy, locale: 'en_US', element, path}), null);
        assert.equal(copy.story.length, scenes.length);
    }
});

test('the stage selects a path, inspects a source and reverses isolation', t => {
    const original = globalThis.Path2D;
    globalThis.Path2D = class {};
    t.after(() => {
        if (original) globalThis.Path2D = original;
        else delete globalThis.Path2D;
    });
    const words = [];
    const alpha = [];
    const drawing = new Proxy({
        globalAlpha: 1,
        save() { alpha.push(this.globalAlpha); },
        restore() { this.globalAlpha = alpha.pop(); },
        measureText: () => ({width: 60}),
        createLinearGradient: () => ({addColorStop() {}}),
        createRadialGradient: () => ({addColorStop() {}}),
        fillText(value) { if (this.globalAlpha > 0) words.push(value); },
    }, {
        get: (ctx, key) => ctx[key] ?? (() => {}),
    });
    const canvas = {getContext: () => drawing};
    const strings = demo('en_US');
    const names = Array.from({length: 15}, (_, i) => 'node-' + i);
    const data = terms('en_US');
    const renderFrame = createStage(canvas, names, strings, data, scenes);
    const view = {x: 0, y: 0, w: 640, h: 400};
    function scene(name, phase = 1) {
        words.length = 0;
        renderFrame({width: 640, height: 400}, Array(scenes.length).fill(view), scenes.indexOf(name), phase);
        return words.slice();
    }

    assert.deepEqual(channels, entries);
    for (const key of entries) {
        const {gate, human} = entryPath(key, names, strings);
        const fromUser = ['select', 'listen'].includes(key);
        assert.equal(human, fromUser);
        assert.equal(gate, fromUser ? names[1] : strings.authorized);
        const route = scene('entrances', .95);
        assert.ok(route.includes(strings[key]));
        assert.ok(route.includes(gate));
    }
    const listener = scene('entrances', .34);
    for (const key of ['batch', 'mention', 'instant']) assert.ok(listener.includes(strings[key]));
    const {tree, brain, grave} = data;
    assert.ok(!scene('tree').includes(tree.compare));
    assert.ok(scene('leaves').includes(tree.compare));
    const weights = scene('weights');
    for (const word of [tree.parent, tree.root, tree.recheck]) assert.ok(weights.includes(word));
    assert.ok(scene('leaves').includes(tree.log));
    assert.ok(scene('trouble').includes(tree.denied));
    assert.ok(scene('trouble').includes(strings.blocked));
    assert.ok(!scene('trouble', .25).includes(strings.blocked));
    assert.ok(!scene('brain').includes(brain.priorCheck));
    assert.ok(scene('node').includes(brain.context));
    for (const word of [brain.priorCheck, brain.question, brain.finding]) assert.ok(!scene('node').includes(word));
    assert.ok(scene('node').includes(brain.faultId));
    const edge = scene('edge');
    for (const state of ['pending', 'confirmed']) {
        const result = scene('edge', state === 'pending' ? .2 : 1);
        assert.ok(result.includes(brain[state + 'Edge']));
        assert.ok(result.includes(brain.reverseNote));
        for (const id of ['ruleId', 'hitId']) assert.ok(result.includes(brain[id]));
    }
    const fail = scene('backup');
    assert.ok(fail.includes(brain.primary) && fail.includes(brain.onlyPrimary));
    const verified = scene('backup');
    assert.ok(verified.includes(brain.backup) && verified.includes(brain.copyCheck));
    assert.deepEqual(scene('edge'), edge);
    for (const key of ['overview', 'gate', 'tools', 'muscle', 'trail', 'dormant', 'sleep', 'mouth', 'review', 'records', 'queue', 'request', 'reuse']) {
        assert.deepEqual(scene(key), []);
    }
    const drift = scene('drift');
    assert.ok(drift.includes(grave.drift) && !drift.includes(grave.archive));
    const trace = scene('trace');
    assert.ok(trace.includes(grave.confirm) && trace.includes(grave.claim) && !trace.includes(grave.archive));
    const isolated = scene('grave');
    for (const word of [grave.archive, grave.retained, grave.resume]) assert.ok(isolated.includes(word));
    assert.deepEqual(scene('trace'), trace);
    assert.deepEqual(scene('drift'), drift);
    for (const key of ['goal', 'mismatch', 'located', 'signed', 'scored']) assert.ok(drift.includes(grave[key]));
    assert.equal(alpha.length, 0);
});

test('the moving camera has continuous in-between frames and one set of readable captions', () => {
    const track = [
        {start: 0, extra: 80, duration: 450},
        {start: 1530, extra: 0, duration: 0},
        {start: 2010, extra: 0, duration: 0},
    ];
    assert.deepEqual(sampleFilm(track, 45), {position: 0, phase: 0, lift: 45});
    assert.deepEqual(sampleFilm(track, 305), {position: 0, phase: .5, lift: 80});
    assert.deepEqual(sampleFilm(track, 1030), {position: .5, phase: 1, lift: 80});
    assert.deepEqual(sampleFilm(track, 1030, true), {position: 1, phase: 0, lift: 0});
    assert.deepEqual(sampleFilm(track, 1770), {position: 1.5, phase: 1, lift: 0});
    const samples = Array.from({length: 1001}, (_, n) => sampleFilm(track, 530 + n));
    for (let n = 1000; n >= 0; n--) {
        const frame = sampleFilm(track, 530 + n);
        assert.deepEqual(frame, samples[n]);
        assert.equal(frame.position, n / 1000);
        assert.ok(exposure(frame.position) + exposure(frame.position - 1) >= .99);
        assert.equal(lettering(frame.position) * lettering(frame.position - 1), 0);
    }
});

test('reusing a previous Hermit project resets its old shot without blanking the outgoing slide', t => {
    const previous = {...globalThis};
    const originalMedia = window.matchMedia;
    const originalScroll = window.scrollBy;
    const originalY = window.scrollY;
    const originalListen = window.addEventListener;
    const events = {};
    let refresh;
    const callbacks = new Map();
    let ticket = 0;
    let top = 0;
    let disconnected = 0;
    const env = {
        innerHeight: 768,
        document: {addEventListener() {}},
        getComputedStyle: () => ({top: '120px'}),
        ResizeObserver: class {
            constructor(callback) { refresh = callback; }
            observe() {}
            disconnect() { disconnected++; }
        },
        requestAnimationFrame(fn) { callbacks.set(++ticket, fn); return ticket; },
        cancelAnimationFrame(id) { callbacks.delete(id); },
    };
    Object.assign(globalThis, env);
    window.scrollBy = options => { window.scrollY = top += options.top; };
    window.addEventListener = (key, listener) => { events[key] = listener; };
    window.matchMedia = () => ({matches: false, addEventListener() {}});
    t.after(() => {
        for (const name of Object.keys(env)) {
            if (name in previous) globalThis[name] = previous[name];
            else delete globalThis[name];
        }
        window.matchMedia = originalMedia;
        window.scrollBy = originalScroll;
        window.scrollY = originalY;
        window.addEventListener = originalListen;
    });

    const steps = ['request', 'overview', 'entrances', 'gate'].map(scene => ({
        dataset: {scene}, offsetHeight: 648,
        querySelector: () => ({}),
        classList: {contains: key => key === 'hermit-shot' && scene === 'entrances'},
        style: {setProperty(key, value) { this[key] = value; }},
        toggleAttribute() {},
        addEventListener() {},
    }));
    const bounds = {top: 120, width: 1366, height: 648, bottom: 768};
    const track = {
        getBoundingClientRect: () => ({top: 120 - top}),
        children: steps.map((_, i) => ({
            dataset: {duration: '0'}, style: {setProperty() {}},
            getBoundingClientRect: () => ({top: 120 - top + i * 648}),
        })),
    };
    const canvas = {
        parentElement: {querySelectorAll: () => steps, getBoundingClientRect: () => bounds},
        getContext: () => null,
        dataset: {architecture: '{}', demo: '{}'},
    };
    let player;
    const root = {querySelector: key => ({'.hermit-stage': canvas, '.hermit-track': track, '.hermit-play': player})[key]};
    const opacities = () => steps.map(step => step.style['--hermit-opacity']);
    top = 1296;
    const first = new AbortController();
    mount(root, first);
    assert.deepEqual(opacities(), [0, 0, 1, 0]);
    // The old scroll offset lies beyond the much shorter landscape film.
    // It must be measured before the paint can be skipped as offscreen.
    bounds.height = 400;
    bounds.bottom = -30;
    let extra = 0;
    for (const step of steps) step.offsetHeight = 400;
    steps[1].offsetHeight = 620;
    track.children[1].style.setProperty = (key, value) => {
        extra = parseFloat(value);
        bounds.bottom = extra - 30;
    };
    track.children.forEach((mark, i) => {
        mark.getBoundingClientRect = () => ({top: 120 - top + i * 400 + (i > 1 ? extra : 0)});
    });
    refresh();
    const run = callbacks.get(ticket);
    callbacks.delete(ticket);
    run();
    assert.equal(extra, 220);
    assert.equal(top, 1020);
    assert.equal(steps[2].dataset.present, 'true');

    first.abort();
    assert.deepEqual(opacities(), [0, 0, 1, 0]);

    const second = new AbortController();
    window.scrollY = top = 0;
    player = {
        dataset: {playback: 'play'}, querySelector: () => ({setAttribute() {}}),
        setAttribute() {}, addEventListener(key, listener) { events[key] = listener; },
    };
    canvas.dataset.demo = JSON.stringify({play: 'Play', pause: 'Pause', replay: 'Replay'});
    mount(root, second);
    assert.deepEqual(opacities(), [1, 0, 0, 0]);
    assert.deepEqual(steps.filter(step => step.dataset.present), [steps[0]]);
    assert.deepEqual(steps.map(step => step.style['--hermit-travel']), [0, -1, -1, -1]);
    let now = performance.now();
    function step() {
        const run = callbacks.get(ticket);
        callbacks.delete(ticket);
        run(now += 110);
    }
    // Manual scrolling never starts the player. Any manual gesture takes
    // over immediately, even if the next animation frame is already queued.
    assert.equal(callbacks.size, 0);
    events.click();
    step();
    assert.equal(player.title, 'Pause');
    const paused = top;
    assert.ok(paused > 0);
    events.wheel();
    step();
    assert.equal(top, paused);
    assert.equal(player.title, 'Play');
    assert.equal(callbacks.size, 0);
    events.click();
    for (let i = 0; i < 200 && callbacks.size; i++) step();
    assert.equal(player.title, 'Replay');
    assert.equal(top, 1420);
    assert.equal(callbacks.size, 0);

    // A landscape caption still has 25px to read. After rotating back,
    // scroll rounding can place the same final frame one pixel short.
    steps.at(-1).offsetHeight = 425;
    refresh();
    step();
    assert.equal(player.title, 'Play');
    steps.at(-1).offsetHeight = 400;
    window.scrollY = top = 1419;
    refresh();
    step();
    assert.equal(player.title, 'Replay');
    events.click();
    step();
    assert.equal(player.title, 'Pause');
    assert.ok(top < 100);
    second.abort();
    assert.equal(player.title, 'Play');
    assert.equal(disconnected, 2);
    assert.equal(callbacks.size, 0);
});
