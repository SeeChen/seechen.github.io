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
 * @fileoverview Parallax dust, the moving amber filament and the return from a blocked leaf.
 */

const gold = '#ffc476';
const clear = '#7be9d3';
const fault = '#ff8a79';
const cream = '#fff5db';
const tau = Math.PI * 2;

export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - t * 2);
}

function disc(ctx, x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    ctx.fillStyle = color;
    ctx.fill();
}

function glow(ctx, x, y, radius, color, strength) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(.22, color + '61');
    light.addColorStop(.55, color + '1c');
    light.addColorStop(1, color + '00');
    ctx.save();
    ctx.globalAlpha *= strength;
    disc(ctx, x, y, radius, light);
    ctx.restore();
}

function spark(ctx, x, y, radius, color) {
    glow(ctx, x, y, radius * 12, color, .49);
    glow(ctx, x, y, radius * 3, color, .86);
    disc(ctx, x, y, radius, color);
    disc(ctx, x, y, radius * .65, cream);
}

function stroke(ctx, color, thickness = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.stroke();
}

function line(ctx, x, y, u, v, color, width) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    stroke(ctx, color, width);
}

// Project a fixed cloud through the camera. Far flecks drift more slowly
// and the near plane falls out of focus before a particle wraps behind us.
const dust = Array.from({length: 430}, (_, i) => ({
    x: (i * 7.9173) % 2 - 1,
    y: Math.sin(i * 13.921) * .73 + Math.cos(i * 2.18) * .32,
    depth: (i * .4285719 + i * i * .013) % 1,
    size: .24 + i % 8 * .116,
    warm: i % 7 === 0,
}));

export function atmosphere(ctx, width, height, distance) {
    const x = .5 + Math.sin(distance * .91) * .18;
    const y = .45 + Math.cos(distance * .62) * .11;
    ctx.save();
    for (const p of dust) {
        const z = (p.depth + distance * .076) % 1;
        const magnification = .48 / (1.22 - z);
        const u = width * (x + p.x * magnification);
        const v = height * (y + p.y * magnification);
        if (u < 0 || v < 0 || u >= width || v >= height) continue;
        ctx.globalAlpha = .62 * smooth(0, .6, z) * (1 - smooth(.81, 1, z));
        disc(ctx, u, v, p.size * magnification, p.warm ? gold : '#8ac3cb');
    }
    ctx.restore();
}

// At each boundary the old light passes through a shared point in space.
// Both halves use the same tangent there, so stage changes cannot kink it.
export function crossing(ctx, w, h, t, index, from, to) {
    const alpha = smooth(.02, .36, t) * smooth(.02, .36, 1 - t);
    if (!alpha) return;
    const near = Math.sin(t * Math.PI) ** 4;
    const turn = index % 2 ? -1 : 1;
    const bearing = index % 5 < 2 ? 1 : -1;
    const u = Math.abs(2 * t - 1);
    const end = t <= .5 ? from : to;
    const axis = (t <= .5 ? -1 : 1) * u * (1 - u) ** 2;
    const x = mix(.5 * w, end[0], smooth(0, 1, u)) + bearing * w * axis;
    const y = mix((.44 + .095 * turn) * h, end[1], smooth(0, 1, u)) + turn * h * axis * .62;
    const size = Math.min(w, h);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    const light = ctx.createLinearGradient(-w * .79, 0, w * .79, 0);
    light.addColorStop(0, '#275b8200');
    light.addColorStop(.25, '#58cec97d');
    light.addColorStop(.47, '#ffe4ac');
    light.addColorStop(.54, '#ffc476');
    light.addColorStop(.76, '#9f604971');
    light.addColorStop(1, '#783e4100');
    const wave = (t - .5) * 2;
    // A moving bundle of caustics folds through the lens and collapses
    // into the next signal. One curve is the bright central filament.
    for (let i = -24; i <= 24; i++) {
        const delta = i / 24;
        const phase = delta * 1.7 + wave * 3;
        const spread = h * near * delta;
        const a = h * (.33 * turn + wave) + spread * Math.cos(phase) * .7;
        const b = h * (.25 * turn - wave) - spread * Math.sin(phase) * .9;
        ctx.beginPath();
        ctx.moveTo(-w, h * wave - spread);
        ctx.bezierCurveTo(-w * .58, a, -w * .24, -b, 0, 0);
        ctx.bezierCurveTo(w * .24, b, w * .58, -a, w, spread - h * wave);
        ctx.globalAlpha = alpha * (i ? (.17 - .1 * Math.abs(delta)) * near : .92);
        stroke(ctx, light, i ? .95 : 1.8 + near);
    }
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, 0, size * .42, gold, .32 * near);
    ctx.save();
    ctx.scale(1, .026);
    glow(ctx, 0, 0, size * .46, gold, near * .86);
    ctx.restore();
    spark(ctx, 0, 0, Math.max(3.5, size * (.007 + near * .013)), gold);
    ctx.restore();
}

function plate(ctx, points, fill, edge, weight = 1) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    stroke(ctx, edge, weight);
}

// A split verification leaf. Both halves keep the same vein and shear apart.
function fracture(ctx, amount) {
    glow(ctx, 0, 0, 95, fault, .36);
    for (const sign of [-1, 1]) {
        ctx.save();
        ctx.scale(sign, sign);
        ctx.translate(4 + amount * 7, 0);
        ctx.rotate(amount * .26);
        const glass = ctx.createLinearGradient(2, -20, 38, 12);
        glass.addColorStop(0, '#a85349');
        glass.addColorStop(.24, '#3e373b');
        glass.addColorStop(.97, '#131c27');
        glass.addColorStop(1, fault);
        plate(ctx, [[0, -42], [35, -16], [36, 13], [0, 42], [9, 20], [-2, 11], [11, -4], [0, -15]],
            glass, fault);
        line(ctx, 0, -42, 20, -10, '#ffd3ab');
        line(ctx, 20, -10, 0, 42, '#ffaa8991');
        line(ctx, 36, 13, 20, -10, '#ffb3886b');
        for (let i = 0; i < 14; i++) {
            const d = 13 + i * 4 * amount;
            const x = Math.sin(i * 19) * d * .34;
            line(ctx, x, d, x * 1.25, d + 3, fault + 'ab');
        }
        ctx.restore();
    }
}

// Successive glass records separate as the probe reads the last entry.
function journal(ctx, scan) {
    ctx.rotate(-.24);
    for (let i = 3; i >= 0; i--) {
        ctx.save();
        const offset = (i - 1.5) * (3 + 5 * scan);
        ctx.translate(offset, -offset);
        const glass = ctx.createLinearGradient(-38, -50, 38, 50);
        glass.addColorStop(0, '#417375');
        glass.addColorStop(.57, '#0c2935');
        glass.addColorStop(1, '#0e3c43');
        plate(ctx, [[-32, -43], [31, -43], [31, 43], [-32, 43]], glass, clear + 'c5');
        line(ctx, -26, -29, 7, -29, clear, 3);
        for (let j = 0; j < 8; j++) {
            const y = -14 + j * 6;
            line(ctx, -24, y, 7 + j * 17 % 18, y, j === 5 ? gold : '#87b8be', 1.4);
        }
        if (!i) {
            const y = mix(-36, 27, scan);
            line(ctx, -42, y, 41, y, gold, 1.5);
            ctx.scale(1, .22);
            glow(ctx, 0, y / .22, 57, gold, .77);
        }
        ctx.restore();
    }
}

// A small rotating memory volume. Fibres are projected through the glass
// instead of rotating the surrounding label with the instrument.
function recall(ctx, rotation) {
    glow(ctx, 0, 0, 103, clear, .34);
    for (let i = 0; i < 23; i++) {
        const a = tau * i / 23 + rotation;
        ctx.beginPath();
        for (let j = 0; j <= 38; j++) {
            const b = tau * j / 38;
            const z = Math.cos(b) * Math.sin(a);
            const scale = 1 / (1 + z * .19);
            const x = Math.cos(a) * Math.cos(b) * 56 * scale;
            const y = Math.sin(b) * (27 + Math.sin(a * 3) * 8) * scale + 12 * Math.sin(a + b * 2);
            if (!j) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        stroke(ctx, i % 3 === 0 ? '#b2efe9a4' : '#82bdd57a', i % 3 ? .74 : 1.35);
    }
    const x = 26 * Math.cos(rotation);
    const y = 16 * Math.sin(rotation);
    line(ctx, x - 16, y + 9, x, y, gold);
    line(ctx, x + 11, y + 14, x, y, clear);
    spark(ctx, x, y, 3.2, gold);
}

// The tool aperture closes at the point of denial. Only its failure record
// returns to the parent. No green confirmation is shown on this branch.
function shutter(ctx, closed) {
    const tint = closed > .5 ? fault : clear;
    glow(ctx, 0, 0, 101, tint, .34);
    disc(ctx, 0, 0, 52, '#061219');
    ctx.rotate(closed * .55);
    for (let i = 0; i < 12; i++) {
        ctx.rotate(tau / 12);
        const metal = ctx.createLinearGradient(4, 0, 53, 9);
        metal.addColorStop(0, '#1d2c34');
        metal.addColorStop(.5, '#365366');
        metal.addColorStop(.87, '#08202d');
        metal.addColorStop(1, '#7a9ca4');
        const gap = 26 - closed * 19;
        plate(ctx, [[gap, 0], [41, -29], [50, -9], [gap * .866, gap / 2]], metal, tint + '9c', .76);
        line(ctx, 54, 0, 57, 0, tint, 1.6);
        ctx.beginPath();
        ctx.arc(0, 0, 49, .05, .39);
        stroke(ctx, tint, 1.8);
    }
    if (closed > 0) {
        ctx.save();
        ctx.globalAlpha *= closed;
        glow(ctx, 0, 0, 45, fault, .9);
        line(ctx, -19, 0, 19, 0, '#ffdcc2', 4);
        ctx.restore();
    }
}

function curve(a, b, bow, t) {
    const s = smooth(0, 1, t);
    return [mix(a[0], b[0], s) + bow[0] * 4 * t * (1 - t),
        mix(a[1], b[1], t) + bow[1] * 4 * t * (1 - t)];
}

function path(ctx, from, to, bow, progress, failed) {
    for (let i = -9; i <= 9; i++) {
        const bend = [bow[0] + i * Math.sin(i * 2), bow[1] + i * 1.8];
        ctx.beginPath();
        ctx.moveTo(...from);
        for (let j = 1; j <= 30; j++) ctx.lineTo(...curve(from, to, bend, j / 30));
        stroke(ctx, i ? '#78cbcc38' : '#95cccf83', i ? .65 : 1.1);
    }
    if (!progress) return;
    ctx.beginPath();
    ctx.moveTo(...from);
    for (let j = 1; j <= 40; j++) ctx.lineTo(...curve(from, to, bow, progress * j / 40));
    stroke(ctx, failed ? '#ff8a7929' : '#ffd78429', 6);
    stroke(ctx, failed ? fault : gold, 1.4);
    for (let i = 1; i < 7; i++) {
        const [x, y] = curve(from, to, bow, progress * i / 7);
        disc(ctx, x, y, 1.3, cream);
    }
}

export function drawTrouble(ctx, {
    position: p, labels, demo, tree, viewWidth, viewHeight, fontSize, reduced, labelOpacity = 1,
}) {
    const tall = viewHeight > 570;
    const w = Math.min(895, viewWidth - 166);
    const h = Math.min(910, viewHeight - 210);
    const points = tall ? [
        [147, 200 - .5 * h], [442, 200 - .37 * h], [315, 200 - .05 * h],
        [486, 200 + .33 * h], [154, 200 + .36 * h],
    ] : [
        [320 - .5 * w, 189], [320 - .175 * w, 124], [320 + .16 * w, 191],
        [320 + .5 * w, 121], [320 - .23 * w, 302],
    ];
    const bows = tall ? [[0, -64], [-90, 0], [40, -14], [0, 96]] :
        [[-18, -37], [0, 41], [28, -16], [53, 101]];
    const timing = [[.06, .21], [.26, .46], [.51, .69], [.77, .96]];
    const portions = timing.map(([start, end]) => smooth(start, end, p));
    const segment = Math.min(3, portions.filter(t => t === 1).length);
    const cursor = curve(points[segment], points[segment + 1], bows[segment], portions[segment]);
    const close = smooth(.61, .75, p);
    const zoom = reduced ? 1 : 1 + .54 * smooth(0, .26, p) * (1 - smooth(.68, .94, p));
    const panX = (320 - cursor[0]) * (zoom - 1) * 1.56;
    const panY = (200 - cursor[1]) * (zoom - 1) * 1.56;
    ctx.save();
    ctx.translate(panX + 320, panY + 200);
    ctx.scale(zoom, zoom);
    ctx.translate(-320, -200);
    for (const [i, amount] of portions.entries()) {
        if (i === 3 && !close) continue;
        ctx.save();
        if (i === 3) ctx.globalAlpha *= close;
        path(ctx, points[i], points[i + 1], bows[i], amount, i === 3);
        ctx.restore();
    }
    const actions = [
        () => fracture(ctx, smooth(0, .14, p)),
        () => journal(ctx, smooth(.12, .31, p)),
        () => recall(ctx, reduced ? 0 : smooth(.3, .6, p) * 2.64),
        () => shutter(ctx, close),
        () => {
            glow(ctx, 0, 0, 70, fault, .34);
            for (let i = -1; i <= 1; i++) line(ctx, -14, i * 8, 14, i * 8, i ? fault : gold, 2);
        },
    ];
    const words = [demo.failed, demo.log, demo.memory, labels[9], demo.blocked];
    const tints = [fault, clear, clear, close ? fault : clear, gold];
    for (const [i, [x, y]] of points.entries()) {
        if (i === 4 && p <= .77) continue;
        ctx.save();
        ctx.translate(x, y);
        const awake = i === 0 ? 1 : smooth(-.05, .82, portions[i - 1]);
        const offsetX = panX + (x - 320) * zoom;
        const offsetY = panY + (y - 200) * zoom;
        ctx.globalAlpha *= i === 4 ? smooth(.77, .92, p) : .35 + .65 * awake;
        ctx.globalAlpha *= smooth(-60, 56, viewHeight / 2 - Math.abs(offsetY));
        ctx.save();
        actions[i]();
        ctx.restore();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '500 ' + fontSize + 'px system-ui, sans-serif';
        ctx.globalAlpha *= labelOpacity;
        // Retire the name before its first glyph crosses the edge of the
        // aperture. The camera can continue past the instrument itself.
        function caption(text, dy, color) {
            const width = Math.min(162, ctx.measureText(text).width);
            const roomX = (viewWidth - width * zoom) / 2 - Math.abs(offsetX);
            const roomY = (viewHeight - fontSize * zoom) / 2 - Math.abs(offsetY + dy * zoom);
            ctx.save();
            ctx.globalAlpha *= smooth(0, 19, Math.min(roomX, roomY));
            ctx.fillStyle = color;
            ctx.fillText(text, 0, dy, 162);
            ctx.restore();
        }
        caption(words[i], [73, -77, tall ? -80 : -73, -81, 36][i], tints[i]);
        if (i === 3 && close > 0) {
            ctx.globalAlpha *= close;
            caption(tree.denied, 78, fault);
        }
        ctx.restore();
    }
    spark(ctx, ...cursor, 5.4, p > .68 && p < .91 ? fault : gold);
    ctx.restore();
    return cursor;
}
