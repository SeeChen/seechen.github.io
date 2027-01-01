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
 * @fileoverview About section ordering, visibility and related site data.
 */

import { logger } from '../util/logger.js';
import { isNonEmptyString, isPlainObject } from '../util/type.js';
import { SEECHEN_RESOURCE } from '../services/resource.js';
import { destination } from '../components/markdown/syntax.js';
import { selectArticles } from './articles-repository.js';
import { SEECHEN_SITE_MANIFEST } from './site-manifest-repository.js';

function visible(items = []) {
    if (!Array.isArray(items)) return [];
    return items.filter(item => isPlainObject(item) && item.enabled !== false)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** Resolve shared content once. The same data can be rendered in any site language. */
export async function loadAboutPage(signal) {
    const {DATA, SOCIAL, SITE, RELEASES} = await SEECHEN_SITE_MANIFEST.get();
    const content = await SEECHEN_RESOURCE.getContentJson(DATA.ABOUT.CONTENT, {signal});
    if (!Array.isArray(content?.sections)) throw new TypeError('Expected About sections.');

    const ids = new Set();
    const social = new Map(SOCIAL.ITEMS.map(link => [link.ID, link]));
    const sections = visible(content.sections).filter(section => {
        if (!isNonEmptyString(section.id) || ids.has(section.id) || !isNonEmptyString(section.titleKey)) {
            logger.warn('Skipping an incomplete or duplicate About section.', section.id);
            return false;
        }
        ids.add(section.id);
        return true;
    }).map(section => {
        const items = visible(section.items);
        if (section.type === 'credits') {
            const people = visible(section.people).flatMap(person => {
                const avatar = isNonEmptyString(person.avatar) && destination(person.avatar, true, {});
                const href = isNonEmptyString(person.href) && destination(person.href, false, {});
                if (!isNonEmptyString(person.id) || !isNonEmptyString(person.titleKey) ||
                    !avatar || !avatar.startsWith('/') || !href || !/^https?:\/\//i.test(href)) {
                    logger.warn('Skipping an invalid About credit.', section.id, person.id);
                    return [];
                }
                return [{...person, avatar, href}];
            });
            return {...section, items, people};
        }
        if (section.type === 'versions') {
            const versions = items.filter(item => item.id && item.titleKey && item.labelKey).map(item => ({
                ...item, release: RELEASES.find(release => release.ID === item.releaseId),
            })).filter(item => !item.releaseId || item.release);
            return {...section, items: versions};
        }
        if (section.type === 'profile' && section.portrait?.imageRef) {
            const portrait = {...section.portrait, src: SITE.IMAGES?.[section.portrait.imageRef]};
            return {...section, items, portrait};
        }
        if (section.type === 'contact') {
            const email = social.get(section.emailId);
            const links = items.map(item => social.get(item.socialId)).filter(Boolean);
            return {...section, email, items: links};
        }
        return {...section, items};
    }).filter(section => section.type !== 'timeline' || section.items.length || section.bodyKey);

    return {sections, showIndex: content.showIndex, catalog: null};
}

/** A disabled collection must not fall back to the unfiltered feed. */
export function selectAboutSections(state, locale) {
    if (!state.catalog) return state.sections;
    return state.sections.map(section => {
        const options = section.articles;
        if (!options?.collection) return section;
        const {selected, items} = selectArticles(state.catalog, locale, options.collection);
        const posts = items.slice(0, options.limit);
        if (!selected || !posts.length) return section;
        return {...section, reading: {selected, items: posts, returnPath: state.returnPath}};
    });
}
