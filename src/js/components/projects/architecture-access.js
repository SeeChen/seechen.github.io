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
 * @fileoverview Reversible Hermit optical pre-check and tool crossing.
 */

// Each shot owns its paint servers. Nothing is sampled from the clock, so a
// return to the same camera position also restores the same light and dust.
function optics(el, scene) {
    const id = key => 'hermit-' + scene + '-' + key;
    const paint = key => 'url(#' + id(key) + ')';
    const group = (name, children, transform) => el('g', name, children, {transform});
    const path = (d, fill, stroke, width = 1, opacity = 1) =>
        el('path', '', [], {d, fill, stroke, 'stroke-width': width, opacity});
    const oval = (cx, cy, rx, ry, fill, opacity = 1) =>
        el('ellipse', '', [], {cx, cy, rx, ry, fill, opacity});
    const definitions = [];
    function gradient(key, stops, radial = false) {
        const axis = radial ? {} : {x1: 0, x2: 1, y1: 0, y2: 1};
        definitions.push(el(radial ? 'radialGradient' : 'linearGradient', '', stops.map(
            ([offset, color, alpha = 1]) => el('stop', '', [], {
                offset, 'stop-color': color, 'stop-opacity': alpha,
            }),
        ), {id: id(key), ...axis}));
        return paint(key);
    }
    const gold = '#ffc16a';
    const mint = '#74ffd1';
    const coral = '#ff7567';
    for (const [key, color] of Object.entries({gold, mint, coral})) {
        gradient(key, [[0, '#fffee6'], [.06, color, .92], [.22, color, .36],
            [.56, color, .09], [1, color, 0]], true);
    }
    const metal = gradient('alloy', [
        [0, '#a1cec5'], [.15, '#194a50'], [.32, '#091f27'], [.48, '#559293'],
        [.53, '#1f4d51'], [.76, '#06171e'], [.95, '#32646b'], [1, '#b6e3d1'],
    ]);
    const rim = gradient('rim', [
        [0, '#518486'], [.23, '#dcfff3'], [.38, '#429090'], [.58, '#214846'],
        [.82, '#affff3'], [1, '#397973'],
    ]);
    function flare(x, y, color, radius) {
        return group('access-flare', [
            oval(x, y, radius, radius, paint(color)),
            oval(x, y, radius * 1.75, radius * .05, paint(color)),
            oval(x, y, radius * .048, radius * .048, '#fff9d0'),
        ]);
    }
    function beam(name, d, color) {
        return group('access-beam access-' + name, [
            path(d, 'none', color, 1, .23),
            ...[[36, .038], [16, .09], [6, .42], [2.4, 1], [1, 1]].map(([width, opacity]) =>
                el('path', 'access-filament', [], {
                    d, pathLength: 1, stroke: width === 1 ? '#fffde6' : color, 'stroke-width': width, opacity,
                })),
        ]);
    }
    function sparks(x, y) {
        return group('access-fragments', Array.from({length: 23}, (_, i) => {
            const angle = .35 + (i * 2.4 % 5.5);
            const r = 12 + (i * 37 % 72);
            const dx = Math.cos(angle) * r;
            const dy = Math.sin(angle) * r;
            return path('M' + (x + dx) + ' ' + (y + dy) + 'l' + dx * .17 + ' ' + dy * .17,
                'none', i % 4 ? coral : gold, i % 3 + .5, 1 - r / 105);
        }));
    }
    function shot(children) {
        const dust = Array.from({length: 60}, (_, i) => {
            const r = 1 + i % 3;
            return oval((i * 157) % 1200, 250 + Math.sin(i * 47) * 215, r, r,
                i % 4 ? mint : gold, .09 + (i % 5) * .06);
        });
        return el('svg', 'access-film', [
            el('defs', '', definitions),
            group('access-distance', dust),
            ...children,
        ], {viewBox: '0 0 1200 500', 'aria-hidden': 'true', focusable: 'false'});
    }
    return {group, path, oval, gradient, paint, gold, mint, coral, metal, rim, flare, beam, sparks, shot};
}

function prism(el) {
    const {group, path, oval, gradient, paint, gold, mint, coral, rim, flare, beam, sparks, shot} =
        optics(el, 'gate');
    const glass = gradient('glass', [
        [0, '#ecffed', .65], [.14, '#51cfc0', .54], [.26, '#5ce2e3', .12],
        [.58, '#082633', .55], [.85, '#52d5bd', .36], [1, '#c0ffe2', .8],
    ]);
    const bevel = gradient('bevel', [
        [0, '#a6fff2'], [.23, '#1f737c'], [.58, '#103737'], [.85, '#ffb48a'], [1, '#fff7ce'],
    ]);
    const left = 'M600 232L466 296L-40 478';
    const right = 'M600 232L734 296L933 375';
    return shot([
        oval(570, 242, 478, 240, paint('mint'), .26),
        group('access-crystal', [
            path('M546 78L654 125L835 409L731 447L356 380Z', glass, rim, 2),
            path('M546 78L654 125L454 431L356 380Z', glass, bevel, 2),
            path('M546 78L731 447L835 409L654 125Z', glass, rim, 1.6),
            path('M356 380L454 431L835 409L731 362Z', glass, rim, 1.8),
            path('M546 78L731 362L356 380ZM546 78L541 284L356 380M541 284L731 362',
                'none', '#cafbf6', 1.1, .37),
            path('M654 125L454 431L835 409ZM654 125L632 317L454 431M632 317L835 409',
                glass, '#ccfff4', 1.8, .85),
            path('M654 125L632 317L835 409Z', '#76cfce', 'none', 0, .14),
            path('M546 78L654 125L638 133L547 93L368 377L356 380Z', bevel, rim, 1.4),
            path('M654 125L835 409L820 401L654 147L469 419L454 431Z', glass, rim, 1.3),
            path('M356 380L454 431L835 409L820 401L454 419Z', bevel, rim, 1.5, .83),
            path('M561 112L496 301L372 369ZM640 151L589 377L483 409Z', glass, 'none', 0, .26),
            path('M634 144L476 403M645 154L580 252M667 165L746 287', 'none', '#d8ffee', 1.2, .72),
        ]),
        group('access-source', [
            path('M571 -20L593 227H607L629 -20Z', gold, 'none', 0, .065),
            beam('input', 'M600 -36V232', gold),
            flare(600, 103, 'gold', 66),
        ]),
        group('access-scatter', [
            path('M600 232L462 279L-50 437V503L462 312Z', mint, 'none', 0, .075),
            path('M600 232L743 281L941 362L925 388L728 311Z', coral, 'none', 0, .09),
            path('M600 232L473 280L-50 459M600 232L455 311L-50 496', 'none', mint, 1, .45),
            path('M600 232L738 287L937 368M600 232L730 304L930 382', 'none', coral, 1, .55),
        ]),
        beam('clear', left, mint),
        beam('denied', right, coral),
        group('access-focus', [flare(600, 232, 'gold', 136)]),
        group('access-verdict', [
            flare(466, 296, 'mint', 92), flare(734, 296, 'coral', 87),
            path('M969 283L895 467L924 441L977 310Z', bevel, coral, 1.7),
            path('M969 283L895 467', 'none', '#ffb2a7', 5),
            sparks(933, 375), flare(933, 375, 'coral', 115),
        ]),
    ]);
}

// The outgoing probe passes behind the near rim. Its return carries a verified
// sheet to the near side. The broken coral trace never reaches that sheet.
function crossing(el) {
    const {group, path, oval, gradient, paint, gold, mint, coral, metal, rim, flare, beam, sparks, shot} =
        optics(el, 'tools');
    const drum = gradient('drum', [
        [0, '#80d3bc'], [.2, '#153833'], [.48, '#08191f'], [.75, '#1c595d'], [1, '#96d8ce'],
    ]);
    const paper = gradient('paper', [
        [0, '#91ffd7'], [.12, '#378f83'], [.4, '#134449'], [.9, '#0e252b'], [1, '#5ab79e'],
    ]);
    const halo = (x, y, r, stroke, width) => el('circle', '', [], {
        cx: x, cy: y, r, stroke, 'stroke-width': width,
    });
    const blades = Array.from({length: 18}, (_, i) =>
        group('', [
            path('M-28 -203L28 -203L20 -152L-14 -151Z', metal, '#6eaaa6', 1.25),
            path('M-22 -192L18 -192M-15 -186H12', 'none', '#03181e', 4),
            path('M-16 -160H16', 'none', i % 3 ? '#68baad' : gold, 4),
        ], 'rotate(' + i * 20 + ')'));
    const plates = [0, 1, 2].map(i => group('', [
        path('M-102 0V42A102 32 0 0 0 102 42V0Z', drum, '#5e9c96', 1.3),
        oval(0, 0, 102, 32, metal),
        oval(0, 0, 94, 28, '#0a232a'),
        oval(0, 0, 87, 25, drum),
        path('M-99 31A99 32 0 0 0 99 31', 'none', i === 1 ? gold : mint, 2.2),
        path('M-78 32l20 5M-49 39l8 1', 'none', '#c6fff5', 3),
    ], 'translate(935 ' + (236 - i * 54) + ')'));
    return shot([
        group('access-wall', [
            path('M555 -40L632 -40V540H555Z', metal, 'none', 0, .17),
            ...[505, 532, 572, 634, 662, 686].map(x =>
                path('M' + x + ' -50v600', 'none', rim, 1, .27)),
            ...Array.from({length: 17}, (_, i) =>
                path('M504 ' + (i * 32) + 'l186 -35', 'none', mint, 1, .13)),
            oval(589, 227, 229, 325, paint('gold'), .23),
        ]),
        group('access-archive', [
            oval(935, 299, 191, 46, paint('mint'), .25),
            ...plates,
            path('M895 117L955 117L978 129H914Z', paper, mint, 1.5),
            path('M911 121H948M918 125H941', 'none', '#fff4da', 1.2),
        ]),
        group('access-housing', [
            path('M566 33C411 26 411 448 566 441L622 432C495 430 495 39 622 41Z', metal, rim, 2),
            ...[0, 9, 18, 27].map(x =>
                path('M' + (569 + x) + ' 38c-141 18 -141 377 0 398', 'none', '#0b2126', 4)),
            oval(612, 236, 104, 195, '#041719'),
            oval(612, 236, 94, 172, paint('mint'), .34),
            group('access-lock', [
                halo(0, 0, 204, rim, 7), halo(0, 0, 146, '#123037', 14),
                halo(0, 0, 141, gold, 3),
                group('access-rotor', blades),
            ], 'translate(607 236) scale(.52 1)'),
        ]),
        group('access-probe', [
            beam('send', 'M-20 173C245 38 404 200 598 205S746 180 849 178', gold),
            flare(610, 205, 'gold', 81),
            flare(849, 178, 'gold', 90),
        ]),
        group('access-timeout', [
            beam('lost', 'M838 265Q842 360 776 397', coral),
            path('M761 387l25 25m0 -25l-25 25', 'none', coral, 4),
            sparks(775, 397), flare(775, 397, 'coral', 63),
        ]),
        group('access-return', [
            beam('receive', 'M851 256C761 240 705 331 581 299S369 233 262 322', mint),
            flare(584, 299, 'mint', 89),
        ]),
        group('access-lip', [
            path('M681 94C734 191 724 314 678 380L658 358C703 277 702 196 663 119Z', metal, rim, 1.4),
            path('M683 105C726 188 724 295 679 370', 'none', gold, 2.6),
            path('M683 116L693 127M689 138L701 148M692 156L707 163M693 313L705 299M685 336L698 323',
                'none', '#062327', 6),
        ]),
        group('access-receipt', [
            oval(260, 395, 187, 39, paint('mint'), .42),
            path('M185 254L287 228L350 363L224 398Z', drum, rim, 2),
            path('M173 243L283 221L333 357L212 388Z', paper, mint, 2),
            path('M197 265L267 249M201 279L284 261M205 293L259 281', 'none', '#a1dfcd', 4),
            path('M209 309L298 289', 'none', '#badccd', 1.4),
            path('M225 337L250 349L282 307', 'none', mint, 9),
            flare(328, 288, 'mint', 85),
        ]),
    ]);
}

export function renderAccess({element: el, labels, section}) {
    const scene = section?.scene;
    if (!['gate', 'tools'].includes(scene) || typeof section.heading !== 'string' ||
        !section.heading.trim() || !labels) return null;
    let complete = true;
    function copy(key) {
        const value = labels[key];
        if (typeof value === 'string' && value.trim()) return value;
        complete = false;
        return '';
    }
    const part = (tag, name, children) => el(tag, 'access-' + name, children);
    const line = (key, name, tag = 'p') => part(tag, name, [copy(key)]);

    function gate() {
        const outlet = (name, label, value) => part('div', name, [
            line(label, 'destination'), line(value, 'answer', 'strong'),
        ]);
        return [
            part('h2', 'question', [section.heading]),
            part('figure', 'filter', [
                part('blockquote', 'request', [
                    copy('request'), ' ', line('private', 'private', 'span'),
                ]),
                line('sandbox', 'zero', 'strong'),
                part('div', 'fork', [
                    prism(el),
                    line('partial', 'decision'),
                    outlet('kept', 'root', 'kept'),
                    outlet('dropped', 'omit', 'dropped'),
                ]),
                line('limit', 'conclusion', 'figcaption'),
            ]),
        ];
    }

    function tools() {
        const step = (name, body) => part('li', 'operation', [
            part('div', 'explanation', [
                line(name, 'verb', 'strong'),
                line(body, name === 'call' ? 'build' : 'detail'),
            ]),
        ]);
        return [
            line('question', 'headline', 'h2'),
            part('figure', 'readback', [
                crossing(el),
                part('ol', 'journey', [
                    step('find', 'discovery'), step('admit', 'trial'), step('call', 'fact'),
                ]),
                line('failure', 'conclusion', 'figcaption'),
            ]),
        ];
    }

    const children = scene === 'gate' ? gate() : tools();
    return complete ? el('div', 'hermit-access', children, {'data-access': scene}) : null;
}
