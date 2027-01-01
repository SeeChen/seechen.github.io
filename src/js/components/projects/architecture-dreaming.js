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
 * @fileoverview A saved timeout check survives a missing Dreaming checkpoint.
 */

const vocabulary = [
    'reply', 'next', 'wake', 'primary', 'backup', 'verified', 'break', 'pending',
    'once', 'resume', 'fact', 'write', 'rule', 'approval',
];

// Keep the sky deterministic across history restoration. Each depth plane
// uses one path for all of its pinpoints rather than one DOM node per star.
function stars(count, size, ceiling) {
    const points = [];
    for (let i = 1; i <= count; i++) {
        const x = (i * 937 + i * i * 37) % 1440;
        const y = (i * i * 173 + i * 431) % ceiling;
        points.push('M' + x + ' ' + y + 'h' + size);
    }
    return points.join('');
}

function night(element) {
    const path = (d, fill) => element('path', '', [], {d, fill});
    const lights = (d, stroke, size) => element('path', '', [], {
        d, stroke, 'stroke-width': size, 'stroke-linecap': 'round', fill: 'none',
    });
    const plane = (name, children) => element('g', 'hermit-dreaming__' + name, children);
    const ridges = [
        'M-100 455L41 486L122 468L191 517L301 481L324 496L361 490L464 529L569 547L660 538L763 570L887 522L962 540L1128 477L1232 499L1370 452L1560 475V650H-100Z',
        'M-100 459L73 509L99 507L229 538L271 529L436 572L577 599L894 590L1046 562L1099 534L1164 548L1286 510L1310 515L1498 466V658H-100Z',
        'M-100 497L119 553L201 554L268 581L395 595L529 626L653 633L514 644L-100 638ZM1560 529L1372 540L1303 572L1198 582L1130 602L1074 604L942 628L811 638L1560 641Z',
    ];
    const reflection = Array.from({length: 36}, (_, i) => {
        const x = 720 + Math.sin(i * 17) * (i * 2.4 + 10);
        return 'M' + Math.round(x) + ' ' + (638 + i * 4) + 'h' + (3 + i * 11 % 37);
    }).join('');
    return element('svg', 'hermit-dreaming__night', [
        plane('dust', [lights(stars(538, .3, 590), '#afe7d7', 1.1)]),
        plane('stars', [lights(stars(98, .4, 500), '#fcf6cf', 2)]),
        plane('far', [path(ridges[0], '#205057'), path(ridges[1], '#123942')]),
        plane('shore', [
            path('M-100 618H1560V810H-100Z', '#092329'),
            path(ridges[2], '#081d24'),
            lights(reflection, '#64bca8', 1.5),
            lights('M47 663h282m63 5h65m343 47h195m110-46h203m-846 37h103m347-42h68', '#2c6263', 1),
        ]),
        plane('lamps', [
            lights('M51 586h7m12-2h5m13 0h3m25-5h1m12 4h4m20 9h8m17 0h1m33 4h6m17 0h3m11 2h4m43 6h11m23 1h4m46 8h9m18 2h2m31 1h6M1094 616h7m31-6h3m19 0h4m12-5h11m26-3h4m25 1h8m4-4h5m15-8h1m9 1h7m26-7h13m16-8h4m12 0h6m25-3h4', '#ffcf89', 3),
        ]),
        plane('near', [
            path('M-120 607Q130 685 381 723L567 728L395 750L610 813H-120ZM1540 628Q1377 681 1244 705L1100 723L1011 761L817 814H1540Z', '#06171e'),
        ]),
    ], {viewBox: '0 0 1440 780', preserveAspectRatio: 'none', 'aria-hidden': 'true'});
}

// A single projected octahedron. The back faces stay behind the saved
// result while the four front pieces move independently into register.
function memory(element) {
    const shape = (tag, props, children = []) => element(tag, '', children, props);
    const path = (d, fill, stroke = 'none', width = 1) =>
        shape('path', {d, fill, stroke, 'stroke-width': width});
    const group = (name, children) => element('g', 'hermit-dreaming__' + name, children);
    const paint = name => 'url(#hermit-dream-' + name + ')';
    const gradient = (name, stops, radial = false) => shape(
        radial ? 'radialGradient' : 'linearGradient',
        {id: 'hermit-dream-' + name, ...(!radial && {x2: '90%', y2: '90%'})},
        stops.map(([offset, color, opacity = 1]) =>
            shape('stop', {offset, 'stop-color': color, 'stop-opacity': opacity})),
    );
    const mist = (cx, cy, rx, ry, name) => shape('ellipse', {cx, cy, rx, ry, fill: paint(name)});
    const glint = (cx, cy, r) => shape('g', {transform: 'translate(' + cx + ' ' + cy + ')'}, [
        mist(0, 0, r * 6, r * 6, 'ember'),
        shape('circle', {r, fill: '#fff2c4'}),
        path('M-13 0L0 -1L13 0L0 1ZM0 -14L1 0L0 14L-1 0Z', '#ffe5a8'),
    ]);
    const face = (name, outline, cut, lines, color, highlight) => group(name, [
        path(outline, paint(color), '#9effe6', 1.25),
        path(cut, highlight),
        path(lines, 'none', '#c9fff998', .8),
    ]);
    const sparks = [[79, 293], [161, 243], [230, 227], [511, 207], [576, 155], [653, 181]];
    const strands = 'M79 293L161 243L230 227L360 248L511 207L576 155L653 181';
    return element('svg', 'hermit-dreaming__memory', [
        shape('defs', {}, [
            gradient('mist', [[0, '#65ffcf', .62], [1, '#35cab8', 0]], true),
            gradient('ember', [[0, '#ffefbb'], [.16, '#ffba55', .74], [1, '#ffa239', 0]], true),
            gradient('jade', [[0, '#e0ffea', .92], [.32, '#3dcebc', .56], [1, '#155469', .2]]),
            gradient('ice', [[0, '#59bfb6', .35], [.58, '#0b485f', .61], [1, '#a3ffdd', .8]]),
            gradient('depth', [[0, '#174553', .6], [.52, '#092532', .82], [1, '#5eeecb', .68]]),
            gradient('gold', [[0, '#fffbd7'], [.4, '#ffdb78'], [1, '#e68323']]),
        ]),
        mist(360, 247, 324, 250, 'mist'),
        group('projection', [
            path('M265 466L360 250L455 466Z', '#7dffde0e'),
            path('M348 468L360 275L372 468Z', '#ffce781f'),
            path('M360 259V470', 'none', '#ffc171a6'),
            mist(360, 466, 171, 21, 'mist'),
            ...[49, 94, 148].map(rx => shape('ellipse', {
                cx: 360, cy: 466, rx, ry: rx / 8, fill: 'none', stroke: '#98fee784',
            })),
            mist(360, 466, 76, 7, 'ember'),
        ]),
        group('links', [
            path('M161 243L170 136L230 227M511 207L575 316L653 181M576 155L607 98L653 181', 'none', '#92ffe492'),
            path('M79 293L161 243L170 136M575 316L653 181L607 98', 'none', '#ffd98f80'),
            path(strands, 'none', '#f6c26b', 1.6),
            ...sparks.map(([x, y]) => glint(x, y, 3)),
        ]),
        group('glass', [
            path('M360 66L218 228L360 419L502 228Z', '#09262baf', '#73d2c8'),
            path('M218 228L360 168L502 228L360 419Z', '#1a646684', '#8cf7cec2'),
            path('M360 66V419M218 228H502', 'none', '#93fff898'),
            face('north', 'M360 59L213 229L357 298Z', 'M360 59L213 229L308 188Z',
                'M360 59L308 188L357 298M213 229L308 188L358 229', 'jade', '#c7fff32e'),
            face('east', 'M365 60L508 229L365 298Z', 'M365 60L426 186L508 229Z',
                'M365 60L426 186L365 298M365 230L426 186L508 229', 'ice', '#96d2ff3d'),
            face('west', 'M212 237L357 307L357 425Z', 'M212 237L321 325L357 425Z',
                'M212 237L321 325L357 307M321 325L357 425', 'depth', '#5cf9cd52'),
            face('south', 'M508 237L365 307L365 425Z', 'M508 237L394 346L365 425Z',
                'M365 307L394 346L508 237M394 346L365 425', 'jade', '#0f667b70'),
        ]),
        group('signal', [
            mist(360, 248, 94, 99, 'ember'),
            path('M360 195L323 247L360 290L397 247Z', paint('gold'), '#fff7c4', 1.7),
            path('M360 195L360 263L323 247Z', '#fffbe0'),
            path('M360 263L397 247L360 290Z', '#ef802a'),
            glint(360, 248, 7),
            path('M323 247L360 229L397 247L360 262Z', 'none', '#fff9d9', .85),
        ]),
        group('arc', [
            path('M187 190C81 361 349 405 566 264Q630 221 635 190', 'none', '#ffd894b8', 1.6),
            path('M189 190C110 329 334 432 586 258', 'none', '#f8b45866'),
            glint(255, 344, 4),
            glint(532, 284, 2),
        ]),
        group('satellites', [
            ...[[170, 136, 12], [575, 316, 15], [607, 98, 6], [192, 369, 5], [497, 75, 4]].map(
                ([x, y, r]) => shape('g', {transform: 'translate(' + x + ' ' + y + ') scale(' + r + ')'}, [
                    path('M0 -1.45L1 0L0 1.6L-1 0Z', paint('jade'), '#c0ffe8', .08),
                    path('M0 -1.45L1 0L0 .4Z', '#d8fffa'),
                    path('M-1 0L0 .4L0 1.6Z', '#12626b'),
                ]),
            ),
        ]),
    ], {viewBox: '0 0 720 520', 'aria-hidden': 'true'});
}

export function renderDreaming({element, labels, section}) {
    if (section?.scene !== 'sleep' || !section.heading?.trim() ||
        !vocabulary.every(key => typeof labels?.[key] === 'string' && labels[key].trim())) {
        return null;
    }

    const part = (tag, name, children, props) =>
        element(tag, 'hermit-dreaming__' + name, children, props);
    const text = (tag, name, key) => part(tag, name, [labels[key]]);
    const operation = (name, mark, note, extra = []) => part('li', name, [
        part('strong', 'mark', mark),
        text('span', 'detail', note),
        ...extra,
    ]);
    const outcome = (subject, consequence) => part('div', 'outcome', [
        text('dt', 'subject', subject), text('dd', 'decision', consequence),
    ]);

    return element('div', 'hermit-dreaming', [
        part('div', 'sky', [night(element), part('span', 'moon', [])], {'aria-hidden': 'true'}),
        part('p', 'foreground', [
            text('span', 'reply', 'reply'),
            part('span', 'thread', ['→'], {'aria-hidden': 'true'}),
            text('span', 'next', 'next'),
        ]),
        part('figure', 'batch', [
            part('figcaption', 'arrival', [
                part('h2', 'heading', [section.heading]),
                text('p', 'wake', 'wake'),
            ]),
            memory(element),
            part('ol', 'trace', [
                operation('written', [
                    text('span', 'source', 'primary'), ' = ', text('span', 'source', 'backup'),
                ], 'verified'),
                operation('interruption', [labels.break], 'pending'),
                operation('recovery', [labels.once], 'resume', [
                    part('dl', 'fork', [
                        outcome('fact', 'write'),
                        outcome('rule', 'approval'),
                    ]),
                ]),
            ]),
        ]),
    ]);
}
