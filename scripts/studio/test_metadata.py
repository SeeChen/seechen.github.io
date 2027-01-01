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

"""Exercise the public static reader without running any script in the HTML."""

from html.parser import HTMLParser
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from unittest import TestCase
from xml.etree import ElementTree as ET

from content import Content, config
from metadata import render_entry, write_metadata
from review import run_node
from workspace import Draft, ENTRY, ROOT, local


class Head(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.values = {}
        self.feed(source.partition('</head>')[0])
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'title':
            self.values.setdefault('title', []).append('')
        elif tag == 'meta':
            key = attrs.get('property') or attrs.get('name')
            self.values.setdefault(key, []).append(attrs.get('content'))
        elif tag == 'link' and attrs.get('rel') == 'canonical':
            self.values.setdefault('canonical', []).append(attrs['href'])

    def handle_data(self, data):
        if self.lasttag == 'title':
            self.values['title'][-1] += data


class MetadataTest(TestCase):
    def test_missing_boundaries_do_not_duplicate_tags(self):
        with self.assertRaisesRegex(ValueError, 'index.html'):
            render_entry('<head><title>Old</title></head>', {})

    def test_projected_files_and_reinstalled_entries(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp).resolve() / 'site'
            shutil.copytree(ROOT / 'src/js', root / 'src/js')
            shutil.copyfile(ROOT / 'index.html', root / 'index.html')
            site = Content(Draft(root, root.parent / 'cache'), config(ROOT))

            def save(name, data):
                path = local(root, name)
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(json.dumps(data), encoding='utf8')

            manifest = site.registry['SITE_MANIFEST']
            data = json.loads(local(ROOT, manifest).read_text(encoding='utf8'))
            data['SITE'].update(NAME='Test & Co', DOMAIN='static.example')
            data['SITE']['IMAGES']['SHARE'] = '/social.jpg'
            save(manifest, data)
            lang = site.registry['LANGUAGE_PATH']
            for locale in site.locales:
                name = f"{lang['ROOT']}/{lang['SHELL']}/{locale}.json"
                save(name, json.loads(local(ROOT, name).read_text(encoding='utf8')))

            title = '简报 & "</title><script>bad()</script>'
            summary = 'A < B & “测试” {url}'
            article = dict(title=title, summary=summary, path='/body.md')
            save(site.data('ARTICLES', 'CATALOG'), {
                'collections': [dict(id='news', labelKey='NEWS')],
                'items': [dict(slug='brief', published='2026-01-01', collections=['news'],
                               shareImage='/brief.jpg', cover={'src': '/cover.avif'}, copy={'zh_CN': article})],
            })
            project = dict(title='Story', summary=summary, category='Design',
                           preview={'src': '/preview.png', 'shareImage': 'https://cdn.example/card.jpg'},
                           story=[dict(heading='Intro', body='Text')])
            save(site.data('PROJECTS', 'CATALOG'), {'items': [
                dict(id='one', slug='one', copy={'zh_CN': project, 'en_US': dict(project, title='Card', story=[])})
            ]})
            paths = ['/', site.route('ARTICLE', slug='brief'), site.route('PROJECT_STORY', slug='one'),
                     site.route('TRAVEL_AREA', areaId='example')]
            origin = 'https://static.example'
            files = {'index.html', *ENTRY}
            write_metadata(site, files, paths[1:], run_node)
            self.assertIn('sitemap.xml', files)
            first = {name: (root / name).read_bytes() for name in files}
            files = {'index.html', *ENTRY}
            write_metadata(site, files, paths[1:], run_node)
            self.assertEqual(first, {name: (root / name).read_bytes() for name in files})
            for name in ENTRY:
                self.assertEqual(first[name], first['index.html'])
            urls = [node.text for node in ET.fromstring(first['sitemap.xml']).findall('.//{*}loc')]
            self.assertCountEqual(urls, [origin + path.rstrip('/') + '/' for path in paths])
            for path in paths:
                name = (path.strip('/') + '/index.html').lstrip('/')
                source = first[name].decode()
                self.assertNotIn('<script>bad()', source)
                tags = Head(source).values
                self.assertEqual(tags['canonical'], [origin + path.rstrip('/') + '/'])
                self.assertEqual(tags['og:url'], tags['canonical'])
                self.assertEqual(tags['og:title'], [tags['title'][0].strip()])
                self.assertEqual(len(tags['title']), 1)
                self.assertEqual(tags['og:description'], tags['description'])
                self.assertEqual(len(tags['description']), 1)
                self.assertEqual(tags['og:type'], ['article' if path == paths[1] else 'website'])
                if path in paths[1:3]:
                    self.assertEqual(tags['description'], [summary])
                    self.assertIn(title if path == paths[1] else 'Story', tags['title'][0])
                    image = origin + '/brief.jpg' if path == paths[1] else 'https://cdn.example/card.jpg'
                    self.assertEqual(tags['og:image'], [image])
                else:
                    self.assertEqual(tags['og:image'], [origin + '/social.jpg'])
            data['SITE']['DOMAIN'] = 'changed.example'
            save(manifest, data)
            files = {'index.html', *ENTRY}
            write_metadata(site, files, paths[1:], run_node)
            for name in files:
                self.assertNotIn(origin.encode(), (root / name).read_bytes())
