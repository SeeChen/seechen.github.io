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
 * @fileoverview Home page lifecycle for SeeChen Website.
 */

import { populateHomeLayout } from '../components/home-content.js';
import { SEECHEN_COMPONENTS } from '../core/component-registry.js';
import { router } from '../core/route.js';
import { loadHomeSections } from '../repositories/home-repository.js';
import { SEECHEN_SITE_MANIFEST } from '../repositories/site-manifest-repository.js';
import { SEECHEN_I18N } from '../services/i18n-service.js';
import { SEECHEN_RESPONSIVE } from '../services/responsive.js';
import { SEECHEN_SECTION_SCROLLER } from '../services/section-scroller.js';
import { logger } from '../util/logger.js';
import { pageLink } from '../util/page-link.js';

const HOME_SELECTOR = '[data-seechen-page="home"]';
const CHRONICLE_PLAYER_SELECTOR = '#seechenHomeChronicle [data-seechen-media-player]';

export default {
    async load(route, context) {
        const {DATA, SITE, RELEASE} = await SEECHEN_SITE_MANIFEST.get();
        const state = {paths: DATA.HOME, site: SITE, release: RELEASE};
        const namespaces = {};
        const pending = [];
        if (SITE.HOME_SECTIONS?.TRAVEL_HIGHLIGHTS !== false) {
            namespaces.HOME_TRAVEL = '';
            pending.push(import('../components/home-travel-carousel.js').then(module => {
                state.attachCarousel = module.attachTravelCarousel;
            }));
        }
        if (SITE.HOME_SECTIONS?.YEAR_CHRONICLE !== false) {
            for (const name of SEECHEN_COMPONENTS.getNamespaces('MEDIA_PLAYER')) namespaces[name] = '';
            pending.push(SEECHEN_COMPONENTS.register('MEDIA_PLAYER'));
            pending.push(import('../components/media-player.js').then(module => {
                state.mediaPlayer = module.SEECHEN_MEDIA_PLAYER;
            }));
        }
        await Promise.all([...pending, context.loadRouteNamespaces(namespaces)]);
        return state;
    },

    transformLayout(layout, route, state) {
        return populateHomeLayout(layout, state);
    },

    refreshLanguage(change, state) {
        state.player?.refreshText();
    },

    async mount(route, state, context) {
        const root = document.querySelector(HOME_SELECTOR);
        const {signal} = context;
        let detachCarousel;
        let returnPath = route.restore?.detailPath;
        const origin = route.restore && history.state?.homeTravelOrigin;
        let returnHighlight = origin && origin.scrollY === route.restore.scrollY ? origin.id : undefined;
        // Let short screens scroll through Work before the section scroller advances.
        root.addEventListener('wheel', event => {
            const list = event.target.closest('[data-seechen-slot="work-projects"]');
            if (!list || event.ctrlKey) return;
            const remaining = list.scrollHeight - list.clientHeight - list.scrollTop;
            if ((event.deltaY > 0 && remaining > 1) || (event.deltaY < 0 && list.scrollTop > 0)) {
                event.stopPropagation();
            }
        }, {passive: true, signal});
        SEECHEN_SECTION_SCROLLER.attach({
            targets: [...root.querySelectorAll('[data-seechen-scroll-target]')],
            signal,
        });

        function render(refreshCarousel = false) {
            if (!context.isActive()) return;
            if (refreshCarousel) detachCarousel?.();
            context.renderLayout(layout => populateHomeLayout(layout, state));
            if (refreshCarousel && state.travelHighlights) {
                detachCarousel = state.attachCarousel(returnHighlight);
                returnHighlight = undefined;
            }
        }

        const unsubscribe = SEECHEN_RESPONSIVE.subscribe(() => render(true));
        signal.addEventListener('abort', () => {
            unsubscribe();
            detachCarousel?.();
        }, {once: true});

        function onSection(name, content) {
            if (!context.isActive()) return;
            state[name] = content;
            render(name === 'travelHighlights');
            if (name === 'workProjects' && returnPath && document.activeElement === document.body) {
                const link = [...root.querySelectorAll('[data-seechen-project] a')]
                    .find(item => item.origin === location.origin && item.pathname === returnPath);
                if (link) {
                    returnPath = null;
                    link.focus({preventScroll: true});
                    const list = link.closest('[data-seechen-slot="work-projects"]');
                    if (list.scrollHeight > list.clientHeight) {
                        const card = link.closest('[data-seechen-project]');
                        list.scrollTop += card.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
                    }
                }
            }
            if (name !== 'yearChronicle' || !content) return;

            try {
                state.player = state.mediaPlayer.attach(root.querySelector(CHRONICLE_PLAYER_SELECTOR), {
                    ...content,
                    RESOLVE_VIDEO_LABEL: () => SEECHEN_I18N.t('HOME', 'CHRONICLE_VIDEO_LABEL'),
                }, {signal});
            } catch (error) {
                logger.warn('Home chronicle player unavailable.', error);
                state.yearChronicle = null;
                render();
            }
        }

        const load = section => loadHomeSections(state.paths, {
            signal, section, onSection, images: state.site.IMAGES,
            visibility: state.site.HOME_SECTIONS,
        });
        root.addEventListener('click', async event => {
            const path = pageLink(event);
            if (path) {
                event.preventDefault();
                const card = event.target.closest('[data-seechen-travel-highlight]');
                if (card) {
                    const homeTravelOrigin = {id: card.dataset.seechenTravelHighlight, scrollY: window.scrollY};
                    history.replaceState({...history.state, homeTravelOrigin}, '');
                }
                router.navigate(path).catch(error => logger.error('Home navigation failed.', error));
                return;
            }
            const button = event.target.closest('[data-seechen-retry-section]');
            if (!button) return;
            button.disabled = true;
            try {
                await load(button.dataset.seechenRetrySection);
            } catch (error) {
                if (!signal.aborted) logger.error('Home retry failed.', error);
            } finally {
                button.disabled = false;
            }
        }, {signal});
        await load();
    },

    /** Disables Home interactions before another page takes ownership. */
};
