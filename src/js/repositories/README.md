<!--
seechen.github.io
https://github.com/SeeChen/seechen.github.io

Copyright (C) 2024-2026 LEE SEE CHEN.

SPDX-License-Identifier: LicenseRef-MITNC-1.1
Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
-->

# 页面数据与接口约定

## 切换数据来源

[应用配置](../config/app-config.js) 中的 `API.BASE_URL` 默认为空，浏览器通过 HTTP 读取站内数据。设置为 `https://api.example.com/v1` 时，`/public/data/pages/projects/catalog.json` 会请求 `https://api.example.com/v1/public/data/pages/projects/catalog.json`。也可设置同源前缀，例如 `/api/v1`。配置为完整 URL 的单个端点保留自己的地址。

- [资源服务](../services/resource.js) 的 `getContentJson` 给业务数据加前缀，包含 Travel 的 GeoJSON、索引、分页和照片详情。跨域服务需要允许站点来源读取响应。
- 站点清单、布局、词典和组件资源仍按站点配置加载。图片、视频、外部链接使用内容中提供的 URL。
- 目前使用 GET 和现有 JSON 字段。若服务改变路径层级、改用服务端筛选或采用新的响应格式，在对应仓库模块中转换。页面和组件继续使用下表中的接口。

## 站点配置

[站点清单](../../../public/config/site-manifest.json) 是五个页面的数据入口。路由只描述访问方式和页面展示。

- `DATA` 按页面组织接口地址。数据层给 JSON、GeoJSON 和 Markdown 正文加上 `API.BASE_URL` 前缀，词典与布局仍从本站获取。
- `ROUTER.PAGE_DEFAULTS` 提供同一页面各条路由共用的设置，如 Travel 的导航样式、页脚开关与标题。`ROUTES` 中的同名字段可以整体覆盖默认值。路由名称必须唯一。
- `SITE` 管理品牌、域名、`IMAGES` 和页脚的 `LINKS`。首页的当前状态卡片可以用 `IMAGE_KEY` 引用共享图片，或用 `IMAGE` 指定独立图片。旅行卡片用 `AREA_ID` 和 `SUBDIVISION_SLUG` 生成站内链接，也可以直接设置 `HREF`。
- `CURRENT_RELEASE` 指向 `RELEASES` 中的条目。发布新版时保留旧条目，添加新的 `ID`、`VERSION`、`NAME`、`YEAR`、`LOCALIZED_NAME_KEY` 和 `DESCRIPTION_KEY`。在 [Shell 词典](../../../public/i18n/general/shell) 中添加各语言的译名和描述，再切换 `CURRENT_RELEASE`。导航、首页和页脚随之更新。
- [应用配置](../config/app-config.js) 的 `LANGUAGE.SUPPORTED` 控制语言菜单，只配置一种语言时自动隐藏。`ALIASES` 处理浏览器和 Cookie 的语言别名，未匹配时使用 `DEFAULT`。

## 页面调用

| 入口 | 配置来源与返回值 |
| --- | --- |
| [Home](home-repository.js) 的 `loadHomeSections` | `DATA.HOME` 提供四个入口。每个区块独立调用 `onSection(name, content)`。失败时值为 `null`，传入 `section` 可只重试该区块。设备可见数量仍由页面决定。 |
| [Projects](projects-repository.js) 的 `listProjects`、`getProjectBySlug`、`getProjectSources` | `DATA.PROJECTS.CATALOG` 指向[项目目录](../../../public/data/pages/projects/catalog.json)。卡片和正文单独判断译文是否可用。首页按 ID 引用已发布的项目。 |
| [Articles](articles-repository.js) 的 `loadArticleCatalog`、`selectArticles`、`readArticle` | `DATA.ARTICLES.CATALOG` 指向[文章目录](../../../public/data/pages/articles/catalog.json)。列表在内存中按专栏和语言选择条目。打开文章才读取对应的 Markdown，返回的 `markdown` 是正文，`path` 用于解析相对链接。正文和目录都遵循 `API.BASE_URL`。详见[写作说明](../../../public/data/pages/articles/README.md)。 |
| [About](about-repository.js) 的 `loadAboutPage` | `DATA.ABOUT.CONTENT` 指向[区块配置](../../../public/data/pages/about/sections.json)。按配置筛选和排列区块，复用站点版本、社交链接和文章专栏。切换语言时复用已加载的数据。详见[编辑说明](../../../public/data/pages/about/README.md)。 |
| [Travel](travel-page-repository.js) 的 `loadTravelPage` | 由 `DATA.TRAVEL.GEOGRAPHY` 找到地图和各级索引。同一相册的子路由复用数据会话。页面通过 `onArea` 登记当前地区词典。 |
| [相册](travel-gallery-repository.js) 的 `first`、`list`、`getPhoto` | 首批和后续批次返回相同结构。文件查找、跨页合并、详情降级和相邻照片计算在数据模块中完成。 |

## 项目发布

- 在[项目目录](../../../public/data/pages/projects/catalog.json)中，`enabled: false` 隐藏列表项和详情。数字 `order` 越小越靠前。根级 `featured` 填项目 `id`，省略或指向不可见项时选择排在最前面的项目。设为布尔值 `false` 可关闭精选样式。未提供有效 `source` 时不显示源码链接。
- 默认展示区支持用箭头、横向滑动或下方的项目名切换。向下滚动后，封面展开为完整项目页。读完末章后，项目边缘在页脚前收回，向上滚动可继续阅读。仅有一个项目时隐藏切换按钮。`wordmark` 可设置大字标题，项目索引和故事页仍使用本语言的 `copy.title`。
- 项目级可选字段 `presentation` 控制封面和章节主题。`browser` 展示站内页面和相册，`architecture` 按章节演示架构，`route` 提供换乘实验。仅当前项目启用交互。未指定主题、旧主题或缺少演示所需数据时仍可阅读普通章节。Studio 的项目编辑器保留各语种的主题字段，调整顺序请修改 `order` 和 `featured`。
- 可在项目各语言的 `copy` 内设置 `preview`。图片使用 `src` 和 `alt`，文字示意使用 `title` 和按顺序排列的 `steps` 字符串数组。图片优先，省略整个字段时仅展示项目介绍和标签。
- [首页工作区](../../../public/data/pages/home/work-projects.json)有独立的文案、`WEIGHT` 和显隐设置。`FROM_CATALOG: true` 的条目在目录确认同名 `ID` 已发布后显示，优先使用首页的 `HREF`。独立条目无需等待目录。目录加载失败时，独立项目仍显示，可以在该区块单独重试。静态文件仍可通过原地址访问，请勿把未公开的资料部署到公开目录。

## 相册读取

相册请求传入 `area`、`tags` 和 `signal`。所有选中标签同时匹配。翻页时把上一批的 `nextCursor` 原样传给 `list` 的 `cursor`。首次或改变筛选时从 `null` 开始，返回 `null` 表示已经到末尾。失败时沿用原游标重试。

- `items` 只包含本批的 `id`、`order` 和 `preview`。`order` 是相册内稳定的展示顺序。
- `count` 表示筛选后的总数，`total` 表示整个相册的照片数。`areas` 和 `tags` 提供每个选项的 `value` 和 `available`。
- `getPhoto(id, options)` 额外接收 `relatedLimit`。它返回详情、相关预览、位置、总数及前后照片 ID。未提供独立详情的照片使用预览图与已有标签。

## 回归测试

在仓库根目录使用 Node 20 或以上版本运行以下命令。

```sh
node --experimental-default-type=module --test scripts/tests/about.test.mjs scripts/tests/articles.test.mjs scripts/tests/content.test.mjs scripts/tests/entry.test.mjs scripts/tests/lifecycle.test.mjs scripts/tests/markdown.test.mjs scripts/tests/travel.test.mjs
```

[数据测试](../../../scripts/tests/content.test.mjs) 使用仓库样本和内存中的分批响应。它覆盖接口前缀、显隐、版本引用、播放器开关、首页独立重试和相册失败恢复。测试通过内存中的配置覆盖模拟异常，保留原始文件。

[Markdown 测试](../../../scripts/tests/markdown.test.mjs) 覆盖块级与行内语法、表格、脚注、相对路径、公式、代码高亮及链接限制。
