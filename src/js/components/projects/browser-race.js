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
 * @fileoverview A simulated race between photo detail results and the latest selection.
 */

import { isNonEmptyString } from '../../util/type.js';

const labels = ['choices', 'raw', 'guard', 'sent', 'received',
    'pending', 'waiting', 'late', 'current', 'ignored', 'shown', 'simulation'];

export function render({element: el, section, locale, title}) {
    const {scenes, labels: copy} = section ?? {};
    if (!Array.isArray(scenes) || scenes.length !== 3 ||
        !scenes.every(scene => isNonEmptyString(scene?.name) && isNonEmptyString(scene.src)) ||
        !labels.every(key => isNonEmptyString(copy?.[key]))) return null;

    const button = (name, index) => el('button', 'amber-race__pick', [name], {
        type: 'button',
        'aria-pressed': String(index === 2),
    });
    const lane = (title, active, verdict) => el('div', 'amber-race__lane', [
        ...scenes.map(({src}, i) => el('img', 'amber-race__image', [], {
            src, alt: '', draggable: 'false', loading: 'lazy', decoding: 'async', 'data-visible': String(i === active),
        })),
        el('span', 'amber-race__method', [title]),
        el('strong', 'amber-race__name', [scenes[active].name]),
        el('span', 'amber-race__verdict', [verdict]),
    ]);
    const names = scenes.map(scene => scene.name);
    const row = (caption, values) => el('dl', 'amber-race__row', [
        el('dt', 'amber-race__caption', [caption]),
        el('dd', 'amber-race__sequence', [values.join(' → ')]),
    ]);
    return el('div', 'amber-race', [
        el('header', 'amber-race__controls', [
            ...(title ? [title] : []),
            el('div', 'amber-race__choices', names.map(button),
                {role: 'group', 'aria-label': copy.choices}),
        ]),
        el('div', 'amber-race__stage', [
            lane(copy.raw, 0, copy.late),
            lane(copy.guard, 2, copy.ignored),
        ]),
        el('div', 'amber-race__log', [
            row(copy.sent, names),
            row(copy.received, [...names].reverse()),
            el('small', 'amber-race__note', [copy.simulation]),
        ]),
        ...(section.body ? [el('aside', 'amber-race__explanation', [section.body])] : []),
        el('span', 'amber-race__reader', [], {role: 'status', 'aria-atomic': 'true'}),
    ], {lang: locale.replace('_', '-'), 'data-race-labels': JSON.stringify(copy)});
}

/** Reverse the order deliberately. Both views receive exactly the same events. */
export function mount(root, {signal}) {
    if (signal.aborted) return;
    const copy = JSON.parse(root.dataset.raceLabels);
    const choices = [...root.querySelectorAll('.amber-race__pick')];
    const lanes = [...root.querySelectorAll('.amber-race__lane')];
    const [sent, received] = root.querySelectorAll('.amber-race__sequence');
    const reader = root.querySelector('.amber-race__reader');
    const names = choices.map(button => button.textContent);
    let timer;
    let requests = [];
    let results = [];

    root.addEventListener('error', event => {
        if (event.target.matches('.amber-race__image')) event.target.hidden = true;
    }, {capture: true, signal});
    for (const image of root.querySelectorAll('.amber-race__image')) {
        if (image.complete && !image.naturalWidth) image.hidden = true;
    }

    function show(lane, index, verdict) {
        lane.querySelectorAll('img').forEach((image, i) => {
            image.dataset.visible = String(index === i);
        });
        lane.querySelector('.amber-race__name').textContent = names[index];
        lane.querySelector('.amber-race__verdict').textContent = verdict;
    }

    function pending(index, value) {
        const button = choices[index];
        if (value) button.setAttribute('aria-label', names[index] + ' · ' + copy.pending);
        else button.removeAttribute('aria-label');
    }

    // A project switch may reuse this DOM after its previous mount was aborted.
    delete root.dataset.running;
    reader.textContent = '';
    choices.forEach((button, i) => {
        pending(i, false);
        button.setAttribute('aria-pressed', String(i === choices.length - 1));
    });
    show(lanes[0], 0, copy.late);
    show(lanes[1], choices.length - 1, copy.ignored);
    sent.textContent = names.join(' → ');
    received.textContent = [...names].reverse().join(' → ');

    function finish() {
        clearTimeout(timer);
        timer = undefined;
        delete root.dataset.running;
    }

    function receive() {
        // Compare request positions, not scene names: A → B → A is three choices.
        const position = requests.length - results.length - 1;
        const index = requests[position];
        const latest = results.length === 0;
        results.push(index);
        if (!requests.slice(0, position).includes(index)) pending(index, false);
        received.textContent = results.map(i => names[i]).join(' → ');
        show(lanes[0], index, latest ? copy.shown : copy.late);
        if (latest) show(lanes[1], index, copy.current);
        else lanes[1].querySelector('.amber-race__verdict').textContent = copy.ignored;
        reader.textContent = [copy.received, names[index], ...lanes.flatMap(lane =>
            [...lane.querySelectorAll('span, strong')].map(node => node.textContent))].join(' · ');
        if (position) timer = setTimeout(receive, 1050);
        else finish();
    }

    function select(index) {
        clearTimeout(timer);
        if (!requests.length) {
            choices.forEach((_, i) => pending(i, false));
            results = [];
            received.textContent = '…';
            for (const lane of lanes) lane.querySelector('.amber-race__verdict').textContent = copy.waiting;
        }
        requests.push(index);
        pending(index, true);
        sent.textContent = requests.map(i => names[i]).join(' → ');
        choices.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
        root.dataset.running = 'true';
        reader.textContent = [copy.sent, names[index], copy.waiting].join(' · ');
        timer = setTimeout(receive, 1350);
    }

    choices.forEach((button, index) => button.addEventListener('click', () => {
        if (timer === undefined || results.length || requests.length === choices.length) requests = [];
        select(index);
    }, {signal}));
    signal.addEventListener('abort', () => clearTimeout(timer), {once: true});
}
