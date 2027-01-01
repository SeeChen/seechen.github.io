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

"""Render share tags and a sitemap only inside the already projected site."""

from html import escape
import json
from pathlib import Path
import shutil
from xml.etree import ElementTree as ET

from workspace import ENTRY, local, require


START = '<!-- page-metadata -->'
END = '<!-- /page-metadata -->'


def render_entry(template, metadata):
    require(template.count(START) == template.count(END) == 1 and
            template.index(START) < template.index(END), 'invalid: index.html metadata')
    before = template.partition(START)[0]
    after = template.partition(END)[2]
    values = {key: escape(metadata[key]) for key in ('title', 'description', 'url', 'type', 'image')}
    tags = [
        START,
        '<title>{title}</title>',
        '<meta name="description" content="{description}" />',
        '<link rel="canonical" href="{url}" />',
        *[f'<meta property="og:{key}" content="{{{key}}}" />' for key in values],
        END,
    ]
    return before + '\n    '.join(tags).format_map(values) + after


def write_metadata(site, files, routes, run_node):
    """Materialize each public directory once, using the shared route inventory."""
    root = site.draft.root
    script = root / 'scripts/studio/metadata.mjs'
    script.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(Path(__file__).with_name(script.name), script)
    entries = {'/': 'index.html'}
    for route in routes:
        path = route.rstrip('/')
        entry = local(root, path + '/index.html')
        name = entry.relative_to(root).as_posix()
        require(name not in files, 'route: ' + route)
        files.add(name)
        entries[path] = name
    manifest = site.manifest()
    language = site.registry['LANGUAGE_PATH']
    payload = {
        'paths': list(entries),
        'manifest': manifest,
        'shells': {locale: site.draft.json(f"{language['ROOT']}/{language['SHELL']}/{locale}.json")
                   for locale in site.locales},
        'articles': site.draft.json(manifest['DATA']['ARTICLES']['CATALOG']),
        'projects': site.draft.json(manifest['DATA']['PROJECTS']['CATALOG']),
    }
    pages = json.loads(run_node(root, script, data=json.dumps(payload, ensure_ascii=False)))
    template = site.draft.read('index.html')
    sitemap = ET.Element('urlset', xmlns='http://www.sitemaps.org/schemas/sitemap/0.9')
    for path, name in entries.items():
        page = pages[path]
        html = render_entry(template, page)
        entry = local(root, name)
        entry.parent.mkdir(parents=True, exist_ok=True)
        entry.write_text(html, encoding='utf8', newline='\n')
        ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = page['url']

    # The installed pair must still satisfy the shared entry invariant.
    for name in ENTRY:
        shutil.copyfile(root / 'index.html', root / name)
    ET.indent(sitemap)
    ET.ElementTree(sitemap).write(root / 'sitemap.xml', encoding='utf-8', xml_declaration=True)
    files.add('sitemap.xml')
