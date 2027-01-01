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
 * @fileoverview Structured and source editing of Studio documents.
 */

import {button, div, el, field, hint, markDirty, open, panel, read, relative, run, select, state,
    submit, switching, text} from './ui.js';
import {listOrder, moveRow, neighbor, newRow, orderedRows} from './ordering.js';

export function controls(list, i, paint, clone = true, order = {}) {
    const update = fn => () => { fn(); markDirty(); paint(); };
    const arrow = (step, label) => {
        const node = button(label, update(() => moveRow(list, i, step, order.rule)));
        if (order.rule?.field) {
            order.refresh.push(() => { node.disabled = !neighbor(order.rows, i, step, order.rule); });
        } else {
            node.disabled = !(i + step in list);
        }
        return node;
    };
    return [...(order.rule?.locked ? [] : [arrow(-1, '↑'), arrow(1, '↓')]),
        clone ? button('clone', update(() => list.splice(i + 1, 0, structuredClone(list[i])))) : null,
        button('remove', update(() => list.splice(i, 1)), 'danger')];
}

function tree(value, context, path = '') {
    const group = div('tree');
    const list = Array.isArray(value);
    const rule = list && listOrder(context.file, state, context.root, path);
    const order = {rule};
    const paint = () => {
        group.replaceChildren();
        if (!path) context.refreshProjects = null;
        if (rule?.hint) group.append(hint(rule.hint));
        const entries = [];
        order.rows = null;
        order.refresh = [];
        for (const [key, v] of Object.entries(value)) {
            const label = () => list ? (v?.id || v?.ID || v?.name || v?.slug || '#' + (+key+1)) : key;
            const tools = list ? controls(value, +key, paint, true, order) :
                [button('×', () => {
                    delete value[key];
                    markDirty();
                    paint();
                    group.dispatchEvent(new Event('change', {bubbles: true}));
                }, 'icon')];
            if (v && typeof v === 'object') {
                const content = div('');
                const summary = el('summary', {}, label(), el('small', {}, String(Object.keys(v).length)));
                const detail = el('details', {}, summary, content);
                detail.ontoggle = () => {
                    if (detail.open && !content.childNodes.length) {
                        const child = tree(v, context, path ? path + '.' + key : key);
                        content.append(div('row', tools), child);
                    }
                };
                if (rule?.field) order.refresh.push(() => { summary.firstChild.textContent = label(); });
                group.append(detail);
            } else {
                const control = typeof v === 'boolean' ? el('input', {type: 'checkbox', checked: v}) :
                    typeof v === 'number' ? el('input', {type: 'number', step: 'any', value: v}) :
                        el('textarea', {rows: (v || '').length > 78 ? 4 : 1, value: v ?? ''});
                control.oninput = () => {
                    value[key] = typeof v === 'boolean' ? control.checked :
                        typeof v === 'number' ? Number(control.value) : control.value;
                };
                if (!path && key === 'featured') control.onchange = () => context.refreshProjects?.();
                group.append(div('pair', field(label(), control), div('row', tools)));
            }
            if (rule?.field) entries.push(group.lastElementChild);
        }
        if (rule?.field) {
            group.onchange = () => {
                const rows = orderedRows(value, rule);
                if (rows.some((row, i) => row.index !== order.rows?.[i].index)) {
                    for (const row of rows) group.insertBefore(entries[row.index], add);
                }
                order.rows = rows;
                for (const refresh of order.refresh) refresh();
            };
        }
        const add = button('+ ' + text('add'), () => {
            if (list) value.push(newRow(value, rule));
            else {
                const k = prompt(text('key'))?.trim();
                if (!k || Object.hasOwn(value, k) || k === '__proto__') return;
                value[k] = '';
            }
            markDirty();
            paint();
        }, 'plain');
        group.append(add);
        if (rule?.field) group.onchange();
        if (rule?.projects) context.refreshProjects = group.onchange;
    };
    paint();
    return group;
}

export async function documents(key, form, generate) {
    const sources = state.groups[key];
    const choices = state.documents.filter(name => sources.some(prefix => name.startsWith(prefix)));
    const main = state.data[key.toUpperCase()] || {};
    const first = main[state.interface.initialDocument[key]];
    if (!choices.length) return panel.append(hint('empty'));
    const file = select('document', choices, first && relative(first));
    const area = div('');
    panel.append(field('file', file), area);
    async function load() {
        const doc = await read(file.value);
        const useTree = file.value.endsWith('.json');
        let source = !useTree;
        const editor = div('');
        const raw = el('textarea', {value: doc.text, rows: 24, className: 'source', spellcheck: false});
        let value;
        const node = form('document', data => generate({...data, path: file.value, digest: doc.digest, raw: source,
            text: source ? raw.value : JSON.stringify(value)}));
        const draw = () => {
            if (!source) value = JSON.parse(raw.value);
            editor.replaceChildren(source ? raw : tree(value, {file: file.value, root: value}));
        };
        const toggle = button('raw', () => {
            if (!source) raw.value = JSON.stringify(value, null, 4);
            else JSON.parse(raw.value);
            source = !source;
            toggle.textContent = text(source ? 'form' : 'raw');
            draw();
        });
        const upload = el('input', {type:'file', accept:'.json,.geojson'});
        upload.onchange = () => run(async () => {
            if (!upload.files.length) return;
            const contents = await upload.files[0].text();
            JSON.parse(contents);
            raw.value = contents;
            markDirty();
            draw();
        });
        node.append(hint('changeTip'), file.value.endsWith('json') ? field('loadJson', upload) : '',
            div('row', useTree ? toggle : null,
            open(state.routes[key.toUpperCase()] || '/')), editor, submit());
        draw();
        area.replaceChildren(node);
    }
    switching(file, load);
    await load();
}
