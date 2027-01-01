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
 * @fileoverview Localized Hermit chapters and reversible, document-driven playback.
 */

import {createStage, lensFor, exposure, lettering} from './architecture-stage.js';

import {renderAtlas} from './architecture-atlas.js';
import {renderPractice} from './architecture-practice.js';
import {renderTrail} from './architecture-trail.js';
import {renderAccess} from './architecture-access.js';
import {renderSources} from './architecture-sources.js';
import {renderDreaming} from './architecture-dreaming.js';
import {renderDevices} from './architecture-devices.js';
import {renderDispatch} from './architecture-dispatch.js';
import {renderTimeline} from './architecture-timeline.js';
import {renderCanopy} from './architecture-canopy.js';
import {articleHref} from '../../util/article-link.js';

const valid = text => typeof text === 'string' && text.trim();

export function preview({copy, element}) {
    const steps = copy.preview?.steps;
    if (steps?.length !== 3 || !Array.isArray(steps) || !steps.every(valid)) return null;

    const branch = (x, y, bow) => {
        const paths = [];
        for (let i = -12; i <= 12; i++) {
            paths.push('M300 244C' + (300 + bow + i * 3) + ' ' + (147 + i) +
                ' ' + (x - bow - i * 3) + ' ' + (160 - i * 3) + ' ' + x + ' ' + y);
        }
        return element('path', 'hermit-veins', [], {d: paths.join('')});
    };
    const waves = Array.from({length: 62}, (_, i) =>
        'M-60 ' + (142 + i * 4) + 'C48 ' + (154 + i) + ' 127 ' + (326 - i * 2) +
        ' 300 244S515 ' + (55 + i * 5) + ' 660 ' + (128 + i * 4));
    const points = [[93, 107], [300, 54], [507, 107]];
    const artwork = element('svg', 'hermit-sprout', [
        element('path', 'hermit-surf', [], {d: waves.join('')}),
        ...points.map(([x, y], i) => branch(x, y, (i - 1) * 81 + 57)),
        ...points.map(([cx, cy]) => element('circle', 'hermit-bud', [], {cx, cy, r: 4})),
        element('circle', 'hermit-seed', [], {cx: 300, cy: 244, r: 9}),
    ], {viewBox: '0 0 600 320', preserveAspectRatio: 'none', 'aria-hidden': 'true'});
    return element('div', 'projects__visual hermit-cover', [
        element('div', 'hermit-crown', [artwork, ...steps.map(step => element('span', 'hermit-stop', [step]))]),
    ]);
}

const modules = [
    {name: 'atlas', scenes: ['overview'], render: renderAtlas},
    {name: 'practice', scenes: ['muscle'], render: renderPractice},
    {name: 'trail', scenes: ['trail'], render: renderTrail},
    {name: 'access', scenes: ['gate', 'tools'], render: renderAccess},
    {name: 'sources', scenes: ['dormant'], render: renderSources},
    {name: 'dreaming', scenes: ['sleep'], render: renderDreaming},
    {name: 'devices', scenes: ['devices'], render: renderDevices},
    {name: 'dispatch', scenes: ['queue'], render: renderDispatch},
    {name: 'timeline', scenes: ['mouth', 'review', 'records'], render: renderTimeline},
    {name: 'canopy', scenes: ['request', 'reuse'], render: renderCanopy},
];

const vocabulary = [
    'select', 'listen', 'mention', 'timer', 'event', 'batch', 'instant', 'authorized',
    'read', 'failed', 'log', 'memory', 'blocked',
];
const groups = {
    tree: ['goal', 'locate', 'verify', 'report', 'read', 'compare', 'parent', 'root', 'recheck', 'log', 'denied'],
    brain: ['node', 'context', 'edge', 'confirmed', 'candidate', 'primary', 'backup', 'source', 'verified'],
    grave: [
        'drift', 'confirm', 'route', 'claim', 'cleanup', 'archive', 'retained', 'resume', 'review',
        'log', 'state', 'weights', 'goal', 'mismatch', 'located', 'signed', 'scored',
    ],
};

// Distances are in usable screen heights. A continuous close-up can pass
// several old article anchors. Only the longer actions have a clock of their own.
const travel = {
    request: 1.32, overview: .92, entrances: .76, gate: 1.12,
    tree: 1.05, leaves: 1.34, weights: .82, trouble: .75,
    muscle: 1.18, trail: 1.48, brain: 1.6, node: 1.25, edge: 1.45, backup: 1.24,
    dormant: 1.06, tools: .92, sleep: 1.26,
    mouth: .72, review: .84, records: 1.15, devices: 1.15, queue: 1.3,
    drift: 1.26, trace: 1.44, grave: 1.6,
};
const action = {
    request: 1.3, overview: 1.85, entrances: 4.5, trouble: 2.35, brain: 1.05, tree: .55, edge: .32,
    devices: 3.4, queue: 1.4, grave: 2.4,
};

const icons = {
    play: 'M6 3.8a1 1 0 0 1 1.5-.86l13 8.2a1 1 0 0 1 0 1.72l-13 8.2A1 1 0 0 1 6 20.2Z',
    pause: 'M5 4h5v16H5zM14 4h5v16h-5z',
    replay: 'M12 3a9 9 0 1 1-8.95 10H5.6A6.5 6.5 0 1 0 12 5.5 6.5 6.5 0 0 0 7.3 7.5L10 10H2V2l3.5 3.5A9 9 0 0 1 12 3Z',
};

function playbackButton(element, demo) {
    return element('button', 'hermit-play', [
        element('svg', 'hermit-play-icon', [
            element('path', '', [], {d: icons.play}),
        ], {'aria-hidden': 'true', viewBox: '0 0 24 24', focusable: 'false'}),
    ], {type: 'button', 'aria-label': demo.play, title: demo.play, 'data-playback': 'play'});
}

export function render({project, copy, locale, element, path}) {
    const {architecture: data, story, demo} = copy;
    if (!Array.isArray(data?.nodes) || data.nodes.length < 15 || !data.nodes.every(valid) ||
        !Array.isArray(story) || !story.length || !vocabulary.every(key => valid(demo?.[key]))) return null;

    // Devices was inserted into an already linked story. Keep the original
    // numeric fragments attached to the same subjects in both languages.
    const devices = story.findIndex(section => section.scene === 'devices');
    const id = index => 'project-' + project.slug + '-' +
        (index === devices ? 'devices' : index + 1 - Number(devices >= 0 && index > devices));
    const positions = new Map(story.map((part, i) => [part.scene, i]));
    const href = scene => positions.has(scene) ? path + '#' + id(positions.get(scene)) : null;
    const credits = [data.credit, data.license].filter(valid).join(' · ');
    const attribution = [element('span', 'hermit-author', [credits])];
    if (valid(data.article)) {
        attribution.unshift(element('a', 'hermit-source hermit-article', [demo.read], {
            href: articleHref(null, {slug: data.article}), 'data-projects-route': '',
        }));
    }
    const marks = [];
    const pages = story.map((section, index) => {
        const {heading, body, scene} = section;
        const lens = lensFor(scene);
        const props = {'data-scene': scene, 'data-lens': lens ?? ''};
        const module = modules.find(item => item.scenes.includes(scene));
        const content = module?.render({element, labels: data[module.name], href, scene, section});
        const illustrated = (lens ? groups[lens].every(key => valid(data[lens]?.[key])) :
            scene === 'entrances' || (scene === 'trouble' && valid(data.tree?.denied))) &&
            (lens === 'brain' || valid(demo[scene]));
        const length = index === story.length - 1 ? 0 : travel[scene] ?? 1;
        const duration = content || illustrated ? action[scene] ?? 0 : 0;
        // Real, focusable targets in normal flow. The artwork never scrolls
        // out of its frame, even when a link jumps across several mechanisms.
        marks.push(element('div', 'projects__chapter hermit-mark', [], {
            id: id(index), tabindex: -1, 'aria-label': heading,
            style: '--hermit-span:' + (length + duration), 'data-duration': duration,
        }));
        const credit = scene === 'reuse' ? [element('div', 'hermit-credit', attribution)] : [];
        const view = element('div', 'hermit-aperture', [], {'aria-hidden': 'true'});
        if (content) return element('section', 'hermit-step hermit-full', [view, content, ...credit], props);

        const title = element('h2', 'hermit-heading', [heading]);
        const note = element('p', 'hermit-body', [body]);
        if (illustrated) return element('section', 'hermit-step hermit-shot', [
            view, element('div', 'hermit-subtitle', [
                title, note, ...(valid(demo[scene]) ? [element('strong', 'hermit-cue', [demo[scene]])] : []),
            ]),
        ], props);
        return element('section', 'hermit-step hermit-fallback', [view, title, note, ...credit], props);
    });

    return element('div', 'projects__chapters hermit', [
        element('div', 'hermit-track', marks),
        ...(Object.keys(icons).every(key => valid(demo[key])) ? [playbackButton(element, demo)] : []),
        element('div', 'hermit-frame', [
            element('canvas', 'hermit-stage', [], {
                'aria-hidden': 'true', 'data-demo': JSON.stringify(demo),
                'data-architecture': JSON.stringify({nodes: data.nodes, tree: data.tree, brain: data.brain, grave: data.grave}),
            }),
            ...pages,
        ]),
    ], {lang: locale.replace('_', '-')});
}

const clamp = x => Math.min(1, Math.max(0, x));

/** A single sample drives layout, lettering and optics. No elapsed time,
 *  inertia or "arrival" callbacks can outlive a reversal. */
export function sampleFilm(track, offset, reduced) {
    const i = Math.max(0, track.findLastIndex(item => item.start <= offset));
    const {start, extra, duration} = track[i];
    const distance = Math.max(0, offset - start);
    const lift = Math.min(extra, distance);
    const local = distance - extra;
    const phase = duration ? clamp(local / duration) : 1;
    const next = track[i + 1];
    const t = next ? clamp((local - duration) / (next.start - start - extra - duration)) : 0;
    const position = i + (reduced ? Math.round(t) : t);
    if (reduced && position > i) return {position, phase: 0, lift: 0};
    return {position, phase, lift};
}

// Resize within the same action, camera movement or overflowing passage.
// Use the unrounded position even when the visitor prefers still frames.
function resizedOffset(previous, track, offset) {
    const {position, phase, lift} = sampleFilm(previous, offset, false);
    const i = Math.floor(position);
    const old = previous[i];
    const {start, duration, extra} = track[i];
    if (offset <= old.start + old.extra + .5) {
        return start + (old.extra ? extra * lift / old.extra : 0);
    }
    const time = start + extra + duration * phase;
    return time + (position - i) * ((track[i + 1]?.start ?? time) - time);
}

function subtitle(scene, phase, travel) {
    if (scene === 'entrances') return phase < .18 ? 'heading' : phase < .47 ? 'cue' : 'body';
    if (scene === 'trouble') return phase < .14 ? 'heading' : phase < .76 ? 'body' : 'cue';
    if (lensFor(scene) === 'brain') return 'body';
    return travel > .15 ? 'cue' : 'body';
}

// Screen heights per second at the centres of the shots. The camera slows
// down for the dense evidence and accelerates across the intervening light.
const readingSpeed = {
    entrances: .29, gate: .17, trouble: .27, muscle: .19, node: .18, edge: .18,
    dormant: .18, tools: .18, sleep: .175, mouth: .14, review: .145, records: .16,
    devices: .28, queue: .21, trace: .21, grave: .275,
};

export function playbackSpeed(shots, {position, phase}) {
    const i = Math.floor(position);
    const scene = shots[i];
    const t = position - i;
    const here = readingSpeed[scene] ?? .23;
    if (!t) {
        // The source convergence, the handoff and the sinking fragments
        // need a little longer at the ends of their internal movements.
        const linger = scene === 'entrances' || scene === 'devices' || scene === 'grave';
        return linger ? here - .075 * clamp((phase - .67) * 4) : here;
    }
    const next = shots[i + 1];
    const speed = (readingSpeed[next] ?? .23) * t + here * (1 - t);
    const close = lensFor(scene) && lensFor(scene) === lensFor(next);
    return speed + (close ? .13 : .39) * Math.sin(Math.PI * t) ** 2;
}

/** Only an explicit click starts motion. Keep the fractional camera position
 *  separate from browser scroll rounding, and cede control on any manual pan. */
function playback(button, demo, shots, signal, schedule) {
    const glyph = button.querySelector('path');
    let run;
    function label(state) {
        if (state === button.dataset.playback) return;
        button.dataset.playback = state;
        button.title = demo[state];
        button.setAttribute('aria-label', demo[state]);
        glyph.setAttribute('d', icons[state]);
    }
    function pause() {
        if (!run) return;
        run = undefined;
        label('play');
    }
    button.addEventListener('click', () => {
        if (run) return pause();
        run = {time: performance.now(), y: window.scrollY, replay: button.dataset.playback === 'replay'};
        label('pause');
        schedule();
    }, {signal});

    const capture = {capture: true, passive: true, signal};
    window.addEventListener('keydown', event => {
        if (event.target === button && event.key === ' ') return;
        if ([' ', 'Home', 'End', 'Escape', 'Tab', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(event.key)) pause();
    }, capture);
    window.addEventListener('pointerdown', event => {
        if (!button.contains(event.target)) pause();
    }, capture);
    for (const type of ['touchmove', 'wheel', 'blur', 'resize', 'pagehide']) {
        window.addEventListener(type, pause, {passive: true, signal});
    }
    document.addEventListener('visibilitychange', pause, {signal});
    signal.addEventListener('abort', pause, {once: true});

    return function advance(layout, offset, height, now) {
        const tail = layout.at(-1);
        const end = tail.start + tail.extra + tail.duration;
        // This also handles moving the native scrollbar and external anchors.
        if (run && run.y !== window.scrollY) pause();
        if (run) {
            const elapsed = Math.max(0, Math.min(.12, (now - run.time) / 1000));
            const at = run.offset ?? (run.replay ? 0 : offset);
            const speed = playbackSpeed(shots, sampleFilm(layout, at, false));
            const next = Math.min(end, at + height * elapsed * speed);
            if (Math.abs(next - offset) > .5) window.scrollBy({top: next - offset, behavior: 'instant'});
            run.y = window.scrollY;
            run.time = now;
            run.offset = offset = next;
            if (next < end) schedule();
            else run = undefined;
        }
        label(run ? 'pause' : end - offset < 2 ? 'replay' : 'play');
        return offset;
    };
}

export function mount(root, {signal}) {
    const canvas = root.querySelector('.hermit-stage');
    if (!canvas || signal.aborted) return;
    const frame = canvas.parentElement;
    const track = root.querySelector('.hermit-track');
    const steps = [...frame.querySelectorAll('.hermit-step')];
    const marks = [...track.children];
    const apertures = steps.map(step => step.querySelector('.hermit-aperture'));
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const shots = steps.map(step => step.classList.contains('hermit-fallback') ? '' : step.dataset.scene);
    const data = JSON.parse(canvas.dataset.architecture);
    const demo = JSON.parse(canvas.dataset.demo);
    const button = root.querySelector('.hermit-play');
    const advance = button && playback(button, demo, shots, signal, schedule);
    const paint = canvas.getContext('2d') && createStage(canvas, data.nodes, demo, data, shots);
    let layout;
    let size;
    let dirty = true;
    let focus;
    let top;
    let current = -1;
    let request;
    let last;
    // A project switch can reuse an outgoing visual tree. Preserve it during
    // the exit, then re-sample every layer once on the next mount.
    let first = 0;
    let final = steps.length - 1;

    function schedule() {
        if (request == null && !signal.aborted) request = requestAnimationFrame(update);
    }

    function measure({width, height}) {
        top = parseFloat(getComputedStyle(frame).top);
        const overflows = steps.map(step => Math.max(0, step.offsetHeight - height));
        focus = apertures.map(box => ({
            x: box.offsetLeft, y: box.offsetTop, w: box.offsetWidth || width, h: box.offsetHeight || height,
        }));
        marks.forEach((mark, i) => mark.style.setProperty('--hermit-extra', overflows[i] + 'px'));
        const start = track.getBoundingClientRect().top;
        layout = marks.map((mark, i) => ({
            start: mark.getBoundingClientRect().top - start,
            duration: Number(mark.dataset.duration) * height,
            extra: overflows[i],
        }));
    }

    function hide() {
        if (current >= 0) delete steps[current].dataset.present;
        current = -1;
        last = undefined;
    }

    function update(now) {
        request = null;
        let bounds = frame.getBoundingClientRect();
        if (document.hidden || !bounds.height) {
            hide();
            return;
        }
        if (dirty) {
            // Rotating a phone may temporarily put the entire film above
            // the viewport until the taller translations have been measured.
            const previous = layout;
            const end = previous?.at(-1);
            const resized = size && (size.width !== bounds.width || size.height !== bounds.height);
            measure(bounds);
            if (resized && last > 0 && last <= end.start + end.extra + 1) {
                const target = resizedOffset(previous, layout, last);
                const shift = target - (top - track.getBoundingClientRect().top);
                if (Math.abs(shift) > .5) window.scrollBy({top: shift, behavior: 'instant'});
            }
            bounds = frame.getBoundingClientRect();
            size = {width: bounds.width, height: bounds.height};
            dirty = false;
            last = undefined;
        }
        if (bounds.top >= innerHeight || bounds.bottom <= 0) {
            hide();
            return;
        }
        let offset = Math.max(0, top - track.getBoundingClientRect().top);
        if (advance) offset = advance(layout, offset, bounds.height, now);
        if (last === offset) return;
        last = offset;
        const reduced = motion.matches;
        const {position, phase, lift} = sampleFilm(layout, offset, reduced);
        const page = Math.round(position);
        if (current !== page) {
            if (current >= 0) delete steps[current].dataset.present;
            current = page;
            steps[page].dataset.present = 'true';
        }

        const from = Math.floor(position);
        const to = Math.ceil(position);
        for (let i = Math.min(first, from); i <= Math.max(final, to); i++) {
            const step = steps[i];
            const travel = Math.max(-1, Math.min(1, position - i));
            const local = i < from ? 1 : i === from ? phase : 0;
            const alpha = exposure(travel);
            step.style.setProperty('--hermit-travel', travel);
            step.style.setProperty('--hermit-in', clamp(1 + travel));
            step.style.setProperty('--hermit-out', clamp(travel));
            step.style.setProperty('--hermit-phase', local);
            step.style.setProperty('--hermit-opacity', alpha);
            step.style.setProperty('--hermit-caption', lettering(travel));
            step.toggleAttribute('data-mixing', alpha > 0 && alpha < 1);
            step.style.setProperty('--hermit-lift', (i === from ? -lift : 0) + 'px');
            if (step.classList.contains('hermit-shot')) step.dataset.line = subtitle(shots[i], local, travel);
        }
        first = from;
        final = to;
        if (paint) paint(bounds, focus, position, phase, {reduced, lift, distance: offset / bounds.height});
    }

    function refresh() {
        dirty = true;
        schedule();
    }
    steps.forEach((step, i) => {
        delete step.dataset.present;
        // The final citation stays reachable by Tab even from the opening shot.
        step.addEventListener('focusin', event => {
            if (event.target.matches(':focus-visible')) {
                const rect = event.target.getBoundingClientRect();
                if (i !== current || rect.bottom > innerHeight || rect.top < top) {
                    marks[i].scrollIntoView({block: 'start', behavior: 'instant'});
                    if (layout?.[i].extra) window.scrollBy({top: layout[i].extra, behavior: 'instant'});
                }
            }
        }, {signal});
    });

    const observer = new ResizeObserver(refresh);
    observer.observe(frame);
    for (const step of steps) observer.observe(step);
    for (const aperture of apertures) observer.observe(aperture);
    window.addEventListener('scroll', schedule, {passive: true, signal});
    window.addEventListener('resize', refresh, {signal});
    motion.addEventListener('change', refresh, {signal});
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            cancelAnimationFrame(request);
            request = null;
            hide();
        } else refresh();
    }, {signal});
    signal.addEventListener('abort', () => {
        observer.disconnect();
        hide();
        cancelAnimationFrame(request);
    }, {once: true});
    update();
}
