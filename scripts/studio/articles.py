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

"""Update one translation and its shared article metadata together."""

from datetime import date
from pathlib import PurePosixPath

from authoring import match, slug
from media import image
from workspace import require


def parse_date(value):
    try:
        parsed = date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError('date') from exc
    require(parsed.isoformat() == value, 'date')
    return parsed


def article(site, form, files):
    path = site.data('ARTICLES', 'CATALOG')
    catalog = site.draft.json(path)
    name, locale = slug(form['slug']), form['locale']
    require(locale in site.locales, 'locale')
    ids = form['collections']
    allowed = {item['id'] for item in catalog['collections']}
    require(ids and set(ids) <= allowed, 'collections')
    item = match(catalog['items'], 'slug', name)
    if form.get('edit'):
        require(form['edit'] == name and item, 'conflict')
    if item is None:
        item = {'slug': name, 'copy': {}}
        catalog['items'].append(item)
    else:
        require(form.get('edit') == name, 'duplicate')
    old = item['copy'].get(locale, {})
    body = form.get('body', '')
    if files.get('markdown'):
        body = files['markdown'][0].read_text(encoding='utf-8-sig')
    require(all(v.strip() for v in [form['title'], form['summary'], body]), 'incomplete')
    published = parse_date(form['published'])
    item.update(published=published.isoformat(), collections=list(dict.fromkeys(ids)),
                enabled=bool(form.get('enabled', True)))
    if form.get('updated'):
        updated = parse_date(form['updated'])
        require(updated >= published, 'updated')
        item['updated'] = updated.isoformat()
    else:
        item.pop('updated', None)
    body_path = old.get('path') or str(PurePosixPath(path).parent / name / (locale + '.md'))
    require(body_path.endswith('.md'), 'path')
    if not old:
        require(not site.draft.source(body_path).exists(), 'duplicate')
    old.update(title=form['title'].strip(), summary=form['summary'].strip(), path=body_path)
    item['copy'][locale] = old
    if files.get('cover'):
        cover = site.options['media']['cover']
        target = f"{cover['directory']}/{name}/cover.avif"
        image(files['cover'][0], site.draft.output(target), cover['size'])
        item['cover'] = {'src': target}
    if item.get('cover'):
        cover = item['cover']
        if 'showInList' in form:
            if form['showInList'] is None:
                cover.pop('showInList', None)
            else:
                cover['showInList'] = form['showInList']
        cover['showInReader'] = form.get('showInReader', True)
        old['coverAlt'] = form.get('coverAlt') or old.get('coverAlt') or old['title']
    if form.get('featured'):
        catalog['featured'] = name
    elif catalog.get('featured') == name:
        catalog.pop('featured')
    site.draft.put(body_path, body.replace('\r\n', '\n').rstrip('\r\n') + '\n')
    site.draft.save(path, catalog)
    return site.route('ARTICLE', slug=name)
