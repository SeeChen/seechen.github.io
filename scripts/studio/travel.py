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

"""One ordered photo list generates every derived Travel index."""

import hashlib
import json
from pathlib import PurePosixPath
from urllib.parse import unquote, urlsplit

from authoring import slug
from media import image
from workspace import require


def select(items, ident):
    item = next((v for v in items if v['ID'] == ident), None)
    require(item, ident)
    return item


def key(value):
    return value.replace('-', '_').upper()


def local_reference(url):
    ref = urlsplit(url)
    return '' if ref.scheme or ref.netloc else unquote(ref.path)


class Album:
    def __init__(self, site, ident):
        self.site, self.draft = site, site.draft
        self.geo = self.draft.json(site.data('TRAVEL', 'GEOGRAPHY'))
        self.area = next((a for a in self.geo['AREAS'] if any(
            sub['ID'] == ident for sub in a['SUBDIVISIONS'])), None)
        require(self.area, 'subdivision')
        self.sub = select(self.area['SUBDIVISIONS'], ident)
        self.region = self.draft.json(self.area['INDEX'])
        self.entry = select(self.region['SUBDIVISIONS'], ident)
        base = PurePosixPath(self.area['INDEX']).parent / ident
        self.index = self.entry.get('INDEX', str(base / 'index.json'))
        self.base = PurePosixPath(self.index).parent
        self.rows = []
        self.size = site.options['album']['pageSize']
        if self.entry.get('INDEX'):
            data = self.draft.json(self.index)
            self.size = data['PAGE_SIZE']
            labels = self.draft.json(data['FILTERS'])['ITEMS']
            pages = [self.draft.json(page)['ITEMS'] for page in data['PAGES']]
            records = {item['ID']: item for page in pages for item in page}
            ids = {v['ID'] for v in labels}
            require(ids == records.keys() and len(ids) == len(labels) == sum(map(len, pages)) ==
                    data['TOTAL'] == self.entry['PHOTO_COUNT'], 'album: ' + self.index)
            for label in sorted(labels, key=lambda v: v['ORDER']):
                self.rows.append({**records[label['ID']], 'AREA': label['AREA']})

    def digest(self):
        content = json.dumps([self.index, self.size, self.rows], sort_keys=True)
        return hashlib.sha256(content.encode()).hexdigest()

    def url(self):
        return self.site.route('TRAVEL_SUBDIVISION', areaId=self.area['ID'], subdivisionId=self.sub['SLUG'])

    def arrange(self, order):
        current = {item['ID']: item for item in self.rows}
        require(len(set(order)) == len(order) and set(order) <= current.keys(), 'order')
        self.rows = [current[ident] for ident in order]

    def photo_references(self):
        # A missing file may still be owned by an existing album entry.
        for row in self.rows:
            yield local_reference(row['PREVIEW'])
            detail = local_reference(row.get('DETAIL', ''))
            if detail:
                yield detail
                if self.draft.source(detail).is_file():
                    yield local_reference(self.draft.json(detail)['IMAGE'])

    def add(self, form, uploads):
        require(uploads, 'image')
        prefix = slug(form['slug'])
        place = slug(form.get('place') or self.sub['SLUG'])
        tags = {}
        for text in form['tags'].split(','):
            name, *values = [part.strip() for part in text.split('|')]
            tags[slug(name)] = dict(zip(self.site.locales, values))
        dictionaries, changes = {}, {}
        for lang in self.site.locales:
            dictionary = self.site.dictionary(self.area['I18N_PATH'], lang)
            words = self.draft.json(dictionary)
            dictionaries[lang] = changes[dictionary] = words
            place_key = 'GALLERY_AREA_' + key(place)
            if place_key not in words:
                label = form.get('place_' + lang) or (words[self.sub['NAME_KEY']] if place == self.sub['SLUG'] else '')
                require(label, 'translation: ' + place_key + ' ' + lang)
                words[place_key] = label
            common = self.site.dictionary('TRAVEL', lang)
            travel = self.draft.json(common)
            before = len(travel)
            for tag, labels in tags.items():
                tag_key = 'GALLERY_TAG_' + key(tag)
                if tag_key not in travel:
                    require(labels.get(lang), 'translation: ' + tag_key + ' ' + lang)
                    travel[tag_key] = labels[lang]
            if len(travel) != before:
                changes[common] = travel

        photo = self.site.options['media']['photo']
        ids = {row['ID'].casefold() for row in self.rows}
        planned = []
        for number, upload in enumerate(uploads, 1):
            suffix = f'-{number:03}' if len(uploads) > 1 else ''
            name = prefix + suffix
            require(name.casefold() not in ids, 'duplicate: ' + name)
            ids.add(name.casefold())
            target = f"{photo['directory']}/{self.sub['ID']}/{name}"
            detail = str(self.base / 'details' / (name + '.json'))
            photo_key = 'PHOTO_' + key(name)
            item = {'ID': name, 'TITLE_KEY': photo_key, 'IMAGE': target + '.avif',
                    'CAPTURED_AT': form.get('captured', ''), 'CAMERA': {
                        'MODEL': '', 'LENS': '', 'FOCAL_LENGTH': '', 'APERTURE': '', 'SHUTTER_SPEED': '', 'ISO': None},
                    'TAGS': list(tags)}
            description = any(form.get('description_' + lang) for lang in dictionaries)
            for lang, words in dictionaries.items():
                title = form.get('title_' + lang, '').strip()
                require(title, 'translation: ' + photo_key + ' ' + lang)
                require(photo_key not in words, 'duplicate: ' + photo_key)
                words[photo_key] = title + (f' {number}' if suffix else '')
                if description:
                    text = form.get('description_' + lang, '').strip()
                    require(text, 'translation: description_' + lang)
                    item['DESCRIPTION_KEY'] = photo_key + '_DESCRIPTION'
                    require(item['DESCRIPTION_KEY'] not in words, 'duplicate: ' + item['DESCRIPTION_KEY'])
                    words[item['DESCRIPTION_KEY']] = text
            row = {'ID': name, 'PREVIEW': target + '-preview.avif', 'TAGS': list(tags), 'DETAIL': detail, 'AREA': place}
            planned.append((upload, item, row))

        targets = (path for _, item, row in planned for path in (item['IMAGE'], row['PREVIEW'], row['DETAIL']))
        self.draft.check_new(targets, self.photo_references())
        for upload, item, row in planned:
            image(upload, self.draft.output(item['IMAGE']), photo['size'])
            image(upload, self.draft.output(row['PREVIEW']), photo['thumbnail'])
            self.draft.save(row['DETAIL'], item)
            self.rows.append(row)
        for path, words in changes.items():
            self.draft.save(path, words)

    def save(self, size):
        require(1 <= size <= self.site.options['album']['maxPageSize'], 'PAGE_SIZE')
        filters = str(self.base / 'filters.json')
        pages, labels = [], []
        for start in range(0, len(self.rows), size):
            number = len(pages) + 1
            page = str(self.base / 'pages' / f'{number:04}.json')
            items = []
            for row in self.rows[start:start + size]:
                labels.append({'ID': row['ID'], 'ORDER': len(labels) + 1, 'PAGE': number,
                               'AREA': row['AREA'], 'TAGS': row['TAGS']})
                items.append({k: v for k, v in row.items() if k != 'AREA'})
            pages.append(page)
            self.draft.save(page, {'PAGE': number, 'ITEMS': items})
        self.draft.save(filters, {'SUBDIVISION_ID': self.sub['ID'], 'ITEMS': labels})
        self.draft.save(self.index, {'SUBDIVISION_ID': self.sub['ID'], 'TOTAL': len(self.rows),
                                     'PAGE_SIZE': size, 'FILTERS': filters, 'PAGES': pages})
        self.entry.update(INDEX=self.index, PHOTO_COUNT=len(self.rows))
        self.draft.save(self.area['INDEX'], self.region)
        world_path = self.geo['AREA_INDEX']
        world = self.draft.json(world_path)
        region = select(world['AREAS'], self.area['ID'])
        items = self.region['SUBDIVISIONS']
        region['PHOTO_COUNT'] = sum(v['PHOTO_COUNT'] for v in items)
        region['AVAILABLE_SUBDIVISIONS'] = [v['ID'] for v in items if v['PHOTO_COUNT']]
        self.draft.save(world_path, world)
