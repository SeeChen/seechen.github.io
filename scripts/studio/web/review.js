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
 * @fileoverview Studio draft review, downloads and explicit Git actions.
 */

import {$, api, button, div, el, hint, open, panel, report, section, state, text} from './ui.js';

function download(action, filename) {
    return button(action, async () => {
        const blob = await api(action, {});
        const link = el('a', {download: filename, href: URL.createObjectURL(blob)});
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    });
}

export function review(previewPath, generate, refresh) {
    const draft = state.changes;
    const names = draft.map(v => v.name);
    const task = async (name, values = {}) => {
        const data = await api(name, values);
        if (name !== 'verify') await refresh('changes');
        const result = data.tests ? text('passed') + ' · ' + data.tests : text('saved');
        report(name === 'apply' ? text('applied') + ' ' + result : name === 'discard' ? text('discarded') : result);
    };
    panel.append(div('row', open(previewPath), button('check', () => task('verify')),
        button('entries', () => generate({mode:'entries'})),
        download('export', 'seechen-site.zip'), download('release', 'seechen-release.zip')),
    hint('exportHelp'), section('files'));
    if (!draft.length) panel.append(hint('empty'));
    for (const item of draft) {
        const view = item.text ? button('diff', async () => {
            $('dialog pre').textContent = (await api('diff?name=' + encodeURIComponent(item.name))).text;
            $('dialog').showModal();
        }, 'plain') : open('/' + item.name, '↗');
        panel.append(div('record', el('code', {}, (item.new ? '+ ' : '∆ ') + item.name),
            el('small', {}, Math.ceil(item.size / 1024) + ' KB'), view));
    }
    if (draft.length) panel.append(div('bar',
        button('discard', () => confirm(text('confirmDiscard')) && task('discard'), 'danger'),
        button('apply', () => confirm(text('confirmApply') + '\n\n' + names.join('\n')) && task('apply'), 'primary')));
    panel.append(section('git'), el('code', {}, state.git.branch || '—'), hint('gitHelp'));
    if (state.applied.length) {
        panel.append(el('details', {}, el('summary', {}, text('written') + ' · ' + state.applied.length),
            el('pre', {}, state.applied.join('\n'))));
        if (state.dirty) panel.append(hint('dirty'));
        else if (!draft.length && !state.commit && state.git.branch) {
            panel.append(button('commit', () => {
                const message = prompt(text('message') + '\n\n' + state.applied.join('\n'));
                if (message) return task('commit', {message});
            }));
        }
    }
    if (state.commit) {
        panel.append(el('code', {}, state.commit));
        if (!draft.length && !state.git.changes.length) panel.append(button('push', () =>
            confirm([text('confirmPush'), state.git.branch, state.commit].join('\n')) && task('push', {sha:state.commit}), 'primary'));
    }
    if (state.git.changes?.length) panel.append(el('details', {},
        el('summary', {}, text('gitStatus') + ' · ' + state.git.changes.length), el('pre', {}, state.git.changes.join('\n'))));
}
