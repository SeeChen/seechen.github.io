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
 * @fileoverview Shared navigation and footer menu item presentation.
 */

/** A visible, disabled destination is a label in both navigation and footer. */
export function menuItem(route, className, activeMenu) {
    const enabled = route.ENABLED !== false;
    const active = enabled && route.NAME === activeMenu;
    const props = {class: className, 'data-seechen-menu-route': route.NAME};
    if (enabled) {
        props.href = route.PATH;
        props['data-seechen-route'] = route.PATH;
    } else {
        props.class += ' ' + className + '--disabled';
        props['aria-disabled'] = 'true';
    }
    if (active) {
        props.class += ' ' + className + '--current';
        props['aria-current'] = 'page';
    }
    return {tag: enabled ? 'a' : 'div', props};
}
