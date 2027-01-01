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
 * @fileoverview Responsive project links and accessible names in the Home Work section.
 */

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {findSeeChenLayoutSlot} from '../../src/js/util/layout.js';

globalThis.window = {
    location: new URL('https://seechen.com/'),
    matchMedia: () => ({matches: false}),
    addEventListener() {},
};

const {populateHomeLayout} = await import('../../src/js/components/home-content.js');
const {SEECHEN_I18N} = await import('../../src/js/services/i18n-service.js');
const {SEECHEN_RESPONSIVE} = await import('../../src/js/services/responsive.js');
const layout = JSON.parse(await readFile(new URL('../../public/layouts/pages/home.json', import.meta.url)));

test('Work preserves project order, localized actions and configurable limits on every viewport', t => {
    const items = ['first', 'second', 'third'].map(ID => ({
        ID, HREF: '/projects/' + ID, TITLE_KEY: ID, LINK_TEXT_KEY: 'action',
        CATEGORY_KEY: 'category', DESCRIPTION_KEY: 'description', FROM_CATALOG: true,
    }));
    const labels = {action: 'Read', LINK_LABEL: '{action} / {title}'};
    t.mock.method(SEECHEN_I18N, 't', (_, key) => labels[key] ?? key.toUpperCase());
    let viewport;
    t.mock.method(SEECHEN_RESPONSIVE, 'getCurrentViewport', () => viewport);
    const limits = {MOBILE: 3, TABLET: 3, DESKTOP: 3};
    const render = () => {
        const tree = populateHomeLayout(structuredClone(layout), {
            site: {}, workProjects: {ITEMS: items, MAX_VISIBLE: limits},
        });
        return findSeeChenLayoutSlot(tree, 'work-projects').children;
    };
    for (viewport of Object.keys(limits)) {
        const cards = render();
        assert.deepEqual(cards.map(card => card.props['data-seechen-project']), items.map(item => item.ID));
        for (const [index, card] of cards.entries()) {
            const link = card.children.find(child => child.tag === 'a');
            assert.equal(link.props.href, items[index].HREF);
            assert.equal(link.props['aria-label'], 'Read / ' + items[index].ID.toUpperCase());
            assert.equal(link.props.target, undefined);
        }
        limits[viewport] = 1;
        assert.equal(render().length, 1);
    }
});
