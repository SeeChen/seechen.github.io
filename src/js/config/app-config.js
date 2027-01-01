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
 * @fileoverview Static application configuration for SeeChen Website.
 */

import { freezeSeeChenObject } from '../util/type.js';

export const SEECHEN_WEBPAGE_CONFIG = freezeSeeChenObject({
    LANGUAGE: {
        DEFAULT: 'en_US',
        SUPPORTED: ['zh_CN', 'en_US'],
        ALIASES: {
            en: 'en_US',
            zh: 'zh_CN',
            'zh-SG': 'zh_CN',
            'zh-MY': 'zh_CN',
            'zh-Hans': 'zh_CN',
            'zh-Hans-CN': 'zh_CN',
            'zh-Hans-SG': 'zh_CN',
            'zh-Hans-MY': 'zh_CN',
        },
        COOKIE: 'amberLanguage',
        LEGACY_COOKIE: 'userLanguage',
        COOKIE_DAYS: 30,
    },

    MARKDOWN: {
        GFM: true,
        MATH: true,
        HIGHLIGHT: true,
    },

    API: {
        // Empty serves the configured content paths locally. An API prefix may
        // include a version directory. Absolute endpoint URLs take precedence.
        BASE_URL: '',
        TIMEOUT_MS: 15000,
    },

    DATA: {
        DEFAULT_PAGE_LIMIT: 10,
    },

    RESPONSIVE: {
        VIEWPORT: {
            MOBILE: 'MOBILE',
            TABLET: 'TABLET',
            DESKTOP: 'DESKTOP',
        },
        BREAKPOINTS: {
            TABLET_MIN_WIDTH: 768,
            DESKTOP_MIN_WIDTH: 1200,
        },
    },

    REGISTRY: {
        SITE_MANIFEST: '/public/config/site-manifest.json',

        PAGES_LAYOUT: {
            LOADING: '/public/layouts/global/loading.json',
            HOME: '/public/layouts/pages/home.json',
            PROJECTS: '/public/layouts/pages/projects.json',
            PROJECT_STORY: '/public/layouts/pages/project-story.json',
            ARTICLES: '/public/layouts/pages/articles.json',
            ARTICLE: '/public/layouts/pages/article.json',
            ABOUT: '/public/layouts/pages/about.json',
            TRAVEL: '/public/layouts/pages/travel.json',
            NOT_FOUND: '/public/layouts/pages/not-found.json',
        },

        COMPONENTS_LAYOUT: {
            LOADING_DOT: {
                PATH: '/public/layouts/components/loading-dot.json',
                STYLE: '/src/style/components/loading-dot.css',
            },
            MEDIA_PLAYER: {
                PATH: '/public/layouts/components/media-player.json',
                STYLE: '/src/style/components/media-player.css',
                I18N: ['MEDIA_PLAYER'],
            },
            NAVIGATION: {
                PATH: '/public/layouts/components/navigation.json',
                STYLE: '/src/style/components/navigation.css',
            },
            FOOTER: {
                PATH: '/public/layouts/components/footer.json',
                STYLE: '/src/style/components/footer.css',
            },
        },

        LANGUAGE_PATH: {
            ROOT: '/public/i18n',
            LOADING: 'general/loading',
            SHELL: 'general/shell',
            MARKDOWN: 'general/markdown',
            FOOTER: 'general/footer',
            MEDIA_PLAYER: 'general/media-player',
            HOME: 'pages/home',
            HOME_TRAVEL: 'pages/home/travel',
            PROJECTS: 'pages/projects',
            ARTICLES: 'pages/articles',
            ABOUT: 'pages/about',
            TRAVEL: 'pages/travel',
        },

        STYLE_PATH: {
            GLOBAL: '/src/style/core/global.css',
            APP: '/src/style/app.css',
            LOADING: '/src/style/pages/loading.css',
        },
    },

    NAVIGATION_VARIANTS: {
        EDITORIAL: 'EDITORIAL',
        GLOBE: 'GLOBE',
        DEFAULT: 'DEFAULT',
    },

    APP_SHELL: {
        I18N: ['LOADING', 'SHELL', 'FOOTER'],
        REGIONS: {
            LOADING: {
                SELECTOR: '#componentLoading',
            },

            NAVIGATION: {
                SELECTOR: '#componentNavigation',
                HIDE_WHEN_EMPTY: true,
            },

            BODY: {
                SELECTOR: '#componentBody',
            },

            FOOTER: {
                SELECTOR: '#componentFooter',
                HIDE_WHEN_EMPTY: true,
            },
        },
    },

    PAGES: {
        DEFAULT_REGION: 'BODY',

        HOME: {
            REGION: 'BODY',
            LAYOUT: 'HOME',
            STYLE: '/src/style/pages/home.css',
            SCRIPT: '/src/js/pages/home.js',
            I18N: ['HOME'],
            EVENT_SCOPE: 'PAGE:HOME',
        },

        PROJECTS: {
            REGION: 'BODY',
            LAYOUT: 'PROJECTS',
            STYLE: '/src/style/pages/projects.css',
            SCRIPT: '/src/js/pages/projects.js',
            I18N: ['PROJECTS'],
            EVENT_SCOPE: 'PAGE:PROJECTS',
            SWIPE_THRESHOLD_PX: 48,
        },

        ARTICLES: {
            REGION: 'BODY',
            LAYOUT: 'ARTICLES',
            STYLE: '/src/style/pages/articles.css',
            SCRIPT: '/src/js/pages/articles.js',
            I18N: ['ARTICLES', 'MARKDOWN'],
            EVENT_SCOPE: 'PAGE:ARTICLES',
        },

        ABOUT: {
            REGION: 'BODY',
            LAYOUT: 'ABOUT',
            STYLE: '/src/style/pages/about.css',
            SCRIPT: '/src/js/pages/about.js',
            I18N: ['ABOUT', 'MARKDOWN'],
            EVENT_SCOPE: 'PAGE:ABOUT',
        },

        LOADING: {
            REGION: 'LOADING',
            LAYOUT: 'LOADING',
            STYLE: '/src/style/pages/loading.css',
            SCRIPT: '',
            COMPONENTS: ['LOADING_DOT'],
            I18N: ['LOADING'],
            EVENT_SCOPE: 'PAGE:LOADING',
        },

        TRAVEL: {
            REGION: 'BODY',
            LAYOUT: 'TRAVEL',
            STYLE: '/src/style/pages/travel.css',
            SCRIPT: '/src/js/pages/travel.js',
            COMPONENTS: ['LOADING_DOT'],
            I18N: ['TRAVEL'],
            EVENT_SCOPE: 'PAGE:TRAVEL',
        },

        NOT_FOUND: {
            REGION: 'BODY',
            LAYOUT: 'NOT_FOUND',
            STYLE: '/src/style/pages/not-found.css',
            SCRIPT: '/src/js/pages/not-found.js',
            I18N: [],
            EVENT_SCOPE: 'PAGE:NOT_FOUND',
        },
    },

    ROUTER: {
        PRESERVE_ORIGINAL_URL: true,
        NOT_FOUND_ROUTE: 'NOT_FOUND',
    },
});
