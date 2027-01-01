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
 * @fileoverview Scroll-driven rehearsal of a configuration comparison and its two review outcomes.
 */

const fields = ['example', 'before', 'after', 'steps', 'review', 'condition', 'passed', 'save', 'failed', 'hold'];

function exposure(el, runs) {
    const path = (name, d, props = {}) => el('path', 'practice-' + name, [], {d, pathLength: 1, ...props});
    const group = (name, children, props) => el('g', 'practice-' + name, children, props);
    const source = 'M-100 277C36 245 134 358 292 266';
    const exit = 'M916 151C1000 90 1130 216 1320 72';

    // Each execution follows the same arc. Vary its depth and the twist of its
    // cross-section, keeping the entry and the final focus common to all runs.
    function ribbon(index) {
        const t = index / (runs - 1);
        const z = Math.round(100 * t);
        const curve = s => `M292 266
            C453 ${180 - z * .33 + s * 2} ${760 + z} ${273 - z * 1.3 - s * 3} ${606 + z} ${166 - z * .83 + s}
            S${259 - z * .5} ${311 + z + s * 5} ${488 + z * .8} ${304 + z * .75 + s}
            S817 ${222 + s * 4} 916 151`;
        const fibres = Array.from({length: 15}, (_, i) => path('filament', curve(i - 7)));
        return group('run', [
            path('veil', curve(0)), ...fibres, path('edge', curve(-7)), path('core', curve(0)), path('glint', curve(0)),
        ], {style: `--depth:${t.toFixed(3)}`});
    }

    const broken = Array.from({length: 13}, (_, i) => {
        const drift = i - 6;
        return path('fray', `M568 379C670 ${405 - drift * 3} 744 ${326 + drift * 6} 808 ${365 + drift}`);
    });
    const sparks = Array.from({length: 30}, (_, i) => {
        const dx = (i * 37) % 84;
        const x = 819 + dx;
        const y = 366 + Math.round(Math.sin(i * 17) * (dx * .56 + 8));
        return path('spark', `M${x} ${y}l${2 + i % 9} ${(i % 7) - 2}`);
    });
    // Fixed samples keep the foreground in the same place on reverse travel.
    const dust = Array.from({length: 56}, (_, i) => {
        const x = 120 + (i * 233) % 960;
        const y = 255 + Math.round(Math.sin(i * 13) * 119 + Math.cos(i * 51) * 89);
        return el('circle', '', [], {cx: x, cy: y, r: i % 9 ? .55 + (i % 4) * .35 : 3.5});
    });
    const gradient = el('linearGradient', '', [
        el('stop', '', [], {offset: 0, 'stop-color': '#ffd583'}),
        el('stop', '', [], {offset: .42, 'stop-color': '#fff5cb'}),
        el('stop', '', [], {offset: .78, 'stop-color': '#60e8c2'}),
        el('stop', '', [], {offset: 1, 'stop-color': '#caffed'}),
    ], {id: 'practice-light', gradientUnits: 'userSpaceOnUse', x1: 260, x2: 916});
    return el('svg', 'practice-trace', [
        el('defs', '', [gradient]),
        group('dust', dust),
        group('arrival', [path('veil', source), path('edge', source), path('pulse', source)]),
        ...Array.from({length: runs}, (_, i) => ribbon(i)),
        group('fracture', [
            ...broken, path('cut', 'M802 378L816 351'), ...sparks,
        ]),
        group('release', [
            path('veil', exit), path('edge', exit), path('pulse', exit),
            path('flare', 'M741 151L909 149L916 123L919 149L1091 151L919 153L916 178L913 153Z'),
        ]),
    ], {viewBox: '0 0 1200 500', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false'});
}

export function renderPractice({element: el, labels, section}) {
    const runs = labels?.runs;
    if (!section?.heading || !Number.isInteger(runs) || runs < 2 || runs > 6 ||
        !fields.every(key => typeof labels[key] === 'string' && labels[key].trim())) return null;

    const part = (name, children, tag = 'div') => el(tag, 'practice-' + name, children);
    const word = (key, tag = 'span') => part(key, [labels[key].replaceAll('{n}', String(runs))], tag);
    return el('div', 'hermit-practice', [
        part('film', [
            part('haze', []),
            exposure(el, runs),
            part('focus', []),
            part('fault', []),
        ]),
        part('intro', [
            part('heading', [section.heading], 'h2'),
            word('steps', 'p'),
        ]),
        part('sample', [
            word('example', 'code'),
            part('diff', [word('before'), part('arrow', ['→'], 'span'), word('after')]),
        ]),
        part('input', [word('review', 'strong'), word('condition')]),
        part('success', [word('passed', 'strong'), word('save')]),
        part('failure', [word('failed', 'strong'), word('hold')]),
    ]);
}
