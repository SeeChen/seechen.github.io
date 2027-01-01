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
 * @fileoverview Localized routing diagrams, chapter anchors and cost controls.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { mount, preview, render } from '../../src/js/components/projects/route.js';

// Studio can run these tests after filtering every project from a snapshot.
const project = {slug: 'sample-route', journey: {changeMinutes: 18, directMinutes: 24}};
function sampleCopy(locale) {
    const keys = 'change direct penalty cost best tie transfer stay start end compare'.split(' ');
    return {
        preview: {src: '/sample/other.svg', alt: locale + ' illustration 2026'},
        demo: Object.fromEntries(keys.map(key => [key, locale + '-' + key])),
        story: [1, 2, 3].map(i => ({heading: locale + '-heading-' + i, body: locale + '-body-' + i})),
    };
}

const element = (tag, name, children, props = {}) => ({tag, children, props: {class: name, ...props}});
const context = (locale, copy = sampleCopy(locale)) => ({project, copy, locale, element, path: '/sample'});

function find(node, name) {
    if (typeof node === 'string') return [];
    return [...(node.props.class.split(' ').includes(name) ? [node] : []),
        ...node.children.flatMap(child => find(child, name))];
}

for (const locale of ['zh_CN', 'en_US']) {
    test('route uses journey data independently of the artwork in ' + locale, () => {
        const data = context(locale);
        const study = render(data);
        assert.equal(study.props.lang, locale.replace('_', '-'));
        assert.equal(preview(data).children[0].props['aria-label'], data.copy.preview.alt);
        const sections = find(study, 'projects__chapter');
        assert.equal(sections.length, data.copy.story.length);
        const hrefs = find(study, 'projects__chapter-link').map(link => link.props.href);
        assert.deepEqual(sections.map(section => section.tag), ['section', 'dl', 'aside']);
        sections.forEach(({props}, index) => {
            assert.equal(props.id, 'project-' + project.slug + '-' + (index + 1));
            assert.ok(hrefs.includes('/sample#' + props.id));
            const heading = find(sections[index], 'route-heading')[0].children[0];
            assert.equal(index ? heading.children[0] : heading, data.copy.story[index].heading);
            assert.ok(find(sections[index], 'route-body')[0].children.includes(data.copy.story[index].body));
        });
        assert.equal(find(study, 'route-atlas').length, 1);
        assert.equal(find(study, 'route-cost')[0].props['aria-describedby'], find(sections[0], 'route-body')[0].props.id);
        assert.equal(study.props['data-change'], 18);
        assert.equal(study.props['data-direct'], 24);
        assert.equal(find(study, 'route-cost')[0].props.max, 12);
        data.copy.preview = {src: '/sample/renamed.png', alt: '4 min, 7 min'};
        assert.deepEqual(render(data), study);
        assert.deepEqual(find(preview(data), 'route-time').map(n => parseInt(n.children[0])), [18, 24]);
        const edited = render({...data, project: {...project, journey: {changeMinutes: 13, directMinutes: 22}}});
        assert.equal(find(edited, 'route-cost')[0].props.max, 18);
        assert.deepEqual(find(edited, 'route-duration').map(n => parseInt(n.children[0])), [13, 22]);
    });
}

test('legacy data and incomplete experiments defer to the standard reader', () => {
    const data = context('en_US');
    for (const journey of [undefined, {}, {changeMinutes: 0, directMinutes: 12},
        {changeMinutes: 9, directMinutes: 9}, {changeMinutes: '8', directMinutes: 12}]) {
        const input = {...data, project: {...project, journey}};
        assert.equal(preview(input), null);
        assert.equal(render(input), null);
    }
    for (const missing of [{demo: {}}, {story: []}, {story: data.copy.story.slice(1)}]) {
        assert.equal(render({...data, copy: {...data.copy, ...missing}}), null);
    }
    assert.doesNotThrow(() => mount({querySelector: () => null}, {signal: new AbortController().signal}));
});

test('route selection, station zoom, recommendation and reversal share one lifecycle', () => {
    const controller = new AbortController();
    const control = () => Object.assign(new EventTarget(), {
        dataset: {}, setAttribute(key, value) { this[key] = value; },
    });
    const buttons = ['change', 'direct'].map(trip =>
        Object.assign(control(), {dataset: {trip}, querySelector: () => ({textContent: trip})}));
    const parts = Object.fromEntries(['cost', 'math', 'verdict', 'station', 'inspect', 'zone']
        .map(name => ['.route-' + name, control()]));
    const slider = parts['.route-cost'];
    Object.defineProperty(slider, 'valueAsNumber', {get: () => Number(slider.value)});
    slider.value = '0';
    const study = {
        lang: 'en-US', dataset: {change: '18', direct: '24', tie: 'tie', bestLabel: 'best',
            compare: 'compare', transfer: 'inspect'},
        querySelectorAll: selector => selector === '.route-option' ? buttons : [],
        querySelector: selector => parts[selector],
    };
    mount({querySelector: () => study}, {signal: controller.signal});
    const click = target => target.dispatchEvent(new Event('click'));
    click(buttons[1]);
    assert.deepEqual(buttons.map(button => button['aria-pressed']), ['false', 'true']);
    click(buttons[0]);
    assert.deepEqual(buttons.map(button => button['aria-pressed']), ['true', 'false']);
    click(parts['.route-station']);
    assert.equal(study.dataset.zoom, 'true');
    assert.equal(parts['.route-inspect'].textContent, 'compare');
    for (const [cost, expected, sign] of [[0, 'change', '<'], [5, 'change', '<'], [6, 'both', '='], [7, 'direct', '>']]) {
        slider.value = String(cost);
        slider.dispatchEvent(new Event('input'));
        assert.equal(study.dataset.best, expected);
        const sum = '18 + ' + cost + ' = ' + (18 + cost) + ' min';
        assert.equal(parts['.route-math'].textContent, sign === '=' ? sum : sum + ' ' + sign + ' 24 min');
        assert.equal(parts['.route-verdict'].textContent, expected === 'both' ? 'tie' : 'best · ' + expected);
        assert.equal(slider['aria-valuetext'], cost + ' min');
    }
    click(parts['.route-station']);
    slider.value = '0';
    slider.dispatchEvent(new Event('input'));
    assert.equal(study.dataset.zoom, 'false');
    assert.equal(parts['.route-inspect'].textContent, 'inspect');
    assert.equal(study.dataset.trip, 'change');
    assert.equal(slider.value, '0');
    controller.abort();
    click(buttons[1]);
    slider.value = '9';
    slider.dispatchEvent(new Event('input'));
    assert.equal(study.dataset.best, 'change');
    assert.equal(study.dataset.trip, 'change');
});
