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
 * @fileoverview Shared Studio controls, language selection and API requests.
 */

const words = await (await fetch('/ui.json')).json();
export const languages = words.languages;
const preferred = localStorage.getItem('language');
export let language = Object.hasOwn(languages, preferred) ? preferred : words.default;
export const text = key => words.translations[language].labels[key] ?? key;
export const errorText = (code, detail) => {
    const messages = words.translations[language].errors;
    return [messages[code] || messages.failure, messages[code] ? '' : code, detail].filter(Boolean).join(' · ');
};

export function setLanguage(value) {
    localStorage.setItem('language', language = value);
}

export let state;
export const loadState = async () => { state = await api('state'); };
let busy = false, dirty = false;
export const isDirty = () => dirty;
export const markDirty = () => { dirty = true; };
export const resetForm = () => { dirty = false; };
export const allow = () => !dirty || confirm(text('unsaved'));
export const $ = selector => document.querySelector(selector);
export const panel = $('#content');
const notice = $('#status');

export function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    node.append(...children.flat().filter(c => c != null));
    return node;
}

export const div = (className, ...children) => el('div', {className}, ...children);
export const hint = key => el('p', {className: 'hint'}, text(key));
export const button = (key, action, className = '') => el('button', {
    type: 'button', className, onclick: () => run(action),
}, text(key));
export const field = (title, input) => el('label', {className: 'field'}, el('span', {}, text(title)), input);
export const input = (name, value = '', type = 'text', required = false) => el('input', {name, type, value, required});
export const file = (name, accept, multiple = false, required = true) => el('input', {type: 'file', name, accept, multiple, required});
export const check = (key, name, checked) => el('label', {className: 'tick'},
    el('input', {type: 'checkbox', name, checked}), text(key));
export const ID = () => el('input', {name: 'slug', required: true, pattern: state.slugPattern});
export const images = '.jpg,.jpeg,.png,.avif,.webp';
export const section = key => el('h2', {}, text(key));
export const open = (url, key = 'open') => el('a', {href: state.preview + url, className: 'link',
    target: '_blank', rel: 'noopener noreferrer'}, text(key));

export function select(name, values, value) {
    const node = el('select', {name}, values.map(v => Array.isArray(v) ? new Option(v[1], v[0]) : new Option(v, v)));
    if (value != null) node.value = value;
    return node;
}

export async function api(path, data, upload = false) {
    const request = data === undefined ? {} : {
        method: 'POST', headers: {'X-Studio': '1'},
        body: upload ? data : JSON.stringify({...data, revision: state.revision}),
    };
    const result = await fetch('/api/' + path, request).catch(() => { throw new Error(text('offline')); });
    if (result.ok && result.headers.get('Content-Type') === 'application/zip') return result.blob();
    const body = await result.json();
    if (!result.ok) throw new Error(errorText(body.error, body.detail));
    return body;
}

export function report(message = '', error = false) {
    notice.hidden = !message;
    notice.className = error ? 'error' : '';
    notice.textContent = message;
}

export async function run(action) {
    if (busy) return;
    busy = true;
    panel.inert = true;
    const loading = text('busy');
    report(loading);
    try {
        await action();
        if (notice.textContent === loading) report();
    } catch (error) {
        report(error instanceof SyntaxError ? errorText('json', error.message) : error.message, true);
        notice.scrollIntoView({block: 'nearest'});
    } finally {
        busy = false;
        panel.inert = false;
    }
}

export function switching(node, action) {
    let current = node.value;
    node.onchange = () => run(async () => {
        if (!allow()) { node.value = current; return; }
        dirty = false;
        current = node.value;
        await action();
    });
}

export const relative = name => name.replace(/^\//, '');
export const read = name => api('document?name=' + encodeURIComponent(relative(name)));

export const submit = () => div('bar', el('button', {className: 'primary', type: 'submit'}, text('draft') + '  →'));
