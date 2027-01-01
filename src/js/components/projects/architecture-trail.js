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
 * @fileoverview A scroll-revealed Familiar Trail with a moving soft limit and a fixed hard stop.
 */

import { isNonEmptyString } from '../../util/type.js';

const events = [
    ['hitDay', 'hit', 'extension'],
    ['coldDay', 'cold', 'idle'],
    ['hardDay', 'hard', 'lock'],
];
const fields = ['name', 'heading', 'lead', 'scale', 'previous', ...events.flat()];

// The valley runs from the near bank to the checkpoint. Each slice passes
// behind its neighbour, occluding the far slope instead of drawing a wire grid.
function ridge(path, side) {
    const rows = [];
    for (let row = 0; row < 52; row++) {
        const depth = side < 0 ? 52 - row : row;
        const t = depth / 52;
        let d = '';
        for (let x = -80; x <= 1080; x += 8) {
            const u = x / 100 + depth * .024;
            const peak = Math.sin(u * 2 + side) + .44 * Math.cos(u * 5 - t * 3) +
                .16 * Math.sin(11 * u) + .055 * Math.cos(27 * u + t * 8);
            const relief = (60 + peak * 40) * Math.sin(t * Math.PI);
            const y = 455 - x * .35 + side * (66 + depth * 5.4) - relief;
            d += (d ? 'L' : 'M') + x + ' ' + Math.round(y);
        }
        const light = Math.round(8 + 13 * Math.sin(t * Math.PI) ** 2);
        rows.push(path('ridge', d + 'V950H-80Z', {
            fill: 'hsl(175 52% ' + light + '%)',
            'stroke-opacity': row % 5 ? '.16' : '.38',
        }));
    }
    return rows;
}

const extension = 'C417 234 498 326 560 275';
const cold = 'C622 224 708 283 810 168';
const route = 'M-40 500C56 410 120 463 180 390S343 396 380 315' + extension + cold;

// Fixed specks keep their position across locale changes and reverse travel.
function dust(path) {
    return [1, 2, 3].map(size => {
        let d = '';
        for (let i = 1; i <= 70 / size; i++) {
            d += 'M' + (i * 373 * size % 1000) + ' ' + (i * i * 31 + size * 53) % 600 +
                'h' + size / 2 + 'v' + size / 2 + 'h-' + size / 2 + 'Z';
        }
        return path('stars', d);
    });
}

function track(el) {
    const path = (name, d, props) => el('path', 'trail-' + name, [], {d, ...props});
    const group = (name, children) => el('g', 'trail-' + name, children);
    const network = Array.from({length: 12}, (_, i) => {
        const delta = (i - 5.5) * 16;
        return path('branch', 'M-30 ' + (460 + delta) + ' Q90 ' + (410 - delta) +
            ' 180 390 T380 ' + (320 + delta) + ' Q455 250 560 275 T810 ' + (168 + delta));
    });
    const beacon = (name, x, y) => el('g', 'trail-' + name, [
        ...[24, 14, 7].map(r => el('ellipse', 'trail-ring', [], {rx: r, ry: r * .44})),
        el('circle', 'trail-core', [], {r: 4}),
    ], {transform: 'translate(' + x + ' ' + y + ')'});
    return el('svg', 'trail-plot', [
        group('world', [
            group('far', ridge(path, -1)),
            group('mesh', network),
            group('near', ridge(path, 1)),
            ...dust(path),
            path('bed', route),
            path('light', route, {pathLength: 1}),
            path('ember', route, {pathLength: 1}),
            path('cool', 'M560 275' + cold),
            beacon('hit', 180, 390),
            path('former', 'M370 301L390 329'),
            el('g', 'trail-shift', [beacon('limit', 0, 0)], {
                style: 'offset-path:path("M380 315' + extension + '")',
            }),
            path('wall', 'M768 139L854 204V128L768 63Z'),
            path('gate', 'M768 139L854 204M768 63L854 128'),
            beacon('stop', 810, 168),
            el('circle', 'trail-signal', [], {r: 6, style: 'offset-path:path("' + route + '")'}),
        ]),
    ], {
        viewBox: '0 0 1000 600',
        preserveAspectRatio: 'none', 'aria-hidden': 'true',
    });
}

export function renderTrail({element: el, labels, section}) {
    if (section?.scene !== 'trail' || !fields.every(key => isNonEmptyString(labels?.[key]))) return null;
    const line = (tag, name, key) => el(tag, 'trail-' + name, [labels[key]]);
    return el('div', 'hermit-trail', [
        el('div', 'trail-intro', [
            line('span', 'name', 'name'),
            line('h2', 'heading', 'heading'),
            line('p', 'lead', 'lead'),
        ]),
        el('figure', 'trail-figure', [
            line('figcaption', 'scale', 'scale'),
            track(el),
            line('span', 'previous', 'previous'),
            el('ol', 'trail-events', events.map(([day, title, effect]) =>
                el('li', 'trail-event', [
                    line('span', 'day', day), line('h3', 'event-title', title), line('p', 'effect', effect),
                ]),
            )),
        ]),
    ]);
}
