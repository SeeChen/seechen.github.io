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
 * @fileoverview Reversible illustrations of Hermit's task weights and human-directed recovery.
 */

const night = '#06161e';
const mint = '#7be9d3';
const amber = '#ffc476';
const coral = '#ff8a79';
const white = '#effffa';
const tau = 2 * Math.PI;
const mix = (a, b, t) => a + (b - a) * t;

function phase(position, start, end) {
    const t = Math.max(0, Math.min(1, (position - start) / (end - start)));
    return t * t * (3 - 2 * t);
}

function layer(ctx, opacity, draw) {
    if (opacity <= 0) return;
    ctx.save();
    ctx.globalAlpha *= opacity;
    draw();
    ctx.restore();
}

function makeLabel(ctx, opacity = 1) {
    return (value, x, y, width, color = white) => layer(ctx, opacity, () => {
        ctx.shadowColor = night;
        ctx.shadowBlur = 7;
        ctx.fillStyle = color;
        ctx.fillText(value, x, y, width);
    });
}

function dot(ctx, x, y, r, ink) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fillStyle = ink;
    ctx.fill();
}

function haze(ctx, x, y, r, color, opacity) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    if (!g) return;
    g.addColorStop(0, color);
    g.addColorStop(.37, color + '52');
    g.addColorStop(1, color + '00');
    layer(ctx, opacity, () => dot(ctx, x, y, r, g));
}

function stroke(ctx, ink, width) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.stroke();
}

function ray(ctx, x, y, u, v, ink, width = 1) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    stroke(ctx, ink, width);
}

function arc(ctx, x, y, r, start, end, color, width = 1) {
    ctx.beginPath();
    ctx.arc(x, y, r, start, end);
    stroke(ctx, color, width);
}

// Three focal planes. Each mote has a stable position on the return journey.
function space(ctx, {viewWidth = 640, viewHeight = 400, position, fontSize}) {
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '500 ' + Math.max(16, fontSize) + 'px system-ui, sans-serif';
    haze(ctx, 320, 210, 340, mint, .1);
    for (let i = 1; i <= 148; i++) {
        const depth = i % 3 + 1;
        const x = 320 + Math.sin(i * 47) * viewWidth * .53 - position * depth * 6;
        const y = 200 + Math.cos(i * 17) * viewHeight * .53 + position * depth * 8;
        if (i % 13 === 0) haze(ctx, x, y, depth * 4, amber, .21);
        else dot(ctx, x, y, depth * .42, i % 4 ? mint + '44' : amber + '99');
    }
}

// Receding out-of-focus strands frame the branch selected by the camera.
function canopy(ctx, width, zoom) {
    for (const side of [-1, 1]) {
        for (let i = 0; i < 17; i++) {
            const x = 320 + side * (width * .37 + 63 * Math.sin(i * 9) + 92 * zoom);
            const y = 260 + 108 * Math.cos(i * 2) + 64 * zoom;
            ctx.beginPath();
            ctx.moveTo(320 + side * (width * .25 + i * 7), 420);
            ctx.bezierCurveTo(x - side * 78, y, x, y + 31, x, y);
            stroke(ctx, mint + '19', i % 3 + .5);
            haze(ctx, x, y, 8 + i % 7, mint, .15);
        }
    }
}

// Facets face a light above the lens. The bright seam stays on the same side.
function seed(ctx, x, y, r, color, turn = 0) {
    haze(ctx, x, y, r * 3, color, .44);
    dot(ctx, x, y, r, night);
    for (let i = 0; i < 8; i++) {
        const a = i * tau / 8 + turn;
        ctx.beginPath();
        ctx.moveTo(x - .24 * r, y - .32 * r);
        ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
        ctx.lineTo(x + r * Math.cos(a + tau / 8), y + r * Math.sin(a + tau / 8));
        ctx.closePath();
        ctx.fillStyle = color + ['55', '26', '38', '98', 'ee', 'cc', '94', '65'][i];
        ctx.fill();
        stroke(ctx, color + '70', .6);
    }
    dot(ctx, x - .24 * r, y - .32 * r, r * .14, white);
}

// Project a twisting bundle along a cubic. All fibres meet at both ends.
function limb(ctx, a, b, t, ink, twist, strength = 1) {
    const [x, y] = a;
    const [u, v] = b;
    const span = (y - v) * .61;
    function point(p, strand) {
        const q = 1 - p;
        const wave = Math.sin(Math.PI * p);
        const bend = Math.sin(strand * 1.9 + twist + p * 5);
        return [
            mix(x, u, p * p * (3 - 2 * p)) + wave * (twist * 8 + bend * strand * 4),
            mix(y, v, p * p * (3 - 2 * p)) + 3 * span * p * q * (p - q) + wave * strand * 2,
        ];
    }
    for (let j = -5; j <= 5; j++) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let i = 1; i <= 28; i++) ctx.lineTo(...point(t * i / 28, j));
        stroke(ctx, j ? ink + (j % 2 ? '65' : '34') : ink, j ? .85 : 2 * strength);
        if (j % 2) dot(ctx, ...point(t * (.52 + .4 * Math.sin(j + twist)), j), 1.6, ink);
    }
    const tip = point(t, 0);
    if (t < 1) haze(ctx, ...tip, 18, amber, .9);
    return tip;
}

function balance(ctx, label, labels, x, y, progress) {
    // Illustrative relative relevance, never numerical confidence or a cutoff.
    for (const [side, key, amount, color] of [[-1, 'parent', .92, mint], [1, 'root', .22, amber]]) {
        for (let i = 0; i < 27; i++) {
            const angle = Math.PI / 2 + side * (i / 26 - .5) * 2.74 - side * Math.PI / 2;
            const r = 61 + (i % 3 ? 0 : 5);
            const lit = i / 27 < amount * progress;
            ray(ctx, x + Math.cos(angle) * 52, y + Math.sin(angle) * 52,
                x + Math.cos(angle) * r, y + Math.sin(angle) * r, lit ? color : '#35525a', 3);
        }
        label(labels[key], x + side * 119, y, 98, color);
    }
    label(labels.recheck, x, y, 91, amber);
}

export function drawTaskTree(ctx, options) {
    const label = makeLabel(ctx, options.labelOpacity);
    const {position, labels, arrival = 1} = options;
    const enter = phase(arrival + 2 * position, 0, 1);
    const goal = [320, mix(202, 327, enter)];
    const weigh = phase(position, 1, 2);
    const compare = [mix(470, 424, weigh), mix(82, 101, weigh)];
    layer(ctx, 1, () => {
        space(ctx, options);
        const zoom = phase(position, 0, 1);
        canopy(ctx, options.viewWidth ?? 640, zoom);
        const check = [320 - weigh * 53, mix(83, 231, zoom) + weigh * 16];
        const read = [mix(161, 95, weigh), 85];
        haze(ctx, ...check, 120 + zoom * 46, amber, enter * .12);
        for (const [i, key] of [[-1, 'locate'], [1, 'report'], [0, 'verify']]) {
            const end = i ? [320 + i * (211 + 21 * zoom), 149 + zoom * 69] : check;
            const growth = phase(enter, i ? .22 : .04, i ? 1 : .79);
            const color = i < 0 ? mint : i ? '#8baab8' : amber;
            layer(ctx, growth * (1 - Math.abs(i) * zoom * .3), () => {
                const tip = limb(ctx, goal, end, growth, color, i * 2 + zoom, i ? .65 : 1.45);
                seed(ctx, ...tip, i ? 14 : 23 + zoom * 5, color, zoom);
                layer(ctx, phase(growth, .8, 1), () => {
                    if (i) label(labels[key], end[0], end[1] - 37, 171);
                    else label(labels[key], end[0] + 104 * zoom,
                        end[1] - 45 + 33 * phase(zoom, .88, 1), 128);
                });
            });
        }
        for (const [key, end, direction] of [['read', read, -1], ['compare', compare, 1]]) {
            const split = phase(position, direction > 0 ? .22 : .05, direction > 0 ? 1 : .79);
            layer(ctx, split, () => {
                const color = direction > 0 ? amber : mint;
                const tip = limb(ctx, check, end, split, color, direction * 2 - weigh);
                seed(ctx, ...tip, 18 + (direction > 0 ? weigh * 22 : 0), color, weigh);
                layer(ctx, phase(split, .74, 1), () => {
                    const lift = direction > 0 ? phase(weigh, 0, .54) * 39 : 0;
                    label(labels[key], end[0], Math.max(18, end[1] - 41 - lift),
                        direction > 0 ? 242 : 182, color);
                });
            });
        }
        layer(ctx, phase(position, .78, 1) * (1 - phase(position, 1, 1.22)), () => {
            label(labels.log, 320, 86, 197, mint);
            for (let i = 0; i < 6; i++) dot(ctx, 320, 111 + 15 * i, 1 + i * .38, mint);
        });
        layer(ctx, phase(weigh, .18, .62), () => {
            dot(ctx, ...compare, 46, night);
            layer(ctx, phase(weigh, .45, .78), () => balance(ctx, label, labels, ...compare, weigh));
        });
        seed(ctx, ...goal, 36 - zoom * 17, amber, position);
        arc(ctx, ...goal, 43 - zoom * 18, position, position + tau * .87, amber + 'ad');
        label(labels.goal, 320, 377 - (1 - enter) * 109, 290, amber);
    });
    const focus = phase(position, 0, 2);
    return [mix(goal[0], compare[0], focus), mix(goal[1], compare[1], focus)];
}

// The two evidence anchors are independent. Never redraw the severed A–B edge.
function anchor(ctx, label, x, name, travel) {
    haze(ctx, x, 85, 87, mint, .55);
    for (let i = 0; i < 5; i++) {
        const a = travel + i * tau / 5;
        arc(ctx, x, 85, 36 + i, a, a + 1.1, mint + 'bf', 1.5);
        dot(ctx, x + 45 * Math.cos(a), 85 + 45 * Math.sin(a), 1.7, white);
    }
    dot(ctx, x, 85, 28, night);
    arc(ctx, x, 85, 28, 0, tau, mint, 2);
    label(name, x, 85, 39, mint);
}

function fuse(ctx, cut, fall) {
    const y = 85 + 217 * fall;
    for (const side of [-1, 1]) {
        const end = 320 + side * (178 - cut * 153);
        const tip = 320 + side * (7 + cut * 10);
        layer(ctx, 1 - cut, () => {
            ctx.setLineDash([8, 5]);
            ray(ctx, 320 + side * 178, 85, end, 85, coral + 'aa', 2);
        });
        layer(ctx, 1 - fall, () => {
            ray(ctx, end, y, tip, y, coral + '33', 11);
            ray(ctx, end, y, tip, y, coral, 3);
            ray(ctx, 310, y - side * 11, 330, y + side * 11, white, 3);
        });
        const heat = Math.sin(cut * Math.PI);
        haze(ctx, end, 85, 14 + heat * 62, amber, heat);
        for (let i = 1; heat > .001 && i <= 28; i++) {
            const x = end + side * heat * Math.cos(i * 7) * 37;
            const h = 85 + heat * (i * 1.9 - 25);
            ray(ctx, x, h, x + side * heat * 4, h + heat * 6, i % 2 ? amber : coral, 1.1);
        }
    }
    haze(ctx, 320, y, 64, coral, .6 - fall * .42);
}

// Stone vaults recede below the recall boundary. A broken connection sinks
// with its dependants, including the workspace that traced the contamination.
function vault(ctx, x, y, scale, lit) {
    const w = 27 * scale;
    const h = 49 * scale;
    ctx.beginPath();
    ctx.moveTo(x - w, y + h);
    ctx.lineTo(x - w, y);
    ctx.arc(x, y, w, Math.PI, tau);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fillStyle = '#10232c';
    ctx.fill();
    stroke(ctx, lit ? coral + 'b5' : '#43616e', scale * 1.4);
    arc(ctx, x, y, w * .8, Math.PI, tau, '#59727b', scale);
    ray(ctx, x - w * .8, y, x - w * .8, y + h, '#59727b', scale);
    ray(ctx, x - w * 1.2, y + h, x + w * 1.2, y + h, '#5b5960', 4 * scale);
    for (let i = -1; i <= 1; i++) {
        const length = (i === 1 ? .28 : .44) * w;
        ray(ctx, x - length, y + h * .58 + i * 5 * scale, x + length, y + h * .58 + i * 5 * scale,
            lit ? coral + '94' : '#35434b', scale * 2);
    }
}

function underground(ctx, width, height, depth, lock) {
    const bottom = 200 + Math.min(height / 2, 362);
    for (let i = -2; i <= 2; i++) haze(ctx, 320 + i * width / 5, 410, 225, '#000612', .97);
    haze(ctx, 320, 338, 203, coral, .12);
    ray(ctx, 320 - width / 2, 249, 320 + width / 2, 249, coral + '59');
    for (let row = 0; row < 3; row++) {
        const scale = .26 + .15 * row;
        const step = 86 * scale;
        const count = Math.ceil(width / (2 * step));
        layer(ctx, .23 + .1 * row, () => {
            for (let i = -count; i <= count; i++) {
                const x = 320 + (i + row * .28) * step * (1 + scale * depth * .25);
                const y = 263 + row * 18 + 6 * Math.sin(i * 18) + 10 * depth;
                vault(ctx, x, y, scale, false);
            }
        });
    }
    for (let i = -3; i <= 3; i++) {
        const x = 320 + i * 113;
        ray(ctx, x, 295, 320 + i * width * .18, bottom, '#75414244');
    }
    layer(ctx, lock, () => {
        for (const side of [-1, 1]) {
            const end = 320 + side * lock * width / 2;
            for (const [size, ink] of [[23, coral + '14'], [10, coral + '42'], [4, coral], [1, white]]) {
                ray(ctx, 320, 249, end, 249, ink, size);
            }
        }
        haze(ctx, 320, 249, 74, coral, .66);
        dot(ctx, 320, 249, 23, night);
        arc(ctx, 320, 249, 23, 0, tau, coral, 2);
        arc(ctx, 320, 245, 7, Math.PI, tau, amber, 3);
        ctx.beginPath();
        ctx.roundRect(309, 245, 22, 15, 3);
        ctx.fillStyle = amber;
        ctx.fill();
        dot(ctx, 320, 252, 2.6, night);
    });
}

export function drawCemetery(ctx, options) {
    const label = makeLabel(ctx, options.labelOpacity);
    const {position, labels, viewWidth = 640, viewHeight = 400, arrival = 1} = options;
    const time = position === 2 ? arrival : 0;
    const trace = phase(position, 0, 1);
    const cut = phase(position, 1.17, 1.94);
    const sink = phase(time, 0, .45);
    const lock = phase(time, .4, .56);
    const resume = phase(time, .6, .84);
    const inspect = phase(time, .82, 1);
    const legacy = !labels.decision;
    layer(ctx, 1, () => {
        space(ctx, options);
        layer(ctx, phase(position, 1.16, 1.95), () => underground(ctx, viewWidth, viewHeight, sink, lock));
        layer(ctx, 1 - phase(position, 0, .4), () => {
            label(labels.review, 97, 24, 182, mint);
            label(labels.drift, 320, 42, 241, coral);
            label(labels.goal, 120, 175, 229, mint);
            label(labels.mismatch, 516, 175, 234, coral);
            for (const [i, key] of ['state', 'log', 'weights'].entries()) {
                const x = 112 + i * 208;
                ray(ctx, x, 218, 320, 108, coral + '47');
                label(labels[key], x, 247, 189, amber);
                label(labels[['signed', 'located', 'scored'][i]], x, 286, 190);
            }
        });
        layer(ctx, trace * (labels.restored ? 1 - phase(time, .58, .67) : 1),
            () => label(labels.retained, 320, 21, 211, mint));
        if (labels.restored) layer(ctx, phase(time, .67, .76), () => label(labels.restored, 320, 21, 304, mint));
        layer(ctx, phase(position, .32, .7) * (1 - cut), () => {
            label(labels.badEdge ?? labels.drift, 320, 58, 287, coral);
            label(labels.confirm, 320, 325, 368, amber);
        });
        layer(ctx, cut * (1 - phase(time, .04, .12)), () => {
            label(labels.title ?? labels.archive, 320, 142, 310, amber);
        });
        fuse(ctx, cut, sink);
        anchor(ctx, label, 101, 'A', trace + time);
        anchor(ctx, label, 539, 'B', -trace - time);

        const records = legacy ? ['route', 'claim', 'cleanup'] : ['route', 'claim', 'decision', 'session', 'cleanup'];
        const step = 500 / (records.length - 1);
        for (const [i, key] of records.entries()) {
            const x = 70 + step * i;
            const exposed = phase(position, .25 + i * .13, .45 + i * .13);
            const fall = phase(time, i * .032, .31 + i * .032);
            const y = 180 + 17 * cut + 118 * fall;
            const width = Math.min(131, step - 5);
            layer(ctx, exposed, () => {
                layer(ctx, 1 - cut, () => {
                    const u = i ? x - step : 320;
                    const v = i ? y : 98;
                    if (key === 'cleanup') ctx.setLineDash([4, 6]);
                    ray(ctx, u, v, mix(u, x, exposed), mix(v, y, exposed), coral, 2);
                });
                layer(ctx, fall, () => vault(ctx, x, 315, 1, true));
                layer(ctx, Math.sin(fall * Math.PI), () => {
                    for (let j = -4; j <= 4; j++) {
                        ray(ctx, x + j * 3, y, x + j * 4, y - 33 - 21 * Math.cos(j), coral + '93');
                    }
                });
                layer(ctx, 1 - .8 * fall, () => seed(ctx, x, y, 18 - 6 * fall, coral, fall));
                const captions = legacy ? 1 : (1 - phase(time, .01, .13)) + phase(time, .44, .55) * (1 - inspect);
                layer(ctx, captions, () => label(labels[key], x, y + 33 + fall * 31, width, coral));
            });
        }
        layer(ctx, lock, () => {
            label(labels.title ?? labels.archive, 138, 223, 248, coral);
            if (labels.buried) label(labels.buried, 502, 223, 247, coral);
        });
        layer(ctx, lock * (1 - resume), () => {
            if (labels.excluded) label(labels.excluded, 320, 155, 486, amber);
            for (const x of [70, 195, 320, 445, 570]) {
                const y = 307 - 43 * Math.sin(phase(time, .43, .75) * Math.PI);
                ray(ctx, x, 311, x, y, coral + '7b', 2);
                haze(ctx, x, y, 18, coral, .8);
                dot(ctx, x, y, 2, white);
            }
        });
        layer(ctx, resume, () => {
            for (const x of [101, 539]) {
                const end = mix(x, 320, resume);
                const y = mix(85, 106, resume);
                ctx.beginPath();
                ctx.moveTo(x, 123);
                ctx.bezierCurveTo(x, 188, end, 45, end, y);
                stroke(ctx, mint, 2);
                haze(ctx, end, y, 28, mint, .8);
            }
            seed(ctx, 320, 106, 24, mint);
            label(labels.resume, 320, 155, 286, mint);
            if (labels.recheck) label(labels.recheck, 320, 192, 340, amber);
        });
        if (labels.autopsy) layer(ctx, inspect, () => {
            const x = mix(95, 320, inspect);
            haze(ctx, x, 315, 93, amber, .45);
            arc(ctx, x, 315, 33, 0, tau, amber, 3);
            ray(ctx, x + 24, 339, x + 43, 358, amber, 5);
            label(labels.autopsy, 320, 383, 521, amber);
        });
    });
    return [320, mix(85, 106, resume)];
}
