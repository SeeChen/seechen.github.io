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
 * @fileoverview Amber's local replay of two paths to the same article fragment.
 */

import { articleHref } from '../../util/article-link.js';
import { isNonEmptyString } from '../../util/type.js';

const modes = ['direct', 'inside'];
const fields = ['Mark', 'Status', 'Response', 'Runtime', 'Route', 'Target'];
const identifier = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The same signal crosses the display and contracts into the article's anchor. */
function signalLines(element) {
    const lines = [];
    for (let i = -9; i <= 9; i++) {
        const y = i * 13;
        const d = 'M-10 ' + (160 + y) + ' C240 ' + (160 - y * 1.8) +
            ' 310 ' + (160 + y * 2.1) + ' 600 160 S950 ' + (160 + y * 1.5) + ' 1210 ' + (160 - y);
        lines.push(element('path', i ? 'amber-links__line' : 'amber-links__pulse', [], {d, pathLength: 1}));
    }
    return element('svg', 'amber-links__signal', lines, {
        viewBox: '0 0 1200 320', preserveAspectRatio: 'none', 'aria-hidden': 'true',
    });
}

export function render({element, section, locale, title}) {
    const {example, labels} = section ?? {};
    if (!example || !labels ||
        ![example.slug, example.collection, example.fragment].every(id => isNonEmptyString(id) && identifier.test(id)) ||
        ![example.title, example.anchor, example.excerpt, labels.replay, labels.open, labels.target].every(isNonEmptyString) ||
        !modes.every(mode => isNonEmptyString(labels[mode]) &&
            fields.every(field => isNonEmptyString(labels[mode + field])))) return null;

    const path = articleHref({id: example.collection}, example);
    const fragment = '#' + example.fragment;
    const step = (title, detail) => element('li', 'amber-links__step', [
        element('strong', 'amber-links__event', [title]),
        element('span', 'amber-links__detail', [detail]),
    ]);
    const choice = mode => element('button', 'amber-links__choice', [labels[mode]], {
        type: 'button', 'data-mode': mode, 'aria-pressed': 'false',
    });
    const track = mode => element('ol', 'amber-links__track', [
        step(labels[mode + 'Status'], labels[mode + 'Response']),
        step(labels[mode + 'Runtime'], labels[mode + 'Route']),
        step(labels.target, labels[mode + 'Target']),
    ], {'data-track': mode, hidden: mode !== modes[0]});
    const mark = mode => element('div', 'amber-links__mark',
        Array.from(labels[mode + 'Mark'], glyph => element('span', 'amber-links__glyph', [glyph])),
        {'data-track': mode, 'aria-hidden': 'true', hidden: mode !== modes[0]});

    return element('div', 'amber-links', [
        element('div', 'amber-links__bar', [
            element('span', 'amber-links__replay', [labels.replay]),
            element('a', 'amber-links__open', [labels.open], {
                href: path + fragment, target: '_blank', rel: 'noopener noreferrer',
            }),
        ]),
        element('a', 'amber-links__url', [
            path, element('span', 'amber-links__hash', [fragment]),
        ], {dir: 'ltr', href: path + fragment, target: '_blank', rel: 'noopener noreferrer'}),
        element('div', 'amber-links__stage', [
            signalLines(element),
            ...modes.map(mark),
            element('div', 'amber-links__article', [
                element('p', 'amber-links__title', [example.title]),
                element('strong', 'amber-links__anchor', [example.anchor]),
                element('p', 'amber-links__excerpt', [example.excerpt]),
            ]),
        ]),
        element('div', 'amber-links__actions', modes.map(choice), {role: 'group', 'aria-label': labels.replay}),
        element('div', 'amber-links__record', modes.map(track), {'aria-live': 'polite', 'aria-atomic': 'true'}),
        ...(title ? [element('aside', 'amber-links__answer', [
            title,
            element('p', 'amber-links__explanation', [section.body]),
        ])] : []),
    ], {lang: locale.replace('_', '-')});
}

/** Replay only. The document, address and history of the surrounding project stay untouched. */
export function mount(root, {signal}) {
    if (!root || signal.aborted) return;
    const choices = root.querySelectorAll('.amber-links__choice');
    const tracks = root.querySelectorAll('[data-track]');
    function select(mode) {
        root.removeAttribute('data-playing');
        for (const node of tracks) node.hidden = node.dataset.track !== (mode ?? modes[0]);
        for (const button of choices) {
            button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
        }
        if (!mode) return;
        // Flush the previous run before replaying the same choice. No pending timers or callbacks.
        void root.offsetWidth;
        root.setAttribute('data-playing', mode);
    }
    select(null);
    for (const button of choices) {
        button.addEventListener('click', () => select(button.dataset.mode), {signal});
    }
    signal.addEventListener('abort', () => select(null), {once: true});
}
