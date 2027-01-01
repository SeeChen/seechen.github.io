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
 * @fileoverview Markdown parsing, presentation and link handling tests.
 */

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {renderMarkdown, renderProse} from '../../src/js/components/markdown.js';
import {textOf} from '../../src/js/components/markdown/syntax.js';

function find(children, tag) {
    return children.flatMap(child => typeof child === 'string' ? [] :
        [...(child.tag === tag ? [child] : []), ...find(child.children, tag)]);
}

const hrefs = blocks => find(blocks, 'a').map(link => link.props.href);

test('only complete leading copyright notices are hidden from readers', () => {
    const rights = 'Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE';
    for (const [author, license, extra] of [
        ['2024-2026 LEE SEE CHEN', 'LicenseRef-MITNC-1.1', [rights]],
        ['2026 SeeChen', 'CC-BY-4.0', []]
    ]) {
        const notice = ['<!--', 'seechen.github.io', 'https://github.com/SeeChen/seechen.github.io', '',
            'Copyright (C) ' + author + '.', '', 'SPDX-License-Identifier: ' + license, ...extra, '-->'].join('\n');
        assert.deepEqual(renderMarkdown(notice), []);
        assert.deepEqual(renderMarkdown(notice.replaceAll('\n', '\r\n') + '\r\n# Test'), renderMarkdown('# Test'));
        assert.match(textOf(renderMarkdown('Text\n\n' + notice)), /Copyright/);
        assert.match(textOf(renderMarkdown('~~~\n' + notice + '\n~~~')), /Copyright/);
        assert.deepEqual(renderMarkdown(notice.replace(author, 'Another author').replace(license, 'MIT')), []);
        assert.match(textOf(renderMarkdown('<!-- Example -->\n' + notice)), /Copyright/);
        assert.match(textOf(renderMarkdown(notice + '\n' + notice)), /Copyright/);
        assert.match(textOf(renderMarkdown(notice.replace('SPDX', '-->\n<!--\nSPDX'))), /Copyright/);
        assert.match(textOf(renderMarkdown(notice.slice(0, -3))), /Copyright/);
    }
    assert.equal(textOf(renderMarkdown('<!-- Example -->')), '<!-- Example -->');
});

test('heading IDs derive from visible text and stay unique within one article', () => {
    const blocks = renderMarkdown('# **甲** 与 `A` #\n\n甲 与 A\n===\n\n### 甲 与 A-2\n\nOther\n---');
    assert.deepEqual(blocks.map(block => block.tag), ['h2', 'h2', 'h3', 'h2']);
    assert.deepEqual(blocks.map(block => block.props.id), ['甲-与-a', '甲-与-a-2', '甲-与-a-2-2', 'other']);
    const scoped = renderMarkdown('## 第一节\n\n[跳转](#第一节)', {prefix: 'bio-'});
    assert.equal(scoped[0].props.id, 'bio-第一节');
    assert.deepEqual(hrefs(scoped), ['#bio-第一节']);
});

test('escaped punctuation, entities and both kinds of hard break survive CRLF', () => {
    const blocks = renderMarkdown('\\*literal\\* &amp; &#x1F680;  \r\nnext\\\r\nlast\nsoft');
    assert.equal(find(blocks, 'br').length, 2);
    assert.equal(textOf(blocks), '*literal* & 🚀\nnext\nlast\nsoft');
    assert.equal(find(blocks, 'em').length, 0);
});

test('paired delimiters nest and respect intraword underscores and code spans', () => {
    const blocks = renderMarkdown('***both*** foo_bar_baz ~~**gone**~~ `` a`b `` and `*x*`');
    assert.equal(find(blocks, 'em')[0].children[0].tag, 'strong');
    assert.equal(find(blocks, 'del')[0].children[0].tag, 'strong');
    assert.equal(find(blocks, 'em').length, 1);
    assert.deepEqual(find(blocks, 'code').map(n => textOf(n.children)), ['a`b', '*x*']);
    assert.match(textOf(blocks), /foo_bar_baz/);
});

test('pathological emphasis stays readable without exhausting the layout stack', () => {
    const run = '*'.repeat(9000);
    const excessive = '*a '.repeat(3500) + 'body' + ' a*'.repeat(3500);
    const blocks = renderMarkdown('## ' + run + 'title' + run + '\n\n## ' + excessive + '\n\n**OK**');
    assert.equal(textOf(blocks[0].children), run + 'title' + run);
    assert.match(textOf(blocks[1].children), /body/);
    assert.equal(blocks[2].children[0].tag, 'strong');
});

test('lists retain nested quotes, paragraphs, tasks and their own starting number', () => {
    const blocks = renderMarkdown('3) First\n   - [x] Done\n   - [ ] Next\n\n   > More\n   >\n   > 1. Inner\n\n4) Last');
    assert.equal(blocks[0].props.start, '3');
    assert.equal(blocks[0].children.length, 2);
    assert.deepEqual(find(blocks, 'input').map(n => [n.props.checked, n.props.disabled]), [[true, true], [false, true]]);
    assert.equal(find(find(blocks, 'blockquote'), 'ol').length, 1);
    assert.equal(blocks[0].children[1].children[0].tag, 'p');
});

test('tabs, four-space indents and variable fence lengths preserve code verbatim', () => {
    const blocks = renderMarkdown('\talpha\n    beta\n\n````js title\n```\n*no emphasis*\n````\n\n~~~py\n  print(1)');
    const code = find(blocks, 'code');
    assert.deepEqual(code.map(n => textOf(n.children)), ['alpha\nbeta', '```\n*no emphasis*', '  print(1)']);
    assert.deepEqual(code.map(n => n.props['data-language']), [undefined, 'js', 'py']);
    assert.equal(find(blocks, 'em').length, 0);
});

test('forward references and relative media use the source file, including nested parentheses', () => {
    const input = [
        '[**go**][ref] and [REF][] and [ref] and ![a *map*](<../a b.svg> "plot")',
        '', '[Ref]: ./appendix(2).pdf', "'source'", '', '[ref]: /ignored',
    ].join('\n');
    const blocks = renderMarkdown(input, {path: '/papers/demo/en.md'});
    assert.deepEqual(hrefs(blocks), Array(3).fill('/papers/demo/appendix(2).pdf'));
    assert.equal(find(blocks, 'strong').length, 1);
    assert.equal(find(blocks, 'a')[0].props.title, 'source');
    assert.deepEqual(find(blocks, 'img')[0].props, {
        src: '/papers/a%20b.svg', title: 'plot', alt: 'a map', loading: 'lazy',
    });
});

test('autolinks omit surrounding punctuation and never create a nested anchor', () => {
    const blocks = renderMarkdown('<a@example.org> (https://example.org/foo(bar)). www.example.org, hi@example.net [https://example.org](/path)');
    assert.deepEqual(hrefs(blocks), ['mailto:a@example.org', 'https://example.org/foo(bar)', 'https://www.example.org',
        'mailto:hi@example.net', '/path']);
    for (const anchor of find(blocks, 'a')) assert.equal(find(anchor.children, 'a').length, 0);
});

test('raw HTML stays text and unsupported links are not attached to vDOM', () => {
    const blocks = renderMarkdown([
        '<script>ignore()</script> <img src=x onerror=foo>',
        '[a](javascript:bad) [b](java&#x73;cript&colon;bad) [c](//other.test/path) [d](file:///tmp)',
        '![e](data:image/png;base64,QQ) ![f](mailto:nobody@example.org)',
        '[ok](/about) [jump](#a) [mail](mailto:x@example.org) <javascript:bad>',
    ].join('\n'));
    assert.deepEqual(hrefs(blocks), ['/about', '#a', 'mailto:x@example.org']);
    assert.match(textOf(blocks), /<script>ignore\(\)<\/script>/);
    for (const tag of ['script', 'img', 'iframe', 'style']) assert.equal(find(blocks, tag).length, 0);
    const local = renderMarkdown('![a](../..//other.test/a) [b](.//other.test/b)', {path: '/post.md'});
    assert.deepEqual(hrefs(local), []);
    assert.equal(find(local, 'img').length, 0);
});

test('verbatim HTML and comments cannot turn their contents into requests', () => {
    const raw = '<script>\n![not a picture](./hidden.png)\n</script>\n<!--\nhttps://example.org\n-->';
    const blocks = renderMarkdown(raw + '\n\n**Visible**');
    assert.equal(find(blocks, 'img').length, 0);
    assert.equal(find(blocks, 'a').length, 0);
    assert.equal(blocks.slice(0, 2).map(n => textOf(n.children)).join('\n'), raw);
    assert.equal(find(blocks, 'strong').length, 1);
});

test('table separators, escaped pipes, inline markup, padding and overflow cells', () => {
    const blocks = renderMarkdown('| L | M | R |\n|:--|:-:|--:|\n|a\\|b|**two**|`x\\|y`|extra|\n1|2\n\nbody');
    assert.deepEqual(find(blocks, 'th').map(n => n.props['data-align']), ['left', 'center', 'right']);
    assert.deepEqual(find(blocks, 'td').map(n => textOf(n.children)), ['a|b', 'two', 'x|y', '1', '2', '']);
    assert.equal(blocks[1].tag, 'p');
    assert.equal(find(renderMarkdown('a|b\n-|-|-'), 'table').length, 0);
});

test('footnote references have unique return destinations even when notes reference one another', () => {
    const blocks = renderMarkdown('First[^x] again[^x] unknown[^z]\n\n[^x]: **Body**[^y]\n\n    More\n\n[^y]: See [^x]');
    const ids = find(blocks, 'a').filter(a => a.props.id).map(n => n.props.id);
    const returns = find(blocks, 'a').filter(n => n.props.role === 'doc-backlink');
    assert.equal(new Set(ids).size, 4);
    assert.deepEqual(returns.map(a => a.props.href.slice(1)).sort(), ids.sort());
    assert.equal(find(blocks, 'li').length, 2);
    assert.match(textOf(blocks), /unknown\[\^z\]/);
    assert.equal(find(renderMarkdown('[^x]'), 'section').length, 0);
});

test('math uses MathML, leaves prices and code alone and preserves unsupported notation', () => {
    const blocks = renderMarkdown('Cost $5 and $7. Inline $x_i^2$ and `$x$`.\n\n$$\n\\sum_{i=0}^n \\frac{x_i}{\\sqrt{n}}\n$$\n\n$\\unknown{x}$');
    assert.equal(find(blocks, 'math').length, 2);
    for (const tag of ['msubsup', 'munderover', 'mfrac', 'msqrt']) assert.equal(find(blocks, tag).length, 1);
    assert.match(textOf(blocks), /Cost \$5 and \$7/);
    assert.deepEqual(find(blocks, 'code').map(n => textOf(n.children)), ['$x$', '$\\unknown{x}$']);
    assert.equal(find(renderMarkdown('```math\n\\sqrt[3]{n}\n```'), 'mroot').length, 1);
});

test('language highlighting preserves the exact source and unknown languages remain plain', () => {
    const source = 'const tag = "<img>"; // 你好\n  return tag + 1;';
    const sample = name => renderProse('```' + name + '\n' + source + '\n```');
    const blocks = sample('javascript');
    assert.equal(textOf(blocks), source);
    assert.ok(find(blocks, 'span').some(n => n.props.class === 'md-code-keyword'));
    assert.equal(find(blocks, 'img').length, 0);
    assert.deepEqual(find(sample('other'), 'code')[0].children, [source]);
});

test('extension settings leave standard blockquotes, links and code usable', () => {
    const source = '> [!TIP]\n> See [here](/about)\n\n- [x] done\n\n~~strike~~ $x$ https://example.org';
    const basic = renderMarkdown(source, {gfm: false});
    assert.deepEqual(hrefs(basic), ['/about']);
    for (const tag of ['input', 'del', 'math']) assert.equal(find(basic, tag).length, 0);
    const enhanced = renderMarkdown(source, {alertLabel: key => key === 'TIP' ? '提示' : ''});
    assert.equal(enhanced[0].children[0].children[0], '提示');
    for (const tag of ['input', 'del', 'math']) assert.equal(find(enhanced, tag).length, 1);
});
