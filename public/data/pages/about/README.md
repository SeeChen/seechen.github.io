<!--
seechen.github.io
https://github.com/SeeChen/seechen.github.io

Copyright (C) 2024-2026 LEE SEE CHEN.

SPDX-License-Identifier: LicenseRef-MITNC-1.1
Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
-->

# 编辑 About

在 [sections.json](./sections.json) 管理区块和资源，在[中文词典](../../../i18n/pages/about/zh_CN.json)与[英文词典](../../../i18n/pages/about/en_US.json)填写文案。修改后刷新页面即可。

## 网站概览和可选章节

页面先介绍网站，再提供联系方式。编辑时用 `id` 找到对应区块，用 `type` 判断它怎样显示。尤其要区分首屏的 `type: "profile"` 和联系章节的 `id: "profile"`。

| 顺序 | 区块 `id` | 类型 `type` | 编辑内容 |
| --- | --- | --- | --- |
| 10 | `overview` | `profile` | 网站概览。开场语用 `INTRO`，正文用 `OVERVIEW_BODY`，配图说明用 `WORKSPACE_ALT`。 |
| 30 | `site` | `versions` | 建站记。正文用 `SITE_BODY`，下方可切换起点、单页改版和版本截图，默认选中 `amber`。 |
| 50 | `fonts` | `credits` | 字体署名。标题用 `TYPEFACES`，展开按钮用 `FONTS`。 |
| 60 | `profile` | `contact` | 联系方式。标题用 `CONTACT`，正文用 `INVITATION`，下方显示[站点清单](../../../config/site-manifest.json)中的邮箱和社交链接。 |

## 显隐、顺序和分享链接

- 区块和区块内的 `items` 都用 `enabled: false` 隐藏，省略时默认显示。各层分别按 `order` 从小到大排列，省略时按 0 处理，同值沿用数组顺序。要调整顺序，请修改 `order`。只交换数组位置不会改变不同数值的先后。
- 第一个可见区块的类型为 `profile` 时，它与页标题共用首屏，不编号，也不列入目录。把 `overview` 移到其他可见区块之后，它就会成为带编号的章节，标题用 `OVERVIEW`。移动或隐藏它都不会移除[页面布局](../../../layouts/pages/about.json)中的 `PAGE_LABEL` 和 `TITLE`。
- 默认首屏之后有三个编号章节。`showIndex: true` 且至少有两个编号章节时显示目录。设为 `false` 或省略该字段会隐藏目录，仍保留章节编号。编号随可见顺序更新。
- 每个区块都要有唯一的 `id` 和非空的 `titleKey`。建议用英文小写字母和短横线命名。分享链接按 `/about#about-<id>` 生成，改标题或排序时请保留原有 ID。隐藏区块后，对应链接也会失去定位目标。

分享联系方式请用 `/about#about-profile`，分享网站概览请用 `/about#about-overview`。旧链接 `/about#about-contact` 定位到联系方式，`/about#about-journey` 定位到首屏介绍。重新配置同名可见章节时，原章节 ID 优先。

## 文案和配图

`titleKey`、`bodyKey` 等字段填写词典键。两种语言使用同一组键。`bodyKey` 对应的字符串支持[文章的 Markdown 语法](../articles/README.md)，在 JSON 字符串中用 `\n\n` 分段。

每段 `bodyKey` 正文独立生成标题锚点和脚注编号。同一段内可直接写 `[回到开头](#开头)` 链接到 `## 开头`。跨区块链接请使用完整站内路径，例如 `/about#about-site`。公式里的反斜杠需按 JSON 规则转义，例如 `$\\sqrt{2}$`。

`overview` 区块的 `portrait` 通过 `imageRef: "WORKSPACE"` 引用站点清单的 `SITE.IMAGES.WORKSPACE`。修改清单中的这张图也会影响首页。只想更换 About 配图时，删除 `imageRef`，在 `portrait` 中填写 `src` 并更新两种语言的 `altKey` 文案。删除整个 `portrait` 可只显示文字。

概览配图和版本截图都可用 `srcByLocale` 为指定语言覆盖默认图片。例如 Amber 截图默认用 `amber.png`，英语用 `amber-en.png`。

## 各章节的条目设置

- **网站沿革**　每条记录填写 `id`、`labelKey` 和 `titleKey`。用 `image` 配截图，没有截图时可用 `date` 显示日期。`initial` 指定默认记录，找不到时选中首个可见条目。
- **版本引用**　`releaseId` 引用站点清单的 `RELEASES[].ID`。找不到对应版本时跳过该条。版本标签和标题可用 `{year}`、`{date}`、`{version}`、`{name}`、`{localizedName}`。修改 `CURRENT_RELEASE` 不会改变历史条目。没有对应版本的纪念日可省略 `releaseId`，直接使用固定词条。
- **可选时间线**　新增 `timeline` 区块时，条目用 `dateKey` 或 `date` 设置标签，用 `titleKey` 和 `bodyKey` 设置标题与展开后的正文。`initial` 指定默认展开的条目 ID。没有可见条目且未设置区块 `bodyKey` 时，整个时间线隐藏。
- **专栏推荐**　`articles.collection` 引用[文章目录](../articles/catalog.json)中的专栏 ID，`limit` 限制显示篇数。删除 `articles` 可只显示介绍。初次进入时先显示正文，再加载推荐。专栏停用、为空或加载失败时仍保留介绍。
- **致谢人**　`credits` 的 `bodyKey` 保留整段致谢词。可选的 `people` 数组中，每人用唯一的 `id` 标识，`titleKey` 引用中英文姓名，作为头像的替代文字和链接的无障碍名称。`avatar` 填写以 `/` 开头的站内公开图片路径，`href` 填写完整的外部个人主页网址。点击头像会在新标签页打开该主页。用 `order` 排序，`enabled: false` 隐藏。省略 `people` 不影响正文或字体列表。添加该区块后，在 Studio 的 About 表单中展开 `sections → 区块 ID → people` 即可编辑。
- **字体致谢**　`listKey` 指定展开按钮的文字。`items` 中的 `name` 是署名，`roleKey` 对应用途说明。可选的 `font` 指定署名字体，支持 `brand`、`mono`、`accent` 和 `pixel`，省略时沿用正文字体。
- **联系方式**　`emailId` 和 `items[].socialId` 引用站点清单的 `SOCIAL.ITEMS[].ID`。修改邮箱或平台网址只需更新清单。清单中停用的链接会自动隐藏。

## 增加一个文字区块

把下列对象加入 `sections`，然后在两个词典中补上 `READING` 和 `READING_BODY`。按默认顺序，这段内容会出现在建站记和字体署名 之间。

```json
{
    "id": "reading",
    "type": "text",
    "order": 35,
    "enabled": true,
    "titleKey": "READING",
    "bodyKey": "READING_BODY"
}
```
