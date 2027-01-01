#!/usr/bin/env python3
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

"""Local authoring and read-only preview on separate loopback origins."""

import argparse
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import re
from pathlib import Path
import secrets
import shutil
import socket
import tempfile
from threading import Thread, Event
from urllib.parse import parse_qs, unquote, urlsplit

from actions import Actions
from content import Content, config
from media import find_ffmpeg
from workspace import ROOT, Draft, draft_directory, exclusive, require
import review

WEB = Path(__file__).resolve().parent / 'web'
TYPES = {'.zip': 'application/zip', '.m3u8': 'application/vnd.apple.mpegurl', '.m4s': 'video/mp4', '.js': 'text/javascript',
         '.md': 'text/markdown', '.avif': 'image/avif', '.geojson': 'application/geo+json'}


class Handler(BaseHTTPRequestHandler):
    def handle(self):
        # Browsers routinely cancel outstanding media requests on route changes.
        try:
            super().handle()
        except ConnectionError:
            pass

    def log_message(self, format, *args):
        pass

    def allowed(self):
        if self.headers.get('Host') != self.server.address:
            self.send_error(403)
            return False
        return True

    def headers_for(self, code, kind, size, filename=None):
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(size))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Frame-Options', 'DENY')
        if kind == 'application/zip':
            self.send_header('Content-Disposition', f'attachment; filename="{filename}"')
        self.end_headers()

    def reply(self, value, code=200):
        data = json.dumps(value, ensure_ascii=False).encode()
        self.headers_for(code, 'application/json; charset=utf-8', len(data))
        self.wfile.write(data)

    def serve(self, path, code=200):
        kind = TYPES.get(path.suffix) or mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
        if kind.startswith('text/'):
            kind += '; charset=utf-8'
        with path.open('rb') as src:
            self.headers_for(code, kind, path.stat().st_size, path.name)
            if self.command != 'HEAD':
                shutil.copyfileobj(src, self.wfile)


class Preview(Handler):
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if not self.allowed():
            return
        draft = self.server.site.draft
        name = unquote(urlsplit(self.path).path).removeprefix('/') or 'index.html'
        if name.startswith(('api/public/data/', 'api/assets/')):
            name = name.removeprefix('api/')
        try:
            with draft.lock:
                if name in ('index.html', 'spa.html', '404.html'):
                    return self.entry(draft, name, 200)
                if name in review.SITE_FILES or name.startswith(('src/', 'public/', 'assets/')):
                    source = draft.source(name)
                    if source.is_file():
                        return self.serve(source)
                elif not name.startswith(('api/', 'scripts/', '.')):
                    return self.entry(draft, '404.html', 404)
        except (ValueError, OSError):
            pass
        self.send_error(404)

    def entry(self, draft, name, code):
        html = re.sub(r'<!-- Google tag .*?</script>\s*<script>.*?</script>', '', draft.read(name), flags=re.S)
        data = html.encode()
        self.headers_for(code, 'text/html; charset=utf-8', len(data))
        if self.command != 'HEAD':
            self.wfile.write(data)

    def end_headers(self):
        # Preview traffic must not appear in production analytics.
        self.send_header('Content-Security-Policy', "script-src 'self'; connect-src 'self'; object-src 'none'")
        super().end_headers()


class Studio(Handler):
    def end_headers(self):
        self.send_header('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'")
        super().end_headers()

    def do_GET(self):
        if not self.allowed():
            return
        url = urlsplit(self.path)
        name = url.path[1:] or 'index.html'
        if (name in ('index.html', 'ui.json', 'style.css') or
                re.fullmatch(r'[a-z-]+\.js', name) and (WEB / name).is_file()):
            return self.serve(WEB / name)
        if url.path == '/favicon.ico':
            return self.serve(self.server.site.draft.root / 'favicon.svg')
        self.request_api(url.path, parse_qs(url.query), False)

    def do_POST(self):
        if not self.allowed():
            return
        if (self.headers.get('Origin') != self.server.origin or
                self.headers.get('X-Studio') != '1'):
            return self.send_error(403)
        self.request_api(self.path, {}, True)

    def upload(self, length):
        token = secrets.token_hex(16)
        target = self.server.uploads / token
        try:
            with target.open('xb') as stream:
                while length:
                    block = self.rfile.read(min(length, 1024 * 1024))
                    require(block, 'upload')
                    length -= stream.write(block)
        except Exception:
            target.unlink(missing_ok=True)
            raise
        return {'token': token}

    def request_api(self, path, query, post):
        actions = self.server.actions
        try:
            if post:
                size = int(self.headers.get('Content-Length', 0))
                if path == '/api/upload':
                    require(0 < size <= self.server.limit, 'size')
                    return self.reply(self.upload(size))
                require(0 < size <= self.server.form_limit, 'size')
                form = json.loads(self.rfile.read(size))
                require(isinstance(form, dict), 'json')
                if path in ('/api/export', '/api/release'):
                    with tempfile.TemporaryDirectory() as tmp:
                        archive = actions.download(path, form, Path(tmp))
                        return self.serve(archive)
            with actions.draft.lock:
                if post:
                    result = actions.write(path, form)
                else:
                    result = actions.read(path, query.get('name', [''])[0])
            self.reply(result)
        except ConnectionError:
            raise
        except json.JSONDecodeError as exc:
            self.reply({'error': 'json', 'detail': f'{exc.lineno}:{exc.colno}'}, 400)
        except ValueError as exc:
            code, _, detail = str(exc).partition(': ')
            self.reply({'error': code, 'detail': detail}, 409 if code == 'conflict' else 400)
        except (KeyError, TypeError, IndexError, AttributeError) as exc:
            self.reply({'error': 'invalid', 'detail': str(exc)}, 400)
        except Exception as exc:
            self.reply({'error': 'failure', 'detail': str(exc)}, 500)


class LocalServer(ThreadingHTTPServer):
    # Let the OS queue parallel module requests from multiple preview tabs.
    request_queue_size = socket.SOMAXCONN


def listener(port, handler, site):
    http = LocalServer(('127.0.0.1', port), handler)
    http.address = f'127.0.0.1:{http.server_port}'
    http.origin = 'http://' + http.address
    http.site = site
    return http


@contextmanager
def servers(site, port=0, preview_port=0, upload_mb=None):
    with tempfile.TemporaryDirectory() as uploads, listener(preview_port, Preview, site) as preview, \
            listener(port, Studio, site) as admin:
        admin.preview = preview.origin
        admin.stop = Event()
        if upload_mb is None:
            upload_mb = site.options['server']['uploadMiB']
        admin.limit = upload_mb * 1024 ** 2
        admin.form_limit = site.options['server']['formMiB'] * 1024 ** 2
        admin.uploads = Path(uploads).resolve()
        admin.actions = Actions(site, admin.uploads, admin.preview, admin.stop)
        Thread(target=preview.serve_forever, daemon=True).start()
        Thread(target=admin.serve_forever, daemon=True).start()
        try:
            yield admin
        finally:
            admin.shutdown()
            preview.shutdown()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    settings = config(ROOT)
    defaults = settings['studio']['server']
    parser.add_argument('--port', type=int, default=defaults['port'])
    parser.add_argument('--preview-port', type=int, default=defaults['previewPort'])
    parser.add_argument('--upload-mb', type=int, default=defaults['uploadMiB'])
    parser.add_argument('--ffmpeg', default=find_ffmpeg())
    args = parser.parse_args()
    cache = draft_directory(ROOT)
    with exclusive(cache):
        site = Content(Draft(ROOT, cache), settings, args.ffmpeg)
        with servers(site, args.port, args.preview_port, args.upload_mb) as admin:
            print(f'Studio {admin.origin}/\nPreview {admin.preview}/', flush=True)
            try:
                admin.stop.wait()
            except KeyboardInterrupt:
                pass


if __name__ == '__main__':
    main()
