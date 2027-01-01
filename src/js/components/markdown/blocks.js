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
 * @fileoverview Markdown block structure, link definitions and footnotes.
 */

import { highlight } from './code.js';
import { formula } from './math.js';
import { MAX_NESTING, labelKey, linkTarget, node, unescapeText } from './syntax.js';

const blank = /^[ \t]*$/;
const divider = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const heading = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|$)/;
const underline = /^ {0,3}(=+|-+)[ \t]*$/;
const fence = /^( {0,3})(`{3,}(?!`)([^`]*)|~{3,}.*)$/;
const quote = /^ {0,3}>[ \t]?/;
const literalStart = /^ {0,3}<((?:script|pre|style|textarea)(?=[ \t>]|$)|!--|!\[CDATA\[|\?)/i;
const literalEnds = {
    script: /<\/script>/i, pre: /<\/pre>/i, style: /<\/style>/i, textarea: /<\/textarea>/i,
    '!--': /-->/, '![cdata[': /\]\]>/, '?': /\?>/,
};
const marker = /^( {0,3})([-+*]|(\d{1,9})[.)])([ \t]+|$)(.*)$/;
const footnote = /^ {0,3}\[\^([^\]\n]+)\]:[ \t]*(.*)$/;
const definition = /^ {0,3}\[((?:\\.|[^\[\]\\]){1,999})\]:/;

// A paragraph is expanded only after all reference definitions have been read.
const pending = text => ({inline: text});
const trimmed = text => text.replace(/^[ \t]+|[ \t]+$/g, '');
const indented = line => /^(?: {4}| {0,3}\t)/.test(line);

function indentation(spaces, offset = 0) {
    let width = 0;
    for (const ch of spaces) width += ch === '\t' ? 4 - (offset + width) % 4 : 1;
    return width;
}

function outdent(line, width) {
    if (width === 0) return line;
    if (width === 4) return line.replace(/^(?: {4}| {0,3}\t| {1,3}$)/, '');
    const leading = /^[ \t]*/.exec(line)[0];
    return ' '.repeat(Math.max(0, indentation(leading) - width)) + line.slice(leading.length);
}

function listMarker(line) {
    const match = marker.exec(line);
    if (!match) return;
    const [, leading, bullet, number, spaces, rest] = match;
    const offset = leading.length + bullet.length;
    const padding = indentation(spaces, offset);
    const gap = !rest || padding > 4 ? 1 : padding;
    return {
        type: bullet.at(-1),
        start: number === undefined ? null : Number(number),
        width: offset + gap,
        content: rest ? ' '.repeat(padding - gap) + rest : '',
    };
}

function interrupts(line) {
    if (heading.test(line) || divider.test(line) || quote.test(line) || fence.test(line) || literalStart.test(line)) return true;
    const bullet = listMarker(line);
    return Boolean(bullet?.content && (bullet.start === null || bullet.start === 1));
}

function lazyContinuation(line) {
    while (quote.test(line)) line = line.replace(quote, '');
    const bullet = listMarker(line);
    if (bullet) line = bullet.content.replace(quote, '');
    return !blank.test(line) && !indented(line) && !interrupts(line);
}

// A lazy continuation cannot turn the preceding line into a setext heading.
function continuation(line) {
    return /^ {0,3}=+[ \t]*$/.test(line) ? '    ' + line.trimStart() : line;
}

function readQuote(lines, index, context, depth) {
    const body = [];
    let lazy = false;
    while (index < lines.length) {
        const line = lines[index];
        if (quote.test(line)) {
            const content = line.replace(/^ {0,3}>/, (prefix) => ' '.repeat(prefix.length));
            const width = line.match(quote)[0].length;
            const inner = outdent(content, width);
            body.push(inner);
            lazy = lazyContinuation(inner);
        } else if (lazy && !blank.test(line) && !interrupts(line)) {
            body.push(continuation(line));
        } else break;
        index++;
    }
    const alert = context.gfm && /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i.exec(body[0]);
    if (alert) body.shift();
    const block = node('blockquote', parseBlocks(body, context, depth + 1).blocks);
    if (alert) {
        const key = alert[1].toUpperCase();
        block.props['data-alert'] = key.toLowerCase();
        block.children.unshift(node('p', [context.alertLabel?.(key) || key], {class: 'md-alert-title'}));
    }
    return {block, end: index};
}

function readList(lines, index, first, context, depth) {
    const ordered = first.start !== null;
    const props = ordered && first.start !== 1 ? {start: String(first.start)} : {};
    const items = [];
    let loose = false;
    let current = first;
    while (current && current.type === first.type && !divider.test(lines[index])) {
        const body = [current.content];
        let lazy = lazyContinuation(current.content);
        let gap = false;
        index++;
        while (index < lines.length) {
            const line = lines[index];
            if (blank.test(line)) {
                body.push('');
                gap = true;
            } else if (indentation(/^[ \t]*/.exec(line)[0]) >= current.width) {
                if (!current.content && gap && body.every(value => !value)) break;
                const inner = outdent(line, current.width);
                body.push(inner);
                gap = false;
                lazy = lazyContinuation(inner);
            } else if (!gap && lazy && !listMarker(line) && !interrupts(line)) {
                body.push(continuation(line));
            } else break;
            index++;
        }
        while (body.at(-1) === '') body.pop();
        const task = context.gfm && /^\[([ xX])\](?:[ \t]+|$)/.exec(body[0]);
        if (task) body[0] = body[0].slice(task[0].length);
        const parsed = parseBlocks(body, context, depth + 1);
        const item = node('li', parsed.blocks);
        if (task) {
            item.props.class = 'md-task';
            const check = node('input', [], {type: 'checkbox', disabled: true, checked: task[1] !== ' '});
            const firstBlock = item.children[0];
            if (firstBlock?.tag === 'p') firstBlock.children.unshift(check, ' ');
            else item.children.unshift(check);
        }
        items.push(item);
        loose ||= parsed.loose;
        current = index < lines.length && !divider.test(lines[index]) && listMarker(lines[index]);
        if (gap && current?.type === first.type) loose = true;
        if (gap && current?.type !== first.type) {
            while (index > 0 && blank.test(lines[index - 1])) index--;
        }
    }
    if (!loose) {
        for (const item of items) {
            item.children = item.children.flatMap(child => child.tag === 'p' ? child.children : [child]);
        }
    }
    return {block: node(ordered ? 'ol' : 'ul', items, props), end: index};
}

function readFence(lines, index, match, context) {
    const [, indent, raw] = match;
    const run = raw.match(raw[0] === '~' ? /^~+/ : /^`+/)[0];
    const close = new RegExp('^ {0,3}' + run[0] + '{' + run.length + ',}[ \\t]*$');
    const info = unescapeText(trimmed(raw.slice(run.length)).split(/\s+/)[0]);
    const body = [];
    while (++index < lines.length && !close.test(lines[index])) body.push(outdent(lines[index], indent.length));
    const source = body.join('\n');
    if (context.math && info === 'math') return {block: formula(source, true, source), end: index + 1};
    const children = info && context.highlightCode ? highlight(source, info) : [source];
    const code = node('code', children, info ? {'data-language': info} : {});
    return {block: node('pre', [code]), end: index + 1};
}

function readEquation(lines, start) {
    const first = lines[start].trim();
    if (!first.startsWith('$$')) return;
    let end = start;
    if (first.length < 4 || !first.endsWith('$$')) {
        while (++end < lines.length && !lines[end].trimEnd().endsWith('$$')) continue;
        if (end === lines.length) return;
    }
    const original = lines.slice(start, end + 1).join('\n').trim();
    const source = original.slice(2, -2).trim();
    if (source) return {block: formula(source, true, original), end: end + 1};
}

function cells(line) {
    const text = trimmed(line).replace(/^\|/, '');
    const parts = [];
    let cell = '';
    for (let i = 0; i < text.length; i++) {
        if (text[i] === '\\' && text[i + 1] === '|') cell += text[++i];
        else if (text[i] === '|') {
            parts.push(trimmed(cell));
            cell = '';
        } else cell += text[i];
    }
    if (cell) parts.push(trimmed(cell));
    return parts;
}

function readTable(lines, index, header) {
    const rule = lines[index];
    if (!/^ {0,3}[:|-][ \t:|-]*$/.test(rule) || (!rule.includes('|') && !header.includes('|'))) return;
    const columns = cells(rule);
    const head = cells(header);
    if (!columns.length || columns.length !== head.length || !columns.every(c => /^:?-+:?$/.test(c))) return;
    const alignment = columns.map(c => {
        if (c.startsWith(':')) return c.endsWith(':') ? 'center' : 'left';
        return c.endsWith(':') ? 'right' : null;
    });
    const row = (values, tag) => node('tr', alignment.map((align, i) => {
        const props = tag === 'th' ? {scope: 'col'} : {};
        if (align) props['data-align'] = align;
        return node(tag, [pending(values[i] || '')], props);
    }));
    const children = [node('thead', [row(head, 'th')])];
    const rows = [];
    index++;
    while (index < lines.length && !blank.test(lines[index]) && !interrupts(lines[index])) {
        rows.push(row(cells(lines[index++]), 'td'));
    }
    if (rows.length) children.push(node('tbody', rows));
    const block = node('div', [node('table', children)], {class: 'md-table', tabindex: 0});
    return {block, end: index};
}

function readDefinition(lines, index, context) {
    const line = lines[index];
    const note = context.gfm && footnote.exec(line);
    if (note) {
        const body = [note[2]];
        index++;
        while (index < lines.length && (blank.test(lines[index]) || indented(lines[index]))) {
            body.push(outdent(lines[index++], 4));
        }
        const key = labelKey(note[1]);
        if (!context.notes.has(key)) context.notes.set(key, body);
        return index;
    }
    if (!/^ {0,3}\[/.test(line) || (line.includes(']') && !line.includes(']:'))) return;
    let end = index + 1;
    while (end < lines.length && !blank.test(lines[end]) && !/^ {0,3}\[/.test(lines[end])) end++;
    const source = lines.slice(index, end).join('\n');
    const label = definition.exec(source);
    if (!label || !label[1].trim()) return;
    const target = linkTarget(source, label[0].length, true);
    if (!target) return;
    const key = labelKey(label[1]);
    if (!context.links.has(key)) context.links.set(key, target);
    return index + source.slice(0, target.end).split('\n').length;
}

function readParagraph(lines, index, context) {
    const body = [lines[index++].trimStart()];
    while (index < lines.length && !blank.test(lines[index])) {
        const line = lines[index];
        const level = underline.exec(line);
        if (level) {
            const tag = level[1][0] === '=' ? 'h1' : 'h2';
            return {block: node(tag, [pending(body.join('\n').trimEnd())]), end: index + 1};
        }
        if (context.gfm && body.length === 1) {
            const table = readTable(lines, index, body[0]);
            if (table) return table;
        }
        if (interrupts(line) || (context.math && line.trimStart().startsWith('$$'))) break;
        body.push(line.trimStart());
        index++;
    }
    return {block: node('p', [pending(body.join('\n').trimEnd())]), end: index};
}

/** Parse structure first. No inline rules run inside a code block. */
export function parseBlocks(lines, context, depth = 0) {
    const blocks = [];
    let loose = false;
    let gap = false;
    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (blank.test(line)) {
            gap = Boolean(blocks.length);
            i++;
            continue;
        }
        if (gap) loose = true;
        gap = false;
        if (indented(line)) {
            const body = [];
            while (i < lines.length && (indented(lines[i]) || blank.test(lines[i]))) {
                body.push(outdent(lines[i++], 4));
            }
            while (body.length && blank.test(body.at(-1))) {
                body.pop();
                i--;
            }
            blocks.push(node('pre', [node('code', [body.join('\n')])]));
            continue;
        }
        const title = heading.exec(line);
        if (title) {
            const content = (title[2] || '').replace(/(?:^|[ \t]+)#+[ \t]*$/, '').trimEnd();
            blocks.push(node('h' + title[1].length, [pending(content)]));
            i++;
            continue;
        }
        if (divider.test(line)) {
            blocks.push(node('hr'));
            i++;
            continue;
        }
        // Preserve verbatim HTML as visible text without activating Markdown links inside it.
        const literal = literalStart.exec(line);
        if (literal) {
            const close = literalEnds[literal[1].toLowerCase()];
            const start = i;
            while (i < lines.length) {
                if (close.test(lines[i++])) break;
            }
            blocks.push(node('p', [lines.slice(start, i).join('\n')], {class: 'md-literal'}));
            continue;
        }
        const equation = context.math && readEquation(lines, i);
        if (equation) {
            blocks.push(equation.block);
            i = equation.end;
            continue;
        }
        const next = readDefinition(lines, i, context);
        if (next) {
            i = next;
            continue;
        }
        const code = fence.exec(line);
        const bullet = listMarker(line);
        let result;
        if (code) result = readFence(lines, i, code, context);
        else if (depth < MAX_NESTING && quote.test(line)) result = readQuote(lines, i, context, depth);
        else if (depth < MAX_NESTING && bullet) result = readList(lines, i, bullet, context, depth);
        else result = readParagraph(lines, i, context);
        blocks.push(result.block);
        i = result.end;
    }
    return {blocks, loose};
}
