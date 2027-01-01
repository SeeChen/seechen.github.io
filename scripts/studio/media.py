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

"""Offline media preparation using the repository's existing tools."""

from pathlib import Path
import shutil
import subprocess
import sys
from types import SimpleNamespace

from workspace import ROOT, require

sys.path.extend(str(ROOT / 'scripts' / name) for name in ('media', 'maps'))
import convert_images_to_avif as avif
import encode_fmp4_vod as vod
import extract_video_previews as frames
import build_travel_boundaries as boundaries


def find_ffmpeg():
    binary = shutil.which('ffmpeg')
    cache = Path.home() / '.cache/seechen-studio/ffmpeg/imageio_ffmpeg/binaries'
    return binary or next((str(p) for p in cache.glob('ffmpeg-*') if p.is_file()), None)


def image(source, target, size):
    Image, ImageOps = avif.load_image_modules()
    from PIL import UnidentifiedImageError
    try:
        opened = Image.open(source, formats=['JPEG', 'PNG', 'WEBP', 'AVIF'])
    except UnidentifiedImageError as exc:
        raise ValueError('invalidImage') from exc
    with opened as original:
        picture = ImageOps.exif_transpose(original)
        picture.thumbnail((size, size), Image.Resampling.LANCZOS)
        picture = picture.convert('RGBA' if 'A' in picture.getbands() or 'transparency' in picture.info else 'RGB')
        picture.info.clear()
        picture.save(target, 'AVIF', quality=avif.DEFAULT_QUALITY, speed=avif.DEFAULT_SPEED)


def run(command, cwd):
    # Only allow local media. Uploaded files cannot reference network inputs.
    command[1:1] = ['-nostdin', '-loglevel', 'error', '-protocol_whitelist', 'file', '-f', 'mov']
    result = subprocess.run(command, cwd=cwd, capture_output=True, timeout=3600)
    require(result.returncode == 0, result.stderr.decode('utf8', 'replace')[-800:] or 'ffmpeg')


def video(site, name, source):
    ffmpeg = site.ffmpeg
    require(ffmpeg, 'ffmpeg')
    draft = site.draft
    config_path = site.data('HOME', 'YEAR_CHRONICLE')
    settings = draft.json(config_path)
    sizes = site.options['media']['video']
    dest = f"{sizes['directory']}/{name}"
    require(not draft.source(dest + '/index.m3u8').exists(), 'duplicate')
    output = draft.build / 'encoding'
    previews = output / 'previews'
    previews.mkdir(parents=True)
    run(vod.create_command(ffmpeg, source, Path('.')), output)
    run([ffmpeg, '-y', '-i', str(source), '-frames:v', '1', '-vf', f"scale={sizes['poster']}:-2",
         '-pix_fmt', 'yuvj420p', '-threads', '1', '-q:v', '3', 'poster.jpg'], output)
    interval = settings['PREVIEW']['INTERVAL_SECONDS']
    require(isinstance(interval, int) and interval > 0, 'INTERVAL_SECONDS')
    run(frames.create_command(SimpleNamespace(ffmpeg=ffmpeg, source=source,
                                             output=previews, width=sizes['preview'], interval=interval)), output)
    count = len(list(previews.glob('*.jpg')))
    init = (output / 'init.mp4').read_bytes()
    require((output / 'poster.jpg').is_file() and list(output.glob('*.m4s')), 'video')
    settings.update(PLAYLIST=dest + '/index.m3u8', POSTER=dest + '/poster.jpg',
                    MIME_TYPE='video/mp4; codecs="avc1.640029' + (', mp4a.40.2' if b'mp4a' in init else '') + '"')
    settings['PREVIEW'].update(DIRECTORY=dest + '/previews', EXTENSION='jpg', COUNT=count,
                               ENABLED=count > 0)
    for path in output.rglob('*'):
        if path.is_file():
            path.replace(draft.output(dest + '/' + path.relative_to(output).as_posix()))
    draft.save(config_path, settings)


def maps(site, world, regions):
    geo = site.draft.json(site.data('TRAVEL', 'GEOGRAPHY'))
    admin0 = boundaries.load_geojson(world)
    admin1 = boundaries.load_geojson(regions)
    boundaries.write_collection(site.draft.output(geo['BOUNDARIES']['WORLD']),
                                boundaries.build_world_collection(admin0, admin1))
    collections = boundaries.build_subdivision_collections(admin1)
    for area in geo['AREAS']:
        match = next((code for code, path in boundaries.TARGET_AREAS.items()
                      if Path(area['BOUNDARY']).name == path), None)
        if match:
            boundaries.write_collection(site.draft.output(area['BOUNDARY']), collections[match])
