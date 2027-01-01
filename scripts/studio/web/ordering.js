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
 * @fileoverview Resolve Studio list ordering from the active manifest and document path.
 */

export function listOrder(file, state, root, path) {
    const matches = source => source && source.replace(/^\//, '') === file;
    const {PROJECTS, ABOUT, HOME, ARTICLES, TRAVEL} = state.data;
    if (matches(PROJECTS?.CATALOG) && path === 'items') {
        return {field: 'order', projects: root, hint: 'projectOrder'};
    }
    if (matches(ABOUT?.CONTENT) && /^sections(?:\.\d+\.(?:items|people))?$/.test(path)) {
        return {field: 'order'};
    }
    if (matches(ARTICLES?.CATALOG)) {
        if (path === 'collections') return {field: 'order'};
        if (path === 'items') return {locked: true, hint: 'articleOrder'};
    }
    if (path === 'ITEMS') {
        if (matches(HOME?.WORK_PROJECTS)) return {field: 'WEIGHT', descending: true};
        if (matches(HOME?.TRAVEL_HIGHLIGHTS) || matches(HOME?.CURRENT_STATE)) return {field: 'ORDER'};
    }
    if (matches(state.manifest)) {
        if (path === 'SOCIAL.ITEMS') return {field: 'PRIORITY', descending: true};
        if (path === 'ROUTER.ROUTES') return {locked: true, hint: 'menuOrder'};
    }
    if (TRAVEL && state.groups.travel.some(prefix => file.startsWith(prefix)) &&
        ((path === 'ITEMS' && (root.SUBDIVISION_ID || root.PAGE)) || (path === 'PAGES' && root.FILTERS))) {
        return {locked: true, hint: 'albumOrder'};
    }
}

function hidden(item) {
    const enabled = item.ENABLED ?? item.enabled;
    return enabled === false || (enabled && typeof enabled === 'object' && !Object.values(enabled).some(Boolean));
}

function rank(item, field) {
    return Number.isFinite(item?.[field]) ? item[field] : 0;
}

// Project the visible order without rewriting a document just because it was opened.
export function orderedRows(list, rule) {
    const rows = list.map((item, index) => ({item, index}));
    if (!rule?.field || !list.every(item => item && typeof item === 'object')) return rows;
    const {field, descending, projects} = rule;
    rows.sort((a, b) => (rank(a.item, field) - rank(b.item, field)) * (descending ? -1 : 1));
    const pin = projects?.featured;
    const pinned = pin && rows.findIndex(row => row.item.id === pin && !hidden(row.item));
    if (pinned > 0) rows.unshift(...rows.splice(pinned, 1));
    return rows;
}

export function neighbor(rows, index, step, rule) {
    if (rule?.locked) return;
    if (!rule?.field) return rows[index + step];
    const pinned = rule.projects?.featured;
    const movable = row => row.item && typeof row.item === 'object' && !hidden(row.item) &&
        !(pinned && row.item.id === pinned);
    const position = rows.findIndex(row => row.index === index);
    if (!movable(rows[position])) return;
    for (let i = position + step; rows[i]; i += step) {
        if (movable(rows[i])) return rows[i];
    }
}

export function moveRow(list, index, step, rule) {
    if (rule?.locked) return;
    if (!rule?.field) {
        if (!(index + step in list)) return;
        list.splice(index + step, 0, ...list.splice(index, 1));
        return;
    }
    const rows = orderedRows(list, rule);
    const target = neighbor(rows, index, step, rule);
    if (!target) return;
    const {field} = rule;
    const from = list[index], to = target.item;
    const before = rank(from, field), after = rank(to, field);
    if (before !== after) {
        from[field] = after;
        to[field] = before;
    }
    // Stable order also matters when ranks tie, including ties with a third row.
    list.splice(0, list.length, ...rows.map(row => row.index === index ? to :
        row === target ? from : row.item));
}

export function newRow(list, rule) {
    if (!rule?.field) return typeof list[0] === 'string' ? '' : {};
    const {field, descending} = rule;
    const ranks = list.map(item => rank(item, field));
    const last = list.length ? (descending ? Math.min(...ranks) : Math.max(...ranks)) : 0;
    return {[field]: last + (descending ? -1 : 1)};
}
