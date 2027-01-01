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
 * @fileoverview Article listing, collection filters and Markdown reader layout.
 */

import { languageName } from '../util/language.js';
import { articleHref } from '../util/article-link.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';
import { SEECHEN_LANGUAGE } from '../services/language-service.js';
import { findSeeChenLayoutSlot, setSeeChenLayoutSlotChildren } from '../util/layout.js';
import { renderProse } from './markdown.js';
import { textOf } from './markdown/syntax.js';
import { articleDocument } from '../repositories/articles-repository.js';

const text = key => SEECHEN_I18N.t('ARTICLES', key);
const format = (key, values) => SEECHEN_I18N.format('ARTICLES', key, values);

function element(tag, className, children, props = {}) {
    return {tag, props: {class: className, ...props}, children};
}

function filter(group, count, active) {
    return element('a', 'articles__filter', [
        element('span', 'articles__name', [text(group?.labelKey ?? 'ALL')]),
        element('small', 'articles__count', [String(count)]),
    ], {href: articleHref(group), 'aria-current': active ? 'true' : null});
}

function dateLabel(date) {
    const [year, month, day] = date.split('-');
    return format('DATE', {year, month, day});
}

function metadata(item) {
    const names = item.memberships.map(group => text(group.labelKey)).join(text('SEPARATOR'));
    const children = [
        element('span', 'articles__groups', [names]),
        element('time', 'articles__date', [dateLabel(item.published)], {datetime: item.published}),
    ];
    const preferred = SEECHEN_LANGUAGE.getLocale();
    if (item.locale !== preferred) {
        const language = languageName(item.locale, preferred);
        children.push(element('span', 'articles__language', [format('FALLBACK', {language})]));
    }
    return children;
}

function coverImage(item, visible, reader = false) {
    if (!visible || !item.cover?.src) return [];
    return [element('img', 'articles__cover', [], {
        // Keep the reader cover in the same snapshot as the prose during the reveal.
        'data-motion-cover': reader ? null : articleHref(null, item),
        src: item.cover.src, alt: item.coverAlt || '', lang: item.locale.replace('_', '-'),
    })];
}

function entry(item, collection, featured) {
    const lang = item.locale.replace('_', '-');
    const meta = metadata(item);
    const cover = coverImage(item, item.cover?.showInList ?? featured);
    if (featured) meta.unshift(element('span', 'articles__badge', [text('FEATURED')]));
    const copy = [
        element('div', 'articles__meta', meta),
        element('h2', 'articles__headline', [
            element('a', 'articles__open', [item.title], {href: articleHref(collection, item), lang}),
        ], {'data-motion-title': articleHref(null, item)}),
    ];
    if (featured) {
        return element('article', 'articles__feature', [
            ...copy,
            element('p', 'articles__summary', [item.summary], {lang}),
            ...cover,
            element('span', 'articles__read', [text('READ')], {'aria-hidden': 'true'}),
        ]);
    }
    return element('article', 'articles__row', [
        ...cover,
        element('div', 'articles__copy', copy),
    ]);
}

export function articleList(layout, {collections, total, selected, items}) {
    const nav = findSeeChenLayoutSlot(layout, 'collections');
    nav.props['aria-label'] = text('COLLECTIONS');
    nav.children = [
        filter(null, total, !selected),
        ...collections.map(group => filter(group, group.count, group === selected)),
    ];

    const entries = items.map((item, index) => entry(item, selected, index === 0));
    if (entries.length > 1) entries.splice(1, 0, element('p', 'articles__recent', [text('RECENT')]));
    if (!entries.length) entries.push(element('p', 'articles__notice', [text('EMPTY')]));
    setSeeChenLayoutSlotChildren(layout, 'entries', entries);
    return layout;
}

/** Use the renderer's final IDs, including its duplicate and footnote disambiguation. */
function articleContents(blocks, lang) {
    const headings = blocks.filter(block => /^h[2-6]$/.test(block.tag));
    if (!headings.length) return [];
    // A numbered paper can also have unnumbered front matter, references and subheadings.
    const labels = headings.map(heading => textOf(heading.children).trim());
    const prefixes = labels.map(label => label.match(/^(\d{1,3}\.|(?:\d{1,3}|[A-Z])(?:\.\d+)+\.?)\s+(?=\S)/u));
    const authored = prefixes.filter(Boolean).length >= 2;
    const levels = [];
    const tree = [];
    const stack = [];
    headings.forEach((heading, index) => {
        let label = labels[index];
        let number;
        if (authored) {
            const prefix = prefixes[index];
            if (prefix) {
                number = prefix[1];
                label = label.slice(prefix[0].length);
            }
        } else {
            while (levels.length && levels.at(-1).tag > heading.tag) levels.pop();
            if (levels.at(-1)?.tag !== heading.tag) levels.push({tag: heading.tag, count: 0});
            levels.at(-1).count++;
            number = levels.map(level => level.count).join('.').padStart(2, '0');
        }
        const children = [];
        if (number) children.push(element('span', 'articles__number', [number]));
        children.push(element('span', 'articles__label', [label]));
        // Only the Markdown rank determines ancestry. Printed numbers are labels.
        while (stack.length && stack.at(-1).rank >= heading.tag) stack.pop();
        const node = {rank: heading.tag, children, index, branches: [],
            href: '#' + encodeURIComponent(heading.props.id), title: labels[index]};
        (stack.at(-1)?.branches ?? tree).push(node);
        stack.push(node);
    });

    function render({children, branches, index, href, title}) {
        if (!branches.length) return element('a', 'articles__chapter', children, {href, lang});
        const id = 'articles_group_' + index;
        const jump = format('JUMP_TO', {title});
        return element('div', 'articles__branch', [
            element('div', 'articles__branch-row', [
                element('button', 'articles__chapter', children, {
                    type: 'button', lang, 'aria-expanded': 'false', 'aria-controls': id,
                }),
                element('a', 'articles__jump', [], {href, title: jump, 'aria-label': jump}),
            ]),
            element('div', 'articles__group', branches.map(render), {id}),
        ]);
    }
    const step = direction => element('button', 'articles__step', [], {
        type: 'button', 'data-step': direction, 'aria-label': text(direction === 'up' ? 'CONTENTS_UP' : 'CONTENTS_DOWN'),
    });
    const title = text('CONTENTS');
    return [
        element('button', 'articles__toggle', [element('span', 'articles__current', [title])], {
            type: 'button', 'aria-expanded': 'false', 'aria-controls': 'articles_contents', 'aria-label': title,
        }),
        element('div', 'articles__panel', [
            step('up'),
            element('nav', 'articles__chapters', tree.map(render), {id: 'articles_contents', 'aria-label': title}),
            step('down'),
        ]),
    ];
}

function articleFacts(item) {
    const row = (key, values) => element('div', 'articles__fact', [
        element('dt', 'articles__key', [text(key)]),
        element('dd', 'articles__value', values),
    ]);
    const date = value => element('time', 'articles__date', [dateLabel(value)], {datetime: value});
    const facts = [row('PUBLISHED', [date(item.published)])];
    if (item.updated && item.updated !== item.published) facts.push(row('REVISED', [date(item.updated)]));
    facts.push(row('IN', item.memberships.map(group => element('a', 'articles__collection', [
        text(group.labelKey),
    ], {href: articleHref(group)}))));
    const preferred = SEECHEN_LANGUAGE.getLocale();
    if (item.locale !== preferred) facts.push(row('LANGUAGE', [languageName(item.locale, preferred)]));
    return facts;
}

function relatedArticles(items, selected) {
    return [
        element('h2', 'articles__related-title', [text('RELATED')]),
        ...items.map(item => element('a', 'articles__card', [
            element('time', 'articles__date', [dateLabel(item.published)], {datetime: item.published}),
            element('span', 'articles__card-title', [item.title], {lang: item.locale.replace('_', '-')}),
        ], {href: articleHref(item.collections.includes(selected?.id) ? selected : null, item)})),
    ];
}

/** Keep the reading position when opening a full-size figure from a long article. */
function prepareFigures(blocks) {
    for (const block of blocks) {
        if (block.tag !== 'p' || block.children.length !== 1) continue;
        const [link] = block.children;
        if (link.tag !== 'a' || link.children.length !== 1) continue;
        const [image] = link.children;
        if (image.tag !== 'img' || image.props.src !== link.props.href) continue;
        link.props.class = 'articles__figure';
        link.props.target = '_blank';
        link.props.rel = 'noopener noreferrer';
        link.props.title ??= text('OPEN_IMAGE');
    }
}

export function articleReader(layout, item, body, next, selected, related) {
    findSeeChenLayoutSlot(layout, 'back').props.href = articleHref(selected);
    if (!item) {
        setSeeChenLayoutSlotChildren(layout, 'article', [element('h1', 'articles__notice', [text('MISSING')])]);
        return layout;
    }
    const lang = item.locale.replace('_', '-');
    const blocks = renderProse(body.markdown, {path: body.path});
    prepareFigures(blocks);
    const source = articleDocument(item);
    const heading = findSeeChenLayoutSlot(layout, 'heading');
    heading.props.lang = lang;
    heading.children = [
        element('h1', 'articles__title', [item.title], {'data-motion-title': articleHref(null, item)}),
    ];
    if (source) {
        heading.children.push(element('a', 'articles__document', [source.label], {
            href: source.href, target: '_blank', rel: 'noopener noreferrer',
        }));
    }
    setSeeChenLayoutSlotChildren(layout, 'contents', articleContents(blocks, lang));
    setSeeChenLayoutSlotChildren(layout, 'metadata', articleFacts(item));
    if (related.length) setSeeChenLayoutSlotChildren(layout, 'related', relatedArticles(related, selected));
    setSeeChenLayoutSlotChildren(layout, 'article', [
        ...coverImage(item, item.cover?.showInReader !== false, true),
        element('p', 'articles__intro', [item.summary], {lang}),
        element('div', 'articles__body', blocks, {lang, 'data-markdown': ''}),
    ]);
    if (next) {
        setSeeChenLayoutSlotChildren(layout, 'next', [
            element('a', 'articles__link', [format('NEXT', {title: next.title})], {href: articleHref(selected, next)}),
        ]);
    }
    return layout;
}

export function articleError(layout, reader, selected) {
    if (reader) findSeeChenLayoutSlot(layout, 'back').props.href = articleHref(selected);
    setSeeChenLayoutSlotChildren(layout, reader ? 'article' : 'entries', [
        element('p', 'articles__notice', [text('ERROR')], {role: 'alert'}),
        element('button', 'articles__link', [text('RETRY')], {type: 'button', 'data-articles-retry': ''}),
    ]);
    return layout;
}
