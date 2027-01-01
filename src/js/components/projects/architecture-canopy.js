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
 * @fileoverview The same three branches carry questions out and evidence back.
 */

const topics = ['source', 'method', 'progress'];

// Bundle fine strands into one path per depth plane. Identical geometry on replay.
function strands(count, draw) {
    return Array.from({length: count}, (_, i) => draw(i)).join('');
}

const tide = strands(39, i => {
    const h = i * 3;
    return `M-80 ${320 + h}C200 ${620 - h} 320 ${320 + h} 500 387S810 ${570 - h} 1080 ${295 + h}`;
});
const wake = strands(25, i =>
    `M-80 ${515 + i * 5}Q240 ${345 - i * 3} 500 387T1080 ${460 + i * 7}`);
const dust = strands(530, i => {
    const x = Math.round(500 + 565 * Math.sin(i * 17.27) * Math.cos(i));
    const y = Math.round(300 + 360 * Math.cos(i * 5.41));
    return `M${x} ${y}h.2`;
});
const mist = strands(310, i => {
    const x = Math.round(500 + (30 + i * .68) * Math.sin(i * 9.8));
    const y = Math.round(358 - i * .42 + i * .22 * Math.cos(i * 1.3));
    return `M${x} ${y}h${1 + i % 4}`;
});

function illustration(el, narrow) {
    const path = (type, d) => el('path', 'canopy-' + type, [], {d, pathLength: 1});
    const lines = narrow ? [
        [-160, 363, 75, 170, 330, 130],
        [790, 391, 965, 272, 704, 225],
        [435, 339, 268, 380, 295, 332],
    ] : [
        [384, 277, 219, 425, 161, 225],
        [689, 299, 354, 229, 500, 141],
        [662, 396, 852, 314, 847, 235],
    ];
    const branches = lines.map(([a, b, c, d, x, y], i) => {
        const curve = n => narrow && !i
            ? `M500 387Q${35 + n} 397 ${54 + n} 276Q${75 - n} 148 330 130`
            : `M500 387C${a + n} ${b + n} ${c - n} ${d + n} ${x} ${y}`;
        return el('g', 'canopy-limb', [
            path('silk', strands(16, k => curve((k - 7) * 3))),
            path('stem', curve(0)), path('sap', curve(0)),
            el('circle', 'canopy-tip', [], {cx: x, cy: y, r: 3}),
        ], {'data-topic': topics[i]});
    });
    return el('svg', 'canopy-art canopy-' + (narrow ? 'narrow' : 'wide'), [
        path('dust', dust), path('tide', tide), path('wake', wake),
        path('mist', mist), ...branches,
    ], {viewBox: '0 0 1000 600', preserveAspectRatio: 'none', 'aria-hidden': 'true'});
}

function signal(el) {
    const stroke = (name, d) => el('path', 'canopy-' + name, [], {d, pathLength: 1});
    return el('div', 'canopy-signal', [
        el('svg', 'canopy-glass', [
            stroke('rim', 'M55 11A40 40 0 1 1 23 20'),
            stroke('trace', 'M55 11A40 40 0 1 1 23 20'),
            stroke('bubble', 'M30 44Q30 34 40 34H60Q70 34 70 44V53Q70 61 60 61H48L38 69V61Q30 61 30 53Z'),
            stroke('letters', 'M41 48h.1M50 48h.1M59 48h.1'),
            stroke('task', 'M34 31H66V69H34ZM42 42H57M42 51H53M42 60H47'),
            stroke('seal', 'M32 49L45 62L70 36'),
        ], {viewBox: '0 0 100 100'}),
    ], {'aria-hidden': 'true', 'data-hermit-beacon': true});
}

export function renderCanopy({element: el, labels, scene}) {
    if (!['request', 'reuse'].includes(scene)) return null;
    const returning = scene === 'reuse';
    const title = returning ? 'answer' : 'question';
    const detail = key => key + (returning ? 'Reply' : 'Ask');
    if (![title, ...topics, ...topics.map(detail)].every(key =>
        typeof labels?.[key] === 'string' && labels[key].trim())) return null;

    return el('div', 'hermit-canopy', [
        el('h2', 'canopy-root', [labels[title]]),
        el('dl', 'canopy-crown', topics.map(key => el('div', 'canopy-topic canopy-' + key, [
            el('dt', 'canopy-term', [labels[key]]),
            el('dd', 'canopy-detail', [labels[detail(key)]]),
        ]))),
        illustration(el, false), illustration(el, true),
        el('div', 'canopy-echo', topics.map(key =>
            el('span', 'canopy-voice', [labels[key + 'Ask'] ?? ''])), {'aria-hidden': 'true'}),
        signal(el),
    ], {'data-flow': returning ? 'return' : 'grow'});
}
