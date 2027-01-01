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
 * @fileoverview Public route identity and localized social previews without a browser.
 */

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {articleMetadata, pageMetadata, projectMetadata} from '../../src/js/core/page-metadata.js';

const site = {NAME: 'A & B', DOMAIN: 'example.org', IMAGES: {SHARE: '/images/default.jpg'}};
const shell = {DOCUMENT_TITLE: '{site} — {title}', MENU_HOME_DESCRIPTION: 'Welcome', MENU_HOME: 'Home',
    NOT_FOUND: 'Missing', NOT_FOUND_DESCRIPTION: 'Try again'};
const route = {name: 'ARTICLE', normalizedPath: '/articles/one', originalPath: '/old?via=feed#chapter'};
const metadata = detail => pageMetadata({site, route, shell, detail});

test('article cards use the public slug and preserve raw text for exactly one escaping pass', () => {
    const item = {title: '<a> & "quotes" {site}', summary: '中文 & English', path: '/private/content.md',
        cover: {src: '/cover.svg'}, shareImage: '/shares/中文.jpg'};
    assert.deepEqual(metadata(articleMetadata(item)), {
        title: site.NAME + ' — ' + item.title, description: item.summary, type: 'article',
        url: 'https://example.org/articles/one/', image: 'https://example.org/shares/%E4%B8%AD%E6%96%87.jpg',
    });
    assert.equal(articleMetadata({...item, shareImage: ''}).image, item.cover.src);
});

test('project cards use the chosen translation and fall back to the preview or site image', () => {
    const preview = {src: '/screenshot.png', shareImage: 'https://images.example.org/card.jpg'};
    const copy = {title: 'Demo', summary: 'Example', preview};
    const detail = projectMetadata(copy);
    const result = pageMetadata({site, shell, route: {name: 'PROJECT_STORY', normalizedPath: '/projects/demo/'}, detail});
    assert.equal(result.type, 'website');
    assert.equal(result.image, preview.shareImage);
    assert.equal(result.url, 'https://example.org/projects/demo/');
    assert.equal(projectMetadata({...copy, preview: {src: preview.src}}).image, preview.src);
    for (const image of [undefined, 'data:,a', '//host.test/img', 'relative.png', 'https://']) {
        assert.equal(metadata({image}).image, 'https://example.org/images/default.jpg');
    }
});

test('navigation aliases and filters never replace the canonical directory', () => {
    const home = pageMetadata({site, shell, route: {name: 'HOME', originalPath: '/index.html', normalizedPath: '/'}});
    assert.equal(home.url, 'https://example.org/');
    assert.equal(metadata({path: '/travel/CN/region///?a=1#part'}).url, 'https://example.org/travel/CN/region/');
});

test('unknown routes and missing details clear previous identity', () => {
    for (const result of [metadata(null), pageMetadata({site, shell, route: {...route, isFallback: true}})]) {
        assert.equal(result.url, '');
        assert.equal(result.type, 'website');
        assert.equal(result.description, shell.NOT_FOUND_DESCRIPTION);
        assert.equal(result.title, 'A & B — Missing');
    }
});

test('both dictionaries describe every menu and share the travel title for nested locations', async () => {
    for (const locale of ['en_US', 'zh_CN']) {
        const file = new URL('../../public/i18n/general/shell/' + locale + '.json', import.meta.url);
        const dictionary = JSON.parse(await readFile(file, 'utf8'));
        for (const activeMenu of ['HOME', 'TRAVEL', 'PROJECTS', 'ARTICLES', 'ABOUT']) {
            const route = {activeMenu, name: activeMenu === 'TRAVEL' ? 'TRAVEL_PHOTO' : activeMenu};
            const result = pageMetadata({site, route, shell: dictionary});
            assert.ok(result.title.includes(dictionary['MENU_' + activeMenu]));
            assert.ok(result.description);
            assert.equal(result.description, dictionary['MENU_' + activeMenu + '_DESCRIPTION']);
        }
    }
});
