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
 * @fileoverview Code highlighting for fenced Markdown blocks.
 */

import { node } from './syntax.js';

// Token colours are a presentation aid. Joining the children always recovers the source.
const languages = new Map();

function register(names, comment, keywords, insensitive = false) {
    const words = new Set(keywords.split(' '));
    const tokens = new RegExp([
        '(?<comment>' + comment.source + ')',
        /(?<string>"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)/.source,
        /(?<number>\b(?:0[xX][a-fA-F0-9]+|\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?)\b)/.source,
        /(?<word>[a-zA-Z_$][\w$]*)/.source,
    ].join('|'), 'g');
    for (const name of names.split(' ')) languages.set(name, {words, tokens, insensitive});
}

const lineComment = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/;
register('js javascript jsx mjs ts tsx typescript', lineComment,
    'as async await break case catch class const continue default delete do else enum export extends finally for from function if implements import in instanceof interface let new of private public readonly return static switch this throw try type typeof var void while yield');
register('python py', /#[^\n]*/,
    'as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or and pass raise return try while with yield');
register('java c h cpp c++ cs csharp rust rs go golang kotlin kt swift', lineComment,
    'auto bool boolean break case catch char class const continue default do double else enum extends final float fn for func fun if implements import int interface let long match mut new package private public protected return static string struct switch throw try type use var void while');
register('sql', /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/,
    'select from where and or not like as group by order asc desc limit offset having count sum distinct left right inner outer join on in union all case when then else end is insert into update delete values set create table drop alter primary key', true);
register('bash sh shell zsh', /#[^\n]*/, 'if then else elif fi for in do done case esac while function export local return');
register('json jsonc', lineComment, '');
register('css scss', /\/\*[\s\S]*?(?:\*\/|$)/, 'important inherit initial auto none unset var');
register('yaml yml toml', /#[^\n]*/, '');

function span(type, value) {
    return node('span', [value], {class: 'md-code-' + type});
}

export function highlight(source, language) {
    const name = language.toLowerCase();
    if (['html', 'xml', 'svg'].includes(name)) {
        return source.split(/(<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>)/g).map((text, index) =>
            index % 2 ? span(text.startsWith('<!--') ? 'comment' : 'keyword', text) : text);
    }
    const grammar = languages.get(name);
    if (!grammar) return [source];
    const output = [];
    let start = 0;
    for (const match of source.matchAll(grammar.tokens)) {
        const [value] = match;
        const end = match.index + value.length;
        let type;
        if (match.groups.comment) type = 'comment';
        else if (match.groups.string) type = /^\s*:/.test(source.slice(end)) ? 'key' : 'string';
        else if (match.groups.number || /^(?:true|false|null|undefined|None|NaN|Infinity)$/i.test(value)) type = 'number';
        else if (grammar.words.has(grammar.insensitive ? value.toLowerCase() : value)) type = 'keyword';
        else if (source[end] === '(') type = 'function';
        else continue;
        if (match.index > start) output.push(source.slice(start, match.index));
        output.push(span(type, value));
        start = end;
    }
    if (start < source.length) output.push(source.slice(start));
    return output;
}
