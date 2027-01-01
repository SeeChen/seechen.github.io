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
 * @fileoverview A scroll-driven archive for the dormant lookup in Hermit §4.3 and A.8.
 */

const branches = ['hint', 'failed', 'checked'];
const fields = [
    'clue', 'search', 'headline', 'dormant', 'return',
    ...branches.flatMap(key => [key, key + 'Title', key + 'Result']),
];

function path(el, name, d) {
    return el('path', 'sources-' + name, [], {d, pathLength: 1});
}

function engraving(el, side) {
    // The reference and the original bear the same branching imprint.
    const imprint = 'M0 13V-3L-12-14M0 6L11-5V-15M-6-9H-16M11-5H17M-9 13H9';
    const charts = {
        hint: 'M40 78H119M40 87H105M40 96H112M40 105H85M40 123H114M40 132H82',
        failed: 'M61 86L99 124M61 124L99 86',
        checked: 'M80 75L103 90V120L80 135L57 120V90Z',
    };
    const frame = 'M10 9H150V211H10ZM16 14H144V206H16ZM16 32L34 14M126 14L144 32M16 188L34 206M126 206L144 188';
    const ornament = 'M40 47H70L80 40L90 47H120M64 54H96M51 169H109M73 176L80 181L87 176';
    const atlas = 'M74 181Q85 153 65 140Q52 150 40 137Q22 136 28 116Q18 100 33 89Q30 68 52 70Q61 51 80 63Q104 50 111 72Q135 70 130 92Q147 105 132 121Q135 136 117 138Q108 154 95 142Q84 155 85 181ZM80 64Q70 85 80 99T80 146M54 70Q75 81 58 98T64 128M35 90Q52 85 55 102M28 116Q44 103 49 123T65 140M110 73Q91 79 101 94T94 123L95 142M130 92Q120 84 104 102M132 121Q114 102 109 126L98 131M49 123L38 135';
    const hatching = Array.from({length: 11}, (_, i) => {
        const x = 3 * i;
        return 'M' + (38 + x) + ' ' + (112 + i) + 'l4 -7M' + (93 + x) + ' ' + (134 - i) +
            'l5 -7M' + (63 + x) + ' ' + (81 - i % 3) + 'l4 -7';
    }).join('');
    const lobe = 'M28 118Q44 122 43 136M33 92Q41 75 53 83L60 90M43 106Q50 101 43 94M62 79Q70 68 79 72M71 93Q62 101 69 112M83 71Q91 77 92 83M104 76L97 89M83 114Q80 134 89 140M91 103L93 94M121 82Q110 79 112 91M119 102Q123 95 130 99M122 111Q127 114 126 123M105 142Q114 140 114 132M70 131L77 140M81 152L77 175M97 138L99 129';
    const strokes = 'M25 38H111M25 44H94M25 108H132M25 115H122M25 122H129M25 129H92M25 145H78M25 152H68M25 159H74M25 180Q39 167 31 184T45 175Q39 188 54 179H70';
    const page = side === 'left' || side === 'right';
    const drawing = page ? [
        path(el, 'ink', side === 'left' ? atlas : strokes),
        path(el, 'etch', side === 'left' ? hatching + lobe :
            'M25 29H89M25 49H73M25 100H130M25 133H100M26 166H47M26 190H134M45 85H59M100 85H114M66 63L54 57M93 62L102 54'),
        el('g', 'sources-print', [path(el, 'stamp', imprint)], {
            transform: side === 'left' ? 'translate(80 35) scale(.65)' : 'translate(80 75)',
        }),
    ] : [path(el, 'foil', ornament), path(el, 'device', charts[side])];
    return el('svg', 'sources-engraving', [
        path(el, 'border', frame),
        path(el, 'fillet', 'M21 45V36L38 19H50M110 19H122L139 36V45M21 172V184L38 201H50M110 201H122L139 184V172M80 14L85 19L80 24L75 19ZM80 206L85 201L80 196L75 201Z'),
        ...drawing,
    ], {viewBox: '0 0 160 220', 'aria-hidden': 'true'});
}

function volume(el, key) {
    const open = key === 'checked';
    const face = name => el('span', 'sources-' + name, [engraving(el, name)]);
    return el('div', 'sources-volume', [
        el('div', 'sources-book', [
            el('span', 'sources-binding', []),
            el('span', 'sources-block', []),
            ...(open ? [
                face('right'),
                el('span', 'sources-ribbon', []),
                el('span', 'sources-scan', []),
                el('svg', 'sources-seal', [
                    el('circle', 'sources-rim', [], {cx: 24, cy: 24, r: 20}),
                    path(el, 'tick', 'M14 24L21 31L35 16'),
                ], {viewBox: '0 0 48 48', 'aria-hidden': 'true'}),
            ] : []),
            el('span', 'sources-hinge', [
                el('span', 'sources-cover', [engraving(el, key)]),
                ...(open ? [face('left')] : []),
            ]),
        ]),
    ], {'aria-hidden': 'true'});
}

function archive(el) {
    // Backlit shelf edges and spine bands, projected toward the vanishing point.
    const shelf = side => {
        const spines = Array.from({length: 24}, (_, i) => {
            const x = i * 24;
            const y = 12 + (i * 13 % 29);
            return 'M' + x + ' 140V' + y + 'h18V140ZM' + x + ' ' + (y + 14) + 'h18M' + x + ' 119h18';
        }).join('');
        return el('svg', 'sources-shelf sources-' + side,
            Array.from({length: 5}, (_, i) => el('g', 'sources-row', [
                path(el, 'spines', spines), path(el, 'beam', 'M0 141H580V149H0'),
            ], {transform: 'translate(' + (i % 2 ? -12 : 0) + ' ' + i * 150 + ')'})),
            {viewBox: '0 0 550 750', preserveAspectRatio: 'none', 'aria-hidden': 'true'});
    };
    const dust = Array.from({length: 68}, (_, i) => {
        const x = (i * 197) % 996;
        const y = (i * i * 23 + i * 97) % 610;
        return 'M' + x + ' ' + y + 'h.1';
    }).join('');
    return el('div', 'sources-vault', [
        shelf('west'), shelf('east'),
        el('svg', 'sources-dust', [path(el, 'motes', dust)], {viewBox: '0 0 1000 620', preserveAspectRatio: 'none', 'aria-hidden': 'true'}),
    ], {'aria-hidden': 'true'});
}

function light(el, portrait) {
    // A single filament reaches the closed covers. Only the open book sends a signal onward.
    const approach = portrait ? 'M-30 3C-5 5 4 16 23 16S55 13 74 16C124 15 97 39 52 58' :
        'M-10 30C1 39 1 49 12 49S25 38 34 47C44 58 50 63 72 43';
    const exit = portrait ? 'M52 58C80 56 95 68 93 83C92 91 76 92 55 93C28 94 19 102 16 119' :
        'M72 43C103 30 106 71 86 77C66 85 58 75 53 81C30 85 25 86 19 112';
    return el('svg', 'sources-light sources-' + (portrait ? 'portrait' : 'wide'), [
        path(el, 'guide', approach), path(el, 'thread', approach),
        path(el, 'glow', approach),
        path(el, 'flash', approach), path(el, 'release', exit), path(el, 'echo', exit),
    ], {viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true'});
}

export function renderSources({element: el, labels, section}) {
    if (section?.scene !== 'dormant' || !fields.every(key =>
        typeof labels?.[key] === 'string' && labels[key].trim())) return null;

    return el('div', 'hermit-sources', [
        archive(el),
        el('figure', 'sources-example', [
            el('blockquote', 'sources-question', [el('h2', 'sources-title', [labels.clue])]),
            el('p', 'sources-search', [labels.search]),
            el('div', 'sources-scene', [
                el('span', 'sources-origin', [labels.dormant]),
                light(el, false), light(el, true),
                el('ol', 'sources-reads', branches.map(key => el('li', 'sources-read sources-' + key, [
                    volume(el, key),
                    el('div', 'sources-caption', [
                        el('span', 'sources-id', [labels[key]]),
                        el('div', 'sources-evidence', [
                            el('strong', 'sources-verdict', [labels[key + 'Title']]),
                            el('p', 'sources-details', [labels[key + 'Result']]),
                        ]),
                    ]),
                ]))),
            ]),
            el('figcaption', 'sources-conclusion', [
                el('span', 'sources-rejoin', [labels.return]),
                el('strong', 'sources-result', [labels.headline]),
            ]),
        ]),
    ]);
}
