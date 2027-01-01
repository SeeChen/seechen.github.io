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
 * @fileoverview Inline Markdown tokens, links and emphasis.
 */

import { formula } from './math.js';
import {
    MAX_NESTING, decodeEntity, destination, entity, escapable, labelKey, linkTarget, node, textOf,
} from './syntax.js';

const punctuation = /[\p{P}\p{S}]/u;
const space = /[\s\p{Zs}]/u;
const email = /^[\w.!#$%&'*+/=?^`{|}~-]+@[\w-]+(?:\.[\w-]+)*/;
const referenceLabel = /^\[((?:\\.|[^\[\]\\]){0,999})\]/;
const angle = /^<([^<>\x00-\x20]+)>/;

function append(result, value) {
    if (typeof value === 'string' && typeof result.at(-1) === 'string') {
        result[result.length - 1] += value;
    } else if (value !== '') {
        result.push(value);
    }
}

function delimiter(source, start, end) {
    const marker = source[start];
    const before = source[start - 1] || ' ';
    const after = source[end] || ' ';
    const left = !space.test(after) && (!punctuation.test(after) || space.test(before) || punctuation.test(before));
    const right = !space.test(before) && (!punctuation.test(before) || space.test(after) || punctuation.test(after));
    return {
        marker, count: end - start, original: end - start,
        open: left && (marker !== '_' || !right || punctuation.test(before)),
        close: right && (marker !== '_' || !left || punctuation.test(after)),
    };
}

function literal(tokens) {
    const result = [];
    for (const token of tokens) {
        append(result, token.marker ? token.marker.repeat(token.count) : token);
    }
    return result;
}

function matches(open, close) {
    if (open.marker !== close.marker) return false;
    if (open.marker === '~') return open.count === close.count;
    // Ambiguous runs follow the CommonMark multiple-of-three rule.
    return !(open.close || close.open) || (open.original + close.original) % 3 !== 0 ||
        (open.original % 3 === 0 && close.original % 3 === 0);
}

function emphasis(tokens) {
    const result = [];
    const openers = [];
    for (const token of tokens) {
        if (!token.marker) {
            append(result, token);
            continue;
        }
        while (token.close && token.count) {
            const index = openers.findLastIndex(open => matches(open.token, token));
            if (index < 0) break;
            const {token: open, position} = openers[index];
            const count = Math.min(2, open.count, token.count);
            const tag = token.marker === '~' ? 'del' : count === 2 ? 'strong' : 'em';
            const content = literal(result.splice(position + 1));
            token.count -= count;
            open.count -= count;
            openers.length = index + 1;
            if (!open.count) {
                result.pop();
                openers.pop();
            }
            result.push(node(tag, content));
        }
        if (token.count) {
            // Each remaining delimiter can become a nested node. Leave excess runs literal.
            const depth = (openers.at(-1)?.depth || 0) + token.count;
            if (token.open && depth <= MAX_NESTING) openers.push({token, position: result.length, depth});
            result.push(token);
        }
    }
    return literal(result);
}

function codeSpan(text, index, length) {
    let pos = index + length;
    while ((pos = text.indexOf('`', pos)) >= 0) {
        const begin = pos;
        while (text[pos] === '`') pos++;
        if (pos - begin !== length) continue;
        let body = text.slice(index + length, begin).replaceAll('\n', ' ');
        if (body.startsWith(' ') && body.endsWith(' ') && /[^ ]/.test(body)) body = body.slice(1, -1);
        return {element: node('code', [body]), end: pos};
    }
}

function findTarget(text, open, end, context) {
    if (text[end + 1] === '(') {
        const inline = linkTarget(text, end + 2);
        if (inline) return inline;
    }
    const ref = referenceLabel.exec(text.slice(end + 1));
    const label = ref?.[1] || text.slice(open.start, end);
    const target = context.links.get(labelKey(label));
    if (target) return {...target, end: end + 1 + (ref?.[0].length || 0)};
}

function closeBracket(tokens, brackets, text, index, context) {
    const open = brackets.pop();
    if (!open || open.inactive) return;
    const target = findTarget(text, open, index, context);
    if (!target) return;
    const children = emphasis(tokens.splice(open.position + 1));
    tokens.pop();
    const url = destination(target.url, open.image, context);
    const props = target.title == null ? {} : {title: target.title};
    if (url === null) {
        append(tokens, textOf(children));
    } else if (open.image) {
        tokens.push(node('img', [], {...props, src: url, alt: textOf(children), loading: 'lazy'}));
    } else {
        tokens.push(node('a', children, {...props, href: url}));
        for (const prior of brackets) if (!prior.image) prior.inactive = true;
    }
    return target.end;
}

function autolink(text, explicit) {
    let label;
    let url;
    if (explicit) {
        const match = angle.exec(text);
        if (!match) return;
        label = match[1];
        if (/^(?:https?:\/\/|mailto:|tel:)/i.test(label)) url = label;
        else if (email.exec(label)?.[0] === label) url = 'mailto:' + label;
    } else {
        const link = /^(?:https?:\/\/|www\.)[^\s<>]+/i.exec(text);
        if (link) {
            label = link[0].replace(/(?:&[a-z\d]+;|[.,:;!?*~_'"\]。．，、：；！？）》」】])+$/i, '');
            let extra = (label.match(/\)/g)?.length || 0) - (label.match(/\(/g)?.length || 0);
            while (extra-- > 0 && label.endsWith(')')) label = label.slice(0, -1);
            url = /^www\./i.test(label) ? 'https://' + label : label;
        } else {
            label = email.exec(text)?.[0];
            if (label && label.slice(label.indexOf('@')).includes('.')) url = 'mailto:' + label;
        }
    }
    if (!url || /[\x00-\x1f]/.test(url)) return;
    url = url.replaceAll('\\', '%5C');
    if (!URL.canParse(url)) return;
    return {element: node('a', [label], {href: url}), length: label.length + (explicit ? 2 : 0)};
}

/** Resolve brackets before pairing emphasis so delimiters cannot cross a link boundary. */
export function inline(text, context) {
    const tokens = [];
    const brackets = [];
    let plain = 0;
    let i = 0;
    const flush = () => append(tokens, text.slice(plain, i));
    while (i < text.length) {
        const ch = text[i];
        const next = text[i + 1];
        if (ch === '\\' && (escapable.test(next) || next === '\n')) {
            flush();
            append(tokens, next === '\n' ? node('br') : next);
            i += 2;
        } else if (ch === '\n') {
            const content = text.slice(plain, i);
            const trimmed = content.replace(/ +$/, '');
            append(tokens, trimmed);
            append(tokens, content.length - trimmed.length >= 2 ? node('br') : '\n');
            i++;
        } else if (ch === '$' && context.math && next !== '$') {
            const math = /^\$(?!\s)((?:\\.|[^$\\\n])+)\$(?!\d)/.exec(text.slice(i));
            if (!math || /\s$/.test(math[1])) {
                i++;
                continue;
            }
            flush();
            tokens.push(formula(math[1], false, math[0]));
            i += math[0].length;
        } else if (ch === '&' && entity.test(text.slice(i, i + 34))) {
            flush();
            const match = entity.exec(text.slice(i, i + 34))[0];
            append(tokens, decodeEntity(match));
            i += match.length;
        } else if (ch === '`' || ch === '*' || ch === '_' || (context.gfm && ch === '~')) {
            flush();
            let end = i + 1;
            while (text[end] === ch) end++;
            if (ch === '`') {
                const code = codeSpan(text, i, end - i);
                append(tokens, code ? code.element : text.slice(i, end));
                if (code) end = code.end;
            } else if (ch === '~' && end - i > 2) {
                append(tokens, text.slice(i, end));
            } else {
                tokens.push(delimiter(text, i, end));
            }
            i = end;
        } else if (ch === '[' || (ch === '!' && next === '[')) {
            flush();
            const note = next === '^' && !brackets.length && /^\[\^([^\]\n]+)\]/.exec(text.slice(i));
            const reference = note && context.noteRef(labelKey(note[1]));
            if (reference) {
                tokens.push(reference);
                i += note[0].length;
            } else {
                const image = ch === '!';
                i += image ? 2 : 1;
                brackets.push({position: tokens.length, start: i, image});
                tokens.push({marker: image ? '![' : '[', count: 1});
            }
        } else if (ch === ']' && brackets.length) {
            flush();
            const end = closeBracket(tokens, brackets, text, i, context);
            if (!end) append(tokens, ']');
            i = end || i + 1;
        } else if (ch === '<' || (context.gfm && !brackets.length &&
            /[\s(*_~\[\u3000-\u303f\uff00-\uffef]/.test(text[i - 1] || ' ') && /[\w+.-]/.test(ch))) {
            const link = autolink(text.slice(i), ch === '<');
            if (!link) {
                // Keep a tag literal, including Markdown punctuation inside its attributes.
                const tag = ch === '<' && /^<\/?[a-z][\w-]*(?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*>/i.exec(text.slice(i));
                if (tag) {
                    i += tag[0].length;
                    continue;
                }
                i++;
                continue;
            }
            flush();
            tokens.push(link.element);
            for (const open of brackets) if (!open.image) open.inactive = true;
            i += link.length;
        } else {
            i++;
            continue;
        }
        plain = i;
    }
    append(tokens, text.slice(plain));
    return emphasis(tokens);
}
