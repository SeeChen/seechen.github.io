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

"""Keep the set of files eligible for a Studio commit scoped to this session."""

import os
import subprocess

from workspace import digest, local, require


def git(root, *args):
    result = subprocess.run(['git', *args], cwd=root, capture_output=True, timeout=45,
                            encoding='utf-8', errors='replace', env={**os.environ, 'GIT_TERMINAL_PROMPT': '0'})
    require(result.returncode == 0, 'git: ' + result.stderr.strip())
    return result.stdout.strip()


def status(root):
    if not (root / '.git').exists():
        return {}
    summary = git(root, 'status', '--porcelain=v1', '--branch', '-uall').splitlines()
    return {'branch': summary[0].removeprefix('## '), 'changes': summary[1:]}


class PublishSession:
    def __init__(self, draft):
        self.draft = draft
        self.applied = {}
        self.dirty = False
        self.commit = None

    def state(self):
        return {'applied': list(self.applied), 'dirty': self.dirty, 'commit': self.commit,
                'git': status(self.draft.root)}

    def apply(self):
        root = self.draft.root
        fresh = self.draft.files.keys() - self.applied.keys()
        changed = (root / '.git').exists() and fresh and git(root, 'status', '--porcelain', '--', *sorted(fresh))
        edited = any(digest(local(root, path)) != sha for path, sha in self.applied.items())
        self.applied.update(self.draft.apply())
        self.dirty |= bool(changed or edited)

    def create_commit(self, message):
        draft = self.draft
        require(not draft.files and self.applied and message.strip(), 'empty')
        require(not self.commit and not git(draft.root, 'diff', '--cached', '--name-only'), 'staged')
        require(not self.dirty, 'dirty')
        paths = sorted(self.applied)
        for name in paths:
            require(digest(local(draft.root, name)) == self.applied[name], 'conflict: ' + name)
        git(draft.root, 'add', '--', *paths)
        try:
            git(draft.root, 'commit', '--only', '-m', message.strip(), '--', *paths)
        except Exception:
            git(draft.root, 'restore', '--staged', '--', *paths)
            raise
        self.commit = git(draft.root, 'rev-parse', 'HEAD')
        self.applied.clear()

    def push(self, sha):
        root = self.draft.root
        require(sha and sha == self.commit == git(root, 'rev-parse', 'HEAD'), 'commit')
        require(not self.draft.files and not status(root)['changes'], 'dirty')
        branch = git(root, 'branch', '--show-current')
        upstream = git(root, 'rev-parse', '--abbrev-ref', '@{upstream}')
        require(branch and upstream == 'origin/' + branch and
                git(root, 'rev-parse', '@{upstream}') == git(root, 'rev-parse', 'HEAD^'), 'upstream')
        git(root, 'push', 'origin', sha + ':refs/heads/' + branch)
        self.commit = None
