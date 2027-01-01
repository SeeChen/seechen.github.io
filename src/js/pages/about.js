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
 * @fileoverview About page lifecycle and section interactions.
 */

import { aboutContent } from '../components/about-content.js';
import { canTransition } from '../core/page-transition.js';
import { router } from '../core/route.js';
import { loadAboutPage, selectAboutSections } from '../repositories/about-repository.js';
import { loadArticleCatalog } from '../repositories/articles-repository.js';
import { SEECHEN_LANGUAGE } from '../services/language-service.js';
import { pageLink, scrollToFragment } from '../util/page-link.js';
import { logger } from '../util/logger.js';

function mountVersions(group, signal) {
    const panels = group.querySelector('.about__panels');
    const choices = [...group.querySelectorAll('.about__choice')];
    const indicator = choice => choice.labels[0].querySelector('.about__indicator');
    let current = choices.findIndex(choice => choice.checked);
    let animations = [];
    const cancel = () => {
        for (const animation of animations) animation.cancel();
        animations = [];
    };
    signal.addEventListener('abort', cancel, {once: true});
    group.addEventListener('change', event => {
        const next = choices.indexOf(event.target);
        if (next < 0 || next === current) return;

        // Capture the displayed geometry before interrupting a previous selection.
        const from = indicator(choices[current]).getBoundingClientRect();
        const height = panels.getBoundingClientRect().height;
        cancel();
        panels.children[current].setAttribute('inert', '');
        panels.children[next].removeAttribute('inert');
        current = next;
        if (!panels.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const marker = indicator(choices[next]);
        const to = marker.getBoundingClientRect();
        const offset = `translate(${from.left - to.left}px, ${from.top - to.top}px)`;
        const timing = {duration: 320, easing: 'cubic-bezier(.2, 0, 0, 1)'};
        if (to.width) {
            animations.push(marker.animate([
                {transform: `${offset} scaleX(${from.width / to.width})`},
                {transform: 'none'},
            ], timing));
        }
        const target = panels.getBoundingClientRect().height;
        if (target !== height) {
            animations.push(panels.animate([{height: height + 'px'}, {height: target + 'px'}], timing));
        }
    }, {signal});
    return cancel;
}

function handleClick(event) {
    const preview = event.target.closest('button[data-about-preview]');
    if (preview) {
        const toggle = () => {
            const expanded = preview.getAttribute('aria-pressed') === 'true';
            preview.setAttribute('aria-pressed', String(!expanded));
        };
        if (canTransition(preview)) {
            const transition = document.startViewTransition(toggle);
            transition.ready.catch(() => {}); // Rapid clicks can skip the snapshot.
        } else {
            toggle();
        }
        return;
    }

    const path = pageLink(event);
    if (!path) return;
    event.preventDefault();
    const link = event.target.closest('a[href]');
    const origin = {
        section: link.closest('section, header')?.id,
        href: link.href,
        scrollY: window.scrollY,
        top: link.getBoundingClientRect().top,
    };
    window.history.replaceState({...window.history.state, aboutOrigin: origin}, '');
    router.navigate(path).catch(error => logger.error('About navigation failed.', error));
}

// Disclosure and preview heights above the link can change while the page is away.
function restoreOrigin(root, origin) {
    const section = document.getElementById(origin.section);
    if (!section || !root.contains(section)) return;
    const link = [...section.querySelectorAll('a[href]')].find(item => item.href === origin.href);
    if (!link) return;
    const disclosure = link.closest('details');
    if (disclosure) disclosure.open = true;
    link.focus({preventScroll: true});
    window.scrollBy({top: link.getBoundingClientRect().top - origin.top, behavior: 'instant'});
}

function hasReadingList(state) {
    return state.sections.some(section => section.type === 'studio' &&
        section.articles?.collection && section.articles.limit !== 0);
}

async function suggestions(signal) {
    try {
        return await loadArticleCatalog(signal);
    } catch (error) {
        if (!signal.aborted) logger.warn('About article suggestions unavailable.', error);
        return null;
    }
}

function render(layout, state) {
    const sections = selectAboutSections(state, SEECHEN_LANGUAGE.getLocale());
    return aboutContent(layout, {...state, sections});
}

export default {
    async load(route, {signal}) {
        const state = await loadAboutPage(signal);
        // On return the expanded section must exist before scroll and snapshot restoration.
        const origin = window.history.state?.aboutOrigin;
        if (route.restore && origin && origin.scrollY === route.restore.scrollY) state.origin = origin;
        if ((route.restore?.detailPath || state.origin) && hasReadingList(state)) {
            state.catalog = await suggestions(signal);
            state.returnPath = route.restore.detailPath;
        }
        return state;
    },

    transformLayout(layout, route, state) {
        return render(layout, state);
    },

    mount(route, state, context) {
        const {signal} = context;
        const root = document.querySelector('[data-seechen-page="about"]');
        root.addEventListener('click', handleClick, {signal});
        state.cancelVersions = [...root.querySelectorAll('.about__versions')].map(group => mountVersions(group, signal));
        if (!state.returnPath && !state.origin && hasReadingList(state)) {
            suggestions(signal).then(catalog => {
                if (!catalog || !context.isActive()) return;
                state.catalog = catalog;
                context.renderLayout(layout => render(layout, state));
            });
        }
        if (state.origin) restoreOrigin(root, state.origin);
        else if (!route.restore) scrollToFragment(root);
    },

    refreshLanguage(change, state) {
        for (const cancel of state.cancelVersions) cancel();
    },
};
