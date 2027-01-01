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

"""Album uploads must reserve every output before any conversion or draft write."""

from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from unittest import TestCase, mock

from content import Content, config
from travel import Album
from workspace import Draft, ROOT, digest


class PhotoTargetsTest(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.settings = config(ROOT)

    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name) / 'site'
        self.cache = Path(tmp.name) / 'draft'
        for directory in ('public/config', 'public/data/pages/travel', 'public/i18n/pages/travel'):
            shutil.copytree(ROOT / directory, self.root / directory)
        self.reopen()
        geo = self.draft.json(self.site.data('TRAVEL', 'GEOGRAPHY'))
        self.region = geo['AREAS'][0]['SUBDIVISIONS'][0]['ID']
        self.images = self.site.options['media']['photo']['directory'] + '/' + self.region
        self.details = str(Album(self.site, self.region).base / 'details')

    def reopen(self):
        self.draft = Draft(self.root, self.cache)
        self.site = Content(self.draft, self.settings)

    def upload(self, name, count=1):
        form = dict(mode='photos', subdivision=self.region, slug=name, pageSize=2,
                    tags='tag-' + name + '|' + '|'.join(self.site.locales))
        for lang in self.site.locales:
            form['title_' + lang] = 'Test'
            form['description_' + lang] = 'Description'
        with self.draft.batch():
            self.site.generate(form, {'photos': [ROOT / 'assets/images/icons/ico_github.png'] * count})

    def snapshot(self):
        return {path: digest(path) for path in self.cache.rglob('*') if path.is_file()}

    def reject(self, name, count=1):
        before = self.snapshot()
        with mock.patch('travel.image') as encode, mock.patch.object(self.draft, 'output') as output:
            with self.assertRaisesRegex(ValueError, 'duplicate: '):
                self.upload(name, count)
            encode.assert_not_called()
            output.assert_not_called()
        self.reopen()
        self.assertEqual(self.snapshot(), before)

    def test_large_and_preview_conflict_in_both_orders_after_restart(self):
        for first, second in [('audit-preview', 'audit'), ('other', 'other-preview')]:
            with self.subTest(first=first):
                self.upload(first)
                self.reopen()
                self.reject(second)
                self.reject(first)

    def test_last_preview_conflict_rejects_whole_numbered_batch(self):
        self.upload('batch-002-preview')
        self.reject('batch', 2)

    def test_two_targets_in_one_batch_cannot_alias_each_other(self):
        target = self.images + '/same-preview.avif'
        alias = self.images.lstrip('/') + '/Same-Preview.avif'
        with self.assertRaisesRegex(ValueError, 'duplicate: '):
            self.draft.check_new([target, alias])
        self.assertFalse(self.snapshot())

    def test_unlisted_draft_and_disk_files_are_reserved_case_insensitively(self):
        for name, prefix, suffix in [('full', self.images, '.avif'), ('thumb', self.images, '-Preview.avif'),
                                     ('detail', self.details, '.json')]:
            with self.subTest(target=name):
                with self.draft.batch():
                    self.draft.output(prefix + '/Draft-' + name + suffix).write_bytes(b'draft')
                self.reject('draft-' + name)
                disk = self.root / prefix.lstrip('/').swapcase() / ('Disk-' + name + suffix.upper())
                disk.parent.mkdir(parents=True, exist_ok=True)
                disk.write_bytes(b'original')
                self.reject('disk-' + name)
                self.assertEqual(disk.read_bytes(), b'original')

    def test_album_reserves_references_even_if_media_is_missing(self):
        album = Album(self.site, self.region)
        detail = self.details + '/custom.json'
        album.rows.append(dict(ID='Legacy', PREVIEW=self.images + '/SMALL.avif', DETAIL=detail, TAGS=[], AREA='test'))
        with self.draft.batch():
            self.draft.save(detail, {'ID': 'Legacy', 'IMAGE': self.images + '/Large-preview.avif'})
            album.save(2)
        for name in ('legacy', 'small', 'large'):
            with self.subTest(name=name):
                self.reject(name)

    def test_late_translation_conflict_preserves_existing_description(self):
        album = Album(self.site, self.region)
        dictionary = self.site.dictionary(album.area['I18N_PATH'], self.site.locales[-1])
        with self.draft.batch():
            self.draft.save(dictionary, {**self.draft.json(dictionary), 'PHOTO_WORDS_002_DESCRIPTION': 'Keep'})
        self.reject('words', 2)

    def test_valid_numbered_photos_survive_apply_and_restart(self):
        self.upload('valid-preview', 2)
        self.draft.apply()
        self.reopen()
        rows = Album(self.site, self.region).rows[-2:]
        self.assertEqual([row['ID'] for row in rows], ['valid-preview-001', 'valid-preview-002'])
        images = {self.draft.json(row['DETAIL'])['IMAGE'] for row in rows} | {row['PREVIEW'] for row in rows}
        self.assertEqual(len(images), 4)
        for path in images:
            self.assertGreater(self.draft.source(path).stat().st_size, 0)
        self.reject('valid-preview-002-preview')
