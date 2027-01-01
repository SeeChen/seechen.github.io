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

"""Build separate public and authoring archives from one verified release."""

import shutil
import subprocess
import sys
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

from review import prepared, run_node
from workspace import ROOT, digest, encode, require


def write_site(root, files, archive):
    with ZipFile(archive, 'w', ZIP_DEFLATED) as out:
        for name in sorted(files):
            out.write(root / name, name)
        out.writestr('.nojekyll', '')


def export(site, archive, revision=None):
    with prepared(site, revision) as (copy, files, _):
        write_site(copy.draft.root, files, archive)


def copy_studio(target):
    # Restrict the companion to tool sources, tests and documentation.
    for folder, pattern in [('maps', '*.py'), ('media', '*.py'), ('media', 'README.md'),
                            ('studio', '*.py'), ('studio', 'INSTALL.md'), ('studio', 'settings.json'), ('studio', 'README.md'),
                            ('studio', 'web/*.js'), ('studio', 'web/index.html'),
                            ('studio', 'web/ui.json'), ('studio', 'web/style.css')]:
        for source in (ROOT / 'scripts' / folder).glob(pattern):
            dest = target / source.relative_to(ROOT)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, dest)


def check_studio(target):
    # The website snapshot alone does not include the Studio editor or media tools.
    run_node(target, '--test', target / 'scripts/tests/source.test.mjs')
    command = [sys.executable, '-B', '-X', 'utf8', '-m', 'unittest', 'discover', '-s', 'scripts/studio']
    result = subprocess.run(command, cwd=target, timeout=180, capture_output=True,
                            encoding='utf-8', errors='replace')
    require(result.returncode == 0, 'tests: ' + result.stderr[-1800:])


def release(site, archive, revision=None):
    with prepared(site, revision) as (copy, files, _):
        root = copy.draft.root
        public = root.parent / 'site.zip'
        studio = root.parent / 'studio.zip'
        write_site(root, files, public)
        copy_studio(root)
        with ZipFile(studio, 'w', ZIP_DEFLATED) as out:
            for source in sorted((root / 'scripts').rglob('*')):
                if source.is_file():
                    out.write(source, source.relative_to(root).as_posix())
            out.write(root / 'LICENSE', 'LICENSE')
            for path in ('src/js/repositories/README.md', 'public/data/pages/articles/README.md',
                         'public/data/pages/about/README.md'):
                if (ROOT / path).is_file():
                    out.write(ROOT / path, path)

        # Exercise the actual pair of downloads without any dependency on the original checkout.
        install = root.parent / 'install'
        for package in (public, studio):
            with ZipFile(package) as source:
                source.extractall(install)
        check_studio(install)
        manifest = copy.manifest()
        current = next((v for v in manifest['RELEASES'] if v['ID'] == manifest['CURRENT_RELEASE']), None)
        require(current, 'invalid: CURRENT_RELEASE')
        metadata = {'release': current, 'sha256': {p.name: digest(p) for p in (public, studio)}}
        with ZipFile(archive, 'w', ZIP_STORED) as out:
            out.write(public, public.name)
            out.write(studio, studio.name)
            out.writestr('release.json', encode(metadata))
            out.write(ROOT / 'scripts/studio/INSTALL.md', 'README.md')
