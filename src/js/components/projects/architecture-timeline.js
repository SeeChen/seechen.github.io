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
 * @fileoverview Read-only Hermit presentation about wording, independent review and handoff evidence.
 */

// All illustration coordinates are local. Repeated deep links and adjacent
// copies of a chapter never share SVG ids, masks or drawing state.
function drawing(make, name, box, children) {
    return make('svg', name, children, {viewBox: box, preserveAspectRatio: name === 'seal' || name === 'envelope' ? 'xMidYMid meet' : 'none', 'aria-hidden': 'true', focusable: 'false'});
}

function stroke(make, d, color, width = 1, fill = 'none', name = 'etch') {
    return make('path', name, [], {d, fill, stroke: color, 'stroke-width': width});
}

// Three cut gold facets identify the same brief on paper, at the tear and in storage.
function seal(make) {
    return drawing(make, 'seal', '-25 -25 50 50', [
        stroke(make, 'M0 -24L21 -12V12L0 24L-21 12V-12Z', '#ffd680', 1.4, '#253932'),
        stroke(make, 'M-11 -6L0 -12L11 -6L0 0Z M-11 0L0 6L11 0 M-11 6L0 12L11 6', '#ffdb98', 3),
    ]);
}

function envelope(make) {
    const leaf = make('g', 'leaf', [
        stroke(make, 'M108 174V23H372V174L240 255Z', '#fff4d5', 2, '#eadfc5'),
        stroke(make, 'M119 179V34H361V179', '#ae8f60'),
        stroke(make, 'M137 59H196M284 59H343M137 156H343M137 165H246', '#94764b', 2),
        stroke(make, 'M139 126L174 101L195 111L235 87L266 104L286 96L337 126Z', '#40615a', 1, '#a3b8a1'),
        stroke(make, 'M139 126L174 109L219 122L246 103L264 112L289 91L337 126Z', '#23423f', 1, '#355e55'),
        stroke(make, 'M138 134H341M138 139H284', '#346553', 2),
        stroke(make, 'M240 44L252 51V65L240 72L228 65V51Z', '#b18a50', 1, '#233d36'),
        stroke(make, 'M234 54L240 57L246 54M234 58L240 61L246 58M234 62L240 65L246 62', '#ffd687', 1.7),
    ]);
    return drawing(make, 'envelope', '0 0 480 355', [
        stroke(make, 'M58 137L240 6L422 137V334H58Z', '#beae80', 2, '#173f3f'),
        stroke(make, 'M64 138L240 15L416 138', '#588b7e', 3),
        leaf,
        stroke(make, 'M58 138L240 250L422 138V334H58Z', '#bbebce', 2, '#25645c'),
        stroke(make, 'M422 138L240 250L422 334Z', '#92c6ae', 1, '#174843'),
        stroke(make, 'M58 334L211 231L240 250L269 231L422 334Z', '#93bca4', 1, '#113a39'),
        stroke(make, 'M58 334L216 224Q240 208 264 224L422 334Z', '#c2ddbb', 1.5, '#21534c'),
        stroke(make, 'M84 326L222 231Q240 219 258 231L396 326Z', '#659688'),
        stroke(make, 'M209 243A31 31 0 1 0 271 243A31 31 0 1 0 209 243Z', '#822c24', 3, '#9b382e'),
        stroke(make, 'M214 239A26 26 0 1 0 266 239A26 26 0 1 0 214 239Z', '#ff997a', 3, '#c94e3d'),
        stroke(make, 'M229 237V232A11 11 0 0 1 251 232V237M227 237H253V254H227Z', '#ffdec0', 3),
    ]);
}

// The last conducting strand breaks off before reaching the obsolete file.
function signal(make, broken = false) {
    const strands = () => Array.from({length: 7}, (_, i) => {
        const y = 60 + (i - 3) * 14;
        return stroke(make, `M0 ${y}C135 ${y} 160 ${120 - y} 300 60S420 ${y} 500 60`,
            i === 3 ? '#ffe3a1' : '#eabc73', i === 3 ? 2 : .65, 'none', i === 3 ? 'core' : 'ray');
    });

    return drawing(make, 'signal', '0 0 1000 120', [
        ...strands(),
        broken ? stroke(make, 'M540 60H990', '#fd9180', 2, 'none', 'broken')
            : make('g', 'echo', strands(), {transform: 'translate(1000 0) scale(-1 1)'}),
    ]);
}

function rupture(make) {
    const seam = 'M0 42L72 45L85 38L119 46L173 46L185 53L253 40L276 48L352 39L389 49L413 45L472 52L516 40L535 46L598 41L626 46L643 42L700 49L762 38L794 42L866 38L897 44L916 39L950 47L1000 43';
    return drawing(make, 'rupture', '0 0 1000 92', [
        stroke(make, seam + 'V0H0Z', '#fbe4bd', 1, '#ede1c8'),
        stroke(make, seam, '#ff866e', 3, 'none', 'fault'),
        stroke(make, 'M414 60L437 67L433 55Z M531 68L526 49L561 57Z M578 74L587 63L598 65Z M321 56L341 51L337 61Z', '#ffc398', 1, '#ecab79', 'shards'),
    ]);
}

/** Both versions converge on one unchanged authorization decision. */
function mouth(make, text) {
    const draft = (style, message) => make('div', 'draft', [
        make('span', 'voice', [text(style)]),
        make('blockquote', 'reply', [text(message)]),
    ]);
    return make('figure', 'conversation', [
        draft('brief', 'shortDraft'),
        draft('detail', 'longDraft'),
        make('div', 'dispatch', [signal(make), envelope(make), make('strong', 'pending', [text('pending')])]),
        make('figcaption', 'lesson', [text('voiceRule')]),
    ]);
}

/** The corrected line follows the evidence used by the reviewer. */
function review(make, text) {
    const finding = (label, detail) => make('div', 'finding', [
        make('dt', 'caption', [text(label)]),
        make('dd', 'finding-text', [text(detail)]),
    ]);
    return make('figure', 'proof', [
        make('blockquote', 'amendment', [
            make('span', 'caption', [text('claim')]),
            make('del', 'strike', [text('mistake')]),
            rupture(make),
        ]),
        seal(make),
        make('dl', 'margin', [finding('artifact', 'file'), finding('evidence', 'logEvidence')]),
        make('figcaption', 'correction', [make('ins', 'ink', [text('correction')])]),
    ]);
}

/** An interrupted write leaves the second document one version behind. */
function records(make, text) {
    const file = (kind, name, status, value) => make('div', kind, [
        seal(make),
        make('code', 'filename', [text(name)]),
        make('strong', 'version', [text(status)]),
        make(kind === 'plan' ? 'del' : 'span', 'filetext', [text(value)]),
    ]);
    return make('figure', 'handover', [
        file('state', 'stateFile', 'current', 'stateText'),
        make('div', 'break', [signal(make, true), make('span', 'interruption', [text('interrupted')])]),
        file('plan', 'planFile', 'stale', 'planText'),
        make('figcaption', 'lesson', [text('resolution')]),
    ]);
}

const chapters = {mouth, review, records};

export function renderTimeline({element, labels, section}) {
    const {scene, heading} = section || {};
    if (!labels || !Object.hasOwn(chapters, scene) || typeof heading !== 'string' || !heading.trim()) return null;

    const make = (tag, name, children, props) => element(tag, 'hermit-timeline__' + name, children, props);
    let complete = true;
    const text = key => {
        const value = labels[key];
        if (typeof value === 'string' && value.trim()) return value;
        complete = false;
        return '';
    };
    const content = [make('h2', 'heading', [heading]), chapters[scene](make, text)];
    return complete ? element('div', 'hermit-timeline', content, {'data-timeline': scene}) : null;
}
