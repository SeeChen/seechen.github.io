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

"""Run with py -3.11 -B -m unittest discover -s scripts/studio."""

import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from unittest import TestCase, main, mock, skipUnless
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from content import Content, config
from media import find_ffmpeg
from server import servers
from travel import Album
from workspace import ROOT, Draft, local
from version_control import git, PublishSession
import release
import review
import workspace


class StudioTest(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.settings = config(ROOT)

    def setUp(self):
        self.directory = TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.tmp = Path(self.directory.name).resolve()
        self.cache = self.tmp / 'draft'
        self.cache.mkdir()
        self.draft = Draft(ROOT, self.cache)
        self.site = Content(self.draft, self.settings, find_ffmpeg())
        self.form = dict(mode='article', slug='entry-test', locale=self.site.locales[0],
                         title='Test', summary='Testing', published='2026-12-13',
                         collections=['studio-test-group'], body='## Title\n\nHello')

    def article_fixture(self):
        with self.draft.batch():
            self.draft.save(self.site.data('ARTICLES', 'CATALOG'), {
                'collections': [{'id': self.form['collections'][0], 'labelKey': 'ALL'}], 'items': []})
        return self.site.route('ARTICLE', slug=self.form['slug'])

    def sandbox(self):
        root = self.tmp / 'checkout'
        root.mkdir()
        self.draft.root = root
        return root

    def test_local_files_are_scoped_and_conflicts_do_not_overwrite(self):
        root = self.sandbox()
        for path in ('../x', '/a/../../b', 'C:\\temp', '//external/x', 'a%/../b', '.'):
            with self.assertRaises(ValueError):
                local(root, path)
        with self.assertRaises(ValueError), self.draft.batch():
            self.draft.put('src/js/app.js', 'test')
        name = 'public/data/post.md'
        with self.draft.batch():
            self.draft.put(name, 'new')
        target = root / name
        target.parent.mkdir(parents=True)
        target.write_text('changed', encoding='utf8')
        with self.assertRaisesRegex(ValueError, 'conflict'):
            self.draft.apply()
        self.assertEqual(target.read_text(), 'changed')

    def test_failed_apply_restores_earlier_files_and_preserves_draft(self):
        root = self.sandbox()
        (root / '404.html').write_text('before')
        with self.draft.batch():
            self.draft.put('404.html', 'after')
            self.draft.put('spa.html', 'fail')
        replace = workspace.replace_file

        def write(source, target):
            if target.name == 'spa.html':
                raise OSError('write failed')
            replace(source, target)

        with mock.patch.object(workspace, 'replace_file', write), self.assertRaises(OSError):
            self.draft.apply()
        self.assertEqual((root / '404.html').read_text(), 'before')
        self.assertEqual(self.draft.read('404.html'), 'after')
        self.assertFalse((root / 'spa.html').exists())

    def test_translations_and_duplicate_names_share_one_record(self):
        url = self.article_fixture()
        with self.draft.batch():
            self.assertEqual(self.site.generate(self.form, {}), url)
        with self.assertRaisesRegex(ValueError, 'duplicate'), self.draft.batch():
            self.site.generate(self.form, {})
        if len(self.site.locales) > 1:
            with self.draft.batch():
                self.site.generate({**self.form, 'edit': 'entry-test', 'locale': self.site.locales[1]}, {})
        record = self.site.state()['articles'][-1]
        self.assertEqual(list(record['copy']), self.site.locales[:2])
        for entry in record['copy'].values():
            self.assertEqual(self.draft.read(entry['path']), '## Title\n\nHello\n')
            self.assertFalse((ROOT / entry['path'][1:]).exists())
        self.assertIn(url, review.routes(self.site))
        self.draft.clear()
        self.assertFalse(self.draft.files)

    def test_photo_index_first_upload_and_reorder(self):
        photo = ROOT / 'assets/images/icons/ico_github.png'
        region = self.site.state()['areas'][0]['subdivisions'][0]['id']
        names = {'title_' + lang: 'Photo' for lang in self.site.locales}
        form = dict(mode='photos', subdivision=region, slug='studio-test', pageSize=1,
                    tags='studio-tag|' + '|'.join(self.site.locales), **names)
        with self.draft.batch():
            album = Album(self.site, form['subdivision'])
            album.arrange([])
            album.save(1)
        before = self.site.state()['photos']
        with self.draft.batch():
            self.site.generate(form, {'photos': [photo, photo]})
        album = Album(self.site, region)
        self.assertEqual(self.site.state()['photos'], before + 2)
        self.assertEqual(album.size, 1)
        self.assertEqual(len(self.draft.json(album.index)['PAGES']), 2)
        self.assertTrue(self.draft.source(album.rows[1]['PREVIEW']).is_file())
        self.assertNotIn('LOCATION', self.draft.json(album.rows[1]['DETAIL']))
        with self.draft.batch():
            self.site.generate(dict(mode='album', subdivision=region, pageSize=24,
                                    order=['studio-test-002', 'studio-test-001']), {})
        index = self.draft.json(album.index)
        labels = self.draft.json(index['FILTERS'])['ITEMS']
        self.assertEqual([(v['ORDER'], v['PAGE']) for v in labels], [(1, 1), (2, 1)])
        self.assertEqual(self.draft.json(index['PAGES'][0])['ITEMS'][0]['ID'], 'studio-test-002')

    def test_map_pipeline_uses_configured_paths(self):
        world = self.tmp / 'world.json'
        regions = self.tmp / 'areas.json'
        polygon = {'type': 'Polygon', 'coordinates': [[[0, 0], [1, 0], [1, 1], [0, 0]]]}
        world.write_text(json.dumps({'type': 'FeatureCollection', 'features': [
            {'properties': {'ISO_A2_EH': 'MY', 'ADMIN': 'Malaysia'}, 'geometry': polygon}]}))
        regions.write_text(json.dumps({'type': 'FeatureCollection', 'features': [
            {'properties': {'adm0_a3': code, 'name': code, 'iso_3166_2': ident}, 'geometry': polygon}
            for code, ident in [('CHN', 'CN-BJ'), ('SGP', 'SG-01'), ('MYS', 'MY-14'),
                                ('MAC', 'CN-MO'), ('HKG', 'CN-HK')]]}))
        with self.draft.batch():
            self.site.generate({'mode': 'maps'}, {'world': [world], 'regions': [regions]})
        self.assertEqual(len(self.draft.files), 4)
        self.assertTrue(all(self.draft.json(name)['features'] for name in self.draft.files))

    @skipUnless(find_ffmpeg(), 'FFmpeg')
    def test_short_video_stays_in_draft(self):
        movie = self.tmp / 'source.mp4'
        subprocess.run([self.site.ffmpeg, '-loglevel', 'error', '-f', 'lavfi', '-i',
                        'color=blue:s=160x90:d=1', '-c:v', 'libx264', str(movie)], check=True)
        with self.draft.batch():
            self.site.generate({'mode': 'video', 'slug': 'test-film'}, {'video': [movie]})
        config = self.draft.json(self.site.data('HOME', 'YEAR_CHRONICLE'))
        self.assertGreaterEqual(config['PREVIEW']['COUNT'], 1)
        self.assertTrue(self.draft.source(config['POSTER']).is_file())
        self.assertIn('URI="init.mp4"', self.draft.read(config['PLAYLIST']))
        self.assertIn('segment-000.m4s', self.draft.read(config['PLAYLIST']))

    def test_download_mime_and_draft_availability_during_packaging(self):
        def package(site, archive, revision):
            self.assertEqual(revision, site.draft.revision)
            # A different HTTP worker can read the draft during packaging.
            with urlopen(admin.origin + '/api/state', timeout=4) as response:
                self.assertEqual(json.load(response)['revision'], revision)
            archive.write_bytes(b'PK-test')

        with servers(self.site) as admin:
            headers = {'Origin': admin.origin, 'X-Studio': '1'}
            for action, name in [('export', 'site'), ('release', 'release')]:
                req = Request(f'{admin.origin}/api/{action}', data=b'{"revision":0}', headers=headers)
                with mock.patch.object(release, action, package), urlopen(req) as result:
                    self.assertEqual(result.headers['Content-Type'], 'application/zip')
                    self.assertIn(f'seechen-{name}.zip', result.headers['Content-Disposition'])
                    self.assertEqual(result.read(), b'PK-test')
            stale = Request(admin.origin + '/api/export', data=b'{"revision":-1}', headers=headers)
            with self.assertRaises(HTTPError) as conflict:
                urlopen(stale)
            self.assertEqual(conflict.exception.code, 409)

    def test_preview_and_editor_are_separate_origins(self):
        url = self.article_fixture()
        with servers(self.site) as admin:
            endpoint = admin.origin + '/api/generate'
            data = json.dumps({**self.form, 'revision': self.draft.revision}).encode()
            with self.assertRaises(HTTPError) as rejected:
                urlopen(Request(endpoint, data=data, headers={'Origin': admin.preview, 'X-Studio': '1'}))
            self.assertEqual(rejected.exception.code, 403)
            with urlopen(Request(endpoint, data=data, headers={'Origin': admin.origin, 'X-Studio': '1'})) as r:
                self.assertEqual(json.load(r)['url'], url)
            with urlopen(admin.preview + '/api' + self.site.data('ARTICLES', 'CATALOG')) as r:
                path = json.load(r)['items'][-1]['copy'][self.site.locales[0]]['path']
            with urlopen(admin.preview + path) as r:
                self.assertIn(b'Hello', r.read())
            with self.assertRaises(HTTPError) as missing:
                urlopen(admin.preview + '/unknown/path')
            self.assertEqual(missing.exception.code, 404)
            self.assertIn(b'/src/js/app.js', missing.exception.read())
            for path in ('/.git/config', '/src/../.git/config', '/scripts/studio/server.py'):
                with self.assertRaises(HTTPError):
                    urlopen(admin.preview + path)

    def test_git_commit_is_scoped_and_push_refuses_unrelated_work(self):
        root = self.sandbox()
        for args in [('init', '-b', 'dev'), ('config', 'user.name', 'Test'),
                     ('config', 'user.email', 'test@example.org'), ('commit', '--allow-empty', '-m', 'start')]:
            git(root, *args)
        (root / 'unrelated.md').write_text('private')
        with self.draft.batch():
            self.draft.put('public/test.md', 'written')
        publish = PublishSession(self.draft)
        publish.apply()
        publish.create_commit('test commit')
        self.assertEqual(git(root, 'ls-files'), 'public/test.md')
        with self.assertRaisesRegex(ValueError, 'dirty'):
            publish.push(publish.commit)
        with self.assertRaisesRegex(ValueError, 'commit'):
            publish.push('wrong')


if __name__ == '__main__':
    main()
