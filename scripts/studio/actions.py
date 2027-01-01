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

"""Operations available to a single local Studio session."""

from contextlib import contextmanager

import release
import review
from travel import Album
from version_control import PublishSession
from workspace import digest, local, require


class Actions:
    def __init__(self, site, uploads, preview, stop):
        self.site = site
        self.draft = site.draft
        self.publish = PublishSession(self.draft)
        self.uploads = uploads
        self.preview = preview
        self.stop = stop

    def read(self, path, name):
        if path == '/api/state':
            return {**self.site.state(), **self.publish.state(), 'revision': self.draft.revision,
                    'preview': self.preview, 'changes': self.draft.changes()}
        if path == '/api/document':
            require(name in self.draft.paths(), 'path')
            return self.draft.document(name)
        if path == '/api/album':
            album = Album(self.site, name)
            return {'rows': album.rows, 'size': album.size, 'url': album.url(), 'digest': album.digest(),
                    'maxSize': self.site.options['album']['maxPageSize']}
        if path == '/api/diff':
            return {'text': self.draft.diff(name)}
        raise ValueError('path')

    @contextmanager
    def consume(self, tokens):
        files = {}
        try:
            for field, values in tokens.items():
                files[field] = []
                for token in values:
                    path = local(self.uploads, token)
                    require(path.is_file(), 'upload')
                    files[field].append(path)
            yield files
        finally:
            for paths in files.values():
                for path in paths:
                    path.unlink(missing_ok=True)

    def check_source(self, form):
        mode = form['mode']
        if mode == 'document':
            path = form['path']
            require(path in self.draft.paths() and
                    digest(self.draft.source(path)) == form['digest'], 'conflict')
        elif mode == 'article' and form.get('edit'):
            path = self.site.data('ARTICLES', 'CATALOG')
            require(digest(self.draft.source(path)) == form.get('catalogDigest'), 'conflict')
            item = next((item for item in self.draft.json(path)['items'] if item['slug'] == form['edit']), None)
            require(item, 'conflict')
            copy = item['copy'].get(form['locale'])
            if copy:
                require(digest(self.draft.source(copy['path'])) == form.get('bodyDigest'), 'conflict')
        elif mode in ('album', 'photos'):
            require(Album(self.site, form['subdivision']).digest() == form.get('albumDigest'), 'conflict')

    def download(self, path, form, folder):
        require(form.get('revision') is not None, 'conflict')
        filename, build = {
            '/api/export': ('seechen-site.zip', release.export),
            '/api/release': ('seechen-release.zip', release.release),
        }[path]
        archive = folder / filename
        build(self.site, archive, form['revision'])
        return archive

    def write(self, path, form):
        draft = self.draft
        if path == '/api/generate':
            with self.consume(form.get('files', {})) as files:
                require(form.get('revision') == draft.revision, 'conflict')
                self.check_source(form)
                with draft.batch():
                    preview = self.site.generate(form, files)
                    # Reject edits that would make the next editor screen unreadable.
                    self.site.state()
                return {'url': preview}

        require(form.get('revision') == draft.revision, 'conflict')
        if path == '/api/discard':
            draft.clear()
        elif path == '/api/verify':
            return review.verify(self.site)
        elif path == '/api/apply':
            result = review.verify(self.site)
            self.publish.apply()
            return result
        elif path == '/api/commit':
            review.verify(self.site)
            self.publish.create_commit(form['message'])
        elif path == '/api/push':
            self.publish.push(form['sha'])
        elif path == '/api/stop':
            self.stop.set()
        else:
            raise ValueError('path')
        return {}
