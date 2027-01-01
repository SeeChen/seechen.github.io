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
 * @fileoverview Localized project showcase, index and project stories.
 */

import * as browser from './projects/browser.js';
import * as architecture from './projects/architecture.js';
import * as routeStudy from './projects/route.js';
import { router } from '../core/route.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';
import { SEECHEN_LANGUAGE } from '../services/language-service.js';
import { findSeeChenLayoutSlot, setSeeChenLayoutSlotChildren } from '../util/layout.js';
import { languageName, SEECHEN_DEFAULT_LOCALE } from '../util/language.js';

const themes = new Map([['browser', browser], ['architecture', architecture], ['route', routeStudy]]);

export function mountProject(showcase, signal) {
    themes.get(showcase.dataset.presentation)?.mount?.(showcase, {signal});
}

function element(tag, className, children, props = {}) {
    return { tag, props: { class: className, ...props }, children };
}

function sourceLink(project) {
    return {
        tag: 'a',
        lang: 'PROJECTS',
        props: { class: 'projects__link', href: project.source, target: '_blank', rel: 'noopener noreferrer' },
        children: ['SOURCE'],
    };
}

function contentLocale(project, preferred, story = false) {
    return [preferred, SEECHEN_DEFAULT_LOCALE, ...Object.keys(project.copy)].find(locale => {
        const copy = project.copy[locale];
        return story ? copy?.story?.length : Boolean(copy);
    });
}

function fallbackLabel(locale, preferred) {
    if (locale === preferred) return [];
    const lang = locale.replace('_', '-');
    const label = languageName(locale);
    return [element('p', 'projects__tags', [label], { lang })];
}

const number = value => String(value).padStart(2, '0');
const text = key => SEECHEN_I18N.t('PROJECTS', key);

function projectVisual(copy, lang, active) {
    const {preview} = copy;
    const content = preview.src ?
        element('img', 'projects__screen', [], {
            src: preview.src, alt: preview.alt || '', loading: active ? 'eager' : 'lazy', draggable: 'false',
        }) :
        element('div', 'projects__diagram', [
            element('strong', 'projects__diagram-title', [preview.title]),
            element('ol', 'projects__steps', (preview.steps || []).map(step =>
                element('li', 'projects__step', [step]),
            )),
        ]);
    return element('div', 'projects__visual', [content], {lang});
}

function projectCard(project, preferred, index, active = true, reader = false) {
    const locale = contentLocale(project, preferred);
    const copy = project.copy[locale];
    const lang = locale.replace('_', '-');
    const featured = index !== undefined;
    const path = contentLocale(project, preferred, true) ?
        router.pathFor('PROJECT_STORY', {slug: project.slug}) : null;
    const theme = themes.get(project.presentation);
    const visual = featured && (theme?.preview?.({project, copy, locale, element, path, active}) ||
        ((copy.preview?.src || copy.preview?.title) && projectVisual(copy, lang, active)));
    const actions = [];
    if (path && !reader) {
        actions.push(element('a', 'projects__link', [text('READ')], {href: path, 'data-projects-route': ''}));
    }
    if (project.source) actions.push(sourceLink(project));

    const wordmark = featured && !reader && project.wordmark;
    const titleClass = wordmark ? 'projects__card-title projects__wordmark' : 'projects__card-title';
    const body = element('div', 'projects__copy', [
        ...fallbackLabel(locale, preferred),
        element('p', 'projects__label', [copy.category], {lang}),
        element(reader ? 'h1' : 'h2', titleClass, [wordmark || copy.title], {
            lang, 'data-motion-title': path, 'aria-label': wordmark ? copy.title : null,
        }),
        element('p', 'projects__summary', [copy.summary], {lang}),
        ...(visual ? [element('div', 'projects__caption', [
            element('span', 'projects__tags', [project.tags.join(text('TAG_SEPARATOR'))]),
            element('span', 'projects__number', [number(index + 1)], {'aria-hidden': 'true'}),
        ])] : []),
        ...(!visual && project.tags.length ?
            [element('p', 'projects__tags', [project.tags.join(text('TAG_SEPARATOR'))])] : []),
        ...(actions.length ? [element('div', 'projects__actions', actions)] : []),
    ]);
    if (!featured) return element('article', 'projects__card', [body]);
    return element('article', 'projects__showcase', [
        element('div', 'projects__cover', [
            body,
            ...(visual ? [visual] : []),
        ]),
        ...projectChapters(project, preferred),
    ], {inert: !active, 'data-presentation': project.presentation});
}

function projectControls(index, total) {
    const direction = (delta, key, symbol) => element('button', 'projects__arrow', [symbol], {
        type: 'button', 'aria-label': text(key), 'data-projects-index': (index + delta + total) % total,
        'data-projects-step': delta,
    });
    return [
        element('span', 'projects__position', [
            SEECHEN_I18N.format('PROJECTS', 'POSITION', {current: number(index + 1), total: number(total)}),
        ]),
        direction(-1, 'PREVIOUS', '←'),
        direction(1, 'NEXT', '→'),
    ];
}

/** The same controls select any published item without loading a new catalog. */
function showcase(layout, {items, index, slide}, preferred, reader) {
    const cards = items.map((project, position) => projectCard(project, preferred, position, index === position, reader));
    const stage = element('div', 'projects__stage', cards, {
        'aria-live': 'polite',
    });
    layout.props.class += ' projects--gallery';
    layout.props['data-presentation'] = items[index].presentation;
    if (items.length === 1) return [stage];

    if (slide) {
        stage.props['data-slide'] = slide.direction;
        cards[slide.from].props['data-leaving'] = true;
    }

    setSeeChenLayoutSlotChildren(layout, 'controls', projectControls(index, items.length));
    if (reader) return [stage];
    const choices = items.map((project, position) => {
        const locale = contentLocale(project, preferred);
        const copy = project.copy[locale];
        return element('button', 'projects__choice', [
            element('span', 'projects__label', [[number(position + 1), copy.category].join(text('TAG_SEPARATOR'))]),
            element('span', 'projects__name', [copy.title]),
        ], {
            type: 'button', lang: locale.replace('_', '-'), 'data-projects-index': position,
            'aria-pressed': String(position === index),
        });
    });
    return [stage, element('div', 'projects__choices', choices, {role: 'group', 'aria-label': text('SELECTED')})];
}

function projectChapters(project, preferred) {
    const locale = contentLocale(project, preferred, true);
    if (!locale) return [];
    const {title, story} = project.copy[locale];
    const path = router.pathFor('PROJECT_STORY', {slug: project.slug});
    const theme = themes.get(project.presentation);
    const page = theme?.render({project, copy: project.copy[locale], locale, element, path});
    if (page) return [page];
    const sections = story.map((chapter, index) => {
        const id = 'project-' + project.slug + '-' + (index + 1);
        return element('section', 'projects__chapter', [
            element('h2', 'projects__hand', [chapter.heading]),
            element('p', 'projects__summary', [chapter.body]),
        ], {id, tabindex: -1});
    });
    const links = sections.map((section, index) =>
        element('a', 'projects__chapter-link', [
            element('span', 'projects__number', [number(index + 1)], {'aria-hidden': 'true'}),
            story[index].heading,
        ], {href: path + '#' + section.props.id}),
    );
    return [element('div', 'projects__chapters', [
        element('aside', 'projects__outline', [
            ...fallbackLabel(locale, preferred),
            element('h2', 'projects__name', [title]),
            ...links,
        ]),
        element('div', 'projects__prose', sections),
    ], {lang: locale.replace('_', '-')})];
}

export function projectContent(layout, route, state) {
    const locale = SEECHEN_LANGUAGE.getLocale();
    const slug = route.params.slug;
    if (slug) {
        findSeeChenLayoutSlot(layout, 'back').props.href = router.pathFor('PROJECTS');
    }

    let children;
    if (state.failed) {
        children = [
            { tag: 'p', lang: 'PROJECTS', props: { role: 'alert' }, children: ['ERROR'] },
            { tag: 'button', lang: 'PROJECTS', props: { type: 'button', class: 'projects__link', 'data-projects-retry': '' }, children: ['RETRY'] },
        ];
    } else if (slug && state.index === -1) {
        children = [{tag: 'h1', lang: 'PROJECTS', children: ['MISSING']}];
    } else if (!state.items.length) {
        children = [{ tag: 'p', lang: 'PROJECTS', children: ['EMPTY'] }];
    } else if (slug || state.items[0].featured) {
        children = showcase(layout, state, locale, Boolean(slug));
    } else {
        children = state.items.map(project => projectCard(project, locale));
    }
    setSeeChenLayoutSlotChildren(layout, slug ? 'story' : 'entries', children);
    return layout;
}
