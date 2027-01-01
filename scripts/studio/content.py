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

"""Site metadata and the authoring formats consumed by the existing repositories."""

import json
from pathlib import Path, PurePosixPath
import subprocess

from articles import article
from authoring import match, slug, SLUG_PATTERN
from workspace import require, ENTRY, encode
from media import image, video, maps
from travel import Album


def options():
    return json.loads(Path(__file__).with_name('settings.json').read_text(encoding='utf8'))


def config(root):
    # Ask the site for its language list and registry instead of maintaining a second copy.
    source = ("import { SEECHEN_WEBPAGE_CONFIG as c } from './src/js/config/app-config.js';"
              "process.stdout.write(JSON.stringify({registry:c.REGISTRY, locales:c.LANGUAGE.SUPPORTED}))")
    result = json.loads(subprocess.check_output(
        ['node', '--experimental-default-type=module', '--input-type=module', '-e', source], cwd=root))
    result['studio'] = options()
    return result


class Content:
    def __init__(self, draft, settings, ffmpeg=None):
        self.draft = draft
        self.settings = settings
        self.registry = settings['registry']
        self.locales = settings['locales']
        self.ffmpeg = ffmpeg
        self.options = settings['studio']

    def manifest(self):
        return self.draft.json(self.registry['SITE_MANIFEST'])

    def data(self, page, key):
        return self.manifest()['DATA'][page][key]

    def route(self, name, **params):
        path = match(self.manifest()['ROUTER']['ROUTES'], 'NAME', name)['PATH']
        for key, value in params.items():
            path = path.replace(':' + key, value)
        return path

    def dictionary(self, name, locale):
        paths = self.registry['LANGUAGE_PATH']
        return f"{paths['ROOT']}/{paths.get(name, name)}/{locale}.json"

    def document_groups(self, data, geo):
        # Follow each configured data directory and locale directory, including related maps.
        languages = self.registry['LANGUAGE_PATH']
        def directory(path):
            return str(PurePosixPath(path).parent).lstrip('/') + '/'

        groups = {'site': [directory(self.registry['SITE_MANIFEST'])],
                  'translations': [languages['ROOT'].strip('/') + '/'], 'documents': ['']}
        for page, sources in data.items():
            paths = {directory(path) for path in sources.values()}
            if page in languages:
                paths.add(directory(self.dictionary(page, self.locales[0])))
            if page == 'TRAVEL':
                paths.update(directory(path) for path in geo['BOUNDARIES'].values())
            groups[page.lower()] = sorted(paths)
        return groups

    def state(self):
        manifest = self.manifest()
        catalog = manifest['DATA']['ARTICLES']['CATALOG']
        document = self.draft.document(catalog)
        articles = json.loads(document['text'])
        geo = self.draft.json(manifest['DATA']['TRAVEL']['GEOGRAPHY'])
        return {
            'locales': self.locales, 'documents': self.draft.paths(),
            'collections': articles['collections'], 'articles': articles['items'],
            'featured': articles.get('featured'), 'catalogDigest': document['digest'],
            'interface': self.options['interface'], 'slugPattern': SLUG_PATTERN,
            'brand': manifest['SITE']['NAME'],
            'groups': self.document_groups(manifest['DATA'], geo),
            'photos': sum(a['PHOTO_COUNT'] for a in self.draft.json(geo['AREA_INDEX'])['AREAS']),
            'areas': [{'id': a['ID'], 'subdivisions': [
                {'id': sub['ID'], 'slug': sub['SLUG']} for sub in a['SUBDIVISIONS']
            ]} for a in geo['AREAS']],
            'data': manifest['DATA'], 'video': bool(self.ffmpeg),
            'routes': {r['NAME']: r['PATH'] for r in manifest['ROUTER']['ROUTES']},
            'manifest': self.registry['SITE_MANIFEST'],
        }

    def document(self, form):
        name = form['path']
        require(name in self.draft.paths(), 'path')
        value = form['text']
        if name.endswith('.md'):
            require(value.strip(), 'incomplete')
        else:
            obj = json.loads(value)
            require(isinstance(obj, dict), 'json')
            if name.endswith('.geojson'):
                require(obj.get('type') == 'FeatureCollection' and obj.get('features'), 'geojson')
                value = json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
            else:
                # Keep existing formatting if the author only changed a few words in source mode.
                if not form.get('raw'):
                    value = encode(obj)
        self.draft.put(name, value.rstrip('\r\n') + '\n')

    def generate(self, form, files):
        mode = form['mode']
        if mode == 'article':
            return article(self, form, files)
        if mode in ('photos', 'album'):
            album = Album(self, form['subdivision'])
            if mode == 'photos':
                album.add(form, files['photos'])
            else:
                album.arrange(form['order'])
            album.save(int(form['pageSize']))
            return album.url()
        if mode == 'document':
            self.document(form)
        elif mode == 'asset':
            settings = self.options['media']['image']
            require(form['page'].upper() in self.manifest()['DATA'], 'path')
            dest = f"{settings['directory']}/{slug(form['page'])}/{slug(form['slug'])}.avif"
            require(not self.draft.source(dest).exists(), 'duplicate')
            image(files['image'][0], self.draft.output(dest), settings['size'])
            return dest
        elif mode == 'video':
            video(self, slug(form['slug']), files['video'][0])
        elif mode == 'maps':
            maps(self, files['world'][0], files['regions'][0])
        elif mode == 'entries':
            for name in ENTRY:
                self.draft.put(name, self.draft.read('index.html'))
        else:
            raise ValueError('mode')
        return self.route('HOME')
