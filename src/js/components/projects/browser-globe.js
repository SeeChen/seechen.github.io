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
 * @fileoverview Scrubbable Travel projection using one fixed world view and two boundary sources.
 */

import { TRAVEL_CONFIG } from '../../config/travel-config.js';
import { SEECHEN_SITE_MANIFEST } from '../../repositories/site-manifest-repository.js';
import { SeeChenTravelRepository } from '../../repositories/travel-repository.js';
import { SeeChenTravelMapRepository } from '../../repositories/travel-map-repository.js';
import {
    calculateGeometryMetrics, clamp, createGraticules, easeInOutCubic, getLongitudeDelta,
    preparePoint, toRadians,
} from '../travel-map/geometry.js';
import { logger } from '../../util/logger.js';
import { isNonEmptyString } from '../../util/type.js';

const map = TRAVEL_CONFIG.MAP;
const reveal = map.DETAIL_LAYER_REVEAL_DURATION_MS;
const unfold = reveal + map.BASE_LAYER_FADE_DURATION_MS;
const duration = unfold + map.PROJECTION_MORPH_DURATION_MS;
const requiredLabels = ['place', 'alt', 'reveal', 'fade', 'morph', 'end', 'seek', 'loading', 'error', 'retry'];

export function render({element, section, title}) {
    const {area, feature, center, labels} = section || {};
    if (!isNonEmptyString(area) || !isNonEmptyString(feature) || !Array.isArray(center) || center.length !== 2 ||
        !center.every(Number.isFinite) || !requiredLabels.every(key => isNonEmptyString(labels?.[key]))) return null;
    const el = (tag, name, children, props) => element(tag, 'amber-globe__' + name, children, props);
    const projection = element('div', 'amber-globe', [
        el('div', 'readout', [
            el('span', 'phase', [labels.reveal]),
            el('span', 'time', [], {'aria-hidden': 'true'}),
        ]),
        el('div', 'stage', [
            el('canvas', 'map', [], {role: 'img', 'aria-label': labels.alt}),
            el('span', 'pin', [labels.place], {hidden: true, 'aria-hidden': 'true'}),
            el('div', 'notice', [
                el('span', 'status', [labels.loading], {role: 'status'}),
                el('button', 'retry', [labels.retry], {type: 'button', hidden: true}),
            ]),
        ]),
        el('div', 'controls', [
            el('input', 'seek', [], {
                type: 'range', min: 0, max: duration, value: 0, step: 1,
                disabled: true, 'aria-label': labels.seek,
            }),
        ]),
    ], {'data-globe': JSON.stringify({area, feature, center, labels})});
    if (!title) return projection;
    return element('figure', 'amber-globe-figure', [
        element('div', 'amber-globe-scroll', [projection]),
        element('figcaption', 'amber-globe-caption', [
            title, element('span', 'amber-globe-description', [section.body]),
        ]),
    ]);
}

async function boundaries({area, feature}, signal) {
    const {DATA} = await SEECHEN_SITE_MANIFEST.get();
    signal.throwIfAborted();
    const geography = await new SeeChenTravelRepository(DATA.TRAVEL.GEOGRAPHY).load({signal});
    const maps = new SeeChenTravelMapRepository();
    const [world, country] = await Promise.all([
        maps.load(geography.worldBoundary, {signal}),
        maps.load(geography.areasById.get(area)?.BOUNDARY, {signal}),
    ]);
    const vertex = country.featuresById.get(feature)?.polygons[0][0][0];
    if (!vertex) throw new Error('Missing subdivision boundary: ' + feature);
    return {world, country, vertex};
}

/** Same orthographic basis as Travel, evaluated once for this fixed camera. */
function camera([lon, lat]) {
    const sin = Math.sin(toRadians(lat));
    const cos = Math.cos(toRadians(lat));
    const east = Math.sin(toRadians(lon));
    const meridian = Math.cos(toRadians(lon));
    return point => {
        const {cosineLongitude: c, sineLongitude: s, sineLatitude: y, cosineLatitude: r} = point;
        const depth = r * (c * meridian + s * east);
        return [r * (s * meridian - c * east), sin * depth - cos * y, sin * y + cos * depth];
    };
}

/** Build endpoint pairs once per resize. Keep asymmetric coastlines inside the demo. */
export function projectBoundary(features, center, width, height) {
    const polygons = features.flatMap(item => item.polygons);
    const {latitude, longitude} = calculateGeometryMetrics(polygons);
    const factor = Math.max(0.2, Math.cos(toRadians(latitude)));
    const project = camera(center);
    const radius = Math.min(width, height) * map.BASE_RADIUS_RATIO;
    const cx = width / 2;
    const cy = height / 2;
    let spanX = 0;
    let spanY = 0;
    const vertices = polygons.flat(2);
    for (const [lon, lat] of vertices) {
        spanX = Math.max(spanX, Math.abs(getLongitudeDelta(longitude, lon) * factor));
        spanY = Math.max(spanY, Math.abs(latitude - lat));
    }
    const scale = Math.min(cx * map.PLANAR_FIT_WIDTH_RATIO / spanX,
        cy * map.PLANAR_FIT_HEIGHT_RATIO / spanY, map.MAX_AREA_SCALE);
    function endpoints(vertex) {
        const [x, y, z] = project(preparePoint(vertex));
        const r = z < 0 ? radius / Math.max(1e-6, Math.hypot(x, y)) : radius;
        return [cx + x * r, cy + y * r,
            getLongitudeDelta(longitude, vertex[0]) * factor * scale - x * r,
            (latitude - vertex[1]) * scale - y * r];
    }
    const pairs = new Map(vertices.map(vertex => [vertex, endpoints(vertex)]));
    // Local parallels and meridians share the same transform but never affect the fit.
    const guides = [];
    for (let offset = -20; offset <= 20; offset += 5) {
        const parallel = [];
        const meridian = [];
        for (let i = -25; i <= 25; i++) {
            parallel.push(endpoints([longitude + i, latitude + offset]));
            meridian.push(endpoints([longitude + offset, latitude + i]));
        }
        guides.push(parallel, meridian);
    }
    return {pairs, project, radius, cx, cy, guides};
}

/** Cache the lit world as a single raster. Insert horizon intersections on crossing edges. */
function paintWorld(ctx, {cx, cy, project, radius: r}, {world}, area) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(r, r);
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, 2 * Math.PI);
    const ocean = ctx.createRadialGradient(-0.32, -0.38, 0, 0, 0, 1);
    ocean.addColorStop(0, '#245a51');
    ocean.addColorStop(0.88, '#0b302d');
    ocean.addColorStop(1, '#448678');
    ctx.fillStyle = ocean;
    ctx.shadowColor = '#8effd488';
    ctx.shadowBlur = r * 0.17;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.clip();
    ctx.lineWidth = 0.65 / r;
    for (const item of world.features) {
        ctx.beginPath();
        for (const polygon of item.polygons) {
            for (const ring of polygon) {
                let previous = project(preparePoint(ring.at(-1)));
                let started = false;
                const line = (x, y) => {
                    if (started) ctx.lineTo(x, y);
                    else ctx.moveTo(x, y);
                    started = true;
                };
                for (const vertex of ring) {
                    const [x, y, z] = project(preparePoint(vertex));
                    const [a, b, c] = previous;
                    if ((z >= 0) !== (c >= 0)) {
                        const t = c / (c - z);
                        line(a + t * (x - a), b + t * (y - b));
                    }
                    if (z >= 0) line(x, y);
                    previous = [x, y, z];
                }
                if (started) ctx.closePath();
            }
        }
        ctx.fillStyle = item.id === area ? '#ffbd67' : '#80c7aa';
        ctx.strokeStyle = '#214e46';
        ctx.fill('evenodd');
        ctx.stroke();
    }
    ctx.beginPath();
    for (const guide of createGraticules()) {
        let visible = false;
        for (const point of guide) {
            const [x, y, z] = project(point);
            if (z >= 0 && visible) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
            visible = z >= 0;
        }
    }
    ctx.strokeStyle = '#dfffee44';
    ctx.stroke();
    const shade = ctx.createLinearGradient(-0.65, -0.6, 0.8, 0.55);
    shade.addColorStop(0, '#e0fff21a');
    shade.addColorStop(0.55, '#051c1a22');
    shade.addColorStop(1, '#011212de');
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
}

export function frameAt(time) {
    const progress = clamp((time - unfold) / (duration - unfold), 0, 1);
    // Keep the globe behind the local grid until the coastlines have spread out.
    const fade = clamp((time - reveal) / (unfold - reveal + (duration - unfold) * .45), 0, 1);
    return {
        p: easeInOutCubic(progress),
        world: 1 - fade * fade * (3 - 2 * fade),
        detail: clamp(time / reveal, 0, 1),
        phase: time < reveal ? 'reveal' : time < unfold ? 'fade' : time < duration ? 'morph' : 'end',
    };
}

// Retarget from the last painted position, never from a queued wheel step.
export function followTime(from, target, elapsed) {
    const remaining = 1 - clamp(elapsed / 175, 0, 1);
    return Math.round(target + (from - target) * remaining * remaining);
}

function painter(canvas, pin, data, options) {
    const {width, height} = canvas.getBoundingClientRect();
    if (!width || !height) return null;
    const ratio = Math.min(window.devicePixelRatio || 1, map.MAX_DEVICE_PIXEL_RATIO);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    const globe = document.createElement('canvas');
    globe.width = canvas.width;
    globe.height = canvas.height;
    const base = globe.getContext('2d');
    base.scale(ratio, ratio);
    ctx.scale(ratio, ratio);
    const geometry = projectBoundary(data.country.features, options.center, width, height);
    paintWorld(base, geometry, data, options.area);
    const [startX, startY, dx, dy] = geometry.pairs.get(data.vertex);
    const shapes = data.country.features.map(item => ({
        selected: item.id === options.feature,
        rings: item.polygons.flat().map(ring => ring.map(vertex => geometry.pairs.get(vertex))),
    }));
    const land = ctx.createLinearGradient(width * 0.12, height, width * 0.85, 0);
    land.addColorStop(0, '#d1f8db');
    land.addColorStop(0.45, '#84d6b6');
    land.addColorStop(1, '#368975');
    return ({world, detail, p}) => {
        ctx.clearRect(0, 0, width, height);
        if (world) {
            ctx.globalAlpha = world;
            ctx.drawImage(globe, 0, 0, width, height);
        }
        ctx.globalAlpha = (1 - world) * (1 - 0.72 * p);
        ctx.strokeStyle = '#8fe8c550';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        for (const line of geometry.guides) {
            for (let i = 0; i < line.length; i++) {
                const [a, b, u, v] = line[i];
                if (i) ctx.lineTo(a + u * p, b + v * p);
                else ctx.moveTo(a + u * p, b + v * p);
            }
        }
        ctx.stroke();
        ctx.globalAlpha = detail;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 0.85;
        for (const {selected, rings} of shapes) {
            ctx.beginPath();
            for (const ring of rings) {
                let lastX, lastY;
                for (let i = 0; i < ring.length; i++) {
                    const [a, b, u, v] = ring[i];
                    const x = a + u * p;
                    const y = b + v * p;
                    if (i && Math.abs(x - lastX) < .35 && Math.abs(y - lastY) < .35) continue;
                    if (i) ctx.lineTo(x, y);
                    else ctx.moveTo(x, y);
                    lastX = x;
                    lastY = y;
                }
                ctx.closePath();
            }
            ctx.fillStyle = selected ? '#ffaf46' : land;
            ctx.strokeStyle = '#123c32';
            ctx.fill('evenodd');
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
        const x = startX + dx * p;
        const y = startY + dy * p;
        ctx.strokeStyle = '#ffc06c';
        if (p > 0) {
            ctx.beginPath();
            ctx.arc(startX, startY, 3.5, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(x, y);
        ctx.lineTo(x + 26, y + 34);
        ctx.lineTo(x + 42, y + 34);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        for (const radius of [11, 5]) {
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, 2 * Math.PI);
            ctx.fillStyle = radius === 5 ? '#ffbd63' : '#06191699';
            ctx.fill();
            ctx.stroke();
        }
        pin.hidden = false;
        pin.dataset.position = Math.round(x) + ', ' + Math.round(y) + ' px';
        pin.style.left = x + 42 + 'px';
        pin.style.top = y + 34 + 'px';
    };
}

/** Load only on approach. No active frame loop while paused, hidden or detached. */
export function mount(root, {signal}) {
    if (signal.aborted) return;
    const options = JSON.parse(root.dataset.globe);
    const {labels} = options;
    const get = name => root.querySelector('.amber-globe__' + name);
    const seek = get('seek');
    const retry = get('retry');
    const canvas = get('map');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let data;
    let draw;
    let loading = false;
    let visible = false;
    let frame;
    const track = root.parentElement;
    let manual;
    let dragging = false;
    let follow;

    // A language change or a returning slide can reuse the previous canvas.
    get('notice').hidden = false;
    get('status').textContent = labels.loading;
    retry.hidden = get('pin').hidden = true;
    seek.disabled = true;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    display(0);

    function display(value) {
        const time = Math.round(clamp(value, 0, duration));
        const state = frameAt(time);
        seek.value = time;
        seek.setAttribute('aria-valuetext', labels[state.phase] + ' · ' + time + ' ms');
        seek.style.setProperty('--position', time / duration * 100 + '%');
        get('time').textContent = time + ' / ' + duration + ' ms';
        get('phase').textContent = labels[state.phase];
        draw?.(state);
    }

    // The extra height belongs to this figure alone. A manual seek becomes
    // a new point on the curve, so scrolling resumes without jumping.
    function progress() {
        const start = parseFloat(getComputedStyle(root).top) || 0;
        const distance = Math.max(1, track.offsetHeight - root.offsetHeight);
        // Scroll offsets and sticky bounds can round to different CSS pixels.
        const offset = start - track.getBoundingClientRect().top;
        if (offset <= 1) return 0;
        return offset >= distance - 1 ? 1 : offset / distance;
    }

    function stop() {
        cancelAnimationFrame(frame);
        frame = follow = null;
    }

    function synchronize(now) {
        frame = null;
        if (!visible || !draw || dragging || signal.aborted) return;
        const target = Math.round(projectionTime(progress(), manual, motion.matches));
        const current = Number(seek.value);
        if (motion.matches || target === current) {
            follow = null;
            if (current !== target) display(target);
            return;
        }
        // A dropped frame should neither skip the transition nor build a long backlog.
        const step = follow ? clamp(now - follow.last, 0, 48) : 16;
        if (target !== follow?.target) follow = {from: current, target, elapsed: 0};
        follow.last = now;
        follow.elapsed += step;
        const time = followTime(follow.from, target, follow.elapsed);
        if (time !== current) display(time);
        if (time !== target) schedule();
        else follow = null;
    }

    function schedule() {
        if (visible && !dragging && !frame && !signal.aborted) frame = requestAnimationFrame(synchronize);
    }

    function resize() {
        if (!data || signal.aborted) return;
        draw = painter(canvas, get('pin'), data, options);
        stop();
        display(dragging ? Number(seek.value) : projectionTime(progress(), manual, motion.matches));
    }

    async function load() {
        if (loading || data) return;
        loading = true;
        retry.hidden = true;
        get('status').textContent = labels.loading;
        try {
            data = await boundaries(options, signal);
            signal.throwIfAborted();
            resize();
            get('notice').hidden = true;
            seek.disabled = false;
        } catch (error) {
            if (signal.aborted) return;
            data = null;
            logger.warn('Amber globe unavailable.', error);
            get('status').textContent = labels.error;
            retry.hidden = false;
        } finally {
            loading = false;
        }
    }

    retry.addEventListener('click', load, {signal});
    seek.addEventListener('pointerdown', event => {
        stop();
        dragging = true;
        seek.setPointerCapture(event.pointerId);
    }, {signal});
    function release() {
        if (!dragging) return;
        dragging = false;
        manual = {p: progress(), time: Number(seek.value)};
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        seek.addEventListener(type, release, {signal});
    }
    seek.addEventListener('input', () => {
        stop();
        manual = {p: progress(), time: Number(seek.value)};
        display(manual.time);
    }, {signal});
    motion.addEventListener('change', () => {
        manual = null;
        schedule();
    }, {signal});
    window.addEventListener('scroll', schedule, {passive: true, signal});
    const size = new ResizeObserver(resize);
    size.observe(canvas);
    const observer = new IntersectionObserver(([entry]) => {
        if (signal.aborted) return;
        visible = entry.isIntersecting;
        if (!visible) {
            stop();
            manual = null;
        } else if (!data) load();
        else if (draw && !dragging) display(projectionTime(progress(), manual, motion.matches));
    });
    observer.observe(canvas);
    signal.addEventListener('abort', () => {
        stop();
        observer.disconnect();
        size.disconnect();
        data = draw = null;
    }, {once: true});
}

export function projectionTime(p, manual, reduced) {
    if (reduced) return manual?.time ?? (p < .5 ? 0 : duration);
    if (!manual) return p * duration;
    if (p === manual.p) return manual.time;
    if (p < manual.p) return manual.time * p / manual.p;
    return manual.time + (duration - manual.time) * (p - manual.p) / (1 - manual.p);
}
