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

"""Validate a single snapshot and materialize exactly what the public reader can load."""

from contextlib import contextmanager
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import tempfile
from urllib.parse import unquote, urljoin, urlsplit

from articles import parse_date
from authoring import slug
from content import Content
from metadata import write_metadata
from travel import Album
from workspace import Draft, ENTRY, encode, local, require

SITE_FILES = ('index.html', *ENTRY, 'favicon.svg', 'CNAME', 'LICENSE')
SITE_DIRS = ('assets', 'public', 'src')
NODE = ['node', '--experimental-default-type=module']


def snapshot(draft, folder):
    for name in SITE_FILES:
        shutil.copyfile(draft.source(name), folder / name)
    for name in SITE_DIRS:
        tree = local(draft.root, name)
        for source in tree.rglob('*'):
            require(not source.is_symlink(), 'path: ' + str(source))
        shutil.copytree(tree, folder / name, ignore=shutil.ignore_patterns('.*'))
    for name, path in draft.files.items():
        dest = local(folder, name)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, dest)


def check_languages(site, paths):
    prefix = site.registry['LANGUAGE_PATH']['ROOT'].strip('/') + '/'
    bases = {name.rsplit('/', 1)[0] for name in paths if name.startswith(prefix) and name.endswith('.json')}
    for base in sorted(bases):
        expected = None
        for locale in site.locales:
            path = f'{base}/{locale}.json'
            require(path in paths, 'translation: ' + path)
            keys = site.draft.json(path).keys()
            if expected is None:
                expected = keys
            missing = expected ^ keys
            require(not missing, f'translation: {path} {sorted(missing)}')


def catalog_data(site):
    payload = {'bodies': {}}
    for page in ('PROJECTS', 'ARTICLES'):
        catalog = site.draft.json(site.data(page, 'CATALOG'))
        payload[page.lower()] = catalog
        groups = catalog.get('collections', [])
        collections = {slug(v['id']) for v in groups}
        require(len(collections) == len(groups) and
                all(v.get('labelKey', '').strip() for v in groups if v.get('enabled', True)), 'collections')
        ids, names = set(), set()
        for record in catalog['items']:
            name = slug(record['slug'])
            ident = record['id'] if page == 'PROJECTS' else name
            require(ident and name not in names and ident not in ids, 'duplicate: ' + name)
            names.add(name)
            ids.add(ident)
            if page == 'ARTICLES':
                require(record['collections'] and set(record['collections']) <= collections, 'collections: ' + name)
                published = parse_date(record['published'])
                if record.get('updated'):
                    require(parse_date(record['updated']) >= published, 'updated: ' + name)
            require(set(record['copy']) & set(site.locales), 'locale: ' + name)
            for copy in record['copy'].values():
                required = ['title', 'summary', 'path' if page == 'ARTICLES' else 'category']
                require(all(copy.get(k, '').strip() for k in required), 'incomplete: ' + name)
                if page == 'ARTICLES' and copy['path'].startswith('/'):
                    path = copy['path']
                    require(path.endswith('.md') and site.draft.source(path).is_file(), 'reference: ' + path)
                    body = site.draft.read(path)
                    require(body.strip(), 'incomplete: ' + name)
                    payload['bodies'][path] = body
    return payload


def run_node(root, *args, data=None):
    result = subprocess.run([*NODE, *args], cwd=root, timeout=120, encoding='utf8',
                            errors='replace', input=data, capture_output=True)
    if result.returncode:
        start = max(result.stdout.find('not ok'), 0)
        raise ValueError('tests: ' + (result.stdout[start:start+1600] + result.stderr[:800]).strip())
    return result.stdout


def project(site, paths):
    """Run only on the isolated copy. Reader normalization decides which records ship."""
    root = site.draft.root
    data = catalog_data(site)
    data['paths'] = paths
    script = root / 'scripts/studio/publication.mjs'
    script.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(Path(__file__).with_name(script.name), script)
    output = run_node(root, script, data=json.dumps(data, ensure_ascii=False))
    public = json.loads(output)
    for page in ('ARTICLES', 'PROJECTS'):
        target = site.draft.source(site.data(page, 'CATALOG'))
        target.write_text(encode(public[page.lower()]), encoding='utf8', newline='\n')
    covers = {item['cover']['src'].lstrip('/') for item in data['articles']['items']
              if item.get('cover', {}).get('src', '').startswith('/assets/')}
    return public['links'], covers


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, (dict, list)):
        for child in value.values() if isinstance(value, dict) else value:
            yield from strings(child)


def video_resources(site):
    config = site.data('HOME', 'YEAR_CHRONICLE')
    video = site.draft.json(config)
    if 'PLAYLIST' not in video:
        return
    playlist = video['PLAYLIST']
    if playlist.startswith('/') and not playlist.startswith('//'):
        require(site.draft.source(playlist).is_file(), f'reference: {config} → {playlist}')
        for line in site.draft.read(playlist).splitlines():
            if line.startswith('#EXT-X-MAP:'):
                match = re.search(r'URI="([^"]+)"', line)
                require(match, 'video: ' + playlist)
                line = match[1]
            if line and not line.startswith('#'):
                url = urljoin(playlist, line)
                if url.startswith('/') and not url.startswith('//'):
                    yield playlist, url
    preview = video.get('PREVIEW', {})
    if preview.get('ENABLED') and preview['DIRECTORY'].startswith('/'):
        for frame in range(preview['COUNT']):
            yield config, f"{preview['DIRECTORY']}/{frame:03}.{preview['EXTENSION']}"


def resources(site, links, paths, covers, entries):
    """Follow published JSON references, excluding obsolete album pages and unlisted Markdown."""
    draft = site.draft
    files = {p.relative_to(draft.root).as_posix() for folder in SITE_DIRS
             for p in (draft.root / folder).rglob('*') if p.is_file() and p.name != 'README.md'}
    files.update(SITE_FILES)
    bodies = {name.removeprefix('/') for name in links if name.endswith('.md')}
    media = site.options['media']
    managed = tuple(media[k]['directory'].strip('/') + '/' for k in ('image', 'photo', 'cover', 'video'))
    selected = {p for p in files if p not in covers and not p.startswith(('public/data/', *managed))
                and not p.endswith('.md')}
    queue = [p for p in paths if p in selected and p.endswith('.json')]

    # Markdown may reference shared assets, including a cover whose original article is hidden.
    def include(source, ref, path=None):
        name = unquote(path if path is not None else urlsplit(ref).path).removeprefix('/')
        require(name in files and (not name.endswith('.md') or name in bodies),
                f'reference: {source} → {ref}')
        if name not in selected:
            selected.add(name)
            if name.endswith('.json'):
                queue.append(name)

    for source, ref in video_resources(site):
        include(source, ref)
    destinations = {'/', *entries}
    broken = []
    for source, references in links.items():
        for entry in references:
            if 'route' in entry:
                if entry['route'] not in destinations:
                    broken.append(f"{source} → {entry['url']}")
            else:
                include(source, entry['url'], entry['path'])
    require(not broken, 'reference: ' + '\n'.join(dict.fromkeys(broken)))
    # About's layout was rendered for every locale. Raw JSON also contains hidden items and unused prose.
    rendered = {site.data('ABOUT', 'CONTENT').removeprefix('/')}
    rendered.update(site.dictionary('ABOUT', locale).removeprefix('/') for locale in site.locales)
    while queue:
        path = queue.pop()
        if path in rendered:
            continue
        for ref in strings(draft.json(path)):
            if ref.startswith(('/assets/', '/public/', '/src/')) and PurePosixPath(urlsplit(ref).path).suffix:
                include(path, ref)
    return selected


def routes(site):
    """Generate directory entries for active static and parameterized routes."""
    definitions = {item['NAME']: item for item in site.manifest()['ROUTER']['ROUTES'] if item.get('ENABLED', True)}
    for item in definitions.values():
        if item['PATH'] not in ('/', '*') and ':' not in item['PATH']:
            yield item['PATH']
    if 'ARTICLE' in definitions:
        for item in site.draft.json(site.data('ARTICLES', 'CATALOG'))['items']:
            yield site.route('ARTICLE', slug=item['slug'])
    if 'PROJECT_STORY' in definitions:
        for item in site.draft.json(site.data('PROJECTS', 'CATALOG'))['items']:
            if any(c.get('story') for c in item['copy'].values()):
                yield site.route('PROJECT_STORY', slug=item['slug'])
    for area in site.draft.json(site.data('TRAVEL', 'GEOGRAPHY'))['AREAS']:
        params = {'areaId': area['ID']}
        if 'TRAVEL_AREA' in definitions:
            yield site.route('TRAVEL_AREA', **params)
        for sub in area['SUBDIVISIONS']:
            album = Album(site, sub['ID'])
            if not album.rows:
                continue
            if 'TRAVEL_SUBDIVISION' in definitions:
                yield album.url()
            if 'TRAVEL_PHOTO' in definitions:
                for item in album.rows:
                    yield site.route('TRAVEL_PHOTO', **params, subdivisionId=sub['SLUG'], photoId=item['ID'])


@contextmanager
def prepared(site, revision=None):
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp).resolve()
        target = folder / 'site'
        target.mkdir()
        # Once copied, an export no longer needs to block writers or preview requests.
        with site.draft.lock:
            require(revision is None or revision == site.draft.revision, 'conflict')
            site.draft.check_conflicts()
            snapshot(site.draft, target)
        tests = target / 'scripts/tests'
        shutil.copytree(site.draft.root / 'scripts/tests', tests, ignore=shutil.ignore_patterns('__pycache__'))
        copy = Content(Draft(target, folder / 'cache'), site.settings)
        for entry in ENTRY:
            require(copy.draft.read(entry) == copy.draft.read('index.html'), 'entry: ' + entry)
        paths = copy.draft.paths()
        check_languages(copy, paths)
        links, covers = project(copy, paths)
        entries = list(routes(copy))
        files = resources(copy, links, paths, covers, entries)
        write_metadata(copy, files, entries, run_node)
        result = run_node(target, '--test', *sorted(tests.glob('*.test.mjs')))
        passed = re.search(r'# pass (\d+)', result)
        report = {'tests': int(passed[1]) if passed else None, 'files': len(paths)}
        yield copy, files, report


def verify(site):
    with prepared(site) as (_, _, result):
        return result
