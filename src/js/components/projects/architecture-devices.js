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
 * @fileoverview A device claims its own local work and returns the result to the one shared writer.
 */

const required = [
    'title', 'server', 'laptop', 'desktop', 'shared', 'local', 'pull', 'offline', 'waiting',
    'claim', 'result', 'merge', 'sync', 'only', 'syncNote', 'workNote', 'returnNote',
];

const gold = '#ffc476';
const mint = '#7be9d3';
const coral = '#ff8a79';
const paint = name => 'url(#hermit-devices-' + name + ')';

// A whole grille, field of stars or keyboard is one SVG path. The camera
// moves the devices as units instead of updating their individual parts.
const repeat = (n, draw) => Array.from({length: n}, (_, i) => draw(i)).join('');
const shape = (d, fill, props) => ({tag: 'path', props: {d, fill, ...props}, children: []});
const line = (d, stroke, width = 1, props) =>
    shape(d, 'none', {stroke, 'stroke-width': width, 'stroke-linecap': 'round', ...props});
const oval = (cx, cy, rx, ry, fill, props) => ({
    tag: 'ellipse', props: {cx, cy, rx, ry, fill, ...props}, children: [],
});

function materials(el) {
    const metal = (id, colors) => el('linearGradient', '', colors.map((color, i) =>
        el('stop', '', [], {offset: i / (colors.length - 1), 'stop-color': color})
    ), {id: 'hermit-devices-' + id, x2: '.27', y2: '1'});
    const light = (id, color) => el('radialGradient', '', [1, .4, 0].map((opacity, i) =>
        el('stop', '', [], {offset: [0, .31, 1][i], 'stop-color': color, 'stop-opacity': opacity})
    ), {id: 'hermit-devices-' + id});
    return el('defs', '', [
        metal('titanium', ['#cefff4', '#739ba3', '#254658', '#142735', '#5c8494']),
        metal('shell', ['#5c8a9b', '#274459', '#0f273a', '#1d3f4a']),
        metal('night', ['#164459', '#081e2f', '#102834']),
        metal('brass', ['#fffabe', gold, '#b47539', '#66391f']),
        metal('jade', ['#d9ffef', mint, '#028f8d', '#165369']),
        light('amber', '#ffa933'), light('aqua', '#29eacf'), light('red', coral),
        light('shade', '#00070f'),
    ]);
}

function server(el) {
    // The same crystal is read by both machines. Its new facet is forged
    // only here, when the result has finished travelling back to this rack.
    const backplane = el('g', 'devices-rack', [0, 1, 2].map(n => el('g', 'devices-tray', [
        shape('M70 182L218 155L280 182L133 214Z', paint('titanium'), {stroke: '#bedddc'}),
        shape('M70 182L133 214V242L70 210Z', paint('shell'), {stroke: '#76a8ac'}),
        shape('M133 214L280 182V210L133 242Z', paint('night'), {stroke: '#87c1b9'}),
        line('M138 217L275 187M137 239L275 208', '#78e2d7', 1.1, {opacity: .75}),
        line(repeat(11, i => 'M' + (76 + i * 5) + ' ' + (191 + i * 2.5) + 'v13'), '#001624', 2.7),
        line(repeat(23, i => 'M' + (176 + i * 4) + ' ' + (215 - i * .87) + 'v10'), '#426777', 2.2),
        line('M145 227h.1M153 225h.1M161 223h.1', n === 2 ? gold : mint, 4),
        oval(152, 225, 38, 12, paint(n === 2 ? 'amber' : 'aqua'), {opacity: .41}),
    ], {transform: 'translate(0 ' + (23 - 34 * n) + ')'})));
    const crystal = el('g', 'devices-crystal', [
        oval(175, 85, 113, 100, paint('amber'), {opacity: .62}),
        oval(175, 85, 83, 27, 'none', {stroke: gold, 'stroke-width': 1.6, opacity: .56}),
        line('M92 85Q106 113 175 112T258 85', '#fff0c5', 1.6),
        line('M103 72h.01M227 106h.01M249 73h.01', '#fffbd7', 6),
        shape('M175 25L219 82L175 143L131 82Z', paint('brass'), {stroke: '#ffdaa4', 'stroke-width': 1.6}),
        shape('M175 25L173 99L131 82Z', '#ffd888'),
        shape('M175 25L173 99L219 82Z', '#fff2bc'),
        shape('M175 143L173 99L131 82Z', '#ca752c'),
        line('M131 82L173 99L219 82M175 25L173 99L175 143', '#fffce1', 1.7),
        shape('M175 25L173 99L219 82Z', paint('jade'), {class: 'devices-facet'}),
        oval(173, 99, 60, 5, paint('amber')),
        oval(173, 99, 5, 5, '#ffffdc', {'data-hermit-beacon': true}),
    ]);
    return [
        oval(167, 247, 171, 45, paint('shade')),
        oval(176, 238, 162, 42, paint('amber'), {opacity: .28}),
        backplane,
        oval(175, 139, 92, 26, paint('amber')),
        oval(175, 139, 52, 11, '#734631', {stroke: gold, 'stroke-width': 2}),
        oval(175, 139, 45, 8, '#fffacf'),
        shape('M131 139L103 70H242L219 139Z', paint('amber'), {opacity: .82}),
        line(repeat(8, i => 'M' + (141 + i * 10) + ' 137v-' + (24 + i * 7 % 36)), gold, 1, {opacity: .76}),
        oval(175, 90, 172, 140, paint('aqua'), {class: 'devices-forge'}),
        crystal,
        el('g', 'devices-pending', [
            oval(34, 100, 55, 49, paint('amber'), {opacity: .8}),
            shape('M4 77H51L63 89V122H4Z', '#624128', {stroke: gold, 'stroke-width': 2}),
            line('M52 78V90H62M12 92H37M12 100H31M12 108H24', gold, 2),
            oval(56, 116, 17, 17, '#173343', {stroke: gold, 'stroke-width': 2.2}),
            line('M56 105V116L63 121', '#fff4d7', 2.7),
        ]),
    ];
}

function laptop(el) {
    const keyboard = repeat(44, i => {
        const row = Math.floor(i / 11);
        return 'M' + (90 + i % 11 * 17 - row * 12) + ' ' + (178 + i % 11 * 2.8 + row * 7) + 'l14 2.3 -7 4 -14 -2.3Z';
    });
    // The folder and the notebook never leave the screen, even during a
    // return. The separate envelope travels back with the result alone.
    return [
        oval(177, 239, 169, 53, paint('shade')),
        oval(164, 236, 163, 61, paint('aqua'), {opacity: .26}),
        shape('M20 216L222 256L310 201V209L224 266L20 225Z', paint('titanium')),
        shape('M20 216L100 167L310 201L222 256Z', paint('titanium'), {stroke: '#abebdf'}),
        shape(keyboard, '#0a2234', {stroke: '#b2e1e8', 'stroke-width': .52}),
        shape('M116 214L174 225L150 238L92 227Z', '#233c4b', {stroke: '#b3d6d3'}),
        line('M30 221L214 258', '#85e5dc', .8),
        el('g', 'devices-lid', [
            shape('M99 167L81 33Q81 27 89 25L280 51Q288 52 289 60L311 201Z', paint('titanium')),
            shape('M99 167L81 33Q81 27 88 28L276 55Q284 56 285 62L306 201Z', '#07121c', {stroke: '#acc8cb'}),
            shape('M105 160L89 39L279 65L297 191Z', paint('night')),
            el('g', 'devices-directory', [
                oval(191, 117, 102, 79, paint('aqua'), {opacity: .39}),
                shape('M132 82L162 87L174 98L236 107L244 160L140 143Z', '#246776', {stroke: '#87e2d4'}),
                shape('M158 72L201 79L216 97L223 144L166 135Z', '#fff6cb'),
                line('M170 91L202 96M172 99L207 104M172 107L200 111', '#3c7280', 2.5),
                shape('M140 143L153 108L257 124L244 160Z', paint('jade'), {stroke: '#c7fff0'}),
                line('M185 128L211 132M184 134L199 136', '#0c555a', 3),
            ]),
            el('g', 'devices-disconnected', [
                oval(193, 116, 67, 47, paint('red'), {opacity: .38}),
                line('M157 99Q193 73 231 112M169 114Q192 97 220 123M182 129Q194 120 206 134M193 143h.1M154 75L232 155',
                    coral, 5),
            ]),
            el('g', 'devices-accepted', [
                oval(241, 132, 26, 26, '#083d3d', {stroke: mint, 'stroke-width': 2.6}),
                line('M228 132L238 142L255 121', mint, 5),
            ]),
        ]),
    ];
}

function desktop(el) {
    return [
        oval(187, 238, 166, 50, paint('shade')),
        oval(183, 235, 166, 53, paint('aqua'), {opacity: .27}),
        shape('M217 81L277 73L331 91V225L266 236L217 220Z', paint('shell'), {stroke: '#9cdbdb'}),
        shape('M267 105L331 91V225L267 236Z', paint('night'), {stroke: '#7199ac'}),
        line(repeat(14, i => 'M279 ' + (153 + 4 * i) + 'l41 -8'), '#4e7689', 1.9),
        line('M284 119h.1M293 117h.1', mint, 4),
        shape('M104 238L179 223L227 240L142 257Z', paint('titanium'), {stroke: '#a5d4d5'}),
        shape('M142 180L177 176V235L142 242Z', paint('shell'), {stroke: '#7096ab'}),
        shape('M33 69L258 31L267 35V184L43 226L33 219Z', paint('titanium'), {stroke: '#a6ced4'}),
        shape('M33 69L258 31V178L33 219Z', '#071623', {stroke: '#99d5d8'}),
        shape('M42 78L250 43V160L42 197Z', paint('night')),
        line('M137 192L153 189', mint, 1.3),
        el('g', 'devices-copy', [
            oval(143, 119, 98, 70, paint('aqua'), {opacity: .39}),
            line('M85 146L118 101L158 145L191 87L213 118M85 146L158 145M118 101L191 87M118 101L213 118', mint, 1.7),
            line('M85 146h.1M118 101h.1M158 145h.1M191 87h.1M213 118h.1', '#bafff2', 10),
            el('g', 'devices-import', [
                line('M118 101L157 82L191 87M157 82L158 145', gold, 2.1),
                oval(157, 82, 40, 44, paint('amber')),
                shape('M157 65L168 82L157 97L146 82Z', '#ffe69b', {stroke: '#fff5d5'}),
            ]),
        ]),
    ];
}

// Unit path lengths let one scroll coordinate move both the travelling
// light and its wake, whichever projection is visible. A request travels
// towards the host first. The bright response then goes back to its reader.
function cables(el, narrow) {
    const curves = narrow ? [
        'M500 224C145 152 112 394 242 645', 'M500 224C855 152 888 394 758 645',
    ] : [
        'M500 322C364 452 349 -19 172 446', 'M500 322C636 452 651 -19 828 446',
    ];
    const link = (i, name, color) => {
        const track = (part, width) => el('path', 'devices-' + part, [], {
            d: curves[i], fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', pathLength: 1,
        });
        return el('g', 'devices-transfer devices-' + name, [
            track('aura', 21), track('tail', 5), track('signal', 12),
        ], {'data-reader': i ? 'desktop' : 'laptop'});
    };
    return el('svg', 'devices-cables devices-' + (narrow ? 'tall' : 'wide'), [
        ...curves.map(d => line(d, mint, 2.2, {opacity: .24})),
        link(0, 'seek', mint), link(1, 'seek', mint),
        link(0, 'receive', mint), link(1, 'receive', mint),
        link(0, 'assign', gold), link(0, 'report', gold),
        link(1, 'refresh', mint), link(1, 'distribute', gold),
    ], {viewBox: '0 0 1000 1000', preserveAspectRatio: 'none', 'aria-hidden': true});
}

function floor(el) {
    const circuit = repeat(24, i => {
        const x = (i - 12) * 60;
        return 'M' + (500 + x) + ' 570l' + x * .5 + ' 480';
    });
    const dust = repeat(190, i => {
        const x = 500 + Math.round(490 * Math.sin(i * 6.18));
        const y = 505 + Math.round(303 * Math.cos(i * 5.61));
        return 'M' + x + ' ' + y + 'h.1';
    });
    return el('svg', 'devices-floor', [
        materials(el),
        oval(500, 684, 690, 384, paint('aqua'), {opacity: .12}),
        line(circuit, '#5faed3', 1, {opacity: .15}),
        ...[1, 2, 3, 4].map(i => oval(500, 600, 115 * i, 53 * i, 'none', {
            stroke: i === 2 ? gold : mint, 'stroke-width': i === 2 ? 2.2 : 1, opacity: .21,
        })),
        line(dust, '#fffbe0', 2.4, {opacity: .48}),
    ], {viewBox: '0 0 1000 1000', preserveAspectRatio: 'none', 'aria-hidden': true});
}

export function renderDevices({element: el, labels}) {
    if (!required.every(key => typeof labels?.[key] === 'string' && labels[key].trim())) return null;
    const line = (tag, key) => el(tag, 'devices-' + key, [labels[key]]);
    const machine = (key, draw, states) => el('div', 'devices-machine devices-unit-' + key, [
        el('dt', 'devices-' + key, [
            el('svg', 'devices-object', draw(el), {viewBox: '0 0 350 280', 'aria-hidden': true}),
            el('span', 'devices-name', [labels[key]]),
        ]),
        el('dd', 'devices-status', states.map(state => line('span', state))),
    ]);
    return el('figure', 'hermit-devices', [
        line('h2', 'title'),
        el('div', 'devices-field', [
            el('div', 'devices-world', [
                floor(el), cables(el, false), cables(el, true),
                el('dl', 'devices-machines', [
                    machine('server', server, ['shared', 'only', 'waiting', 'merge']),
                    machine('laptop', laptop, ['local', 'offline', 'claim', 'result']),
                    machine('desktop', desktop, ['pull', 'sync']),
                ]),
            ]),
        ]),
        el('figcaption', 'devices-story', [
            line('p', 'syncNote'), line('p', 'workNote'), line('p', 'returnNote'),
        ]),
    ]);
}
