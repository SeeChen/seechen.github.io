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
 * @fileoverview Reversible camera move through Hermit's four request sources.
 */

import {mix, smooth} from './architecture-film.js';

export const channels = ['select', 'listen', 'timer', 'event'];

// A mention takes an express route out of the listener's collection window.
export function entryPath(key, labels, demo) {
    const human = key !== 'timer' && key !== 'event';
    const via = {listen: demo.batch, mention: demo.instant}[key];
    return {human, via, gate: human ? labels[1] : demo.authorized};
}

const gold = '#ffc476';
const mint = '#7be9d3';
const coral = '#ff8a79';
const tau = 2 * Math.PI;
const clamp = x => Math.min(1, Math.max(0, x));
const progress = (a, b, x) => clamp((x - a) / (b - a));

function disc(ctx, x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    ctx.fillStyle = color;
    ctx.fill();
}

function stroke(ctx, color, width) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
}

function path(ctx, points, color, width = 1, fill) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    if (fill) {
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
    }
    if (width) stroke(ctx, color, width);
}

function ring(ctx, x, y, rx, ry, color, width = 1, start = 0, end = tau) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, start, end);
    stroke(ctx, color, width);
}

function sheen(ctx, x1, y1, x2, y2, ...colors) {
    const gradient = ctx.createLinearGradient(x1, y1, x2, y2);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    return gradient;
}

// Local light fields avoid an expensive full-canvas blur on every scroll tick.
function glow(ctx, x, y, radius, color, strength = 1, ratio = 1) {
    if (strength <= 0) return;
    ctx.save();
    ctx.globalAlpha *= strength;
    ctx.translate(x, y);
    ctx.scale(1, ratio);
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    light.addColorStop(0, color);
    light.addColorStop(.34, color + '69');
    light.addColorStop(1, color + '00');
    ctx.fillStyle = light;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.restore();
}

function bead(ctx, x, y, color, radius = 4) {
    glow(ctx, x, y, radius * 6, color, .64);
    glow(ctx, x, y, radius * 13, color, .43, .085);
    disc(ctx, x, y, radius, color);
    disc(ctx, x, y, radius * .64, '#fffbe7');
}

function caption(ctx, value, x, y, size, width, color = '#edfffb', alpha = 1) {
    if (!value || alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = '500 ' + size + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#06161e85';
    ctx.lineWidth = 2;
    ctx.strokeText(value, x, y, width);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, width);
    ctx.restore();
}

function bubble(ctx, w, h, tint) {
    const x = w / 2;
    const y = h / 2;
    const r = h * .39;
    ctx.beginPath();
    ctx.moveTo(0, -y);
    ctx.arcTo(x, -y, x, y, r);
    ctx.arcTo(x, y, 0, y, r);
    ctx.lineTo(-x * .45, y);
    ctx.quadraticCurveTo(-x * .57, y * 1.5, -x * .84, y * 1.52);
    ctx.quadraticCurveTo(-x * .69, y * 1.29, -x * .71, y - .2);
    ctx.arcTo(-x, y, -x, -y, r);
    ctx.arcTo(-x, -y, 0, -y, r);
    ctx.closePath();
    ctx.fillStyle = sheen(ctx, 0, -y, 0, y, tint + '91', '#143944', '#09232f', tint + '50');
    ctx.fill();
    stroke(ctx, sheen(ctx, 0, -y, 0, y, '#f7ffef', tint + '9c', tint), Math.max(1, h * .022));
}

// The key's top and front faces share a perspective projection. A moving
// contact casts light up onto the floating sentence as the words appear.
function chat(ctx, {p, demo, labels, detail, lean, size, pull, reduced, labelOpacity}) {
    const typed = smooth(.012, .097, p);
    const sent = smooth(.126, .209, p);
    const step = typed * tau * 2;
    const hot = [-17 + 83 * Math.sin(step), 42 + 32 * Math.cos(step * .67)];
    const point = (i, j, z) => {
        const depth = 1 / (1 - j * .064);
        return [((i - 5.5) * 22 + j * (lean * 8 - 3)) * depth, (4 + j * 16 - z) * depth];
    };
    glow(ctx, 0, 76, 211, mint, .26, .35);
    const glass = sheen(ctx, -114, -7, 71, 122, '#519995', '#1c4952', '#336977', '#1a4554');
    const brass = sheen(ctx, 0, 46, 0, 86, '#ffeac6', gold, '#9b662e');
    const deck = [[-.3, -.34], [11.13, -.34], [11.13, 4.12], [-.3, 4.12]];
    path(ctx, deck.map(([a, b]) => point(a, b, -5)), '#458c87', 1, '#0c2836');
    path(ctx, deck.map(([a, b]) => point(a, b, -1)), '#9decd2', 1.1, '#071721');
    for (let row = 0; row < 4; row++) {
        for (let i = 0; i < 11; i++) {
            if (row === 3 && i >= 4 && i <= 7) continue;
            const end = (row === 3 && i === 3 ? 8 : i + 1) - .13;
            const [x, y] = point((i + end) / 2, row + .4, 0);
            const hit = 1 - smooth(0, 30, Math.hypot(x - hot[0], y - hot[1]));
            const key = i === 10 && row === 2;
            const z = 6 - (key ? Math.sin(sent * Math.PI) * 4 : hit * 5);
            const top = [[i, row], [end, row], [end, row + .85], [i, row + .85]];
            path(ctx, top.map(([a, b]) => point(a, b, 0)), '#255464', 1, '#112934');
            const face = top.map(([a, b]) => point(a, b, z));
            path(ctx, face, key ? '#fff6c1' : '#84decd96', .8, key ? brass : glass);
            if (detail) {
                path(ctx, [face[2], face[3]], '#acffffa1', .9);
                if (key) {
                    path(ctx, [[x + 5, y - z - 5], [x + 5, y - z], [x - 5, y - z], [x - 2, y - z - 3]],
                        '#71472a', 1.5);
                } else {
                    path(ctx, [[x - 2, y - z], [x + 2, y - z]], '#b2efdfc0', 1.5);
                }
            }
        }
    }
    glow(ctx, hot[0], hot[1], 48, gold, .62 * (1 - pull), .54);
    const light = sheen(ctx, 0, -17, 0, hot[1], '#c2ffe500', '#b5ffd733');
    path(ctx, [[-112, -37], [112, -37], [hot[0] + 19, hot[1]], [hot[0] - 19, hot[1]]], null, 0, light);
    ctx.save();
    ctx.translate(8 + lean * 18, -62 - 12 * typed);
    ctx.rotate(-.043 + lean * .1);
    const width = 252;
    glow(ctx, 0, 0, 169, mint, .19, .62);
    bubble(ctx, width, 65, mint);
    const content = demo.ask || labels[0];
    const textSize = Math.max(24, size);
    ctx.font = '500 ' + textSize + 'px system-ui, sans-serif';
    const span = Math.min(219, ctx.measureText(content).width);
    const caret = (typed - .5) * span;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-113, -25, 113 + caret, 52);
    ctx.clip();
    if (typed > 0) {
        const readable = 1 - smooth(.165, .2, p);
        caption(ctx, content, 0, -1, textSize, 219, '#edfffb', labelOpacity * readable);
        ctx.globalAlpha *= 1 - readable;
        for (let i = -1; i <= 1; i++) disc(ctx, i * 29, 0, 6, '#c0ffeb');
    }
    ctx.restore();
    if (typed < 1) path(ctx, [[caret + 3, -15], [caret + 3, 14]], gold, 2);
    ctx.restore();
    const x = mix(hot[0], 210, sent);
    const y = mix(hot[1], -96, sent) - 6 * Math.sin(sent * Math.PI);
    if (sent > 0 && sent < 1 && !reduced) {
        ctx.save();
        ctx.globalAlpha *= Math.sin(sent * Math.PI);
        ctx.translate(x, y);
        ctx.rotate(-.61);
        path(ctx, [[7, 0], [-38, 18], [-33, 0]], '#ffecce', 1, gold);
        path(ctx, [[7, 0], [-51, -9], [-33, 0]], '#ffecce', 1, '#ffeac0');
        ctx.restore();
    }
    return [x, y];
}

// A channel's window has a movable stop on its upper rim. Ordinary messages
// settle inside the drum. The @ leaves along its own arc while it is still open.
function listener(ctx, {p, demo, lean, size, detail, words, pull, labelOpacity}) {
    const elapsed = progress(.215, .401, p);
    const rim = tau * (.5 + .38 * smooth(.21, .287, p));
    const angle = -Math.PI / 2 + elapsed * rim;
    const stop = -Math.PI / 2 + rim;
    const x = -17 + lean * 8;
    const arc = (a, y) => [x + 95 * Math.cos(a), y + 23 * Math.sin(a)];
    const close = smooth(.366, .397, p) * (1 - pull);
    const leave = smooth(.397, .439, p);
    const escape = smooth(.293, .347, p);
    glow(ctx, x, 9, 163, mint, .23);
    const glass = sheen(ctx, x - 92, 0, x + 92, 0, '#85efdb66', '#115c6b15', '#00344418', '#1ba6ac44', '#affff459');
    ctx.beginPath();
    ctx.ellipse(x, -57, 92, 22, 0, Math.PI, tau);
    ctx.ellipse(x, 63, 92, 22, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fillStyle = glass;
    ctx.fill();
    stroke(ctx, mint + '7d', 1);
    ring(ctx, x, 63, 92, 22, mint + '63');
    ring(ctx, x, -57, 95, 23, '#81b2b9', 1.6);
    ring(ctx, x, -57, 95, 23, gold, 4, -Math.PI / 2, angle);
    bead(ctx, ...arc(stop, -57), mint, 3.5);
    if (detail) {
        for (let i = 0; i < 60; i++) {
            const a = i * tau / 60 - Math.PI / 2;
            path(ctx, [arc(a, -57), arc(a, -57 - (i % 5 ? 4 : 8))], a <= stop ? '#daffef' : '#4c7b7e');
        }
        const beam = sheen(ctx, 0, -36, 0, 49, mint + '00', mint + '39', mint + '00');
        for (let i = 0; i < 28; i++) {
            const a = angle + Math.PI * i / 14;
            const [u, v] = arc(a, -57);
            const fade = .5 + Math.sin(a) * .5;
            path(ctx, [[u, v], [u, v + 118]], beam, .4 + fade * 1.5);
        }
    }
    const batch = [x + 198 * leave * (1 - pull), 10 + 39 * Math.sin(leave * Math.PI * .7)];
    for (let i = 0; i < 3; i++) {
        const t = smooth(.207 + i * .042, .291 + i * .04, p);
        const start = 42 - 30 * i;
        const end = [batch[0] + (i - 1) * 8, batch[1] + (1 - i) * 4];
        const a = mix(x - 230 + i * 15, mix(x + (i === 1 ? 13 : -11), end[0], close), t);
        const b = mix(start - 20, mix(start, end[1], close), t) + (i - 1) * 36 * Math.sin(t * Math.PI);
        ctx.save();
        ctx.globalAlpha *= .28 + .72 * t;
        ctx.translate(a, b);
        ctx.scale(1 - close * .29, 1 - close * .29);
        bubble(ctx, 68, 23, mint);
        for (let k = -1; k <= 1; k++) disc(ctx, k * 10, 0, 2.6, '#edffec');
        ctx.restore();
    }
    ring(ctx, x, 63, 92, 22, mint, 2, 0, Math.PI);
    ring(ctx, x, 69, 92, 22, mint + '86', 1, 0, Math.PI);
    glow(ctx, x, 75, 124, mint, .29, .24);
    const entering = smooth(.248, .292, p);
    const origin = x - 212 * (1 - entering);
    const tip = [origin + 202 * escape, -30 - escape * 9 - 77 * Math.sin(escape * Math.PI)];
    const named = smooth(.244, .267, p) * (1 - smooth(.375, .402, p));
    ctx.save();
    ctx.globalAlpha *= named;
    ctx.beginPath();
    ctx.moveTo(x, -31);
    ctx.bezierCurveTo(x + 66, -142, x + 136, -133, x + 202, -39);
    stroke(ctx, coral + '9a', 1.4);
    glow(ctx, ...tip, 53, coral, .6);
    disc(ctx, ...tip, 18, '#612b30');
    ring(ctx, ...tip, 18, 18, coral, 2);
    caption(ctx, '@', tip[0], tip[1] - 2, 23, 31, '#fff6e5', labelOpacity);
    ctx.restore();
    const split = smooth(.269, .29, p) * (1 - smooth(.366, .389, p));
    caption(ctx, demo.window, x - 67, -119, size, 230, '#c0ffed', words);
    caption(ctx, demo.batch, x, 117, size, 214, mint, words * smooth(.236, .287, p));
    caption(ctx, demo.mention, x + 199, 4, size, 151, '#ffbdaf', words * split);
    caption(ctx, demo.instant, x + 199, 8 + size * 1.19, size, 151, coral, words * split * smooth(.298, .327, p));
    const [u, v] = arc(angle, -57);
    return [mix(u, batch[0], close), mix(v, batch[1] - 24, close)];
}

function cog(ctx, x, y, r, teeth, spin, metal) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin);
    ring(ctx, 0, 0, r - 4, r - 4, metal, 4);
    ring(ctx, 0, 0, 4, 4, metal, 3);
    for (let i = 0; i < teeth; i++) {
        path(ctx, [[0, -r + 3], [0, -r]], metal, 3);
        if (i % 4 === 0) path(ctx, [[0, -4], [0, -r + 5]], metal, 2);
        ctx.rotate(tau / teeth);
    }
    ctx.restore();
}

// One sweep releases one ripple. Both come from the same absolute phase
// so dragging the hand backwards takes back only the corresponding release.
function clock(ctx, {p, demo, lean, size, detail, words}) {
    const phase = progress(.439, .657, p) * 2.64 + .57;
    const angle = tau * phase;
    const cycle = phase % 1;
    const squish = .91 - .17 * Math.abs(lean);
    const metal = sheen(ctx, -83, -102, 87, 89, '#ffedc2', '#a3682d', '#ffe4ab', '#785238', '#f4bc66');
    const axis = -11;
    glow(ctx, 0, axis, 183, gold, .18);
    ctx.save();
    ctx.translate(0, axis);
    ctx.scale(squish, 1);
    const age = smooth(0, .92, cycle);
    if (phase > 1) {
        ctx.save();
        ctx.globalAlpha *= Math.sin(Math.PI * age);
        ring(ctx, 0, 0, 103 + age * 96, 103 + age * 96, gold + 'bd', 2 - age, 2.24, tau + .9);
        glow(ctx, 0, -101, 118, gold, .75, .38);
        ctx.restore();
    }
    const depth = 10 + lean * 12;
    disc(ctx, depth, 4, 106, '#6d492e');
    ring(ctx, depth, 4, 105, 105, metal, 3);
    disc(ctx, 0, 0, 106, '#0c202b');
    ring(ctx, 0, 0, 103, 103, metal, 7);
    ring(ctx, 0, 0, 97, 97, '#f1c985');
    ring(ctx, 0, 0, 73, 73, '#b2c7b952');
    if (detail) {
        cog(ctx, -25, -11, 29, 24, angle / 2, '#c39155');
        cog(ctx, 22, -8, 21, 16, -angle * .75 + .2, '#7eabb1');
        cog(ctx, 8, 30, 26, 20, -.6 * angle, '#d1a468');
    }
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 95, angle - Math.PI * 1.05, angle - Math.PI / 2);
    ctx.closePath();
    ctx.fillStyle = sheen(ctx, 0, 0, 93 * Math.sin(angle), -93 * Math.cos(angle), '#ffa13a00', '#ffc65f54');
    ctx.fill();
    for (let i = 0; i < 60; i++) {
        const heavy = i % 5 === 0;
        path(ctx, [[0, -93], [0, heavy ? -78 : -88]], heavy ? '#fff1c8' : '#baa585', heavy ? 3.3 : 1.4);
        ctx.rotate(tau / 60);
    }
    ctx.rotate(angle / 12 + .52);
    path(ctx, [[-4, 11], [-3, -45], [0, -58], [3, -45], [4, 11]], '#fbe5bd', 1, metal);
    ctx.rotate(angle * 11 / 12 - .52);
    path(ctx, [[0, 18], [0, -94]], '#fcba60', 2.5);
    bead(ctx, 0, 0, gold, 6);
    ctx.restore();
    caption(ctx, demo.interval, 0, 119, size, 271, gold, words);
    return [93 * squish * Math.sin(angle), axis - 93 * Math.cos(angle)];
}

// An edit arrives at the centre of a field of code. A minus becomes a plus,
// and the change raises a travelling wave through the surrounding points.
function change(ctx, {p, demo, lean, size, detail, words, reduced}) {
    const t = progress(.626, .794, p);
    const impact = smooth(.683, .73, p);
    const shock = progress(.693, .795, p);
    const center = -31;
    const pulse = t * 432 - 192;
    const height = x => (reduced ? 20 : 56) * Math.exp(-(((x - pulse) / 26) ** 2)) * Math.cos((x - pulse) / 8);
    glow(ctx, 0, center, 172, coral, .24);
    if (detail) {
        for (let k = -8; k <= 8; k++) {
            const depth = 1 + k * .043;
            ctx.beginPath();
            for (let j = -16; j <= 16; j++) {
                const radius = Math.hypot(j * 11, k * 13);
                const ripple = Math.exp(-(((radius - shock * 235) / 22) ** 2)) * (1 - shock) * 44;
                const x = j * 11 * depth + lean * k * 3;
                const y = 52 + k * 5.5 * depth - ripple;
                const r = (.56 + ripple / 19) * depth;
                ctx.moveTo(x + r, y);
                ctx.arc(x, y, r, 0, tau);
            }
            ctx.fillStyle = k < 0 ? coral + '62' : gold + 'a6';
            ctx.fill();
        }
    }
    for (const side of [-1, 1]) {
        const arm = (z, a) => {
            const x = side * (67 + 33 * (1 - impact));
            const y = center + z * .4 + side * lean * 14;
            return [[x - side * 19 + z, y - 55 + a], [x + side * 32 + z, y], [x - side * 19 + z, y + 55 - a],
                [x - side * 34 + z, y + 37 - a], [x + side * 3 + z, y], [x - side * 34 + z, y - 37 + a]];
        };
        const chrome = sheen(ctx, 0, center - 56, 0, center + 56, '#ffdfbc', '#fd7d67', '#6c2530', '#fe9670');
        for (let z = 10; z > 0; z -= 2) path(ctx, arm(z, 0), '#ff9d7f55', 1, '#852e30');
        path(ctx, arm(0, 0), '#ffe8c9', 1.5, chrome);
        path(ctx, arm(0, 3).slice(0, 3), '#ffeda996', 1.3);
    }
    const tint = impact > .5 ? mint : coral;
    glow(ctx, 0, center, 83, tint, .72);
    path(ctx, [[-21, center], [21, center]], tint, 8);
    path(ctx, [[0, center - 21 * impact], [0, center + 21 * impact]], mint, 8);
    const signal = [];
    for (let x = -255; x <= 255; x += 3) signal.push([x, 57 - height(x)]);
    const color = sheen(ctx, -255, 57, 255, 57, '#ff8a7900', coral, '#fff0de', gold, '#ffc47600');
    path(ctx, signal, color, 2.2);
    caption(ctx, demo.changed, 0, 119, size, 244, '#ffaf96', words * impact);
    return [pulse, 57 - height(pulse)];
}

const instruments = [chat, listener, clock, change];

// Backlit fibres behind the sources. During a turn their crossing travels
// towards the incoming mechanism. It also fills the gap in an ultrawide crop.
function strands(ctx, {turn, p, tall, pull, reduced, viewWidth}) {
    const span = viewWidth * .61;
    const swing = Math.sin(Math.PI * turn) ** 4;
    const phase = reduced ? 0 : p * 4;
    const angle = phase * tau;
    const sway = 37 * Math.sin(angle * .63);
    const high = 89 * tall;
    const shade = sheen(ctx, -span, 0, span, 0, '#509cf420', '#79fce7', '#97dab955', '#fea565', '#e15a2800');
    ctx.save();
    ctx.translate(320, 165 + sway * .42);
    ctx.globalAlpha *= (1 - pull) * (.47 + .46 * swing);
    for (let i = -18; i <= 18; i++) {
        const s = i / 18;
        const offset = high * s;
        const a = angle * .43 + .75 * s;
        const u = Math.sin(a);
        const v = Math.cos(a);
        const y = (offset * u + sway) * .36;
        ctx.beginPath();
        ctx.moveTo(-span, offset - high * u);
        ctx.bezierCurveTo(-span * .58, high * v, -span * .41, offset * v - sway * 3, 0, y);
        ctx.bezierCurveTo(span * .41, 2 * y - offset * v + sway * 3, span * .6, -high * u, span, offset * v + sway);
        ctx.save();
        ctx.globalAlpha *= .22 - .17 * Math.abs(s);
        stroke(ctx, shade, 1.04);
        ctx.restore();
    }
    glow(ctx, -span * .54, sway * -.44, 220, mint, .29, .4);
    glow(ctx, span * .6, sway, 237, gold, .25, .43);
    ctx.restore();
}

function compose(i, {turn, pull, wide, tall, reduced, labelOpacity}) {
    // Project four sources arranged on one circle. The camera comes up over
    // the rim to expose both of the independent routes underneath.
    const theta = (i - turn) * Math.PI / 2;
    const z = Math.cos(theta);
    const depth = 1 / (1 + .48 * (1 - z));
    const front = smooth(.09, .81, z);
    const lean = reduced ? 0 : Math.sin(theta) * (1 - pull);
    const zoom = mix(depth * Math.min(i === 1 ? 1.12 : 1.38, tall), .39 * Math.min(tall, 1.25), pull);
    const x = 320 + Math.sin(theta) * mix(355 * depth, 286, pull) * wide;
    const y = 200 + mix(-10 - 59 * (1 - depth), z * 129 * tall, pull);
    return {
        x, y, zoom, lean, z, i,
        alpha: mix(front, 1, pull),
        words: smooth(.945, .994, z) * (1 - smooth(0, .19, pull)) * labelOpacity,
        detail: front > 0 || pull > .25,
    };
}

function route(ctx, a, b, tint, t) {
    const mid = mix(a[0], b[0], .46);
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.bezierCurveTo(mid, a[1], mid, b[1], ...b);
    stroke(ctx, tint + '36', 6);
    stroke(ctx, tint + 'b8', 1.3);
    const x = mix(a[0], mid, 1 - (1 - t) ** 3) + (b[0] - mid) * t ** 3;
    const point = [x, mix(a[1], b[1], smooth(0, 1, t))];
    if (t > 0 && t < 1) bead(ctx, ...point, tint, 3);
    return point;
}

function overview(ctx, sources, {demo, labels, p, pull, size, wide, labelOpacity}) {
    ctx.save();
    ctx.globalAlpha *= smooth(.64, 1, pull);
    const center = [320, 200];
    const arrival = smooth(.926, .988, p);
    let focus;
    for (const i of [0, 2]) {
        const {human, gate} = entryPath(channels[i], labels, demo);
        const tint = human ? mint : gold;
        const x = 320 + (human ? 1 : -1) * 105 * wide;
        const junction = [x, 200];
        for (const {x, y} of sources.slice(i, i + 2)) {
            route(ctx, [x, y], junction, tint, smooth(.832, .925, p));
        }
        const at = route(ctx, junction, center, tint, arrival);
        if (!human) focus = at;
        glow(ctx, x, 200, 51, tint, .37);
        ring(ctx, x, 200, 14, 14, tint, 1.1);
        bead(ctx, x, 200, tint);
        caption(ctx, gate, x, 163, size, 161, tint, labelOpacity);
    }
    glow(ctx, ...center, 76, gold, .15 + .64 * arrival);
    ctx.restore();
    return focus;
}

export function drawEntrances(ctx, {position, labels, demo, fontSize = 20, viewWidth = 640, viewHeight = 400,
    reduced = false, labelOpacity = 1}) {
    const p = clamp(position);
    const pull = smooth(.761, .89, p);
    const travel = smooth(.145, .252, p) + smooth(.404, .51, p) + smooth(.583, .679, p);
    const turn = travel + .5 * pull + (reduced ? 0 : .067 * Math.sin(tau * p * 4) * (1 - pull));
    const tall = Math.min(1.74, viewHeight / 400);
    const wide = Math.min(1.46, viewWidth / 640);
    const size = Math.max(18, Math.min(28, fontSize));
    const scene = {turn, pull, wide, tall, p, labels, demo, size, reduced, viewWidth, labelOpacity};
    const sources = channels.map((_, i) => compose(i, scene));
    const release = smooth(.95, 1, p);
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.globalAlpha *= 1 - release * .08;
    if (pull < 1) strands(ctx, scene);
    const destination = pull ? overview(ctx, sources, scene) : [320, 200];
    const anchors = [];
    for (const source of [...sources].sort((a, b) => a.z - b.z)) {
        const {i, x, y, zoom, alpha, z} = source;
        if (!alpha) {
            anchors[i] = [x, y];
            continue;
        }
        ctx.save();
        ctx.globalAlpha *= alpha;
        ctx.translate(x, y);
        ctx.scale(zoom, zoom);
        const [ax, ay] = instruments[i](ctx, {...scene, ...source});
        anchors[i] = [x + ax * zoom, y + ay * zoom];
        ctx.restore();
        const heading = demo[channels[i]];
        const side = z < 0 ? -1 : 1;
        const labelY = y + side * mix(158 * zoom, 68 * tall, smooth(.19, .85, pull));
        const opacity = mix(smooth(.55, .92, z), smooth(.79, .975, pull), pull);
        caption(ctx, heading, x, labelY, size * mix(1.18, 1, pull), 209, '#edfffb', opacity * labelOpacity);
    }
    const i = Math.min(2, Math.floor(travel));
    const focus = anchors[i].map((value, axis) => {
        const point = mix(value, anchors[i + 1][axis], smooth(.16, .84, travel - i));
        return mix(point, destination[axis], smooth(.799, .899, p));
    });
    if (p < .025) {
        focus[0] = mix(320, focus[0], smooth(0, .025, p));
        focus[1] = mix(200, focus[1], smooth(0, .025, p));
    }
    glow(ctx, ...focus, 160, gold, .36 * release);
    bead(ctx, ...focus, gold, 4.2);
    ctx.restore();
    return focus;
}
