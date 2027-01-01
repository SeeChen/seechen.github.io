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
 * @fileoverview A single physical letter carries the evidence across a lease change.
 */

const required = [
    'title', 'first', 'second', 'interrupted', 'sent', 'lease', 'takeover', 'checked',
    'record', 'operation', 'recipient', 'version', 'once', 'retry', 'pause', 'pending',
];

export function renderDispatch({element, labels}) {
    if (!required.every(key => typeof labels?.[key] === 'string' && labels[key].trim())) return null;
    const el = (tag, part, children, props) => element(tag, 'dispatch-' + part, children, props);
    const text = (tag, key) => el(tag, key, [labels[key]]);
    const art = (part, children = []) => el('i', part, children, {'aria-hidden': 'true'});
    const voice = (device, event, message) => el('div', 'voice', [
        text('dt', device),
        el('dd', 'account', [text('strong', event), text('p', message)]),
    ]);

    const device = (kind, key) => art(kind, [
        art('screen', [art('identity', [labels[key]]), art('status')]),
        art('base'),
    ]);
    // A single send record stays in the same envelope throughout the shot.
    const receipt = el('div', 'receipt', [
        text('small', 'record'),
        el('div', 'match', [text('b', 'operation'), text('span', 'recipient'), text('span', 'version')]),
        el('div', 'verdict', [text('strong', 'once'), text('span', 'retry')]),
    ]);
    const letter = el('div', 'letter', [
        art('lining'), receipt, art('folds'), art('pocket'),
        art('seal', [art('imprint')]),
    ]);
    return element('div', 'hermit-dispatch', [
        text('h2', 'title'),
        el('figure', 'handoff', [
            el('div', 'story', [
                el('dl', 'sender', [voice('first', 'interrupted', 'sent')]),
                text('small', 'lease'),
                el('dl', 'receiver', [voice('second', 'takeover', 'checked')]),
            ]),
            el('div', 'exposure', [
                art('dust'), art('ribbon'), device('laptop', 'first'), device('desktop', 'second'),
                letter, art('signal'),
            ]),
            el('figcaption', 'exception', [text('strong', 'pause'), text('span', 'pending')]),
        ]),
    ]);
}
