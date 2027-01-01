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
 * @fileoverview Two journeys viewed as stops, line states and adjustable transfer costs.
 */

function journeys(project, locale) {
    const {changeMinutes: change, directMinutes: direct} = project.journey ?? {};
    if (!Number.isSafeInteger(change) || !Number.isSafeInteger(direct) ||
        change <= 0 || direct <= change || !Number.isSafeInteger(direct * 2)) return null;
    const lang = locale.replace('_', '-');
    return {change, direct, lang, format: new Intl.NumberFormat(lang, {style: 'unit', unit: 'minute'}).format};
}

function network(el, trips) {
    const track = (d, extra = '') => el('path', extra ? 'route-track ' + extra : 'route-track', [], {d});
    const stop = (cx, cy, r = 5) => el('circle', 'route-stop', [], {cx, cy, r});
    const label = (y, value) => el('text', 'route-time', [trips.format(value)], {x: 300, y});
    const diagram = (context, change, direct, endpoints = []) => el('svg', 'route-network', [
        ...context,
        el('g', 'route-change', [...change, label(48, trips.change)]),
        el('g', 'route-direct', [...direct, label(306, trips.direct)]),
        ...endpoints,
    ], {viewBox: '0 0 600 320', role: 'img', 'aria-label': trips.alt});

    const endpoints = [stop(48, 174, 16), stop(48, 174), stop(552, 174, 16), stop(552, 174)];
    return diagram([
        el('g', 'route-context', [
            track('M0 54H160L342 236H600 M84 0V320 M0 256H256L512 0 M510 0V320'),
            track('M0 140H210L390 320 M202 0V106L4 304 M306 0L600 294 M436 0V320'),
            track('M0 288H442L600 130 M0 92H600 M128 0V320 M0 200H600'),
        ]),
    ], [
        track('M48 174H116Q128 174 141 161L198 104Q210 92 234 92H300'),
        track('M300 92H390Q408 92 421 105L478 162Q490 174 506 174H552', 'route-next'),
        stop(110, 174), stop(172, 130), stop(234, 92), stop(390, 92), stop(452, 136),
        stop(300, 92, 11), stop(300, 92, 19),
    ], [
        track('M48 174L116 242Q128 254 146 254H454Q472 254 484 242L552 174'),
        stop(146, 254), stop(224, 254), stop(300, 254, 10), stop(376, 254), stop(454, 254),
    ], endpoints);
}

export function preview({project, copy, locale, element}) {
    const trips = journeys(project, locale);
    if (!trips || !copy.preview?.alt) return null;
    return element('div', 'projects__visual route-preview', [
        network(element, {...trips, alt: copy.preview.alt}),
    ], {lang: trips.lang});
}

// Both passengers leave on the same line. Only the upper branch requires a walk.
function atlas(el, trips, demo) {
    const track = (d, name = 'route-track') => el('path', name, [], {d});
    const stop = (cx, cy, r = 6) => el('circle', 'route-stop', [], {cx, cy, r});
    const arrow = (x, y) => el('path', 'route-arrow', [], {d: 'M-6 -8L3 0L-6 8', transform: 'translate(' + x + ' ' + y + ')'});
    const label = (x, y, text, name = '') => el('text', 'route-label ' + name, [text], {x, y});
    const branch = (trip, d, nodes) => el('g', 'route-' + trip, [
        track(d, 'route-hit'), track(d), ...nodes,
    ], {'data-line': trip});
    return el('svg', 'route-atlas', [
        el('g', 'route-zoom', [
            el('g', 'route-context', [
                track('M-20 82H80L290 292H680 M100 -10V100L380 380 M264 -10V350 M432 0V142L640 350'),
                track('M0 304H120L450 -26 M0 128H450L660 -82 M40 0V330 M510 0V330 M0 230H640'),
                track('M0 32H168L464 328 M376 0V320 M0 268H478L658 88 M568 0V330'),
            ]),
            el('rect', 'route-zone', [], {x: 288, y: 80, width: 64, height: 160, rx: 32}),
            branch('change', 'M54 178L110 122Q122 110 140 110H320', [
                stop(140, 110), stop(240, 110), arrow(188, 110),
                track('M320 110V210', 'route-track route-walk'), stop(320, 110, 13),
                track('M311 155L320 165L329 155', 'route-direction'),
                label(168, 70, trips.format(trips.change), 'route-overview'),
                label(226, 96, demo.change, 'route-detail'),
            ]),
            branch('direct', 'M54 178L124 248Q136 260 152 260H188Q204 260 216 248L242 222Q254 210 270 210H320', [
                stop(156, 260), stop(234, 230), arrow(285, 210),
                label(154, 306, trips.format(trips.direct), 'route-overview'),
            ]),
            el('g', 'route-shared', [
                track('M320 210H422Q438 210 450 198L496 152Q508 140 526 140H586'),
                stop(320, 210, 13), stop(400, 210), arrow(362, 210), stop(474, 174), stop(526, 140),
                label(402, 245, demo.stay, 'route-detail'),
            ]),
            el('g', 'route-overview', [
                stop(54, 178, 15), stop(54, 178, 4), stop(586, 140, 15), stop(586, 140, 4),
                label(60, 132, demo.start), label(538, 100, demo.end),
            ]),
        ]),
    ], {viewBox: '0 0 640 340', role: 'img',
        'aria-label': [demo.start, demo.change, trips.format(trips.change), demo.direct, trips.format(trips.direct), demo.end].join(' · ')});
}

function comparison(trips, penalty) {
    const cost = trips.change + penalty;
    const sum = [trips.change, '+', penalty, '=', trips.format(cost)];
    if (cost !== trips.direct) sum.push(cost < trips.direct ? '<' : '>', trips.format(trips.direct));
    return sum.join(' ');
}

export function render({project, copy, locale, element: el, path}) {
    const trips = journeys(project, locale);
    const {story, demo} = copy;
    const keys = ['change', 'direct', 'penalty', 'cost', 'best', 'tie', 'transfer', 'stay', 'start', 'end', 'compare'];
    if (!trips || !Array.isArray(story) || story.length !== 3 ||
        !keys.every(key => typeof demo?.[key] === 'string' && demo[key].trim())) return null;
    const prefix = 'project-' + project.slug + '-';
    const gap = trips.direct - trips.change;
    const link = (index, label) => el('a', 'projects__chapter-link route-link', [label], {
        href: path + '#' + prefix + index,
    });
    const anchor = index => ({id: prefix + index, tabindex: -1});
    const map = el('figure', 'route-map', [
        el('div', 'route-window', [
            atlas(el, trips, demo),
            el('button', 'route-station', [demo.transfer], {type: 'button', 'aria-pressed': 'false'}),
        ]),
        el('div', 'route-options', ['change', 'direct'].map(trip =>
            el('button', 'route-option', [
                el('span', 'route-name', [demo[trip]]), el('strong', 'route-duration', [trips.format(trips[trip])]),
            ], {type: 'button', 'data-trip': trip, 'aria-pressed': String(trip === 'change')}),
        ), {role: 'group', 'aria-label': demo.compare}),
    ], {'aria-label': demo.compare});
    const controls = el('div', 'route-experiment', [
        el('label', 'route-penalty', [demo.penalty], {for: prefix + 'cost'}),
        el('input', 'route-cost', [], {
            type: 'range', min: 0, max: gap * 2, value: 0, id: prefix + 'cost',
            'aria-describedby': prefix + '1-body', 'aria-valuetext': trips.format(0),
        }),
        el('div', 'route-scale', [0, gap, gap * 2].map(value =>
            el('span', 'route-tick', [trips.format(value)]),
        ), {'aria-hidden': 'true'}),
        el('output', 'route-result', [
            el('span', 'route-caption', [demo.cost]),
            el('strong', 'route-math', [comparison(trips, 0)]),
            el('span', 'route-verdict', [demo.best + ' · ' + demo.change]),
        ], {for: prefix + 'cost'}),
    ]);
    return el('div', 'projects__chapters route-study', [
        map,
        el('div', 'route-notes', [
            el('section', 'projects__chapter route-section', [
                el('h2', 'route-heading', [story[0].heading]),
                controls,
                el('p', 'route-body', [story[0].body], {id: prefix + '1-body'}),
            ], anchor(1)),
            el('dl', 'projects__chapter route-section route-key', [
                el('dt', 'route-heading', [link(2, story[1].heading)]),
                el('dd', 'route-body', [
                    story[1].body,
                    el('button', 'route-inspect', [demo.transfer], {type: 'button'}),
                ]),
            ], anchor(2)),
            el('aside', 'projects__chapter route-section route-question', [
                el('p', 'route-body', [
                    el('strong', 'route-heading', [link(3, story[2].heading)]),
                    ' ', story[2].body,
                ]),
                link(1, demo.compare),
            ], anchor(3)),
        ]),
    ], {lang: trips.lang, 'data-trip': 'change', 'data-best': 'change',
        'data-change': trips.change, 'data-direct': trips.direct,
        'data-best-label': demo.best, 'data-tie': demo.tie, 'data-compare': demo.compare, 'data-transfer': demo.transfer});
}

export function mount(root, {signal}) {
    const study = root.querySelector('.route-study');
    if (!study || signal.aborted) return;
    const buttons = [...study.querySelectorAll('.route-option')];
    const slider = study.querySelector('.route-cost');
    const station = study.querySelector('.route-station');
    const inspect = study.querySelector('.route-inspect');
    const trips = journeys({journey: {
        changeMinutes: Number(study.dataset.change), directMinutes: Number(study.dataset.direct),
    }}, study.lang);

    function select(name) {
        study.dataset.trip = name;
        for (const button of buttons) {
            button.setAttribute('aria-pressed', String(button.dataset.trip === name));
        }
    }
    function zoom(open) {
        study.dataset.zoom = String(open);
        station.setAttribute('aria-pressed', String(open));
        station.textContent = open ? study.dataset.compare : study.dataset.transfer;
        inspect.textContent = station.textContent;
    }
    function update() {
        const penalty = slider.valueAsNumber;
        const difference = trips.change + penalty - trips.direct;
        const best = difference === 0 ? 'both' : difference < 0 ? 'change' : 'direct';
        study.dataset.best = best;
        if (best !== 'both') select(best);
        slider.setAttribute('aria-valuetext', trips.format(penalty));
        study.querySelector('.route-math').textContent = comparison(trips, penalty);
        study.querySelector('.route-verdict').textContent = best === 'both' ? study.dataset.tie :
            study.dataset.bestLabel + ' · ' + buttons.find(b => b.dataset.trip === best).querySelector('.route-name').textContent;
    }
    for (const button of buttons) {
        button.addEventListener('click', () => select(button.dataset.trip), {signal});
    }
    for (const line of study.querySelectorAll('[data-line]')) {
        line.addEventListener('click', () => select(line.dataset.line), {signal});
    }
    const toggle = () => zoom(study.dataset.zoom !== 'true');
    station.addEventListener('click', toggle, {signal});
    study.querySelector('.route-zone').addEventListener('click', toggle, {signal});
    inspect.addEventListener('click', () => {
        toggle();
        station.focus({preventScroll: true});
        // On short screens the map scrolls with the text. Align its top below the project bar.
        study.querySelector('.route-map').scrollIntoView({block: 'start'});
    }, {signal});
    slider.addEventListener('pointerdown', event => event.stopPropagation(), {signal});
    slider.addEventListener('input', update, {signal});
    zoom(false);
    update();
}
