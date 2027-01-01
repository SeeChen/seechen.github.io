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

"""Regression checks for recovery, stale edits and the contents of a release."""

import ast
from copy import deepcopy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, mock
from zipfile import ZipFile

from actions import Actions
from content import Content, config
import release
import review
from travel import Album
from workspace import Draft, ROOT, digest, exclusive


class ReviewTest(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.settings = config(ROOT)

    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name).resolve()
        self.cache = self.tmp / 'draft'
        self.draft = Draft(ROOT, self.cache)
        self.site = Content(self.draft, deepcopy(self.settings))
        self.actions = Actions(self.site, self.tmp, '', None)

    def test_only_one_writer_per_checkout(self):
        with exclusive(self.cache):
            with self.assertRaises(SystemExit), exclusive(self.cache):
                self.fail()
        with exclusive(self.cache):
            self.assertTrue(self.cache.is_dir())

    def test_restart_preserves_only_completed_batches_and_conflicts(self):
        root = self.tmp / 'checkout'
        root.mkdir()
        name = 'public/data/test.md'
        doc = root / name
        doc.parent.mkdir(parents=True)
        doc.write_text('original')
        keep = self.cache / 'unrelated'
        keep.mkdir()
        draft = Draft(root, self.cache)
        with draft.batch():
            draft.put(name, 'first')
        with self.assertRaises(ValueError), draft.batch():
            draft.put(name, 'broken')
            raise ValueError('cancel')
        restored = Draft(root, self.cache)
        self.assertEqual(restored.read(name), 'first')
        self.assertEqual(restored.revision, 1)
        doc.write_text('external')
        with self.assertRaisesRegex(ValueError, 'conflict'):
            restored.apply()
        self.assertEqual(doc.read_text(), 'external')
        restored.clear()
        self.assertTrue(keep.exists())
        self.assertFalse(Draft(root, self.cache).files)
        self.assertEqual(list(self.cache.glob('batch-*')), [])

    def test_reverting_text_removes_the_change(self):
        name = '404.html'
        original = self.draft.read(name)
        with self.draft.batch():
            self.draft.put(name, 'changed')
        with self.draft.batch():
            self.draft.put(name, original)
        self.assertFalse(Draft(ROOT, self.cache).files)

    def test_stale_article_and_album_forms_do_not_overwrite_or_leak_uploads(self):
        with self.draft.batch():
            self.add_article('test-stale-entry')
        state = self.site.state()
        item = state['articles'][-1]
        locale = next(iter(item['copy']))
        upload = self.tmp / 'uploaded'
        form = {'mode': 'article', 'edit': item['slug'], 'locale': locale, 'revision': self.draft.revision,
                'catalogDigest': state['catalogDigest'], 'bodyDigest': 'stale', 'files': {'cover': [upload.name]}}
        for data in (form, {**form, 'catalogDigest': 'stale'}, {**form, 'revision': -1},
                     {**form, 'mode': 'album', 'subdivision': state['areas'][0]['subdivisions'][0]['id']}):
            upload.write_bytes(b'test')
            with self.assertRaisesRegex(ValueError, 'conflict'):
                self.actions.write('/api/generate', data)
            self.assertFalse(upload.exists())
            self.assertEqual(self.draft.revision, form['revision'])

    def test_validation_codes_have_translations_in_every_language(self):
        studio = ROOT / 'scripts/studio'
        ui = json.loads((studio / 'web/ui.json').read_text(encoding='utf8'))
        codes = set()
        for path in studio.glob('*.py'):
            if path.name.startswith('test_'):
                continue
            tree = ast.parse(path.read_text(encoding='utf8'))
            for call in ast.walk(tree):
                if not isinstance(call, ast.Call) or not isinstance(call.func, ast.Name):
                    continue
                if call.func.id not in ('require', 'ValueError') or not call.args:
                    continue
                # Diagnostics may append a file path after the translatable error code.
                arg = call.args[-1]
                while isinstance(arg, ast.BinOp):
                    arg = arg.left
                if isinstance(arg, ast.JoinedStr):
                    arg = arg.values[0]
                if isinstance(arg, ast.Constant) and isinstance(arg.value, str):
                    codes.add(arg.value.partition(':')[0])
        for locale, words in ui['translations'].items():
            self.assertLessEqual(codes, words['errors'].keys(), locale)

    def test_settings_and_translations_are_keyed_by_name(self):
        interface = self.site.options['interface']
        translations = json.loads((ROOT / 'scripts/studio/web/ui.json').read_text(encoding='utf8'))
        baseline = translations['translations'][translations['default']]
        for name in translations['languages']:
            words = translations['translations'][name]
            for group in ('labels', 'errors'):
                self.assertEqual(words[group].keys(), baseline[group].keys())
                self.assertTrue(all(words[group].values()))
            for group, entries in interface['navigation'].items():
                self.assertLessEqual({group, *entries, *interface['shortcuts']}, words['labels'].keys())
        self.site.options['album']['maxPageSize'] = 2
        region = self.site.state()['areas'][0]['subdivisions'][0]['id']
        self.assertEqual(self.actions.read('/api/album', region)['maxSize'], 2)
        with self.assertRaisesRegex(ValueError, 'PAGE_SIZE'):
            Album(self.site, region).save(3)
        self.site.options['media']['image'].update(directory='/assets/images/config-test', size=37)
        with mock.patch('content.image') as image, self.draft.batch():
            image.side_effect = lambda source, dest, size: dest.write_bytes(b'converted')
            path = self.site.generate({'mode': 'asset', 'page': 'about', 'slug': 'portrait'}, {'image': [None]})
        self.assertEqual(path, '/assets/images/config-test/about/portrait.avif')
        self.assertEqual(image.call_args.args[-1], 37)

    def add_article(self, name, **values):
        path = self.site.data('ARTICLES', 'CATALOG')
        catalog = self.draft.json(path)
        if not any(group['id'] == 'studio-test-group' for group in catalog['collections']):
            catalog['collections'].append({'id': 'studio-test-group', 'labelKey': 'ALL'})
            self.draft.save(path, catalog)
        form = dict(mode='article', slug=name, locale=self.site.locales[0],
                    title=name, summary='Summary', published='2026-12-13',
                    collections=['studio-test-group'], body='Hello')
        self.site.generate({**form, **values}, {})
        return self.site.state()['articles'][-1]['copy'][form['locale']]['path']

    def test_featured_cover_defaults_and_explicit_overrides(self):
        path = self.site.data('ARTICLES', 'CATALOG')
        with self.draft.batch():
            name = 'test-auto-cover'
            self.add_article(name)
            catalog = self.draft.json(path)
            catalog['items'][-1]['cover'] = {'src': '/assets/test.avif'}
            self.draft.save(path, catalog)
            for setting in [True, False, None]:
                self.add_article(name, edit=name, featured=True, showInList=setting, showInReader=False)
                saved = self.draft.json(path)
                self.assertEqual(saved['featured'], name)
                cover = saved['items'][-1]['cover']
                self.assertFalse(cover['showInReader'])
                if setting is None:
                    self.assertNotIn('showInList', cover)
                else:
                    self.assertIs(cover['showInList'], setting)

    def test_markdown_uses_reader_paths_instead_of_matching_code_examples(self):
        with self.draft.batch():
            self.add_article('test-broken-link', body='![illustration][img]\n\n[img]: ./missing.webp?size=2#title')
        with self.assertRaisesRegex(ValueError, 'reference: .*test-broken-link.*missing.webp'):
            review.verify(self.site)

    def about_prose(self, bodies):
        path = self.site.data('ABOUT', 'CONTENT')
        about = self.draft.json(path)
        about['sections'].append({
            'id': 'test-timeline', 'type': 'timeline', 'titleKey': 'SITE',
            'items': [{'id': 'old', 'date': '2024', 'titleKey': 'SITE', 'bodyKey': 'TEST_HIDDEN', 'enabled': False},
                      {'id': 'new', 'date': '2026', 'titleKey': 'SITE', 'bodyKey': 'TEST_BODY'}],
        })
        self.draft.save(path, about)
        for locale in self.site.locales:
            path = self.site.dictionary('ABOUT', locale)
            words = self.draft.json(path)
            words.update(TEST_HIDDEN='![skip](/assets/not-published.avif)', TEST_BODY=bodies.get(locale, 'Text'))
            self.draft.save(path, words)

    def test_about_reports_missing_translation_image(self):
        locale = self.site.locales[-1]
        with self.draft.batch():
            self.about_prose({locale: '![diagram][src]\n\n[src]: /assets/absent.avif?size=1#detail'})
        with self.assertRaisesRegex(ValueError, 'reference: .*about/' + locale + r'\.json.*absent.avif'):
            review.verify(self.site)

    def test_unpublished_links_identify_markdown_project_and_about_sources(self):
        locale = self.site.locales[0]
        projects = self.site.data('PROJECTS', 'CATALOG')
        host = self.site.manifest()['SITE']['DOMAIN']
        with self.draft.batch():
            self.add_article('test-private', enabled=False)
            body = self.add_article('test-dead-links', body=(
                '[hidden](/articles/test-private/?collection=notes#part)\n'
                f'[missing](https://{host}/articles/test-missing)\n'
                '[unreadable](/projects/test-card)\n'
                '[photo](/travel/unknown/area/photo/test-missing)'))
            self.about_prose({locale: '[missing](../articles/test-missing-about)'})
            catalog = self.draft.json(projects)
            copy = {'title': 'Title', 'summary': 'Summary', 'category': 'Category'}
            catalog['items'].extend([
                {'id': 'test-card', 'slug': 'test-card', 'copy': {locale: copy}},
                {'id': 'test-browser', 'slug': 'test-browser', 'presentation': 'browser', 'copy': {
                    locale: {**copy, 'story': [
                        {'heading': 'Read', 'body': 'Text', 'scene': 'release', 'article': 'test-private'},
                        {'heading': 'Link', 'body': 'Text', 'scene': 'links', 'example': {'slug': 'test-example'}},
                    ]}}},
            ])
            self.draft.save(projects, catalog)
        with self.assertRaisesRegex(ValueError, 'reference: ') as failure:
            review.verify(self.site)
        message = str(failure.exception)
        for target in ('/articles/test-private/?collection=notes#part', f'https://{host}/articles/test-missing',
                       '/projects/test-card', '/travel/unknown/area/photo/test-missing'):
            self.assertIn(f'{body} → {target}', message)
        self.assertIn(self.site.dictionary('ABOUT', locale) + ' → ../articles/test-missing-about', message)
        for target in ['test-private', 'test-example']:
            self.assertIn(f'{projects}#test-browser/{locale} → /articles/{target}', message)

    def test_public_zip_uses_one_snapshot_and_keeps_shared_media(self):
        path = self.site.data('ARTICLES', 'CATALOG')
        projects = self.site.data('PROJECTS', 'CATALOG')
        media = self.site.options['media']['cover']['directory']
        shared, hidden = media + '/shared.avif', media + '/hidden.avif'
        images = self.site.options['media']['image']['directory'] + '/about'
        localized = {locale: f'{images}/test-{locale}.avif' for locale in self.site.locales}
        private = [images + '/test-hidden.avif', media + '/test-share.jpg', media + '/test-project-share.jpg']
        video = self.site.options['media']['video']['directory'] + '/test-unused/old.m4s'
        travel = self.site.options['media']['photo']['directory'] + '/test-unused/old.avif'
        with self.draft.batch():
            self.draft.output(video).write_bytes(b'old video')
            self.draft.output(travel).write_bytes(b'old photo')
            self.draft.output(shared).write_bytes(b'shared')
            self.draft.output(hidden).write_bytes(b'private')
            for name in [*localized.values(), *private]:
                self.draft.output(name).write_bytes(b'image')
            self.about_prose({locale: f'![diagram]({src}?v=2#detail)\n\n[read](../articles/test-visible/)'
                              for locale, src in localized.items()})
            first = self.add_article('test-hidden', enabled=False, featured=True, body=(
                f'![private]({private[0]})\n![shared]({next(iter(localized.values()))})\n[ignore](/articles/missing)'))
            second = self.add_article('test-hidden-group')
            self.add_article('test-related')
            body = self.add_article('test-visible', body=f'![shared]({shared}?v=2#detail)\n\n'
                                                        '[local](../../../../../articles/test-visible/?x=2#part)\n'
                                                        '[alias](/index.html?lang=en#top)\n'
                                                        '[remote](https://example.test/articles/missing)\n'
                                                        '`![code](./ignored.png)`\n\n![external](https://example.test/a.jpg)')
            self.draft.put('/public/data/test-unlisted.md', 'obsolete')
            catalog = self.draft.json(path)
            # Only these fixtures are independent of the project stories disabled below.
            catalog['items'] = catalog['items'][-4:]
            catalog['collections'].append({'id': 'test-off', 'enabled': False, 'labelKey': 'DRAFT'})
            catalog['items'][0]['cover'] = {'src': hidden}
            catalog['items'][0]['shareImage'] = private[1]
            catalog['items'][1].update(collections=['test-off'], cover={'src': shared})
            catalog['items'][-1]['related'] = ['test-hidden', 'test-related', 'test-hidden-group']
            catalog['items'][-1]['collections'].append('test-off')
            self.draft.save(path, catalog)
            data = self.draft.json(projects)
            for project in data['items']:
                project['enabled'] = False
                for translation in project['copy'].values():
                    translation.setdefault('preview', {})['shareImage'] = private[2]
            self.draft.save(projects, data)
        original = digest(self.draft.source(path))
        archive = self.tmp / 'site.zip'
        with mock.patch.object(review, 'snapshot', wraps=review.snapshot) as snapshot:
            release.export(self.site, archive)
            snapshot.assert_called_once()
        with ZipFile(archive) as public:
            names = set(public.namelist())
            self.assertLessEqual({src[1:] for src in localized.values()}, names)
            self.assertTrue(names.isdisjoint(src[1:] for src in private))
            self.assertLessEqual({body[1:], shared[1:], 'articles/test-visible/index.html', '.nojekyll'}, names)
            self.assertTrue({first[1:], second[1:], hidden[1:], video[1:], travel[1:], 'public/data/test-unlisted.md',
                             'articles/test-hidden/index.html'}.isdisjoint(names))
            self.assertFalse(any(name.startswith(('scripts/', '.git/')) for name in names))
            for _, source in review.video_resources(self.site):
                self.assertIn(source[1:], names)
            self.assertEqual(json.loads(public.read(path[1:]))['items'][-1]['related'], ['test-related'])
            self.assertNotIn(b'test-hidden', public.read(path[1:]))
            self.assertNotIn(b'test-off', public.read(path[1:]))
            self.assertEqual(json.loads(public.read(projects[1:]))['items'], [])
        self.assertEqual(digest(self.draft.source(path)), original)
        self.assertTrue(self.draft.source(hidden).is_file())
