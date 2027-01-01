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
 * @fileoverview Source header and CSS layout checks for the site and Studio.
 */

import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {test} from 'node:test';

const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n');
const copyright = 'Copyright (C) 2024-2026 LEE SEE CHEN.';
const spdx = 'SPDX-License-Identifier: LicenseRef-MITNC-1.1';
const rights = 'Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE';
const identity = ['seechen.github.io', 'https://github.com/SeeChen/seechen.github.io', '', copyright, ''];
const noticeLines = [...identity, 'This file is licensed under the MIT + No Capture License (MITNC-1.1).', '', spdx, rights];
const format = prefix => noticeLines.map(line => line ? prefix + ' ' + line : prefix).join('\n');
const script = '#\n' + format('#') + '\n';
const html = '<!--\n' + format('  ~') + '\n  -->\n';
const docs = ['<!--', ...identity, spdx, rights, '-->', ''].join('\n');
const code = '/**\n' + format(' *') + '\n */\n';
const files = ['index.html', '404.html', 'spa.html'];
for (const folder of ['src', 'scripts', 'docs']) {
    if (!existsSync(new URL(folder, root))) continue;
    const entries = readdirSync(new URL(folder, root), {recursive: true});
    files.push(...entries.filter(name => /\.(?:js|mjs|css|py|html|md)$/.test(name))
        .map(name => folder + '/' + name.replaceAll('\\', '/')));
}
// Authors may supply other licenses. Imported Markdown can also lack a notice.
test('article artwork and attributed prose retain their own notices', () => {
    for (const folder of ['assets/images/pages/articles', 'public/data/pages/articles']) {
        const rootDir = new URL(folder, root);
        if (!existsSync(rootDir)) continue;
        for (const name of readdirSync(rootDir, {recursive: true})) {
            if (!/\.(?:md|svg)$/.test(name)) continue;
            const path = folder + '/' + name.replaceAll('\\', '/');
            const source = read(path).replace(/^\uFEFF/, '');
            const notice = source.match(/^<!--([\s\S]*?)-->/)?.[1] || '';
            if (name.endsWith('.md') && !/Copyright|SPDX-License-Identifier/.test(notice)) continue;
            assert.match(notice, /^[ \t~]*Copyright\s+\S/m, path);
            assert.match(notice, /^[ \t~]*SPDX-License-Identifier:[ \t]*\S/m, path);
            if (notice.includes(copyright)) {
                assert.ok(source.startsWith(name.endsWith('.md') ? docs : html), path);
            }
        }
    }
});

// Some repository documents are absent from a static site export.
for (const name of ['.gitignore', '_config.yml', 'README.md', 'AGENTS.md', 'assets/fonts/README.md',
    'HOME-REVIEW.md', 'TRAVEL-REVIEW.md',
    'public/data/pages/articles/README.md', 'public/data/pages/about/README.md']) {
    if (existsSync(new URL(name, root))) files.push(name);
}

test('first-party sources have the complete project notice at the top of the file', () => {
    for (const name of files) {
        const source = read(name).replace(/^#![^\n]+\n/, '');
        const header = name.endsWith('.md') ? docs : /\.(?:html|svg)$/.test(name) ? html :
            /\.(?:py|yml|gitignore)$/.test(name) ? script : code;
        assert.ok(source.startsWith(header), name + ' has a missing or incomplete file header');
        if (/\.m?js$/.test(name)) {
            assert.match(source.slice(header.length), /^\s*\/\*\*[\s*]*@fileoverview \S/, name);
        }
    }
});

test('CSS declarations align colons and final semicolons within each group', () => {
    for (const name of files.filter(file => file.endsWith('.css'))) {
        const css = read(name).replace(/\/\*[\s\S]*?\*\//g, value => value.replace(/[^\n]/g, ''));
        let columns = {};
        let continued = false;
        for (const [index, line] of css.split('\n').entries()) {
            const location = name + ' line ' + (index + 1);
            if (!line.trim() || line.endsWith('{') || line.trim() === '}') {
                assert.ok(!continued, location + ' missing final semicolon');
                columns = {};
                continue;
            }
            assert.doesNotMatch(line, /\{.*\}|;\s*[\w-]+\s*:/, location + ' put each declaration on its own line');
            if (!continued && /^\s*[\w-]+\s*:(?:\s|$)/.test(line)) {
                assert.match(line, /^ +[\w-]+ *:(?: \S|$)/, location);
                columns.colon ??= line.indexOf(':');
                assert.equal(line.indexOf(':'), columns.colon, location + ' align colon');
                continued = true;
            }
            if (continued && line.endsWith(';')) {
                columns.semicolon ??= line.length - 1;
                assert.equal(line.length - 1, columns.semicolon, location + ' align semicolon');
                continued = false;
            }
        }
        assert.ok(!continued, name + ' missing final semicolon');
    }
});
