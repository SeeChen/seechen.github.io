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
 * @fileoverview Article catalog, collection and reader page lifecycle.
 */

import { articleError, articleList, articleReader } from '../components/article-content.js';
import { articleMetadata } from '../core/page-metadata.js';
import { decodePath, router } from '../core/route.js';
import { loadArticleCatalog, readArticle, selectArticles } from '../repositories/articles-repository.js';
import { SEECHEN_LANGUAGE } from '../services/language-service.js';
import { isPlainClick, pageLink } from '../util/page-link.js';
import { logger } from '../util/logger.js';

function feed(catalog, route) {
    const collection = new URLSearchParams(route.search).get('collection');
    return selectArticles(catalog, SEECHEN_LANGUAGE.getLocale(), collection, route.params.slug);
}

const motionPreference = () => window.matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotion = () => motionPreference().matches;
let rowObserver;

/** Stagger the rows in this viewport, independent of their position in a long catalog. */
function slideRows(rows, phase) {
    rows.forEach((row, index) => {
        row.style.setProperty('--articles-order', index);
        row.dataset.slide = phase;
    });
}

/** Observe each row only until it enters the viewport for the first time. */
function watchRows(entries, entering) {
    rowObserver.disconnect();
    if (reducedMotion()) return;
    const visible = [];
    for (const row of entries.children) {
        const {top, bottom} = row.getBoundingClientRect();
        if (top >= window.innerHeight) {
            rowObserver.observe(row);
        } else if (entering && bottom > 0) {
            visible.push(row);
        }
    }
    slideRows(visible, 'enter');
}

async function leaveRows(entries, signal) {
    const visible = [...entries.children].filter(row => {
        const {top, bottom} = row.getBoundingClientRect();
        return bottom > 0 && top < window.innerHeight;
    });
    slideRows(visible, 'leave');
    const animations = visible.flatMap(row => row.getAnimations());
    const cancel = () => animations.forEach(animation => animation.cancel());
    signal.addEventListener('abort', cancel, {once: true});
    await Promise.allSettled(animations.map(animation => animation.finished));
    signal.removeEventListener('abort', cancel);
    if (!signal.aborted) visible.forEach(row => row.removeAttribute('data-slide'));
}

function handleClick(event) {
    const retry = event.target.closest('button[data-articles-retry]');
    if (retry && isPlainClick(event)) {
        event.preventDefault();
        router.navigate(router.currentPath(), {replace: true})
            .catch(error => logger.error('Article retry failed.', error));
        return;
    }

    const path = pageLink(event);
    if (!path) return;
    const link = event.target.closest('a[href]');
    event.preventDefault();
    if (link.hasAttribute('aria-current')) return;
    if (link.hasAttribute('data-articles-back')) {
        // Skip only the chapter entries we pushed above this exact list.
        const depth = history.state?.articleDepth;
        if (depth && history.state.seechenRouteHistory?.previousRoutePath === path) {
            history.go(-depth - 1);
            return;
        }
        router.back(path).catch(error => logger.error('Article return failed.', error));
        return;
    }
    const navigation = router.navigate(path);
    navigation.catch(error => logger.error('Article navigation failed.', error));
}

let reader;

/** Keep the language picker's automatic focus return only until the next interaction or page swap. */
export function articleReturnFocus() {
    let trigger;
    return {
        observe(event) {
            const active = event.target.ownerDocument.activeElement;
            trigger = event.type === 'click' && event.target.closest('[data-seechen-action="language"]') &&
                active?.matches('[data-seechen-action="toggle-language"]') ? active : null;
        },
        restore(link) {
            const returned = trigger;
            trigger = null;
            if (!link || link.closest('[hidden], [inert], [aria-hidden="true"]')) return;
            const {activeElement, body} = link.ownerDocument;
            if (activeElement === body || (returned && activeElement === returned)) link.focus({preventScroll: true});
        },
    };
}

const returnFocus = articleReturnFocus();

/** A new destination starts at the current viewport, even halfway through a jump. */
export function articleScroll(view) {
    let frame;
    function cancel() {
        if (frame !== undefined) view.cancelAnimationFrame(frame);
        frame = undefined;
    }
    function move(destination, animate) {
        cancel();
        const start = view.scrollY;
        const distance = Math.abs(destination() - start);
        if (!animate || distance < 2) {
            view.scrollTo({top: destination(), behavior: 'instant'});
            return;
        }
        const duration = Math.min(780, 260 + 7 * Math.sqrt(distance));
        let began;
        function step(now) {
            began ??= now;
            const t = Math.min(1, (now - began) / duration);
            const progress = t * t * (3 - 2 * t);
            // Re-read the landing point as late images or a resized header settle.
            const top = start + (destination() - start) * progress;
            view.scrollTo({top, behavior: 'instant'});
            frame = t < 1 ? view.requestAnimationFrame(step) : undefined;
        }
        frame = view.requestAnimationFrame(step);
    }
    return {move, cancel, get moving() { return frame !== undefined; }};
}

/** Keep the two labels on one moving strip. Only the destination is real text. */
function slideChapter(current, label, direction) {
    const strip = current.firstElementChild;
    if (strip && Number(strip.dataset.direction) === direction) {
        // A fast scroll can cross several headings within one slide.
        strip.firstElementChild.textContent = label;
        return;
    }
    const row = document.createElement('span');
    row.textContent = label;
    const next = document.createElement('span');
    next.dataset.previous = current.textContent;
    next.dataset.direction = direction;
    if (strip) {
        // Reverse from the outgoing row's actual position, even halfway through.
        const bounds = current.getBoundingClientRect();
        const offset = strip.getBoundingClientRect().top - bounds.top;
        next.style.setProperty('--slide-from', offset + direction * bounds.height + 'px');
    }
    next.append(row);
    current.replaceChildren(next);
}

function mountReader(root, signal, previousIndex = -1) {
    const body = root.querySelector('.articles__body');
    if (!body) {
        root.removeAttribute('data-compact');
        return;
    }
    const controller = new AbortController();
    const options = {signal: AbortSignal.any([signal, controller.signal])};
    const toggle = root.querySelector('.articles__toggle');
    const current = toggle?.firstElementChild;
    function settle() {
        if (current?.firstElementChild) current.replaceChildren(current.textContent);
    }
    function finish(event) {
        if (event.target === current.firstElementChild) settle();
    }
    current?.addEventListener('animationend', finish, options);
    current?.addEventListener('animationcancel', finish, options);
    motionPreference().addEventListener('change', settle, options);
    options.signal.addEventListener('abort', settle, {once: true});
    const tools = root.querySelector('.articles__tools');
    root.removeAttribute('data-compact');
    tools.style.removeProperty('height');
    const back = root.querySelector('[data-articles-back]');
    const header = document.getElementById('componentNavigation');
    const nav = root.querySelector('.articles__chapters');
    const links = [...root.querySelectorAll('.articles__chapter')];
    nav?.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const headings = [...body.querySelectorAll(':scope > :is(h2,h3,h4,h5,h6)')];
    // The language refresh patches heading IDs in place before calling refreshLanguage.
    const originalIds = headings.map(heading => heading.id);
    const path = router.currentPath();
    const scroll = articleScroll(window);
    options.signal.addEventListener('abort', scroll.cancel, {once: true});
    let active = -1;
    let anchor;
    reader = {
        signal,
        get index() {
            const id = decodePath(location.hash.slice(1));
            const linked = originalIds.indexOf(id);
            return linked < 0 ? active : linked;
        },
        stop: () => controller.abort(),
    };
    options.signal.addEventListener('abort', () => { reader = null; }, {once: true});

    const branches = links.filter(link => link.matches('button'));
    const panel = nav?.parentElement;
    const steps = panel?.querySelectorAll('[data-step]');
    let inlineBranch;

    // A branch stays open only when it contains the chosen row, including itself.
    // Recompute this path on explicit actions, never on scroll or resize.
    function expand(branch) {
        for (const button of branches) {
            const open = branch && button.closest('.articles__branch').contains(branch);
            button.setAttribute('aria-expanded', String(Boolean(open)));
        }
    }

    // Only the fixed panel needs overflow controls. Compare with the entire
    // panel so the controls themselves cannot cause permanent overflow.
    function updateSteps() {
        if (!nav || panel.inert || !root.hasAttribute('data-compact')) return;
        panel.toggleAttribute('data-overflow', nav.scrollHeight > panel.clientHeight + 1);
        steps[0].setAttribute('aria-disabled', String(nav.scrollTop <= 1));
        steps[1].setAttribute('aria-disabled', String(nav.scrollTop + nav.clientHeight >= nav.scrollHeight - 1));
    }

    function reveal(link) {
        updateSteps();
        const rect = link.getBoundingClientRect();
        const bounds = nav.getBoundingClientRect();
        if (rect.top < bounds.top || rect.bottom > bounds.bottom) {
            nav.scrollTop += rect.top - bounds.top - Math.max(0, (bounds.height - rect.height) / 2);
            updateSteps();
        }
    }

    nav?.addEventListener('scroll', updateSteps, options);
    steps?.forEach(step => step.addEventListener('click', () => {
        nav.scrollBy({
            top: (step.dataset.step === 'up' ? -1 : 1) * Math.max(44, nav.clientHeight - 44),
            behavior: reducedMotion() ? 'instant' : 'smooth',
        });
    }, options));
    nav?.addEventListener('click', event => {
        const button = event.target.closest('button.articles__chapter');
        if (!button) return;
        const compact = root.hasAttribute('data-compact');
        const parent = button.closest('.articles__group')?.previousElementSibling.firstElementChild;
        const branch = button.getAttribute('aria-expanded') === 'true' ? parent : button;
        expand(branch);
        if (compact) {
            reveal(button);
        } else {
            inlineBranch = branch;
            // Closing a long preceding sibling may move the chosen row above the header.
            const top = button.getBoundingClientRect().top;
            const margin = parseFloat(getComputedStyle(nav).scrollMarginTop);
            if (top < margin) window.scrollBy({top: top - margin, behavior: 'instant'});
        }
    }, options);
    expand(null);

    function setBar(compact) {
        if (root.hasAttribute('data-compact') === compact) return;
        if (compact) {
            // Keep the inline list's footprint when its contents become a fixed overlay.
            tools.style.height = tools.getBoundingClientRect().height + 'px';
            root.setAttribute('data-compact', '');
            if (nav.contains(document.activeElement)) toggle.focus({preventScroll: true});
            panel.inert = true;
        } else {
            const focused = document.activeElement === toggle || panel.contains(document.activeElement);
            settle();
            root.removeAttribute('data-compact');
            toggle.removeAttribute('data-disclosure');
            close();
            tools.style.removeProperty('height');
            if (focused) {
                inlineBranch = links[active];
                expand(inlineBranch);
                links[active]?.focus({preventScroll: true});
            }
        }
    }

    function track(event) {
        // The site header leaves with the page when the full-height footer enters.
        if (header) {
            const top = Math.max(0, header.getBoundingClientRect().bottom) + 'px';
            if (root.style.getPropertyValue('--bar-top') !== top) root.style.setProperty('--bar-top', top);
        }
        if (!headings.length) return;
        const line = parseFloat(getComputedStyle(headings[0]).scrollMarginTop) + 2;
        const compact = tools.getBoundingClientRect().bottom <= line;
        const slide = event?.type === 'scroll' && compact && root.hasAttribute('data-compact');
        setBar(compact);
        let index = headings.findLastIndex(heading => heading.getBoundingClientRect().top <= line);
        // The opening copy belongs to the first chapter.
        index = Math.max(0, index);
        if (index === active) return;
        const direction = Math.sign(index - active);
        links[active]?.removeAttribute('aria-current');
        active = index;
        links[index].setAttribute('aria-current', 'location');
        const label = [...links[index].children].map(part => part.textContent).join(' ');
        if (slide && !reducedMotion()) slideChapter(current, label, direction);
        else current.textContent = label;
        toggle.setAttribute('aria-label', nav.getAttribute('aria-label') + ' · ' + label);
    }

    function close() {
        if (!toggle) return;
        if (toggle.getAttribute('aria-expanded') === 'true') expand(inlineBranch);
        toggle.setAttribute('aria-expanded', 'false');
        panel.removeAttribute('data-overflow');
        panel.inert = root.hasAttribute('data-compact');
    }

    function locate(target, interactive = false) {
        close();
        anchor = target;
        if (target && interactive) {
            if (!target.matches('a[href]')) target.tabIndex = -1;
            target.focus({preventScroll: true});
        }
        const destination = target
            ? () => window.scrollY + target.getBoundingClientRect().top - parseFloat(getComputedStyle(target).scrollMarginTop)
            : () => history.state?.articleStart ?? 0;
        scroll.move(destination, interactive && !reducedMotion());
        track();
    }

    function restore(event) {
        if (router.currentPath() !== path) return;
        const id = decodePath(location.hash.slice(1));
        const target = id && body.querySelector('#' + CSS.escape(id));
        if (target) {
            locate(target, Boolean(event));
        } else if (id && headings[history.state?.articleSection]) {
            translate(history.state.articleSection);
        } else if (!id) {
            locate(null, Boolean(event));
        }
    }

    function translate(index) {
        const target = headings[index];
        const linked = Boolean(location.hash);
        if (linked) {
            history.replaceState({...history.state, articleSection: index}, '', target ? '#' + target.id : path);
        }
        if (target && (linked || index > 0)) locate(target);
    }

    root.addEventListener('click', event => {
        const link = event.target.closest('a[href]');
        if (!link?.hash || !isPlainClick(event) || link.target || link.hasAttribute('download') ||
            link.origin !== location.origin || link.pathname + link.search !== path) return;
        const target = body.querySelector('#' + CSS.escape(decodePath(link.hash.slice(1))));
        if (!target) return;
        event.preventDefault();
        if (location.hash !== link.hash) {
            if (!location.hash) history.replaceState({...history.state, articleStart: window.scrollY}, '');
            history.pushState({
                ...history.state,
                articleDepth: (history.state?.articleDepth || 0) + 1,
                articleSection: headings.indexOf(target),
            }, '', link.hash);
        }
        locate(target, true);
    }, options);
    toggle?.addEventListener('click', () => {
        const open = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('data-disclosure', '');
        if (!open) return close();
        toggle.setAttribute('aria-expanded', 'true');
        panel.inert = false;
        expand(links[active]);
        reveal(links[active]);
    }, options);
    function dismiss(event) {
        returnFocus.observe(event);
        if (!event.target.closest('.articles__contents')) close();
    }
    document.addEventListener('click', dismiss, options);
    document.addEventListener('focusin', dismiss, options);
    root.addEventListener('keydown', event => {
        if (event.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') {
            close();
            toggle.focus({preventScroll: true});
        }
    }, options);
    window.addEventListener('popstate', restore, options);
    window.addEventListener('scroll', track, options);
    function measure() {
        root.style.setProperty('--back-width', back.offsetWidth + 'px');
        updateSteps();
        track();
    }
    window.addEventListener('resize', measure, options);
    close();
    measure();
    if (previousIndex >= 0) translate(previousIndex);
    else if (location.hash) restore();
    track();
    // Covers, inline images and fonts can finish after a direct fragment jump.
    const observer = new ResizeObserver(entries => {
        if (entries.some(entry => entry.target === back)) {
            root.style.setProperty('--back-width', back.offsetWidth + 'px');
        }
        if (entries.some(entry => entry.target === root)) {
            if (anchor && !scroll.moving && toggle?.getAttribute('aria-expanded') !== 'true') locate(anchor);
            else track();
        }
        updateSteps();
    });
    observer.observe(root);
    observer.observe(back);
    if (nav) observer.observe(nav);
    options.signal.addEventListener('abort', () => observer.disconnect(), {once: true});
    function interrupt() {
        anchor = null;
        scroll.cancel();
    }
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
        window.addEventListener(type, interrupt, {...options, passive: true});
    }
}

export default {
    metadata(route, catalog) {
        if (!catalog) return null;
        if (!route.params.slug) return;
        const item = feed(catalog, route).items.find(item => item.slug === route.params.slug);
        return item ? articleMetadata(item) : null;
    },

    async load(route, {signal}) {
        try {
            return await loadArticleCatalog(signal);
        } catch (error) {
            if (signal.aborted) throw error;
            logger.error('Article catalog unavailable.', error);
            return null;
        }
    },

    async transformLayout(layout, route, catalog, {signal}) {
        const {slug} = route.params;
        if (!catalog) return articleError(layout, Boolean(slug));

        const selection = feed(catalog, route);
        if (!slug) return articleList(layout, selection);

        const {items, selected} = selection;
        const index = items.findIndex(item => item.slug === slug);
        const current = items[index];
        let body;
        if (current) {
            try {
                // A language refresh uses the same catalog but may select a different file.
                body = await readArticle(current.path, signal);
            } catch (error) {
                if (signal.aborted) throw error;
                logger.error('Article body unavailable.', error);
                return articleError(layout, true, selected);
            }
        }
        return articleReader(layout, current, body, items[index + 1], selected, selection.related);
    },

    canUpdateRoute(previous, next) {
        return !previous.params.slug && !next.params.slug && previous.search !== next.search;
    },

    async updateRoute(previous, next, catalog, context, signal) {
        if (!catalog) return catalog;
        const entries = document.querySelector('.articles__entries');
        if (!reducedMotion()) await leaveRows(entries, signal);
        if (signal.aborted) return catalog;

        context.renderLayout(layout => articleList(layout, feed(catalog, next)));
        // A pinned filter can be selected far below the start of the next collection.
        if (next.restore) {
            window.scrollTo({top: next.restore.scrollY, behavior: 'instant'});
        } else if (entries.getBoundingClientRect().top < parseFloat(getComputedStyle(entries).scrollMarginTop)) {
            entries.scrollIntoView({block: 'start', behavior: 'instant'});
        }
        watchRows(entries, true);
        return catalog;
    },

    mount(route, catalog, {signal}) {
        const root = document.querySelector('[data-seechen-page="articles"]');
        root.addEventListener('click', handleClick, {signal});
        const path = !route.params.slug && route.restore?.detailPath;
        returnFocus.restore(path && root.querySelector('[data-motion-title="' + CSS.escape(path) + '"] .articles__open'));
        if (!route.params.slug) {
            rowObserver = new IntersectionObserver((changes, observer) => {
                const incoming = changes.filter(change => change.isIntersecting).map(change => change.target);
                for (const row of incoming) observer.unobserve(row);
                slideRows(incoming, 'enter');
            });
            root.addEventListener('animationend', event => {
                if (event.animationName === 'articles-arrive') {
                    event.target.removeAttribute('data-slide');
                    event.target.style.removeProperty('--articles-order');
                }
            }, {signal});
            signal.addEventListener('abort', () => rowObserver.disconnect(), {once: true});
            watchRows(root.querySelector('.articles__entries'), false);
        } else {
            mountReader(root, signal);
            if (!window.location.hash && !route.restore && root.querySelector('.articles__heading')) {
                root.setAttribute('data-reveal', '');
            }
        }
    },

    refreshLanguage(change, catalog, {signal}) {
        const root = document.querySelector('.articles--reader');
        if (!root) return;
        const index = reader?.index;
        const lifetime = reader?.signal ?? signal;
        reader?.stop();
        mountReader(root, lifetime, index);
    },
};
