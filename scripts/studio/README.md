<!--
seechen.github.io
https://github.com/SeeChen/seechen.github.io

Copyright (C) 2024-2026 LEE SEE CHEN.

SPDX-License-Identifier: LicenseRef-MITNC-1.1
Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
-->

# SeeChen Studio

在本机管理 Amber 站点。管理服务只监听 `127.0.0.1`，网站预览使用单独的端口。网站发布后可以独立运行。这个工具面向单人编辑，不要把管理端口转发到公网。

## 启动

在仓库根目录使用 Python 3.11 和 Node 20 或更高版本。Node 读取网站配置并执行仓库测试。站点本身仍使用原生 ES 模块。

```powershell
py -3.11 -B scripts/studio/server.py --port 8710 --preview-port 8711
```

其他系统将 `py -3.11` 替换为 `python3.11`。打开 [工作台](http://127.0.0.1:8710/) 和 [预览](http://127.0.0.1:8711/)。省略 `--preview-port` 时系统自动分配预览端口，以终端打印的地址为准。上传默认每个文件不超过 512 MiB，可用 `--upload-mb` 改变。可在工作台点击「停止服务」，或在启动终端按 Ctrl+C。

图片处理需要 [Pillow 和 AVIF 编码支持](../media/README.md)。视频处理需要 FFmpeg，优先使用 `PATH` 中的程序，或在启动时传入 `--ffmpeg "C:\Tools\ffmpeg.exe"`。Windows 也可以把带 FFmpeg 的工具包单独安装到用户缓存，不改变站点依赖。

```powershell
py -3.11 -m pip install Pillow pillow-avif-plugin
py -3.11 -m pip install --no-deps --target "$HOME\.cache\seechen-studio\ffmpeg" imageio-ffmpeg==0.6.0
```

## 从草稿到发布

1. 选择内容类型，编辑并点击「生成草稿」。已生成的草稿保存在用户目录 `~/.seechen-studio/drafts/` 下，按仓库绝对路径隔离。所有标签页共用同一份草稿，同一仓库同时运行一个 Studio。重启可恢复草稿。尚未生成的表单和临时上传不会恢复。
2. 打开「检查与发布」，逐项查看文本差异或打开生成的媒体。预览地址读取草稿和现有文件，禁用线上统计。主页、详情、查询参数及锚点都可以在预览里验证。
3. 「运行检查」在同一份临时副本上检查词典、站点数据、文章 Markdown 引用、播放列表分片及预览帧，然后运行 `scripts/tests/*.test.mjs`。跨语言编辑可先分别生成各语言的草稿，再统一检查。
4. 「检查并写入仓库」重新执行检查。编辑文章、文件或相册时会核对打开时的版本。生成后目标文件又被其他程序修改时，写入和导出都会提示冲突。写入发生异常时会尝试恢复已替换的文件。写入后只产生工作区改动。
5. 「提交本次写入」需要输入说明。提交只针对本次工作台写入且原先干净的文件。目标文件已有修改、暂存区非空或文件内容发生变化时，请在 Git 中单独审阅。不会自动暂存其他工作。
6. 「推送这次提交到 origin」另行确认。只推送本次提交，需要当前分支同名的 origin 上游、干净工作区、HEAD 与工作台提交一致，以及上游指向本次提交的直接父提交。不会强推、切换分支、合并到 main 或自动处理冲突。使用已有的 Git 凭据，工作台不收集密码。
7. 也可以直接下载静态站点 ZIP。导出会检查当前预览，包含尚未应用的草稿、`CNAME`、`.nojekyll`、前端和静态数据。包内不含管理端、旧版目录、Git 历史或测试。导出不会提交、推送或部署。
8. 「下载网站与 Studio 联合包」会把网站和本地工具分别打包，并在空目录还原两个包，运行工作台测试。详见 [安装说明](INSTALL.md)。

## 发布范围

- 仅部署 `site.zip`。导出使用读者端的文章和项目筛选规则。自动过滤已关闭的文章、无可见专栏的文章、未列入公开目录的正文、未引用的受管封面、相册文件和旧年度视频分片。共享图片只要仍有公开引用就会保留。外部链接不联网检查。
- 导出时会包含草稿中勾选了「公开展示」且属于可见专栏的文章。检查并写入、提交和推送均独立进行。重启后只恢复草稿，提交与推送权限只在原会话内生效。
- 仓库保留编辑源文件，直接公开仓库或部署整个工作区时，未展示内容可能仍可访问。词典、共用素材及其他静态文件可能出现在网站包中。请把私密资料保存在仓库与发布目录之外。

检查提示「找不到本地资源」时，按「来源 → 目标」找到对应的正文、词典或配置。站内详情链接要指向能导出的页面。比如文章改了 `slug`，就更新引用它的链接。目标已下线时，改指仍公开的内容或移除链接。About 可见区块引用的站内图片也要能找到。补回图片或改正路径后，再点「运行检查」。

## 配置与职责

| 修改目标 | 入口 |
| --- | --- |
| 端口、上传上限、图片目录与尺寸、视频封面与预览帧尺寸、相册分页范围 | [settings.json](settings.json) 的 `server`、`media` 和 `album`。命令行参数可覆盖启动设置。修改后重启。 |
| 菜单顺序和显隐、快捷操作、近作数、各页默认文件 | [settings.json](settings.json) 的 `interface`。条目使用已有编辑器标识。 |
| 工作台语言、文案、错误提示 | [web/ui.json](web/ui.json) 中的 `languages`、`default` 和按语言标识组织的 `translations`。 |
| 站点名称、版本、页面数据和路由 | [站点清单](../../public/config/site-manifest.json) 与 [应用配置](../../src/js/config/app-config.js)。语言和数据路径取自网站。 |

浏览器分为页面调度、共享控件、文件编辑和发布视图。服务端的 [server.py](server.py) 负责 HTTP 和预览，[actions.py](actions.py) 编排操作。[content.py](content.py) 读取站点配置，调用文章、相册与媒体模块。[workspace.py](workspace.py) 保存草稿与回滚写入，[version_control.py](version_control.py) 管理本次 Git 操作。[review.py](review.py) 生成检查副本，[publication.mjs](publication.mjs) 调用网站的目录筛选和 Markdown 解析器，[release.py](release.py) 打包并检查安装。

## 内容入口

| 工作台 | 用法 |
| --- | --- |
| 写文章 | 选专栏、语言、日期，粘贴正文或载入 Markdown，可上传封面。列表封面默认仅在文章被选为全站或专栏精选时显示，也可选择始终显示或隐藏。正文封面单独控制。翻译同一篇时先选已有文章，再切换正文语言。共享标识与封面，每个语种有独立正文、标题、摘要和图片说明。参见[写作说明](../../public/data/pages/articles/README.md)。 |
| 上传照片 | 选择行政区，填写 ID、各语言的标题和标签。批量上传自动编号。处理前会整批核对照片 ID、大图、缩略图和详情文件路径，重名时更换 ID 后重试。仅改变大小写也算重名。原始文件不写入网站。输出去除元数据的 AVIF 大图、缩略图、详情、词典、分页、筛选和各级索引。可留空地点标识，默认用行政区。 |
| 相册与分页 | 点击箭头调整照片顺序，或移出相册。统一填写每页数量后重新生成当前相册、筛选索引和各级计数。 |
| 年度视频 | 上传 MP4 或 MOV，使用新标识。调用已有[媒体脚本](../media/README.md)生成 fMP4 播放列表、分片、封面和时间轴预览，并更新主页视频配置。 |
| 图片素材 | 上传 JPEG、PNG、WebP、AVIF，按页面生成图片。可将结果路径用于首页、About 或文章正文。 |
| 地图边界 | 上传 Natural Earth 的 Admin 0 和 Admin 1 GeoJSON，复用[地图脚本](../maps/build_travel_boundaries.py)生成世界和已配置的行政区边界。只有上传的边界数据会被替换。 |
| 主页、项目、文章与专栏、关于、站点与版本 | 在表单中复制、增减、排序、显隐和编辑内容。新建项目可复制已有项目再修改 `id`、`slug` 和 `copy`。每个语种可分别设置[项目预览图或步骤](../../src/js/repositories/README.md#项目发布)。增设专栏时同步填写对应的词典。参见[About 配置](../../public/data/pages/about/README.md)。 |
| 多语言、旅行数据、全部文件 | 可以直接编辑已有 JSON、导入替换文件，或编辑 Markdown 与 GeoJSON。需要修改复杂字段类型时使用源码模式。 |

项目、专栏和 About 区块按 `order` 从小到大排列。指定的精选项目固定在首位，可修改 `featured` 更换。文章按发布日期从新到旧排列，精选置顶。导航顺序改 `MENU.ORDER`，照片顺序在「相册与分页」中调整。

新标签写成 `night,forest|森林|Forest`，依次填标识与站点支持的各语种名称，顺序取自 [LANGUAGE.SUPPORTED](../../src/js/config/app-config.js)。已有标签只需标识。新增地点时填写各语种地名。经纬度留空即可。需要相机参数时可在照片生成后编辑详情 JSON。

## 分享预览

文章和项目详情沿用对应语种的标题和摘要。需要单独配图时，可在「文章与专栏」或「项目」的源码模式中填写图片地址，使用站内根路径或完整的 HTTP、HTTPS 地址。

- 文章优先用条目上的 `shareImage`，未设置时用 `cover.src`。列表和阅读页是否显示封面不影响分享图。
- 项目优先用对应语种的 `copy[locale].preview.shareImage`，未设置时用同一预览的 `src`。在已有图片或步骤预览中添加这个字段，保留原来的 `src` 或 `title`。
- 文章没有分享图和封面，或项目没有分享图和预览图片时，使用「站点与版本」中 `SITE.IMAGES.SHARE` 指定的全站分享图。

## 路由与接口

- `index.html` 为源文档。更新后，在「检查与发布」中同步 `404.html` 与 `spa.html`。三者都由同一套前端路由处理。旧 Lens 链接打开 Travel，Services 链接打开 Projects。网站优先读取 `amberLanguage`，没有有效设置时沿用旧版 `userLanguage` 中能识别的语言。
- 直接托管仓库时，没有物理文件的子路径会通过 `404.html` 启动，HTTP 状态仍可能是 404。ZIP 为可见文章、有正文的项目、旅行相册及照片等路径生成独立的 `index.html`，可使用支持目录首页的静态服务器部署。
- 预览端口同时支持 `/public/data/...` 与 `/api/public/data/...`，可用 `API.BASE_URL = '/api'` 检查已有前端数据接口。管理端的写入请求只接受来自工作台自身的浏览器请求。详见[页面接口约定](../../src/js/repositories/README.md)。

## 测试

```powershell
py -3.11 -B -m unittest discover -s scripts/studio -v
```

网站和 Studio 共用[源码检查](../tests/source.test.mjs)。在仓库根目录运行 `node --experimental-default-type=module --test scripts/tests/source.test.mjs` 可单独检查源码文件头、模块说明和 CSS 对齐。导出联合包时，还会对解压后的源码执行这项检查。

测试在临时目录中生成草稿、测试写入冲突和回滚、启动独立本机端口，并使用临时 Git 仓库验证提交范围。未安装 FFmpeg 时跳过视频测试。

## 首次启用年度视频

首页通过 [站点清单](../../public/config/site-manifest.json) 的 `SITE.HOME_SECTIONS.YEAR_CHRONICLE` 控制年度视频。保持关闭时，[播放器配置](../../public/data/pages/home/year-chronicle.json) 只需保留控件、缓冲和预览间隔等设置。先在工作台生成视频，确认草稿包含播放列表、海报和视频分片，再把开关设为 `true`，预览并核对资源后一起发布。
