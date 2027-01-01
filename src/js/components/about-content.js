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
 * @fileoverview About sections, milestones, release history and related reading.
 */

import { SEECHEN_I18N } from '../services/i18n-service.js';
import { SEECHEN_LANGUAGE } from '../services/language-service.js';
import { findSeeChenLayoutSlot, setSeeChenLayoutSlotChildren } from '../util/layout.js';
import { formatRelease } from '../util/release.js';
import { articleHref } from '../util/article-link.js';
import { renderProse } from './markdown.js';

const text = key => SEECHEN_I18N.t('ABOUT', key);
const sectionId = section => 'about-' + section.id;
const number = index => String(index + 1).padStart(2, '0');

function element(tag, part, children, props = {}) {
    return {tag, props: {class: 'about__' + part, ...props}, children};
}

function prose(item, parent = '') {
    if (!item.bodyKey) return [];
    const prefix = 'md-' + parent + (item.id || item.bodyKey) + '-';
    return [element('div', 'prose', renderProse(text(item.bodyKey), {prefix}), {'data-markdown': ''})];
}

function profileCopy(section) {
    const copy = [];
    if (section.greetingKey) copy.push(element('p', 'hand', [text(section.greetingKey)]));
    copy.push(...prose(section));
    if (section.locationKey) copy.push(element('p', 'location', [text(section.locationKey)]));
    return copy;
}

function photo(image, part, props = {}) {
    const src = image.srcByLocale?.[SEECHEN_LANGUAGE.getLocale()] ?? image.src;
    return element('img', part, [], {src, alt: text(image.altKey), ...props});
}

function portrait(image) {
    if (!image?.src) return [];
    const children = [photo(image, 'photo')];
    const caption = [];
    if (image.captionKey) caption.push(element('span', 'caption', [text(image.captionKey)]));
    if (image.credit) caption.push(element('span', 'credit', [image.credit]));
    if (caption.length) children.push(element('figcaption', 'byline', caption));
    return [element('figure', 'portrait', children)];
}

function chapterIndex(sections) {
    return element('nav', 'index', sections.map((section, index) =>
        element('a', 'jump', [
            element('small', 'number', [number(index)]),
            element('span', 'link-text', [text(section.titleKey)]),
        ], {href: '#' + sectionId(section)}),
    ), {'aria-label': text('INDEX')});
}

function timeline(section) {
    return element('ol', 'timeline', section.items.map(item =>
        element('li', 'event', [
            element('details', 'milestone', [
                element('summary', 'event-heading', [
                    element('span', 'date', [item.dateKey ? text(item.dateKey) : item.date]),
                    element('span', 'event-title', [text(item.titleKey)]),
                ]),
                ...prose(item, section.id + '-'),
            ], {name: sectionId(section), open: item.id === section.initial}),
        ]),
    ));
}

function readingList(options, reading) {
    if (!reading) return [];
    const {selected, items, returnPath} = reading;
    const posts = items.map(item =>
        element('article', 'post', [
            element('h3', 'post-title', [
                element('a', 'post-link', [item.title], {href: articleHref(selected, item)}),
            ], {'data-motion-title': articleHref(null, item)}),
            element('p', 'summary', [item.summary]),
        ], {lang: item.locale.replace('_', '-')}),
    );
    return [element('details', 'reading', [
        element('summary', 'action', [text(options.labelKey)]),
        ...posts,
        element('a', 'link', [text(options.linkKey)], {href: articleHref(selected)}),
    ], {open: items.some(item => articleHref(null, item) === returnPath)})];
}

function studio(section, index) {
    const {wordmark} = section;
    const children = [];
    if (wordmark) {
        const mark = [wordmark.name];
        if (wordmark.suffix) mark.push(element('span', 'suffix', [wordmark.suffix]));
        children.push(element('div', 'wordmark', mark, {'aria-hidden': 'true'}));
    }
    children.push(element('div', 'studio-copy', [
        element('p', 'label', [SEECHEN_I18N.format('ABOUT', 'CHAPTER', {
            number: number(index), title: text(section.titleKey),
        })]),
        element('h2', 'hand', [text(section.headingKey)]),
        ...prose(section),
        ...readingList(section.articles, section.reading),
    ]));
    return element('section', 'studio', children, {id: sectionId(section)});
}

function versionPreview(item) {
    if (item.image) {
        return [element('button', 'preview', [
            photo(item.image, 'screen', {loading: 'lazy'}),
        ], {
            type: 'button', 'data-about-preview': '', 'aria-pressed': 'false', 'aria-label': text('ZOOM'),
        })];
    }
    return item.date ? [element('span', 'stamp', [item.date])] : [];
}

function versions(section) {
    const active = section.items.find(item => item.id === section.initial) ?? section.items[0];
    const group = sectionId(section);
    const panels = [];
    const children = section.items.map(item => {
        const format = key => item.release ? formatRelease('ABOUT', key, item.release) : text(key);
        const id = group + '-' + item.id;
        const panelId = 'history-' + id;
        panels.push(element('div', 'history', [
            ...versionPreview(item),
            element('div', 'story', [
                element('h3', 'story-title', [format(item.titleKey)]),
                ...prose(item, section.id + '-'),
            ]),
        ], {id: panelId, inert: item !== active}));
        return element('div', 'option', [
            element('input', 'choice', [], {
                type: 'radio', id, name: group, checked: item === active, 'aria-controls': panelId,
            }),
            element('label', 'version', [
                format(item.labelKey), element('span', 'indicator', [], {'aria-hidden': 'true'}),
            ], {for: id}),
        ]);
    });
    children.push(element('div', 'panels', panels));
    return element('div', 'versions', children, {role: 'group', 'aria-label': text('VERSIONS')});
}

function credits(section) {
    return element('details', 'credits', [
        element('summary', 'action', [text(section.listKey)]),
        element('dl', 'resources', section.items.flatMap(item => [
            element('dt', 'resource', [item.name], {'data-font': item.font}),
            element('dd', 'role', [text(item.roleKey)]),
        ])),
    ]);
}

function contact(section) {
    const children = [];
    if (section.email) {
        const href = section.email.HREF;
        children.push(element('a', 'email', [href.replace(/^mailto:/i, '').split('?')[0]], {href}));
    }
    if (section.items.length) {
        children.push(element('div', 'networks', section.items.map(link =>
            element('a', 'link', [
                link.LABEL, element('span', 'arrow', ['↗'], {'aria-hidden': 'true'}),
            ], {href: link.HREF, target: '_blank', rel: 'noopener noreferrer'}),
        )));
    }
    return children;
}

function chapter(section, index, sections) {
    if (section.type === 'studio') return studio(section, index);
    if (section.type === 'profile') {
        return element('section', 'hero', [
            element('div', 'lead', [heading(section, index), ...profileCopy(section)]),
            ...portrait(section.portrait),
        ], {id: sectionId(section)});
    }
    const title = heading(section, index);
    const content = prose(section);
    switch (section.type) {
        case 'timeline':
            content.push(timeline(section));
            break;
        case 'versions':
            if (section.items.length) content.push(versions(section));
            break;
        case 'credits':
            if (section.people.length) {
                content.push(element('div', 'people', section.people.map(person =>
                    element('a', 'person', [
                        photo({src: person.avatar, altKey: person.titleKey}, 'avatar', {loading: 'lazy'}),
                    ], {href: person.href, target: '_blank', rel: 'noopener noreferrer'}),
                )));
            }
            if (section.items.length) content.push(credits(section));
            break;
        case 'contact':
            if (section.id === 'profile' && !sections.some(item => item.id === 'contact')) {
                title.props.id = 'about-contact';
            }
            content.push(...contact(section));
            break;
    }
    return element('section', 'chapter', [
        title,
        element('div', 'body', content),
    ], {id: sectionId(section)});
}

function heading(section, index) {
    return element('h2', 'heading', [
        element('span', 'ordinal', [number(index)]), text(section.titleKey),
    ]);
}

export function aboutContent(layout, state) {
    const chapters = [...state.sections];
    // A leading profile shares the page header. Moving or hiding it keeps the h1 intact.
    if (chapters[0]?.type === 'profile') {
        const profile = chapters.shift();
        const hero = findSeeChenLayoutSlot(layout, 'hero');
        hero.props.id = sectionId(profile);
        const lead = findSeeChenLayoutSlot(hero, 'lead');
        lead.children.push(...profileCopy(profile));
        // Keep shared fragments usable without shadowing a configured section.
        if (profile.id === 'overview' && !chapters.some(section => section.id === 'journey')) {
            lead.props.id = 'about-journey';
        }
        hero.children.push(...portrait(profile.portrait));
    }
    const content = [];
    if (state.showIndex && chapters.length > 1) content.push(chapterIndex(chapters));
    if (!state.sections.length) content.push(element('p', 'empty', [text('EMPTY')]));
    content.push(...chapters.map((section, index) => chapter(section, index, state.sections)));
    setSeeChenLayoutSlotChildren(layout, 'sections', content);
    return layout;
}
