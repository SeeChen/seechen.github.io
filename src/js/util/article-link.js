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
 * @fileoverview Article links that preserve the selected collection.
 */

import { router } from '../core/route.js';

export function articleHref(collection, article) {
    const path = article ? router.pathFor('ARTICLE', {slug: article.slug}) : router.pathFor('ARTICLES');
    return collection ? path + '?' + new URLSearchParams({collection: collection.id}) : path;
}
