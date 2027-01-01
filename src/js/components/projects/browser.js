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
 * @fileoverview Amber product tour, live region handoff and opt-in interactive examples.
 */

import { router } from '../../core/route.js';
import { vDom } from '../../core/vDom.js';
import { languageName } from '../../util/language.js';
import { isNonEmptyString } from '../../util/type.js';
import * as globe from './browser-globe.js';
import * as race from './browser-race.js';
import * as links from './browser-links.js';

const scenes = new Map([['globe', globe], ['race', race], ['links', links]]);

export function preview({project, copy, element, active}) {
    const {preview} = copy;
    if (!preview?.src || !copy.story?.some(section => section.scene === 'layers')) return null;
    return element('div', 'projects__visual', [
        element('img', 'projects__screen', [], {
            src: preview.src, alt: preview.alt || copy.title, loading: active ? 'eager' : 'lazy', draggable: 'false',
        }),
        element('span', 'amber-site__fallback', [project.wordmark || copy.title], {hidden: true}),
    ]);
}

function layers({element: el, section, copy, title}) {
    const labels = section.labels;
    if (!['brand', 'bar', 'base', 'paper', 'travel', 'articles', 'travelNote', 'articlesNote',
        'switch', 'previous'].every(key => isNonEmptyString(labels?.[key]))) return null;
    const buttons = ['travel', 'articles'].map(key => el('button', 'amber-site__view', [labels[key]], {
        type: 'button', 'data-view': key, 'data-path': router.pathFor(key.toUpperCase()),
        'data-note': labels[key + 'Note'], 'aria-pressed': String(key === 'travel'),
    }));
    const dock = el('div', 'amber-site__dock', [
        el('div', 'amber-site__flight', [
            el('div', 'amber-site__planes', [
                el('div', 'amber-site__base', [
                    el('small', 'amber-site__legend', [labels.base]),
                    el('span', 'amber-site__path', [buttons[0].props['data-path']]),
                ]),
                el('div', 'amber-site__paper', [
                    el('small', 'amber-site__legend', [labels.paper]),
                    el('div', 'amber-site__region', []),
                ]),
                el('div', 'amber-site__rail', [
                    el('b', 'amber-site__brand', [labels.brand]),
                    el('small', 'amber-site__legend', [labels.bar]),
                ]),
                ...(copy.preview?.src ? [el('img', 'amber-site__shell', [], {
                    src: copy.preview.src, alt: '', draggable: 'false', loading: 'lazy',
                })] : []),
            ]),
        ]),
    ], {'aria-hidden': 'true'});
    return el('div', 'amber-site__lab', [
        el('header', 'amber-site__opening', [
            title,
            el('p', 'amber-site__body', [section.body]),
        ]),
        el('figure', 'amber-site__model', [
            dock,
            el('figcaption', 'amber-site__console', [
                el('div', 'amber-site__switch', [
                    ...buttons,
                    el('button', 'amber-site__back', ['←'], {
                        type: 'button', disabled: true, 'aria-label': labels.previous, title: labels.previous,
                    }),
                ], {role: 'group', 'aria-label': labels.switch}),
                el('output', 'amber-site__note', [labels.travelNote], {'aria-live': 'polite'}),
            ]),
        ]),
    ]);
}

function release({element: el, section, project, title}) {
    const {labels, article} = section;
    if (!isNonEmptyString(labels?.home)) return null;
    const primary = el('a', 'amber-site__start', [labels.home, ' →'], {
        href: router.pathFor('HOME'), 'data-projects-route': '',
    });
    const actions = [primary];
    if (project.source && isNonEmptyString(labels.source)) {
        actions.push(el('a', 'amber-site__source', [labels.source, ' ↗'], {
            href: project.source, target: '_blank', rel: 'noopener noreferrer',
        }));
    }
    if (isNonEmptyString(article) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article) && isNonEmptyString(labels.read)) {
        actions.push(el('a', 'amber-site__read', [labels.read, ' →'], {
            href: router.pathFor('ARTICLE', {slug: article}), 'data-projects-route': '',
        }));
    }
    return el('footer', 'amber-site__release', [
        title,
        el('nav', 'amber-site__actions', actions, {'aria-label': section.heading}),
        el('small', 'amber-site__colophon', [section.body]),
    ]);
}

// Older catalogs still provide localized preview assets without any scene metadata.
function proofs({project, locale, element: el}) {
    const languages = Object.keys(project.copy).filter(key => project.copy[key].preview?.src);
    if (!languages.length) return null;
    const selected = languages.includes(locale) ? locale : languages[0];
    const buttons = languages.map(key => el('button', 'amber-site__view', [languageName(key)], {
        type: 'button', lang: key.replace('_', '-'), 'data-proof': key, 'aria-pressed': String(key === selected),
    }));
    const images = languages.map(key => {
        const {preview, title} = project.copy[key];
        return el('a', 'amber-site__proof', [
            el('img', 'amber-site__page', [], {src: preview.src, alt: preview.alt || title, loading: 'lazy'}),
        ], {
            href: preview.src, target: '_blank', rel: 'noopener noreferrer',
            lang: key.replace('_', '-'), 'data-page': key, hidden: key === selected ? null : true,
        });
    });
    return el('div', 'amber-site__proofs', [...(buttons.length > 1 ? buttons : []), ...images]);
}

export function render(context) {
    const {project, copy, locale, element, path} = context;
    if (!copy?.story?.length) return null;
    const sections = copy.story.map((section, index) => {
        const {heading, body, scene} = section;
        const id = 'project-' + project.slug + '-' + (index + 1);
        const href = path + '#' + id;
        const title = element('h2', 'amber-site__heading', [
            element('a', 'projects__chapter-link amber-site__link', [heading], {href}),
        ], {id: id + '-title'});
        const renderScene = scene === 'layers' ? layers : scene === 'release' ? release : scenes.get(scene)?.render;
        const work = renderScene?.({...context, section, title});
        return element('section', 'projects__chapter amber-site__chapter', work ? [work] : [
            title,
            element('p', 'amber-site__body', [body]),
        ], {
            id, tabindex: -1, 'aria-labelledby': id + '-title', 'data-scene': work ? scene : 'text',
        });
    });
    const legacy = !copy.story.some(section => section.scene) && proofs(context);
    return element('div', 'projects__chapters amber-site', [
        ...sections, ...(legacy ? [legacy] : []),
    ], {lang: locale.replace('_', '-')});
}

// Use the site's actual diff and patch operations in a sandboxed region. The
// local history never pushes an entry into the visitor's browser history.
function mountLayers(lab, signal) {
    const buttons = [...lab.querySelectorAll('[data-view]')];
    const back = lab.querySelector('.amber-site__back');
    const region = lab.querySelector('.amber-site__region');
    const note = lab.querySelector('output');
    const path = lab.querySelector('.amber-site__path');
    const history = [buttons[0]];
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const node = (tag, name, children = []) => vDom.createElement(tag, {class: name}, '', children);
    let current;
    let controller;

    function update() {
        controller?.abort();
        controller = new AbortController();
        const active = history.at(-1);
        const {view} = active.dataset;
        const art = node('span', 'amber-site__' + view, Array.from({length: 5}, () => node('i', 'amber-site__line')));
        current = vDom.update(region, current, node('div', 'amber-site__sheet', [
            node('strong', 'amber-site__name', [active.textContent]), art,
        ]));
        lab.dataset.active = view;
        path.textContent = active.dataset.path;
        note.textContent = active.dataset.note;
        for (const button of buttons) button.setAttribute('aria-pressed', String(button === active));
        back.disabled = history.length === 1;
        const artboard = region.querySelector('.amber-site__' + view);
        artboard.style.removeProperty('rotate');
        if (view === 'travel') {
            lab.addEventListener('pointermove', event => {
                if (reduced.matches) return;
                const rect = lab.getBoundingClientRect();
                artboard.style.rotate = ((event.clientX - rect.left) / rect.width * 90 - 45) + 'deg';
            }, {signal: controller.signal});
        }
    }
    for (const button of buttons) button.addEventListener('click', () => {
        if (history.at(-1) === button) return;
        history.push(button);
        update();
    }, {signal});
    back.addEventListener('click', () => {
        if (history.length === 1) return;
        history.pop();
        update();
        if (back.disabled) history[0].focus({preventScroll: true});
    }, {signal});
    signal.addEventListener('abort', () => controller?.abort(), {once: true});
    // Keep the outgoing sheet visible during the slide. Reset only on re-entry.
    region.replaceChildren();
    update();
}

// Measure untransformed endpoints. Scrolling backward retraces the same path.
function handoff(root, site, signal) {
    const image = root.querySelector('.projects__cover .projects__screen');
    const dock = site.querySelector('.amber-site__dock');
    if (!image || !dock) return;
    const fallback = image.nextElementSibling;
    function checkImage() {
        if (!fallback?.matches('.amber-site__fallback')) return;
        image.hidden = !image.naturalWidth;
        fallback.hidden = !image.hidden;
    }
    image.addEventListener('error', checkImage, {signal});
    image.addEventListener('load', checkImage, {signal});
    if (image.complete) checkImage();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const shell = dock.querySelector('.amber-site__shell');
    let frame;
    function reset() {
        image.style.removeProperty('visibility');
        dock.style.removeProperty('visibility');
        dock.style.removeProperty('--fly');
        dock.style.removeProperty('--spread');
    }
    function draw() {
        frame = null;
        if (motion.matches || !image.naturalWidth || !shell?.naturalWidth) return reset();
        const to = dock.getBoundingClientRect();
        if (!to.width || to.bottom <= 0) return reset();
        const from = image.getBoundingClientRect();
        const stacked = image.parentElement.offsetTop < image.parentElement.previousElementSibling.offsetTop ||
            getComputedStyle(dock.parentElement).display === 'contents';
        const span = Math.max(1, to.top - from.top);
        const t = Math.min(1, Math.max(0, (innerHeight - to.top) / Math.min(span, innerHeight * .52)));
        if (t === 0) {
            image.style.removeProperty('visibility');
            dock.style.visibility = 'hidden';
            return;
        }
        dock.style.removeProperty('visibility');
        const amount = t * t * (3 - 2 * t);
        if (stacked) {
            image.style.removeProperty('visibility');
            dock.style.removeProperty('--fly');
            dock.style.setProperty('--spread', Math.min(1, amount * 1.7));
            return;
        }
        if (t === 1 && from.bottom < 0) return reset();
        const x = (from.left + from.width / 2 - to.left - to.width / 2) * (1 - amount);
        const y = (from.top + from.height / 2 - to.top - to.height / 2) * (1 - amount);
        const scale = amount + (1 - amount) * from.width / to.width;
        dock.style.setProperty('--fly', 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')');
        dock.style.setProperty('--spread', amount);
        image.style.visibility = 'hidden';
    }
    function schedule() {
        if (!frame && !signal.aborted) frame = requestAnimationFrame(draw);
    }
    const resize = new ResizeObserver(schedule);
    resize.observe(dock);
    resize.observe(image);
    motion.addEventListener('change', schedule, {signal});
    image.addEventListener('load', schedule, {signal});
    shell?.addEventListener('load', schedule, {signal});
    window.addEventListener('scroll', schedule, {signal, passive: true});
    signal.addEventListener('abort', () => {
        resize.disconnect();
        cancelAnimationFrame(frame);
        reset();
    }, {once: true});
    draw();
}

export function mount(root, {signal}) {
    const site = root.querySelector('.amber-site');
    if (!site || signal.aborted) return;
    const buttons = site.querySelectorAll('[data-proof]');
    for (const button of buttons) {
        button.addEventListener('click', () => {
            for (const sibling of buttons) sibling.setAttribute('aria-pressed', String(sibling === button));
            for (const page of site.querySelectorAll('[data-page]')) {
                page.hidden = page.dataset.page !== button.dataset.proof;
            }
        }, {signal});
    }
    for (const lab of site.querySelectorAll('.amber-site__lab')) mountLayers(lab, signal);
    handoff(root, site, signal);
    for (const [name, scene] of scenes) {
        for (const target of site.querySelectorAll('.amber-' + name)) scene.mount(target, {signal});
    }
}
