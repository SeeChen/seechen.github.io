<!--
seechen.github.io
https://github.com/SeeChen/seechen.github.io

Copyright (C) 2024-2026 LEE SEE CHEN.

SPDX-License-Identifier: LicenseRef-MITNC-1.1
Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
-->

# SeeChen 网站与 Studio

- **部署网站**　只将 `site.zip` 解压到静态站点根目录，保留 `.nojekyll`。更换域名时，在导出前将 `public/config/site-manifest.json` 的 `SITE.DOMAIN` 和 `CNAME` 改为同一域名。
- **分享预览**　RC.2 导出时自动为公开页面生成分享标签和规范网址，并在网站根目录生成 `sitemap.xml`。网址使用 `SITE.DOMAIN`。静态页面优先使用 `LANGUAGE.DEFAULT` 指定的语种，访客切换语言后，网页会同步更新分享信息。
- **在本机编辑**　在一个空文件夹中解压 `site.zip` 和 `studio.zip`，让 `scripts` 与 `src` 同级。两个包中的 `LICENSE` 一致。安装 Python 3.11+ 和 Node 20+，按 `scripts/studio/README.md` 的说明启动。图片和视频工具另行安装。
- **在源码仓库中编辑**　同版本源码已经包含 Studio。直接在仓库根目录启动，保留所有未公开内容。部署包仅保留发布数据，不包含个人草稿或 Git 历史。
- **核对版本**　`release.json` 记录网站的当前版本及两个 ZIP 的 SHA-256。请勿将联合包、开发工具、草稿目录或工作台端口用作公开站点。

## English

Deploy only the contents of `site.zip` to a static host. Keep `.nojekyll`. If you change domains, set `SITE.DOMAIN` in `public/config/site-manifest.json` and `CNAME` to the same domain before exporting.

The RC.2 export uses `SITE.DOMAIN` for canonical URLs and generates sharing metadata and `sitemap.xml` automatically. Static previews use `LANGUAGE.DEFAULT` when available. The site updates the metadata when a visitor switches languages.

For local editing, extract both ZIPs into one empty directory. With Python 3.11+ and Node 20+ installed, run `python3.11 -B scripts/studio/server.py` from that directory. See `scripts/studio/README.md` for media tools. Use the original repository to retain unpublished work and Git history. The manifest records the site version and SHA-256 checksums of both ZIPs.
