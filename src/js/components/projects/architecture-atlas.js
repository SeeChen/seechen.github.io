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
 * @fileoverview Hermit's archipelago, projected by the shared scroll camera.
 */

// Each coastline has two survey points (percent of the stage). The current
// and the island use the same anchors, even when labels wrap on a phone.
const sites = {
    gate: [10, 49, 16, 26],
    task: [33, 48, 63, 26],
    muscle: [48, 16, 16, 46],
    trail: [61, 14, 50, 46],
    brain: [74, 16, 84, 46],
    records: [53, 58, 18, 65],
    resume: [72, 49, 50, 65],
    reply: [90, 41, 83, 65],
    review: [76, 84, 75, 88],
    sleep: [22, 84, 25, 88],
};
const memories = ['muscle', 'trail', 'brain'];
const captions = {
    gate: ['gate'], task: ['task', 'taskNote'], records: ['records', 'located', 'pending'],
    resume: ['resume', 'resumeNote'], reply: ['reply', 'replyNote'],
    review: ['review', 'reviewNote'], sleep: ['sleep', 'sleepNote'],
};
const required = [
    'question', 'memory', ...Object.values(captions).flat(), ...memories.flatMap(key => [key, key + 'Note']),
];
const mint = '#9ff9de';
const amber = '#ffca76';
const ice = '#96c9ff';
const paint = id => 'url(#hermit-atlas-' + id + ')';
const path = (d, fill, props) => ({tag: 'path', props: {d, fill, ...props}, children: []});
const line = (d, stroke, width = 1, props) =>
    path(d, 'none', {stroke, 'stroke-width': width, 'stroke-linecap': 'round', ...props});
const oval = (cx, cy, rx, ry, fill, props) => ({
    tag: 'ellipse', props: {cx, cy, rx, ry, fill, ...props}, children: [],
});

function gradients(el) {
    const fade = (id, colours, radial = false) => el(radial ? 'radialGradient' : 'linearGradient', '',
        colours.map(([offset, colour, opacity = 1]) => el('stop', '', [], {
            offset, 'stop-color': colour, 'stop-opacity': opacity,
        })), {id: 'hermit-atlas-' + id, ...(radial ? {} : {x2: '.25', y2: '1'})});
    const glow = (id, colour) => fade(id, [[0, colour], [.25, colour, .43], [1, colour, 0]], true);
    return el('defs', '', [
        fade('basalt', [[0, '#488682'], [.32, '#124041'], [.68, '#071d25'], [1, '#03141b', .12]]),
        fade('shore', [[0, '#dcffe4'], [.24, '#59b9a5'], [.72, '#205f58'], [1, '#0b3438']]),
        fade('brass', [[0, '#fff5ba'], [.28, '#deb16c'], [.55, '#915535'], [1, '#182d39']]),
        fade('glass', [[0, '#fffcd3'], [.2, '#84eddc'], [.7, '#116770'], [1, '#042331']]),
        glow('sun', '#ffaf3b'), glow('mist', '#41f2ca'), glow('night', '#589ed3'),
    ]);
}

// Batch the facets and the distant lights into compound paths. There is no
// random state, frame loop or per-particle element to reconcile on refresh.
function scatter(count, point) {
    return Array.from({length: count}, (_, i) => point(i)).join('');
}

function cliff(seed) {
    const shore = 'M-94 0L-65 -15 -29 -17 -8 -22 19 -15 50 -17 91 -2 80 9 32 16 11 14 -22 19 -59 12Z';
    const facet = i => {
        const x = -88 + i * 8;
        const y = Math.round(18 - Math.abs(x) * .17);
        const length = Math.round((77 - Math.abs(x) * .65) * (.75 + .21 * Math.cos(i * 8 + seed)));
        return 'M' + x + ' ' + y + 'l8 -4L' + Math.round(x * .68) + ' ' + length + 'Z';
    };
    return [
        oval(0, -20, 135, 86, paint('mist'), {opacity: .32}),
        path('M-94 0L-70 30 -36 53 -4 74 27 53 65 42 91 -2Z', paint('basalt')),
        path(scatter(22, facet), '#02131b', {opacity: .63}),
        line(scatter(11, i => facet(i * 2)), '#61c0ad', .5, {opacity: .34}),
        path(shore, paint('shore'), {stroke: mint, 'stroke-width': 1.2}),
        oval(0, -2, 66, 11, '#05282c', {stroke: '#d5edc6', 'stroke-width': 1.1}),
        line(scatter(30, i => {
            const x = i * 5 - 75;
            return 'M' + x + ' ' + Math.round(16 - Math.abs(x) * .14) + 'v' + (2 + (i * seed) % 9);
        }), amber, 1.2, {opacity: .72}),
    ];
}

function tree() {
    const limbs = ['', '', '', '', ''];
    const tips = [];
    function fork(x, y, angle, length, depth) {
        const u = Math.round(x + length * Math.sin(angle));
        const v = Math.round(y - length * Math.cos(angle));
        limbs[depth] += 'M' + x + ' ' + y + 'Q' + x + ' ' + (y - 6) + ' ' + u + ' ' + v;
        if (depth === 4) {
            tips.push([u, v]);
            return;
        }
        for (const side of [-1, 0, 1]) {
            const bend = side * (.96 - depth * .09) + Math.sin(u + v + side) * .23;
            fork(u, v, angle * .72 + bend, length * .79, depth + 1);
        }
    }
    fork(0, -2, 0, 33, 0);
    return [
        oval(0, -72, 119, 77, paint('mist'), {opacity: .56}),
        ...limbs.map((d, i) => line(d, i === 0 ? '#ffc676' : i === 1 ? paint('brass') : mint, [8, 4, 2.2, 1.1, .75][i])),
        ...[mint, amber, '#ffffde'].map((colour, group) => line(scatter(27, i =>
            'M' + tips[i * 3 + group].join(' ') + 'h.2'), colour, 2.5 + group)),
        ...tips.filter((_, i) => i % 9 === 1).map(([x, y]) => oval(x, y, 15, 15, paint('sun'))),
        path('M-36 4Q-2 0 -6 -35Q1 -19 4 -42Q1 -6 33 4L8 2L0 7L-8 1Z', paint('brass')),
        line('M-56 2Q-8 -5 0 -30Q15 1 58 0M-19 6Q-5 -5 0 -15L19 6M-32 -2Q6 2 1 -24', amber, 1.6),
        line('M-2 -30Q14 -66 2 -94M-4 -30Q-26 -57 -63 -70', '#ffe6a4', .9),
    ];
}

function landmark(key) {
    switch (key) {
        case 'gate':
            return [
                oval(0, -49, 79, 106, paint('sun'), {class: 'atlas-threshold', opacity: .6}),
                path('M-52 0V-54Q-52 -110 0 -128Q52 -110 52 -54V0H31V-55Q31 -88 0 -104Q-31 -88 -31 -55V0Z', paint('brass')),
                line('M-42 0V-52Q-42 -96 0 -115Q42 -96 42 -52V0M-31 0V-55Q-31 -88 0 -104Q31 -88 31 -55V0', amber, 3),
                line('M-65 0V-43M65 0V-43M-19 -50L-4 -35L22 -68', mint, 5),
            ];
        case 'task': return tree();
        case 'records':
            return [0, -24, -48].flatMap(y => [
                path('M-63 0V-10L0 -34L63 -10V0L0 22Z', paint('brass'), {transform: 'translate(0 ' + y + ')'}),
                path('M-63 -10L0 -34L63 -10L0 11Z', '#183f3c', {
                    stroke: amber, 'stroke-width': 2, transform: 'translate(0 ' + y + ')',
                }),
            ]).concat(line('M-28 -60L1 -71M-13 -55L17 -66M2 -50L32 -61', mint, 3));
        case 'resume':
            return [
                line('M-43 1L-8 -40L39 0M-8 -40V2', paint('brass'), 8),
                path('M-41 -40L-29 -11L62 -44L43 -87Z', paint('glass'), {stroke: mint, 'stroke-width': 2}),
                line('M-34 -26L-59 -17M35 -82L52 -40', amber, 9),
                oval(53, -65, 11, 25, paint('brass'), {transform: 'rotate(-23 53 -65)'}),
                oval(54, -66, 36, 35, paint('sun')),
            ];
        case 'reply':
            return [
                path('M-27 0L-14 -85H14L27 0Z', paint('glass')),
                path('M-28 -105L0 -132L28 -105ZM-38 -81H38L24 -72H-24Z', paint('brass')),
                line('M-17 -83V-105H17V-83M0 -132V-144', amber, 4),
                oval(0, -94, 83, 70, paint('sun')),
                oval(0, -94, 10, 10, '#fffbd5'),
            ];
        case 'review':
            return [
                line('M-40 0L-19 -37M38 0L14 -36', amber, 7),
                oval(0, -60, 47, 43, paint('glass'), {stroke: amber, 'stroke-width': 5}),
                path('M-37 -60Q0 -100 37 -60Q0 -20 -37 -60Z', '#052431'),
                oval(0, -60, 14, 14, mint), oval(0, -60, 8, 8, '#09262b'),
            ];
        case 'sleep':
            return [
                oval(0, -54, 99, 87, paint('night')),
                path('M13 -115A52 52 0 1 0 53 -37A56 56 0 0 1 13 -115Z', paint('glass'), {stroke: ice, 'stroke-width': 2}),
                line('M33 -103V-61M12 -82H54', ice, 3),
            ];
        case 'muscle':
            return [
                line(scatter(12, i => {
                    const a = Math.PI * i / 6;
                    return 'M' + Math.round(43 * Math.cos(a)) + ' ' + Math.round(-52 + 43 * Math.sin(a)) + 'v.2';
                }), amber, 19),
                oval(0, -52, 38, 38, paint('brass'), {stroke: mint, 'stroke-width': 4}),
                oval(0, -52, 18, 18, '#07272a', {stroke: amber, 'stroke-width': 4}),
            ];
        case 'trail':
            return [
                path('M-68 -5L-21 -93L4 -52L38 -112L77 -5Z', paint('glass')),
                path('M-21 -93L-12 -33L4 -52M38 -112L52 -28L77 -5', '#052831'),
                line('M-41 0C74 -37 -20 -29 8 -60L38 -112', amber, 6),
            ];
        case 'brain':
            return [
                oval(0, -55, 55, 55, paint('glass')),
                ...[-50, 0, 50].map(angle => oval(0, -55, 76, 20, 'none', {
                    transform: 'rotate(' + angle + ' 0 -55)', stroke: mint, 'stroke-width': 2,
                })),
                oval(0, -55, 33, 33, paint('sun')), oval(0, -55, 9, 9, '#fffce4'),
            ];
    }
}

function sky(el) {
    const stars = [0, 1, 2].map(n => line(scatter(120, i => {
        const x = Math.round(600 + 599 * Math.sin(i * 41 + n));
        const y = Math.round(300 + 292 * Math.sin(i * 87 + n * 9));
        return 'M' + x + ' ' + y + 'h.3';
    }), [ice, mint, amber][n], n * .54 + .8, {opacity: .56}));
    return el('svg', 'atlas-sky', [
        gradients(el), ...stars,
        ...[0, 1, 2].map(i => line(scatter(144, j => {
            const x = Math.round((j * 71 + 46 * i) % 1200);
            const y = 316 - x * .23 + 30 * Math.sin(x * .008) + Math.cos(j * 5) * (14 + 34 * Math.sin(j * 11 + i));
            return 'M' + x + ' ' + Math.round(y) + 'h.4';
        }), [ice, mint, amber][i], .8 + i * .38, {opacity: .32})),
        ...[0, 1, 2].map(i => {
            const ridge = scatter(104, j => {
                const y = 296 + i * 68 + 57 * Math.sin(j * .17 + i) + 19 * Math.cos(j * .78) + 13 * Math.sin(j * 13);
                return 'L' + j * 12 + ' ' + Math.round(y);
            });
            return path('M0 600' + ridge + 'V600Z', paint('basalt'), {opacity: .24 + i * .09});
        }),
        ...[90, 450, 950].map((x, i) => oval(x, 329 + 65 * i, 530, 40, paint('mist'), {opacity: .11})),
    ], {viewBox: '0 0 1200 600', preserveAspectRatio: 'none', 'aria-hidden': 'true'});
}

// A gold filament carries this example. The three independent recall paths
// converge on the tree. Review can return to it without crossing consolidation.
function currents(el, narrow) {
    const at = key => sites[key].slice(narrow ? 2 : 0, narrow ? 4 : 2).join(' ');
    const route = (key, bends) => 'M' + at(key) + bends.map(([control, end]) => control + ' ' + at(end)).join('');
    const flow = route('gate', narrow ? [
        ['Q37 16', 'task'], ['C22 23 40 58', 'records'], ['Q35 57', 'resume'], ['Q67 58', 'reply'],
    ] : [['Q21 30', 'task'], ['Q45 43', 'records'], ['Q62 40', 'resume'], ['Q80 32', 'reply']]);
    // Leave a clear channel between the name of a memory and its neighbour.
    const fan = narrow ? ['C13 36 31 24', 'C31 40 24 23', 'C99 38 99 24'] :
        ['C35 16 32 34', 'C51 14 59 37', 'C62 16 76 44'];
    const recall = memories.map((key, i) => route(key, [[fan[i], 'task']])).join('');
    const review = route('reply', narrow ? [['C106 65 97 86', 'review'], ['C106 78 96 18', 'task']] :
        [['C104 43 102 81', 'review'], ['C26 85 51 57', 'task']]);
    const sleep = 'M' + at('sleep') + (narrow ? 'Q-13 67 ' : 'Q-6 68 4 40Q7 33 25 33Q36 21 ') + at('muscle');
    // Stroke and dash lengths share the path's coordinates so a single spark
    // traces the whole route even on a non-uniformly scaled projection.
    const stroke = (d, colour, width, name) => line(d, colour, width * (narrow ? .18 : .094), {
        pathLength: 1, class: name,
    });
    return el('svg', 'atlas-current atlas-' + (narrow ? 'portrait' : 'wide'), [
        stroke(sleep, ice, 1.3, 'atlas-return'),
        stroke(review, mint, 1.3, 'atlas-return'),
        stroke(recall, mint, 1.2, 'atlas-access'),
        stroke(flow, amber, 12, 'atlas-aura'),
        stroke(flow, amber, 5, 'atlas-bloom'),
        stroke(flow, amber, 2, 'atlas-stream'),
        stroke(flow, '#fff9ce', 5, 'atlas-spark'),
    ], {viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true'});
}

export function renderAtlas({element: el, labels, section}) {
    if (section?.scene !== 'overview' || !section.heading ||
        !required.every(key => typeof labels?.[key] === 'string' && labels[key].trim())) return null;

    function island(key, lane = 'live') {
        const [x, y, u, v] = sites[key];
        const words = captions[key] ?? [key, key + 'Note'];
        const art = el('svg', 'atlas-rock', [
            ...cliff(x), ...landmark(key),
            oval(0, 0, 54, 14, paint(lane === 'live' ? 'sun' : 'mist')),
            oval(0, 0, 4, 3, '#fffbe2'),
        ], {viewBox: '-110 -150 220 230', 'aria-hidden': 'true'});
        return el(lane === 'recall' ? 'li' : 'div', 'atlas-isle atlas-' + key, [
            art, el('div', 'atlas-label', words.map((word, i) =>
                el(i ? 'span' : 'strong', 'atlas-' + word + '-text', [labels[word]]))),
        ], {'data-lane': lane, style: '--x:' + x + '%;--y:' + y + '%;--u:' + u + '%;--v:' + v + '%'});
    }

    // Fragments on the near plane move faster than the horizon. Their
    // silhouette frames the entry rather than obscuring the handoff.
    const foreground = el('svg', 'atlas-near', [
        ...[0, 1].map(i => el('g', '', [
            path('M0 413L25 491 50 500 60 545 94 550 113 581 196 600H0Z', '#031217'),
            line('M0 413L25 491 50 500 60 545 94 550 113 581 196 600', '#194848', 3),
            line('M9 508Q28 464 75 454M21 487Q26 453 16 431M32 476L55 440M51 462L64 425', '#031217', 6),
            oval(72, 455, 33, 33, paint('sun'), {opacity: .38}),
            oval(72, 455, 4, 4, amber),
        ], {transform: i ? 'translate(1200 90) scale(-1 .85)' : ''})),
    ], {viewBox: '0 0 1200 600', preserveAspectRatio: 'none', 'aria-hidden': 'true'});
    return el('div', 'hermit-atlas', [
        sky(el),
        el('header', 'atlas-head', [
            el('h2', 'atlas-heading', [section.heading]),
            el('p', 'atlas-question', [labels.question]),
        ]),
        el('div', 'atlas-flight', [
            currents(el, false), currents(el, true),
            island('gate'), island('task'),
            el('div', 'atlas-memory', [
                el('strong', 'atlas-scope', [labels.memory]),
                el('ul', 'atlas-fan', memories.map(key => island(key, 'recall'))),
            ]),
            island('records'), island('resume'), island('reply'),
            island('review', 'parallel'), island('sleep', 'background'),
        ]),
        foreground,
    ]);
}
