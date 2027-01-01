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
 * @fileoverview Shared Markdown syntax, node creation and URL resolution.
 */

// Keep the generated tree within the recursive layout renderer's stack budget.
export const MAX_NESTING = 64;

/** Skip one complete leading notice. Ordinary HTML remains visible text. */
export function markdownBody(source) {
    const start = source.startsWith('\uFEFF') ? 1 : 0;
    if (!source.startsWith('<!--', start)) return source;
    const end = source.indexOf('-->', start + 4);
    if (end < 0 || !/^(?:\r?\n|$)/.test(source.slice(end + 3))) return source;
    const lines = source.slice(start + 4, end).split('\n').map(line => line.trim());
    if (!lines.some(line => /^Copyright\s+\S/.test(line)) ||
        !lines.some(line => /^SPDX-License-Identifier:\s*\S/.test(line))) return source;
    return source.slice(end + 3);
}

/** All authors' text goes through vDom's text nodes, including raw HTML. */
export function node(tag, children = [], props = {}) {
    return {tag, props, children};
}

export function textOf(children) {
    return children.map(child => {
        if (typeof child === 'string') return child;
        if (child.tag === 'img') return child.props.alt;
        if (child.tag === 'br') return '\n';
        return textOf(child.children);
    }).join('');
}

export const escapable = /^[!-/:-@[-`{-~]$/;
export const entity = /^&(?:#[xX][a-fA-F0-9]{1,6}|#[0-9]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});/;
const common = new Map(Object.entries({
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©',
    reg: '®', hellip: '…', mdash: '—', ndash: '–', colon: ':', Tab: '\t', NewLine: '\n',
}));

export function decodeEntity(token) {
    const key = token.slice(1, -1);
    if (key.startsWith('#')) {
        const code = /^#x/i.test(key) ? parseInt(key.slice(2), 16) : Number(key.slice(1));
        if (!code || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return '\ufffd';
        return String.fromCodePoint(code);
    }
    if (common.has(key)) return common.get(key);
    // Only a single named character reference can reach the browser decoder.
    if (!/^&[A-Za-z][A-Za-z0-9]{1,31};$/.test(token) || typeof DOMParser === 'undefined') return token;
    return new DOMParser().parseFromString(token, 'text/html').body.textContent;
}

export function unescapeText(text) {
    return text.replace(/\\[!-/:-@[-`{-~]|&(?:#[xX][a-fA-F0-9]{1,6}|#[0-9]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});/g,
        token => token[0] === '\\' ? token[1] : decodeEntity(token));
}

export function labelKey(value) {
    return value.trim().replace(/\s+/g, ' ').toLowerCase().toUpperCase();
}

/** Resolve a local asset against the Markdown document instead of its SPA route. */
export function destination(raw, image, context) {
    const text = unescapeText(raw).trim();
    if (/[\x00-\x1f\x7f]/.test(text) || /^(?:\\|\/[\\/])/.test(text)) return null;
    const url = text.replaceAll('\\', '%5C');
    if (url.startsWith('#')) return image ? null : '#' + context.prefix + url.slice(1);
    if (/^https?:\/\//i.test(url)) return URL.canParse(url) ? url : null;
    if (!image && /^(mailto|tel):/i.test(url)) return url;
    if (/^[a-z][a-z\d+.-]*:/i.test(url)) return null;
    if (!context.path || url.startsWith('/') || !url) return url;
    const local = !/^https?:\/\//i.test(context.path);
    const base = local ? new URL(context.path, 'https://local.invalid/') : new URL(context.path);
    const resolved = new URL(url, base);
    // Removing dot segments can expose a leading double slash when the origin is omitted.
    if (local && resolved.pathname.startsWith('//')) return null;
    return local ? resolved.pathname + resolved.search + resolved.hash : resolved.href;
}

function whitespace(source, index) {
    while (/[ \t\n]/.test(source[index])) index++;
    return index;
}

function enclosed(source, start, closer) {
    for (let i = start + 1; i < source.length; i++) {
        if (source[i] === closer) return {value: source.slice(start + 1, i), end: i + 1};
        if (source[i] === '\\') i++;
        else if (closer === '>' && (source[i] === '<' || source[i] === '\n')) break;
        else if (closer === ')' && source[i] === '(') break;
    }
}

function address(source, start) {
    if (source[start] === '<') return enclosed(source, start, '>');
    let depth = 0;
    let i = start;
    for (; i < source.length && !/[\x00-\x20\x7f]/.test(source[i]); i++) {
        if (source[i] === '\\' && escapable.test(source[i + 1])) i++;
        else if (source[i] === '(') depth++;
        else if (source[i] === ')' && depth-- === 0) break;
    }
    if (depth > 0) return;
    return {value: source.slice(start, i), end: i};
}

/** A destination and an optional quoted title, shared by inline and reference links. */
export function linkTarget(source, index, definition = false) {
    const start = whitespace(source, index);
    const url = address(source, start);
    if (!url || (definition && url.end === start)) return;
    const after = whitespace(source, url.end);
    const quote = source[after];
    const title = after > url.end && ['"', "'", '('].includes(quote) ?
        enclosed(source, after, quote === '(' ? ')' : quote) : null;
    const result = {url: url.value, end: url.end};
    if (title) {
        const end = whitespace(source, title.end);
        if (!definition && source[end] !== ')') return;
        if (!definition || /^[ \t]*(\n|$)/.test(source.slice(title.end))) {
            return {...result, title: unescapeText(title.value), end: definition ? title.end : end + 1};
        }
    }
    if (definition) return /^[ \t]*(\n|$)/.test(source.slice(url.end)) ? result : undefined;
    if (source[after] === ')') return {...result, end: after + 1};
}
