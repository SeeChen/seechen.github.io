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

"""Changes are visible to preview immediately. Only Apply writes to the checkout."""

import contextlib
import difflib
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
import threading

ROOT = Path(__file__).resolve().parents[2]
ENTRY = ('404.html', 'spa.html')
ASSETS = ('assets/images/', 'assets/videos/')
TEXT = ('.json', '.geojson', '.md', '.html')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def local(root, name):
    parts = name.removeprefix('/').split('/')
    require(all(p not in ('', '.', '..') and not re.search(r'[\\:\x00-\x1f]', p)
                and not p.endswith((' ', '.')) and not Path(p).is_reserved() for p in parts), name)
    path = root.joinpath(*parts)
    require(path.resolve() == path and path.is_relative_to(root), name)
    return path


def digest(path):
    if not path.exists():
        return None
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def replace_file(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as temp:
        name = Path(temp.name)
    try:
        shutil.copyfile(source, name)
        os.replace(name, target)
    finally:
        name.unlink(missing_ok=True)


def encode(value):
    return json.dumps(value, ensure_ascii=False, indent=4, allow_nan=False) + '\n'


@contextlib.contextmanager
def exclusive(cache):
    """Only one writer per checkout. Closing the handle also releases a crashed session."""
    cache.mkdir(parents=True, exist_ok=True)
    with (cache / 'session.lock').open('a+b') as handle:
        try:
            if os.name == 'nt':
                import msvcrt
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise SystemExit(f'Studio already running ({cache})') from exc
        yield


def draft_directory(root):
    identity = hashlib.sha256(os.fsencode(os.path.normcase(root.resolve()))).hexdigest()[:20]
    return Path.home() / '.seechen-studio' / 'drafts' / identity


def editable(name):
    return ((name.startswith('public/') and name.endswith(('.json', '.md', '.geojson'))) or
            (name.startswith(ASSETS) and name.endswith(('.avif', '.jpg', '.m4s', '.mp4', '.m3u8'))) or
            name in ENTRY)


class Draft:
    def __init__(self, root, cache):
        self.root = root.resolve()
        self.cache = cache.resolve()
        self.cache.mkdir(parents=True, exist_ok=True)
        self.index = self.cache / 'draft.json'
        self.files = {}
        self.original = {}
        self.revision = 0
        self.lock = threading.RLock()
        if self.index.exists():
            data = json.loads(self.index.read_text(encoding='utf-8'))
            require(data['root'] == str(self.root), 'conflict')
            self.revision = data['revision']
            for name, entry in data['files'].items():
                require(editable(name) and re.fullmatch(r'batch-[a-z0-9_]+', entry['batch']), 'path')
                source = local(self.cache, entry['batch'] + '/' + name)
                require(source.is_file(), 'conflict: ' + name)
                self.files[name] = source
                self.original[name] = entry['original']

    def _folder(self, path):
        return path.relative_to(self.cache).parts[0]

    def _save(self, files):
        entries = {name: {'batch': self._folder(path), 'original': self.original[name]}
                   for name, path in files.items()}
        data = {'root': str(self.root), 'revision': self.revision + 1, 'files': entries}
        with tempfile.NamedTemporaryFile(dir=self.cache, delete=False, mode='w', encoding='utf8') as tmp:
            tmp.write(encode(data))
        try:
            os.replace(tmp.name, self.index)
        finally:
            Path(tmp.name).unlink(missing_ok=True)
        self.revision += 1

    def _cleanup(self, folders):
        # Only remove batches owned by this draft, never other local data.
        for folder in set(folders) - {self._folder(p) for p in self.files.values()}:
            shutil.rmtree(local(self.cache, folder), ignore_errors=True)

    def source(self, name):
        name = name.removeprefix('/')
        return self.files.get(name) or local(self.root, name)

    def check_new(self, names, references=()):
        """Reserve a batch of new files, including aliases on case-insensitive filesystems."""
        taken = {name.casefold() for name in self.files}
        taken.update(ref.removeprefix('/').casefold() for ref in references)
        scanned = set()
        for name in names:
            relative = name.removeprefix('/')
            require(editable(relative), 'path: ' + name)
            folder = local(self.root, relative).parent
            if folder not in scanned:
                # Scan only the output directories, including differently cased copies on Unix.
                scanned.add(folder)
                parents = [self.root]
                for part in folder.relative_to(self.root).parts:
                    parents = [p for parent in parents for p in parent.iterdir()
                               if p.name.casefold() == part.casefold()]
                    require(all(not p.is_symlink() and p.is_dir() for p in parents), 'path: ' + name)
                for parent in parents:
                    taken.update(p.relative_to(self.root).as_posix().casefold() for p in parent.iterdir())
            require(relative.casefold() not in taken, 'duplicate: ' + name)
            taken.add(relative.casefold())

    def read(self, name):
        return self.source(name).read_text(encoding='utf-8-sig')

    def document(self, name):
        data = self.source(name).read_bytes()
        return {'text': data.decode('utf-8-sig'), 'digest': hashlib.sha256(data).hexdigest()}

    def json(self, name):
        return json.loads(self.read(name))

    def paths(self):
        return sorted({p.relative_to(self.root).as_posix() for p in (self.root / 'public').rglob('*')
                       if p.suffix in TEXT and p.is_file() and p.name != 'README.md'} | {
                       p for p in self.files if p.startswith('public/') and p.endswith(TEXT)})

    @contextlib.contextmanager
    def batch(self):
        # Publish one complete generation to the preview, or none of it.
        previous, original = self.files.copy(), self.original.copy()
        self.build = Path(tempfile.mkdtemp(prefix='batch-', dir=self.cache))
        try:
            yield
            for name, path in list(self.files.items()):
                if self.build in path.parents:
                    require(path.is_file(), 'path: ' + name)
                    if self.original[name] and digest(path) == self.original[name]:
                        del self.files[name], self.original[name]
            self._save(self.files)
        except Exception:
            self.files, self.original = previous, original
            shutil.rmtree(self.build, ignore_errors=True)
            raise
        self._cleanup([self.build.name, *(self._folder(p) for p in previous.values())])

    def output(self, name):
        name = name.removeprefix('/')
        require(editable(name), 'path: ' + name)
        path = local(self.build, name)
        if name not in self.original:
            self.original[name] = digest(local(self.root, name))
        path.parent.mkdir(parents=True, exist_ok=True)
        self.files[name] = path
        return path

    def put(self, name, value):
        old = self.source(name)
        if old.exists() and old.read_text(encoding='utf-8-sig') == value:
            return
        self.output(name).write_text(value, encoding='utf-8', newline='\n')

    def save(self, name, value):
        self.put(name, encode(value))

    def changes(self):
        return [{'name': name, 'size': path.stat().st_size, 'new': not self.original[name],
                 'text': name.endswith(TEXT)} for name, path in sorted(self.files.items())]

    def diff(self, name):
        require(name in self.files and name.endswith(TEXT), name)
        old = local(self.root, name)
        before = old.read_text(encoding='utf-8-sig') if old.exists() else ''
        return ''.join(difflib.unified_diff(before.splitlines(True), self.read(name).splitlines(True),
                                            fromfile='a/' + name, tofile='b/' + name))

    def clear(self):
        batches = [self._folder(p) for p in self.files.values()]
        self._save({})
        self.files.clear()
        self.original.clear()
        self._cleanup(batches)

    def check_conflicts(self):
        for name, sha in self.original.items():
            require(digest(local(self.root, name)) == sha, 'conflict: ' + name)

    def apply(self):
        require(self.files, 'empty')
        self.check_conflicts()
        hashes = {name: digest(path) for name, path in self.files.items()}
        saved = []
        with tempfile.TemporaryDirectory(dir=self.cache) as backup:
            try:
                for name, source in self.files.items():
                    target = local(self.root, name)
                    copy = Path(backup) / name
                    if target.is_file():
                        copy.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copyfile(target, copy)
                    replace_file(source, target)
                    saved.append((copy, target))
                self.clear()
            except Exception:
                for copy, target in reversed(saved):
                    if copy.exists():
                        replace_file(copy, target)
                    else:
                        target.unlink(missing_ok=True)
                raise
        return hashes
