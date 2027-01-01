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
 * @fileoverview Studio navigation, authoring forms and draft generation.
 */

import {$, allow, api, button, check, div, el, field, file, hint, ID, images, input, isDirty, language, languages,
    loadState, markDirty, open, panel, read, report, resetForm, run, section, select, setLanguage, state,
    submit, switching, text} from './ui.js';
import {controls, documents} from './documents.js';
import {review} from './review.js';

let active = 'overview', previewPath = '/';

async function generate(data, uploads = {}) {
    if (data.mode === 'article' && !data.collections.length) throw new Error(text('selectCollection'));
    const files = {};
    for (const [key, list] of Object.entries(uploads)) {
        files[key] = [];
        for (const item of list) files[key].push((await api('upload', item, true)).token);
    }
    const result = await api('generate', {...data, files});
    previewPath = result.url || '/';
    resetForm();
    await refresh('changes');
    report(text(state.changes.length ? 'done' : 'noChanges'));
}

function form(mode, save) {
    const node = el('form', {className: 'editor'});
    node.oninput = markDirty;
    node.onsubmit = event => {
        event.preventDefault();
        run(async () => {
            const values = new FormData(node);
            const data = {mode}, uploads = {};
            for (const [k, v] of values) {
                if (v instanceof File) {
                    if (v.name) uploads[k] = values.getAll(k);
                } else data[k] = v;
            }
            for (const box of node.querySelectorAll('input[type=checkbox][name]')) data[box.name] = box.checked;
            if (save) await save(data, uploads);
            else await generate(data, uploads);
        });
    };
    return node;
}

const count = key => key === 'changes' && state.changes.length ? '  ·  ' + state.changes.length : '';
const menu = key => button(text(key) + count(key), () => show(key), active === key ? 'current' : '');

function chrome() {
    document.title = state.brand + ' Studio';
    $('.brand').replaceChildren(state.brand, el('span', {}, 'Studio'));
    document.documentElement.lang = language.replace('_', '-');
    $('dialog button').setAttribute('aria-label', text('close'));
    const locale = select('lang', Object.entries(languages), language);
    locale.setAttribute('aria-label', text('interfaceLanguage'));
    locale.title = text('interfaceLanguage') + ' · ' + languages[language];
    const picker = div('language-switch', $('#languageIcon').content.cloneNode(true), locale);
    picker.hidden = locale.options.length < 2;
    locale.onchange = () => run(async () => {
        if (!allow()) { locale.value = language; return; }
        setLanguage(locale.value);
        resetForm();
        await show(active);
    });
    $('#tools').replaceChildren(open('/', 'preview'), picker,
        button(text('changes') + count('changes'), () => show('changes'), 'primary'));
    $('nav').replaceChildren(...Object.entries(state.interface.navigation).flatMap(([group, entries]) =>
        [el('small', {}, text(group)), ...entries.map(menu)]));
    $('nav').append(button('stop', async () => {
        if (!confirm(text('stopAsk'))) return;
        await api('stop', {});
        resetForm();
        document.body.replaceChildren(el('main', {}, section('stopped')));
    }, 'danger'));
}

async function refresh(key) {
    await loadState();
    await show(key);
}

async function show(key, option) {
    if (!allow()) return;
    resetForm();
    active = key;
    chrome();
    panel.replaceChildren(div('heading', el('h1', {}, text(key)), el('small', {}, '●  ' + text('local'))));
    switch (key) {
        case 'overview': overview(); break;
        case 'article': await article(option); break;
        case 'photos': case 'album': await album(key); break;
        case 'changes': review(previewPath, generate, refresh); break;
        case 'asset': case 'maps': case 'video': media(key); break;
        default: await documents(key, form, generate);
    }
    window.scrollTo(0, 0);
}

function overview() {
    panel.append(hint('intro'), div('metrics', [
        ['articles', state.articles.length], ['photosCount', state.photos], ['areas', state.areas.flatMap(a => a.subdivisions).length],
        ['files', state.changes.length],
    ].map(([k, n]) => div('metric', el('strong', {}, String(n)), text(k)))),
    section('actions'), div('row', state.interface.shortcuts.map(k =>
        button(text(k) + '  ↗', () => show(k)))), section('recent'));
    for (const item of [...state.articles].sort((a,b) => b.published.localeCompare(a.published)).slice(0, state.interface.recent)) {
        const copy = item.copy[language] || Object.values(item.copy)[0];
        panel.append(div('record', el('time', {}, item.published), button(copy.title, () => show('article', item.slug), 'plain'),
            open(state.routes.ARTICLE.replace(':slug', item.slug), '↗')));
    }
}

function localDate() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

async function article(initial = '') {
    const existing = select('edit', [['', text('new')], ...state.articles.map(a => a.slug)], initial);
    const locale = select('locale', state.locales, state.locales.includes(language) ? language : state.locales[0]);
    const area = div('');
    panel.append(div('grid', field('choose', existing), field('language', locale)), area);
    async function load() {
        const item = state.articles.find(e => e.slug === existing.value);
        const copy = item?.copy[locale.value];
        const name = ID();
        name.value = existing.value;
        name.readOnly = !!item;
        const doc = copy && await read(copy.path);
        const body = el('textarea', {name: 'body', rows: 14, required: true, className: 'source',
            value: doc?.text || ''});
        const loadMd = file('', '.md,.markdown,.txt', false, false);
        loadMd.onchange = async () => { if (loadMd.files[0]) body.value = await loadMd.files[0].text(); };
        const boxes = state.collections.map(c => check(c.enabled === false ? c.id + ' · ' + text('hidden') : c.id, '', item?.collections.includes(c.id)));
        const node = form('article', (data, files) => generate({...data, locale: locale.value, edit: existing.value,
            catalogDigest: state.catalogDigest, bodyDigest: doc?.digest,
            showInList: data.showInList === '' ? null : data.showInList === 'true',
            collections: state.collections.filter((c,i) => boxes[i].firstChild.checked).map(c => c.id)}, files));
        node.append(field('slug', name), field('title', input('title', copy?.title, 'text', true)),
            field('summary', el('textarea', {name: 'summary', rows: 2, required: true, value: copy?.summary || ''})),
            div('grid', field('date', input('published', item?.published || localDate(), 'date', true)),
                field('updated', input('updated', item?.updated, 'date'))),
            field('collection', div('row', boxes)), div('grid', field('cover', file('cover', images, false, false)),
                field('coverAlt', input('coverAlt', copy?.coverAlt))),
            field('inList', select('showInList', [
                ['', text('coverFeatured')], ['true', text('coverAlways')], ['false', text('coverNever')],
            ], item?.cover?.showInList)),
            div('row', check('inReader','showInReader',item?.cover?.showInReader !== false),
                check('visible','enabled',item?.enabled !== false),
                check('featured','featured',!!item && item.slug === state.featured)),
            field('loadMd', loadMd), field('body', body), submit());
        area.replaceChildren(node);
    }
    switching(existing, load);
    switching(locale, load);
    await load();
}

async function album(mode) {
    const region = select('subdivision', state.areas.flatMap(a=>a.subdivisions.map(s=>[s.id, s.id + ' · ' + s.slug])));
    const area = div('');
    panel.append(field('region', region), area);
    async function load() {
        const group = await api('album?name=' + encodeURIComponent(region.value));
        const node = form(mode, (data, files) => generate({...data, subdivision: region.value,
            albumDigest: group.digest, order: group.rows.map(row => row.ID)}, files));
        node.append(field('size', Object.assign(input('pageSize', group.size, 'number', true), {min: 1, max: group.maxSize})));
        if (mode === 'photos') {
            node.append(hint('photoHint'), field('pictures', file('photos', images, true)), field('slug', ID()),
                div('grid', field('captured', input('captured', '', 'date')), field('place', input('place'))),
                field('tag', input('tags', '', 'text', true)), hint('tagHelp'), el('code', {}, ['ID', ...state.locales].join(' | ')),
                div('grid', state.locales.map(locale => div('translation', el('strong', {}, languages[locale] || locale),
                    field('title', input('title_' + locale, '', 'text', true)),
                    field('caption', el('textarea', {name: 'description_' + locale, rows: 3})),
                    field('placeName', input('place_' + locale))))));
        } else {
            const rows = div('');
            function paint() {
                rows.replaceChildren(...group.rows.map((item,i) => div('record',
                    open(item.PREVIEW, '↗'), el('span', {}, item.ID), ...controls(group.rows, i, paint, false))));
                if (!group.rows.length) rows.append(hint('empty'));
            }
            paint();
            node.append(hint('reorder'), rows, open(group.url));
        }
        node.append(submit());
        area.replaceChildren(node);
    }
    switching(region, load);
    await load();
}

function media(mode) {
    const node = form(mode);
    if (mode === 'asset') node.append(hint('imageHelp'), field('page', select('page', Object.keys(state.data).map(k=>k.toLowerCase()))),
        field('slug', ID()), field('image', file('image', images)));
    if (mode === 'maps') node.append(hint('mapsHelp'), field('naturalWorld', file('world', '.json,.geojson')),
        field('naturalRegions', file('regions', '.json,.geojson')));
    if (mode === 'video') {
        if (!state.video) return panel.append(hint('ffmpeg'));
        node.append(hint('videoHelp'), field('slug', ID()), field('videoSource', file('video', '.mp4,.mov')));
    }
    node.append(submit());
    panel.append(node);
}

window.addEventListener('beforeunload', event => {
    if (!isDirty()) return;
    event.preventDefault();
    event.returnValue = true;
});

await run(() => refresh('overview'));
