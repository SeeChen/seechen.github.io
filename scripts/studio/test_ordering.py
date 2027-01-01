#
# seechen.github.io
# https://github.com/SeeChen/seechen.github.io
#
# Copyright (C) 2024-2026 LEE SEE CHEN.
#
# This file is licensed under the MIT + No Capture License (MITNC-1.1).
#
# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Run the document editor's ordering rules only in the Studio test environment."""

from unittest import TestCase

from review import run_node
from workspace import ROOT


class DocumentOrdering(TestCase):
    def check_order(self, script):
        run_node(ROOT, '--input-type=module', '-', data="""
            import assert from 'node:assert/strict';
            import {listOrder, moveRow, neighbor, newRow, orderedRows} from './scripts/studio/web/ordering.js';

            const state = {
                manifest: '/manifest',
                groups: {travel: ['travel/']},
                data: {
                    HOME: {WORK_PROJECTS: '/work', CURRENT_STATE: '/now', TRAVEL_HIGHLIGHTS: '/trips'},
                    PROJECTS: {CATALOG: '/portfolio'}, ABOUT: {CONTENT: '/bio'},
                    ARTICLES: {CATALOG: '/posts'}, TRAVEL: {GEOGRAPHY: '/travel/geo'},
                },
            };
            const order = (file, path, root = {}) => listOrder(file, state, root, path);
            const reopen = (list, rule) => orderedRows(JSON.parse(JSON.stringify(list)), rule).map(r => r.item.id);
        """ + script)

    def test_pinned_and_disabled_projects(self):
        self.check_order("""
            const root = {featured: 'pinned'};
            const rule = order('portfolio', 'items', root);
            const list = [{id: 'b', order: 20}, {id: 'a', order: 10},
                {id: 'hidden', enabled: false, order: 10}, {id: 'pinned', order: 80}];
            const original = structuredClone(list);
            const rows = orderedRows(list, rule);
            assert.deepEqual(rows.map(r => r.item.id), ['pinned', 'a', 'hidden', 'b']);
            assert.equal(neighbor(rows, 1, -1, rule), undefined);
            moveRow(list, 3, 1, rule);
            assert.deepEqual(list, original);
            moveRow(list, 1, 1, rule);
            assert.deepEqual(reopen(list, rule), ['pinned', 'b', 'hidden', 'a']);
            assert.deepEqual(list.map(item => item.order), [80, 10, 10, 20]);
            root.featured = false;
            assert.deepEqual(reopen(list, rule), ['b', 'hidden', 'a', 'pinned']);
        """)

    def test_ascending_fields_and_ties(self):
        self.check_order("""
            for (const [file, path, field] of [
                ['bio', 'sections', 'order'], ['bio', 'sections.1.items', 'order'],
                ['bio', 'sections.2.people', 'order'], ['posts', 'collections', 'order'],
                ['now', 'ITEMS', 'ORDER'], ['trips', 'ITEMS', 'ORDER'],
            ]) {
                const rule = order(file, path);
                const list = [{id: 'b', [field]: 30}, {id: 'a', [field]: 10}, {id: 'c', [field]: 30}];
                moveRow(list, 0, -1, rule);
                assert.deepEqual(reopen(list, rule), ['b', 'a', 'c']);
                moveRow(list, 1, 1, rule);
                assert.deepEqual(reopen(list, rule), ['b', 'c', 'a']);
                assert.deepEqual(newRow(list, rule), {[field]: 31});
            }
        """)

    def test_weights_and_priorities(self):
        self.check_order("""
            for (const [file, path, field] of [
                ['work', 'ITEMS', 'WEIGHT'], ['manifest', 'SOCIAL.ITEMS', 'PRIORITY'],
            ]) {
                const rule = order(file, path);
                const list = [{id: 'a'}, {id: 'b', [field]: 40}];
                assert.deepEqual(reopen(list, rule), ['b', 'a']);
                moveRow(list, 0, -1, rule);
                assert.deepEqual(reopen(list, rule), ['a', 'b']);
                assert.deepEqual(list.map(item => item[field]), [40, 0]);
                assert.deepEqual(newRow(list, rule), {[field]: -1});
            }
        """)

    def test_ordinary_arrays_and_separate_sorting_controls(self):
        self.check_order("""
            assert.equal(order('other', 'ITEMS'), undefined);
            assert.equal(order('portfolio', 'items.0.copy.en_US.story'), undefined);
            const list = [{id: 'a', order: 10}, {id: 'b', order: 20}];
            for (const rule of [order('posts', 'items'), order('manifest', 'ROUTER.ROUTES'),
                order('travel/filters', 'ITEMS', {SUBDIVISION_ID: 'region'}),
                order('travel/page', 'ITEMS', {PAGE: 1}), order('travel/index', 'PAGES', {FILTERS: 'filters'})]) {
                assert.ok(rule.locked);
                moveRow(list, 0, 1, rule);
                assert.equal(list[0].id, 'a');
            }
            moveRow(list, 0, 1);
            assert.deepEqual(list, [{id: 'b', order: 20}, {id: 'a', order: 10}]);
        """)
