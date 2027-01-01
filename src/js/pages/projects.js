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
 * @fileoverview Project list and story page lifecycle.
 */

import { mountProject, projectContent } from '../components/project-content.js';
import { SEECHEN_WEBPAGE_CONFIG } from '../config/app-config.js';
import { projectMetadata } from '../core/page-metadata.js';
import { router } from '../core/route.js';
import { listProjects } from '../repositories/projects-repository.js';
import { SEECHEN_LANGUAGE } from '../services/language-service.js';
import { SEECHEN_DEFAULT_LOCALE } from '../util/language.js';
import { isPlainClick } from '../util/page-link.js';
import { logger } from '../util/logger.js';

function handleLink(event, route, state) {
    if (!isPlainClick(event)) return;

    const link = event.target.closest('a[data-projects-route], a[data-projects-back], button[data-projects-retry]');
    if (!link) return;
    event.preventDefault();
    let navigation;
    if (link.hasAttribute('data-projects-retry')) {
        navigation = router.navigate(router.currentPath(), { replace: true });
    } else if (link.hasAttribute('data-projects-back')) {
        navigation = router.back(link.pathname + link.search);
    } else {
        // The router remembers the destination article and scroll position.
        // The gallery URL alone cannot identify which project linked to it.
        if (!route.params.slug && link.closest('.projects__chapters')) {
            const projectOrigin = {
                slug: state.items[state.index].slug,
                detailPath: router.matchRoute(link.pathname).normalizedPath,
            };
            window.history.replaceState({...window.history.state, projectOrigin}, '');
        }
        navigation = router.navigate(link.pathname + link.search);
    }
    navigation.catch(error => logger.error('Projects navigation failed.', error));
}

function showProject(index, step, route, state, context) {
    const from = state.index;
    const offset = window.scrollY;
    const slide = {from, direction: (step || index - from) > 0 ? 'next' : 'previous'};
    state.controller.abort();
    state.index = index;
    context.renderLayout(layout => projectContent(layout, route, {...state, slide}));
    state.activate(from, offset);
}

const COVER_THRESHOLD = .4;

function verticalWheel(event) {
    return event.cancelable && !event.defaultPrevented && !event.ctrlKey && !event.metaKey &&
        !event.altKey && !event.shiftKey && Math.abs(event.deltaY) > Math.abs(event.deltaX);
}

/** A decaying trackpad tail can continue after the browser reports scrollend. */
function continuesWheel(previous, event) {
    if (!previous || Math.sign(previous.deltaY) !== Math.sign(event.deltaY)) return false;
    const gap = event.timeStamp - previous.timeStamp;
    return gap < 160 || (gap < 360 && Math.abs(event.deltaY) < Math.abs(previous.deltaY));
}

/** Keep the story in normal flow, including while the edges fold back at the footer. */
function mountFrame(root, stage, signal) {
    const reader = root.classList.contains('projects--story');
    const navigation = document.getElementById('componentNavigation');
    const hero = root.querySelector('.projects__hero');
    const controls = hero.querySelector('.projects__controls');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let paper;
    let reading = reader;
    let folded = false;
    let animation;
    let wheel;
    let drag;

    function coverTop() {
        return Math.round(stage.getBoundingClientRect().top + window.scrollY - navigation.offsetHeight);
    }

    function paint(progress) {
        root.toggleAttribute('data-reading', reading || progress > 0);
        root.style.setProperty('--projects-progress', progress);
        const {bottom} = stage.getBoundingClientRect();
        const header = navigation.offsetHeight;
        // A small dead band keeps fractional scroll and resize events from toggling the footer.
        folded = progress === 1 && bottom < window.innerHeight - (folded ? 1 : 3);
        const open = progress === 1 && !folded;
        root.toggleAttribute('data-open', open);
        root.toggleAttribute('data-end', folded);
        root.style.setProperty('--projects-fold', Number(folded));
        const exit = Math.min(0, bottom - header - controls.offsetHeight - 12);
        root.style.setProperty('--projects-exit', exit + 'px');
        navigation.toggleAttribute('data-projects', open);
        if (open && !paper) {
            paper = getComputedStyle(stage.querySelector(':not([inert]).projects__showcase')).backgroundColor;
            navigation.style.setProperty('--projects-paper', paper);
        }
    }

    // Complete the cover independently of scroll distance. Never derive the
    // trigger from the changing height of the expanded story.
    function settle(expand, intro) {
        reading = expand;
        const start = Math.min(window.scrollY, intro);
        const end = expand ? intro : 0;
        let previous = performance.now();
        let elapsed = 0;
        function tick(now) {
            // A slow first layout must not skip the entire opening animation.
            elapsed += Math.max(0, Math.min(120, now - previous));
            previous = now;
            const t = reduced.matches ? 1 : Math.min(1, elapsed / 360);
            const amount = 1 - (1 - t) ** 3;
            window.scrollTo({top: start + (end - start) * amount, behavior: 'instant'});
            paint(expand ? amount : 1 - amount);
            animation = t < 1 ? requestAnimationFrame(tick) : null;
        }
        tick(previous);
    }

    function update() {
        if (animation) return;
        if (!reader) {
            const intro = coverTop();
            const expand = window.scrollY >= intro * COVER_THRESHOLD;
            if (expand !== reading) {
                settle(expand, intro);
                return;
            }
        }
        paint(Number(reading));
    }

    // Finish the wheel gesture that opened the cover before returning to native scrolling.
    function coverWheel(event) {
        if (!verticalWheel(event)) return;
        if (!animation && !continuesWheel(wheel, event)) {
            if (reading || event.deltaY <= 0 || event.deltaMode !== 0) return;
            const intro = coverTop();
            if (window.scrollY + event.deltaY < intro * COVER_THRESHOLD) return;
            settle(true, intro);
        }
        event.preventDefault();
        wheel = event;
    }

    // Native touch inertia would otherwise carry the opening drag into the story.
    function coverDrag(event) {
        if (!drag || event.touches.length !== 1 || !event.cancelable) return;
        if (!drag.claimed) {
            const dy = drag.start.clientY - event.touches[0].clientY;
            if (dy <= Math.abs(event.touches[0].clientX - drag.start.clientX)) {
                drag = null;
                return;
            }
            const intro = coverTop();
            if (Math.round(drag.y + dy) >= intro * COVER_THRESHOLD) {
                drag.claimed = true;
                settle(true, intro);
            } else {
                window.scrollTo({top: drag.y + dy, behavior: 'instant'});
            }
        }
        event.preventDefault();
    }

    // Native keyboard scrolling can continue past an instant (reduced-motion) expansion.
    function coverKey(event) {
        if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey ||
            !['PageDown', ' ', 'ArrowDown'].includes(event.key) || window.visualViewport?.scale > 1 ||
            event.target.closest?.('input, select, textarea, [contenteditable], [role="slider"]') ||
            (event.key === ' ' && event.target.closest?.('button, [role="button"], summary'))) return;
        if (animation) {
            event.preventDefault();
            return;
        }
        if (reading) return;
        const intro = coverTop();
        if (event.key === 'ArrowDown' && window.scrollY + 40 < intro * COVER_THRESHOLD) return;
        event.preventDefault();
        settle(true, intro);
    }

    if (!reader) {
        window.addEventListener('keydown', coverKey, {signal});
        root.addEventListener('wheel', coverWheel, {signal, capture: true, passive: false});
        root.addEventListener('touchstart', event => {
            drag = !reading && !animation && event.touches.length === 1 && !(window.visualViewport?.scale > 1) ?
                {start: event.touches[0], y: window.scrollY} : null;
        }, {signal, passive: true});
        root.addEventListener('touchmove', coverDrag, {signal, passive: false});
    }

    function goToChapter(section, smooth) {
        if (!section?.matches('.projects__showcase:not([inert]) .projects__chapter')) return;
        section.scrollIntoView({block: 'start', behavior: smooth && !reduced.matches ? 'smooth' : 'instant'});
        section.focus({preventScroll: true});
    }

    root.addEventListener('click', event => {
        if (!isPlainClick(event)) return;
        const link = event.target.closest('.projects__chapter-link');
        if (!link) return;
        event.preventDefault();
        goToChapter(document.getElementById(link.hash.slice(1)), true);
    }, {signal});

    const resize = new ResizeObserver(update);
    resize.observe(stage);
    resize.observe(navigation);
    window.addEventListener('scroll', update, {passive: true, signal});
    window.addEventListener('resize', update, {signal});
    reduced.addEventListener('change', update, {signal});
    signal.addEventListener('abort', () => {
        cancelAnimationFrame(animation);
        resize.disconnect();
        navigation.removeAttribute('data-projects');
        navigation.style.removeProperty('--projects-paper');
    }, {once: true});

    return {
        reset(from, y) {
            paper = null;
            if (from !== undefined) {
                cancelAnimationFrame(animation);
                animation = null;
                wheel = drag = null;
                const target = reader || !reading ? 0 : coverTop();
                window.scrollTo({top: target, behavior: 'instant'});
                // Keep the old page at its former reading position while the next cover slides over it.
                stage.children[from].style.top = (window.scrollY - y) + 'px';
                if (!hero.contains(document.activeElement)) {
                    hero.querySelector('.projects__arrow')?.focus({preventScroll: true});
                }
            }
            update();
        },
        restore(restore) {
            if (restore?.scrollY) {
                cancelAnimationFrame(animation);
                animation = null;
                reading = reader || restore.scrollY >= coverTop() * COVER_THRESHOLD;
                paint(Number(reading));
                window.scrollTo({top: restore.scrollY, behavior: 'instant'});
            } else if (reader && window.location.hash) {
                goToChapter(document.getElementById(window.location.hash.slice(1)), false);
            }
            update();
        },
    };
}

/** Preserve the direction of an arrow or swipe even when it wraps past the last card. */
function mountShowcase(root, route, state, context) {
    const stage = root.querySelector('.projects__stage');
    if (!stage) return;
    const {signal} = context;
    const frame = mountFrame(root, stage, signal);
    state.activate = (from, offset) => {
        state.controller = new AbortController();
        const current = stage.children[state.index];
        current.style.removeProperty('top');
        frame.reset(from, offset);
        mountProject(current, state.controller.signal);
    };
    signal.addEventListener('abort', () => state.controller.abort(), {once: true});
    state.activate();
    frame.restore(route.restore);
    if (route.restore?.detailPath) {
        const links = stage.children[state.index].querySelectorAll('[data-projects-route]');
        const origin = [...links].find(link => router.matchRoute(link.pathname).normalizedPath === route.restore.detailPath);
        origin?.focus({preventScroll: true});
    }
    if (stage.children.length < 2) return;
    const {SWIPE_THRESHOLD_PX} = SEECHEN_WEBPAGE_CONFIG.PAGES.PROJECTS;
    const entries = root.querySelector('.projects__entries');

    // Finish the current overlap before starting another. Repeated input only
    // needs the last requested destination, including arrows through the wrap.
    let pending;
    let shade;
    let navigating = false;

    function resume() {
        const target = pending;
        pending = null;
        if (target && !signal.aborted) select(target.index, target.step);
    }

    function select(index, step) {
        if (pending && step) index = (pending.index + step + state.items.length) % state.items.length;
        if (navigating) {
            pending = {index, step};
            return;
        }
        const entering = stage.children[state.index].getAnimations()
            .find(animation => animation.animationName === 'projects-enter');
        if (entering) {
            if (!pending) {
                entering.updatePlaybackRate(2.5);
                shade?.updatePlaybackRate(2.5);
                entering.finished.then(resume, () => { pending = null; });
            }
            pending = {index, step};
            return;
        }
        if (index === state.index) return;
        if (route.params.slug) {
            state.step = step;
            const path = router.pathFor('PROJECT_STORY', {slug: state.items[index].slug});
            navigating = true;
            router.navigate(path, {replace: true})
                .catch(error => logger.error('Project navigation failed.', error))
                .finally(() => {
                    navigating = false;
                    resume();
                });
        } else {
            showProject(index, step, route, state, context);
        }
    }

    // Carry the outgoing surface under the stationary controls at the same speed as the card.
    stage.addEventListener('animationstart', event => {
        if (event.animationName !== 'projects-enter' || !root.hasAttribute('data-open')) return;
        const previous = stage.querySelector('[data-leaving]');
        const entering = event.target.getAnimations().find(item => item.animationName === event.animationName);
        if (!entering || !previous) return;
        const color = getComputedStyle(previous).backgroundColor;
        const cover = stage.dataset.slide === 'next' ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)';
        const {easing} = entering.effect.getKeyframes()[0];
        const overlay = root.animate([
            {backgroundColor: color, clipPath: 'inset(0)'},
            {backgroundColor: color, clipPath: cover},
        ], {...entering.effect.getTiming(), easing, pseudoElement: '::after'});
        overlay.playbackRate = entering.playbackRate;
        overlay.startTime = entering.startTime;
        shade = overlay;
        const clear = () => {
            overlay.cancel();
            if (shade === overlay) shade = null;
        };
        entering.finished.then(clear, clear);
    }, {signal});

    root.addEventListener('click', event => {
        const button = event.target.closest('button[data-projects-index]');
        if (button) select(Number(button.dataset.projectsIndex), Number(button.dataset.projectsStep ?? 0));
    }, {signal});

    signal.addEventListener('abort', () => shade?.cancel(), {once: true});
    root.addEventListener('keydown', event => {
        if (!event.target.closest('.projects__controls, .projects__choices') ||
            !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        const step = event.key === 'ArrowRight' ? 1 : -1;
        const index = (state.index + step + state.items.length) % state.items.length;
        select(index, step);
    }, {signal});

    let start;
    entries.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0 || event.target.closest('a, button, input, select, textarea')) {
            start = null;
            return;
        }
        if (event.pointerType === 'mouse') {
            if (!event.target.closest('.projects__visual')) return;
            entries.setPointerCapture(event.pointerId);
        }
        start = event;
    }, {signal});
    entries.addEventListener('pointercancel', () => { start = null; }, {signal});
    root.addEventListener('touchmove', event => {
        if (event.defaultPrevented || event.touches.length > 1) start = null;
    }, {signal, passive: true});
    entries.addEventListener('pointerup', event => {
        if (start?.pointerId !== event.pointerId) return;
        const dx = event.clientX - start.clientX;
        const dy = event.clientY - start.clientY;
        start = null;
        if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy)) return;
        const step = dx < 0 ? 1 : -1;
        const total = state.items.length;
        select((state.index + step + total) % total, step);
    }, {signal});
}

export default {
    metadata(route, state) {
        if (state.failed) return null;
        if (!route.params.slug) return;
        const copy = state.items[state.index]?.copy;
        if (!copy) return null;
        const locale = [SEECHEN_LANGUAGE.getLocale(), SEECHEN_DEFAULT_LOCALE, ...Object.keys(copy)]
            .find(key => copy[key]?.story?.length);
        return locale ? projectMetadata(copy[locale]) : null;
    },

    async load(route, { signal }) {
        try {
            const {slug} = route.params;
            const items = await listProjects(signal);
            if (slug) {
                const stories = items.filter(item => Object.values(item.copy).some(copy => copy.story.length));
                return {items: stories, index: stories.findIndex(item => item.slug === slug)};
            }
            const path = route.restore?.detailPath;
            const origin = window.history.state?.projectOrigin;
            const previous = path && (origin?.detailPath === path ? origin.slug : router.matchRoute(path).params.slug);
            return {items, index: Math.max(0, items.findIndex(item => item.slug === previous))};
        } catch (error) {
            if (signal.aborted) throw error;
            logger.error('Projects catalog unavailable.', error);
            return { failed: true };
        }
    },

    transformLayout: projectContent,

    canUpdateRoute(previous, next, state) {
        return previous.params.slug && state.index >= 0 && previous.params.slug !== next.params.slug &&
            state.items.some(item => item.slug === next.params.slug);
    },

    updateRoute(previous, next, state, context) {
        const index = state.items.findIndex(item => item.slug === next.params.slug);
        showProject(index, state.step, next, state, context);
        delete state.step;
        return state;
    },

    refreshLanguage(change, state) {
        if (!state.activate) return;
        state.controller.abort();
        state.activate();
    },

    mount(route, state, context) {
        const root = document.querySelector('[data-seechen-page="projects"]');
        root.addEventListener('click', event => handleLink(event, route, state), {signal: context.signal});
        mountShowcase(root, route, state, context);
    },
};
