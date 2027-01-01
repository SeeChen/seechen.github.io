<!--
seechen.github.io
https://github.com/SeeChen/seechen.github.io

Copyright (C) 2024-2026 LEE SEE CHEN.

SPDX-License-Identifier: LicenseRef-MITNC-1.1
Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
-->

# 在 Articles 写文章

[站点清单](../../../config/site-manifest.json) 的 `DATA.ARTICLES.CATALOG` 指向[文章目录](catalog.json)。目录负责专栏、排序、文章标题、摘要、日期、封面和文件位置。每个语种的正文单独放在一个 Markdown 文件中。

## 新文章

1. 选一个稳定的短名称作为 `slug`。使用小写英文字母、数字和单个连字符，例如 `first-post`。它决定链接 `/articles/first-post`，修改标题不影响链接。
2. 按需在当前目录创建 `first-post/zh_CN.md` 与 `first-post/en_US.md`。直接写正文，页面会自动加上标题、摘要、日期和封面。
3. 在 [catalog.json](catalog.json) 的 `items` 数组中增加一条记录。下面是虚构的双语示例，使用前需创建对应的专栏和文件。新建文章时请使用自己的 `slug`，同步替换日期、专栏、封面、分享图、相关文章、双语文案和正文路径，避免重复添加同一篇文章。

```json
{
    "slug": "first-post",
    "related": [],
    "published": "2026-12-17",
    "collections": [
        "fieldwork"
    ],
    "shareImage": "/assets/images/pages/articles/share/first-post.jpg",
    "cover": {
        "src": "/assets/images/pages/articles/first-post.svg",
        "showInReader": true
    },
    "copy": {
        "zh_CN": {
            "title": "第一篇笔记",
            "summary": "一份用于练习排版的简短笔记。",
            "coverAlt": "桌上的笔记本",
            "path": "/public/data/pages/articles/first-post/zh_CN.md"
        },
        "en_US": {
            "title": "First note",
            "summary": "A short note for practicing page layout.",
            "coverAlt": "A notebook on a desk",
            "path": "/public/data/pages/articles/first-post/en_US.md"
        }
    }
}
```

- `published` 和可选的 `updated` 使用 `YYYY-MM-DD`。列表按发布日期从新到旧排列。
- `collections` 填一个或多个专栏 ID。同一篇文章在「全部」中只出现一次。停用一个专栏后，文章仍可通过其他已启用的所属专栏阅读。所有所属专栏都停用时，文章会从列表和阅读页隐藏。
- `copy.zh_CN` 和 `copy.en_US` 分别提供中英文标题、摘要、图片说明和正文路径。只有一个语种也可以发布。阅读时优先使用当前语言，其次使用站点默认语言，最后选用已有译文，并标出正文语言。
- 单篇文章设 `"enabled": false` 可以在界面隐藏。直接托管源码时，正文文件仍可能通过网址访问。Studio 导出会排除隐藏文章，其他公开页面中指向它的链接也要更新或移除。
- 页头介绍、操作文字和日期格式由[中文词典](../../../i18n/pages/articles/zh_CN.json)和[英文词典](../../../i18n/pages/articles/en_US.json)控制。

## 章节、外部资料与相关文章

阅读页从正文顶层的 Markdown 标题生成编号目录。按层级使用 `##`、`###` 等标题。代码块和引用中的标题不会列入目录。点击章节后可复制带片段的网址，重名标题按正文顺序追加 `-2`、`-3` 等后缀。修改标题文字可能改变该链接。切换语种时按章节顺序匹配，建议译文保留相同的章节结构。

以下两项按需在 [catalog.json](catalog.json) 中设置。Studio 编辑正文时保留已有配置。

- 例如在第二篇发布后，用 `"related": ["second-post"]` 添加推荐。有多篇推荐时，按阅读顺序列出确实相关的文章。填写文章的 `slug`，可跨专栏。页面使用目标文章的可见译文，跳过重复项、当前文章、隐藏项和不存在的条目。宽屏卡片显示在正文右侧，窄屏移到文末。
- 在对应语种的 `copy.zh_CN` 或 `copy.en_US` 中增加 `"document": {"label": "阅读白皮书", "href": "https://example.org/paper.pdf"}`。用实际资料名称和完整的 HTTP 或 HTTPS 地址替换示例。按钮显示在标题下方，随正文语种一起回退。该语种没有资料时省略整个 `document`。

## 封面

每篇文章都可省略整个 `cover`。设置 `src` 时可使用站内根路径或完整图片地址。图片说明跟随各语言的 `copy.coverAlt`。

分享时默认使用 `cover.src`，没有封面时使用站点清单中的 `SITE.IMAGES.SHARE`。如果分享图和封面不同，在文章条目上添加与 `cover` 同级的 `shareImage`，填写站内根路径或完整图片地址。各语种共用这张分享图，下面的显示开关不影响它。

| 配置 | 省略 | `true` | `false` |
| --- | --- | --- | --- |
| `showInList` | 仅作为精选时展示 | 精选展示大图，普通条目展示缩略图 | 列表始终无图 |
| `showInReader` | 在摘要下展示 | 在摘要下展示 | 正文页不展示封面 |

Studio 的「列表封面」默认选择「仅精选时显示」。文章成为全站或某个专栏的精选时会自动展示封面，移出精选后恢复为文字条目。「始终显示」会在普通条目旁显示缩略图。「始终隐藏」只影响列表。正文里的 Markdown 图片和阅读页封面各自独立。

## 专栏和精选

在 `collections` 数组增加一条专栏记录，再把 `labelKey` 对应的名称写入上面的中英文词典。专栏 ID 与文章短名称使用相同的字符规则。

```json
{
    "id": "fieldwork",
    "labelKey": "FIELDWORK",
    "order": 50,
    "enabled": true,
    "featured": "first-post"
}
```

- `order` 越小越靠前。`enabled` 控制开关。也可以先启用目录里的 `devlog` 观察变化。
- 将 `fieldwork` 加到相应文章的 `collections` 内，专栏地址为 `/articles?collection=fieldwork`。
- 根级 `featured` 决定「全部」的精选，专栏内的 `featured` 单独指定该栏精选。值为已有文章的 `slug`。省略或该文章不在当前列表时，使用最新一篇。精选不会在下方重复出现。

## Markdown 写法

页面从目录读取标题和摘要，正文采用与封面等宽的单栏排版。建议从 `##` 开始分节。正文里的 `#` 也显示为二级标题，整页保留一个一级标题。段落之间空一行。段内换行可在行末写两个空格或一个反斜杠。

````markdown
## 路径选择

用 $p$ 表示换乘一次的代价。**少于 6 分钟**时，我会选更快的路线。[^time]

| 线路 | 换乘次数 | 成本 |
| :--- | :---: | ---: |
| 直达 | 0 | 24 |
| 经 C 站 | 1 | $18 + p$ |

> [!TIP]
> 试着改变 `p` 的值，看看两条路线在哪一点打平。

$$
C = \sum_{i=1}^{n} t_i + k \cdot p
$$

```js
const cost = minutes + transfers * penalty
```

- [x] 比较总成本
- [ ] 记录下一次出行
  - 轻装出门
  - 带大件行李

[旅行相册][travel] · [回到路径选择](#路径选择)

[延伸阅读](https://example.org/)

![桌上的笔记本](./notebook.png)

[travel]: /travel
[^time]: 两条路线的用时都已计入步行和候车时间。
````

### 正文和链接

- 可使用粗体、斜体、行内代码、分隔线、嵌套引用、有序与无序列表。子列表缩进到父项正文的起始列。代码可缩进四个空格，或用至少三个反引号或波浪线围起来。
- 标题锚点保留文字和数字，英文转小写，其他连续字符变成连字符。重复标题从 `-2` 开始编号。行内链接和引用式链接都可以跳转到标题。
- `./map.png` 和 `../notes.pdf` 相对于当前语种的 Markdown 文件解析，跟随 `API.BASE_URL`。`/assets/...` 这样的根路径始终指向本站。也可以使用完整的 HTTP 或 HTTPS 地址。链接还支持 `mailto:` 和 `tel:`。
- 原始 HTML 标签按文字显示。要展示整段 HTML 源码，请使用 `html` 围栏代码块。未允许的协议和以 `//` 开头的地址不会生成链接或图片。

### 可选功能

Articles 和 About 共用[原生 JavaScript 渲染器](../../../../src/js/components/markdown.js)，直接生成虚拟 DOM 节点。[应用配置](../../../../src/js/config/app-config.js) 中的 `MARKDOWN` 有三个独立开关，默认都为 `true`。

| 开关 | 写法与效果 |
| --- | --- |
| `GFM` | 表格、`~~删除线~~`、只读任务列表、自动识别网址和邮箱、脚注及提示块。表格分隔行的冒号控制对齐，单元格里的竖线写成 `\|`。宽表在表格内横向滚动。 |
| `MATH` | 行内写 `$x_i^2$`，独立公式用 `$$` 包围，也可用 `math` 围栏。常用的上下标、分数、根号、求和、积分和希腊字母由浏览器通过 MathML 显示。仅支持部分 TeX 语法，无法识别的公式会保留源码。字面美元符号可写作 `\$`。 |
| `HIGHLIGHT` | 围栏起始行注明语言即可着色，例如 `js`、`ts`、`python`、`sql`、`bash`、`html`、`css`、`json`、`yaml` 或 `go`。未知语言保留纯代码。 |

脚注按首次引用顺序编号。多次引用同一脚注时，文末会列出各处的返回链接。提示块首行可写 `[!NOTE]`、`[!TIP]`、`[!IMPORTANT]`、`[!WARNING]` 或 `[!CAUTION]`。提示标题和脚注返回说明见[中文词典](../../../i18n/general/markdown/zh_CN.json)与[英文词典](../../../i18n/general/markdown/en_US.json)。
