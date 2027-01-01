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
 * @fileoverview Markdown rendering for the shared article and About prose views.
 */

import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';
import { parseBlocks } from './markdown/blocks.js';
import { inline } from './markdown/inline.js';
import { markdownBody, node, textOf } from './markdown/syntax.js';

function allocateId(context, base) {
    const id = context.prefix + base;
    let next = context.ids.get(id) || 1;
    let result = next === 1 ? id : id + '-' + next;
    while (context.ids.has(result)) result = id + '-' + ++next;
    context.ids.set(id, next + 1);
    if (result !== id) context.ids.set(result, 2);
    return result;
}

function noteReference(context, key) {
    if (!context.notes.has(key)) return;
    if (!context.used.has(key)) {
        const number = String(context.used.size + 1);
        context.used.set(key, {number, id: allocateId(context, 'fn-' + number), returns: []});
    }
    const note = context.used.get(key);
    const from = allocateId(context, 'fnref-' + note.number);
    note.returns.push(from);
    return node('sup', [node('a', [note.number], {
        id: from, href: '#' + note.id, role: 'doc-noteref',
    })], {class: 'md-noteref'});
}

function expand(blocks, context) {
    const result = [];
    for (const block of blocks) {
        if (typeof block === 'string') {
            result.push(block);
        } else if (block.inline !== undefined) {
            result.push(...inline(block.inline, context));
        } else {
            block.children = expand(block.children, context);
            if (block.props.class === 'md-task') {
                const first = block.children[0];
                const line = first.tag === 'p' ? first.children : block.children;
                line[0].props['aria-label'] = textOf(line.filter(child => !['ul', 'ol'].includes(child.tag))).trim();
            }
            if (/^h[1-6]$/.test(block.tag)) {
                if (block.tag === 'h1') block.tag = 'h2'; // The page supplies the document title.
                const base = textOf(block.children).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')
                    .replace(/^-|-$/g, '') || 'section';
                block.props.id = allocateId(context, base);
            }
            result.push(block);
        }
    }
    return result;
}

function endnotes(context) {
    const items = [];
    // A note can refer to another note. Each referenced definition is visited once.
    for (const [key, note] of context.used) {
        const body = expand(parseBlocks(context.notes.get(key), context).blocks, context);
        items.push(node('li', body, {id: note.id}));
    }
    for (const note of context.used.values()) {
        const item = items[note.number - 1];
        if (item.children.at(-1)?.tag !== 'p') item.children.push(node('p'));
        note.returns.forEach((from, i) => {
            const label = context.backLabel?.(note.number, i + 1);
            item.children.at(-1).children.push(' ', node('a', [i ? '↩' + (i + 1) : '↩'], {
                href: '#' + from, 'aria-label': label, role: 'doc-backlink',
            }));
        });
    }
    return node('section', [node('ol', items)], {class: 'md-footnotes', role: 'doc-endnotes'});
}

/** Return layout nodes for the shared article and About typography. */
export function renderMarkdown(markdown, {
    path = '', prefix = '', gfm = true, math = gfm, highlightCode = false, backLabel, alertLabel,
} = {}) {
    const context = {
        path, prefix, gfm, math, highlightCode, backLabel, alertLabel,
        links: new Map(), notes: new Map(), used: new Map(), ids: new Map(),
        noteRef: key => noteReference(context, key),
    };
    const lines = markdownBody(markdown).replace(/\r\n?/g, '\n').replaceAll('\0', '\ufffd').split('\n');
    if (lines.at(-1) === '') lines.pop();
    const blocks = expand(parseBlocks(lines, context).blocks, context);
    if (context.used.size) blocks.push(endnotes(context));
    return blocks;
}

/** Use site presentation settings for both authored pages. */
export function renderProse(markdown, options = {}) {
    const config = SEECHEN_WEBPAGE_CONFIG.MARKDOWN;
    return renderMarkdown(markdown, {
        ...options,
        gfm: config.GFM,
        math: config.MATH,
        highlightCode: config.HIGHLIGHT,
        backLabel: (number, index) => SEECHEN_I18N.format('MARKDOWN', 'BACK', {number, index}),
        alertLabel: key => SEECHEN_I18N.t('MARKDOWN', key),
    });
}
