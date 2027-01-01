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

/** @fileoverview Let a disclosure finish fading before its native content is hidden. */

const exits = new WeakMap();

/** Reversing the CSS transition must invalidate the previous completion. */
export function cancelDisclosureExit(surface) {
    exits.delete(surface);
    surface.removeAttribute('data-closing');
}

/** Close immediately if the stylesheet did not start a transition. */
export function exitDisclosure(surface, close) {
    if (exits.has(surface)) return;
    surface.setAttribute('data-closing', '');
    const fade = surface.getAnimations?.().find(animation => animation.transitionProperty === 'opacity');
    if (!fade) {
        close();
        cancelDisclosureExit(surface);
        return;
    }

    exits.set(surface, fade);
    const finish = () => {
        if (exits.get(surface) !== fade) return;
        if (surface.isConnected) close();
        cancelDisclosureExit(surface);
    };
    fade.finished.then(finish, finish);
}
