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
 * @fileoverview Internal link handling and in-page fragment navigation.
 */

import { decodePath, router } from '../core/route.js';

const fragmentPages = new WeakSet();

// The SPA uses manual scroll restoration. Native fragment entries have no
// destination element when Back removes the hash, so retain the originating link.
function rememberFragmentOrigin(event) {
    if (!isPlainClick(event) || location.hash) return;
    const link = event.target.closest('a[href^="#"]');
    if (!link?.hash || link.target || link.hasAttribute('download')) return;
    const fragmentOrigin = {href: link.href, top: window.scrollY};
    history.replaceState({...history.state, fragmentOrigin}, '');
}

function restoreFragment(event) {
    if (location.hash) {
        const target = document.getElementById(decodePath(location.hash.slice(1)));
        if (!fragmentPages.has(target?.closest('[data-seechen-page]'))) return;
        // Forward may leave keyboard focus on the now off-screen index.
        if (document.activeElement?.href === location.href) {
            if (!target.hasAttribute('tabindex')) {
                target.tabIndex = -1;
                target.addEventListener('blur', () => target.removeAttribute('tabindex'), {once: true});
            }
            target.focus({preventScroll: true});
        }
        target.scrollIntoView();
        return;
    }
    const origin = history.state?.fragmentOrigin;
    if (!origin || event.oldURL !== origin.href) return;
    const link = [...document.links].find(item => item.href === origin.href);
    if (!link) return;
    link.focus({preventScroll: true});
    window.scrollTo({top: origin.top, behavior: 'auto'});
}

/** Enable native fragment navigation once the authored content has loaded. */
export function scrollToFragment(root) {
    fragmentPages.add(root);
    root.addEventListener('click', rememberFragmentOrigin);
    // One shared handler, independent of the mounted page's lifetime.
    window.addEventListener('hashchange', restoreFragment);
    if (!window.location.hash) return;
    const target = document.getElementById(decodePath(window.location.hash.slice(1)));
    if (target && root.contains(target)) target.scrollIntoView();
}

export function isPlainClick(event) {
    return !event.defaultPrevented && event.button === 0 &&
        !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** Keep ordinary site links in the SPA and native browser actions intact. */
export function pageLink(event) {
    if (!isPlainClick(event)) return null;
    const link = event.target.closest('a[href]');
    if (!link || link.hash || link.target || link.hasAttribute('download') ||
        link.origin !== window.location.origin || router.matchRoute(link.pathname).isFallback) return null;
    return link.pathname + link.search;
}
