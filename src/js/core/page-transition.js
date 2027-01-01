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
 * @fileoverview Continuity between a page and the item opened from it.
 */

/** Name only the visible parts of the chosen item, leaving other rows together. */
function markItem(root, path) {
    const marked = [];
    if (!path) return marked;

    for (const part of ['title', 'cover']) {
        const selector = '[data-motion-' + part + '="' + CSS.escape(path) + '"]';
        const element = root.querySelector(selector);
        if (!element?.getClientRects().length) continue;
        element.style.viewTransitionName = 'seechen-' + part;
        marked.push(element);
    }
    return marked;
}

function allowsMotion(root) {
    return root.ownerDocument && !root.ownerDocument.hidden &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Skip snapshots when the visitor or browser asks for immediate updates. */
export function canTransition(root) {
    return root.ownerDocument?.startViewTransition && allowsMotion(root);
}

/** Commit once. Superseding a transition may skip its animation without losing the route. */
export async function transitionPage(root, previous, next, swap) {
    if (!allowsMotion(root)) return swap();
    if (!root.ownerDocument.startViewTransition) {
        const changed = await swap();
        // Some engines recognize view-transition-name without exposing the API.
        // Mark only a committed replacement, never the initial page or a stale swap.
        if (changed) {
            root.firstElementChild?.setAttribute('data-page-enter', next.restore ? 'return' : 'forward');
        }
        return changed;
    }

    const detail = next.params?.slug ? next : previous;
    const path = detail.params?.slug && detail.normalizedPath;
    const marked = markItem(root, path);
    const transition = root.ownerDocument.startViewTransition(async () => {
        if (await swap()) marked.push(...markItem(root, path));
    });

    if (previous.page === next.page && previous.params?.slug && !next.params?.slug) {
        transition.types?.add('detail-return');
    }

    // Snapshot names are temporary. A second click can arrive before animation ends.
    const clear = () => {
        for (const element of marked) element.style.removeProperty('view-transition-name');
    };
    transition.ready.then(clear, clear);
    await transition.updateCallbackDone;
}
