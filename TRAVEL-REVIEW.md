<!--
seechen.github.io
https://github.com/SeeChen/seechen.github.io

Copyright (C) 2024-2026 LEE SEE CHEN.

SPDX-License-Identifier: LicenseRef-MITNC-1.1
Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
-->

# Travel 页面复核报告

> 审阅范围：Travel 页面相关的 JS、CSS、JSON、i18n、数据与页面生命周期，
> 以及本轮被 Travel 反向牵动的核心模块（route、page-manager、vDom、
> component-registry、region-manager、i18n-service、language、navigation、footer、app）。
> 复核方式：逐文件静态审阅、生命周期与竞态追踪、跨文件契约核对、数据完整性脚本校验。
> 本轮**未运行 headless Chrome**，与 HOME-REVIEW §4 的运行验证不同级。
> 产品约束：零依赖、无构建工具、原生 ES 模块、legacy 目录只读。

---

## 1. 本轮发现的问题

### 1.1 严重 / 结构性

#### T-1　VDOM 与真实 DOM 失步（trace 指示器）

`updateTrace()`（`travel.js`）用 `trace.replaceChildren(indicator, ...links)` 直接写 DOM，
插入了一个 VDOM 完全不知道的 `<span class="seechen-travel__trace-indicator">` 作为第 0 个子节点。
此后 region 保存的 `CURRENT_VDOM` 与真实 DOM 的子节点索引整体错位 1。

`vDom.patch` 的 `CHILDREN` 分支按索引定位目标节点（`vDom.js:413-423`），
所以语言切换触发的 page-manager 全量 diff（`page-manager.js` 的 `refreshActivePageLanguage`）
会把每条 trace link 的 TEXT patch 打到错误的节点上——第一条链接的文本会被写进 indicator span。

目前被掩盖：`refreshLanguage` 紧接着又调 `updateTravelHud` → `updateTrace` 全量重建，
同一 tick 内修复，肉眼看不到。这是**靠调用顺序侥幸正确，不是设计正确**。

同类问题还有 `updateTravelHud` 直接改 `title.textContent`、`back` 的 aria 属性、
`root.dataset.*`——这些字段 VDOM 同样拥有，diff 的 baseline 是过期快照。

#### T-2　`freezeSeeChenObject(collection)` 是纯浪费

`travel-map-repository.js` 的 `normalizeCollection` 深冻结整个原始 GeoJSON，
然后 `normalizeFeature` 另建一套 normalized 结构返回，**原 collection 既不外泄也不再被读取**。

`freezeSeeChenObject` 是递归 `Object.values().forEach`（`type.js:58-68`），
对 `cn-subdivisions.geojson`（312KB，坐标数组数以万计）意味着数万次数组分配加 freeze，
全部在主线程同步执行，而结果被直接丢弃。

#### T-3　JSON 资源没有内存缓存，地图边界每次往返重新拉取

`SEECHEN_RESOURCE` 只对 style 和 module 做了 loader Map 缓存（`resource.js:23-24`），
`getJson` 每次都走 `fetch`。

`travel.js` 用 `previousState?.boundaryPath === boundaryPath` 挡住了同层级重复，
但**世界 → CN → 世界 → CN 这种地图上最典型的来回操作**，每次都要重新下载
`world.geojson`（257KB / gzip 103KB）与 `cn-subdivisions.geojson`（312KB / gzip 117KB），
重新解析，并重新走一遍 T-2 的深冻结。离开 Travel 再回来同理。只有浏览器 HTTP 缓存兜底。

#### T-4　原地路由更新全程不上报加载状态

`page-manager.js` 的 `updateActivePageRoute` 分支里没有
`setPageStatus(regionName, PAGE_STATUS.LOADING)`。

Travel 的世界→区域、区域→细分（含 GeoJSON 下载与解析）全部走这条路径，
期间 `data-seechen-page-status` 始终是 `ready`、`aria-busy` 始终 `false`。
首次进入页面反而有 LOADING。同一个页面的两条加载路径状态语义不一致，
辅助技术拿不到"正在加载"信号。

### 1.2 中等

#### T-5　`mapController.update()` 缺可选链

`travel.js` 的 `updateRoute` 中，`galleryController?.update()` 有可选链，
紧邻的 `mapController.update()` 没有。若 mount 中途抛错
（三处 `throw new Error('Mounted Travel ... not found')` 任一），
`mapController` 可能为 null，此处直接 TypeError。同一个 `Promise.all` 里两种写法。

#### T-6　`registerInteractions` 闭包捕获 pageState，逼出重复注册

5 个监听器闭包捕获了 `pageState`，所以 `updateRoute` 和 `refreshLanguage` 结尾
都必须 `titleController = registerInteractions(root, nextState)` 把 5 个监听器
解绑重绑一遍，**只为换一个 state 引用**。状态改成通过 getter / ref 读取就不需要重绑。

#### T-7　Travel 绕开了 EventAgent

`registerInteractions` 用裸 `root.addEventListener`，而其余组件与 `home.js`
走 `EventAgent` + scope。后果是 page-manager 在 destroy 时的
`EventAgent.clearScope(eventScope)` 清不到这些监听器，唯一释放路径是模块级
`interactionCleanup`。当前 `unmount()` 有调用所以不泄漏，但它脱离了框架统一的
作用域回收保障。与 REBUILD-PLAN "使用委托监听并在生命周期清理中释放" 形式上符合、
机制上另起炉灶。

#### T-8　trace 链接的 canonical 形式自相矛盾

`createTraceLinks`（`travel.js`）里：

- 世界级链接：`/travel/${area.ID}` —— 大写 ISO 码，如 `/travel/CN`
- 细分级链接：`/travel/${area.ID}/${subdivision.SLUG}` —— 小写 slug，如 `/travel/CN/beijing`

同一个函数内混用两种标识形式。叠加 geography.json 每个区域/细分还各带 `ALIASES`
（`cn` / `china` / `中国` 全部可解析）与 `PRESERVE_ORIGINAL_URL: true`，
同一张照片墙至少有四五个等价 URL 都会返回 200。

这是 HOME-REVIEW §3「路由规范」那条遗留问题在 Travel 里放大后的形态。

#### T-9　`getMenuRoutes()` 不过滤 ENABLED，规则被复制 4 份

`site-manifest-repository.js` 的 `getMenuRoutes()` 只按 `MENU.VISIBLE` 过滤；
`ENABLED !== false` 的判断在 `navigation.js` 出现 3 次、`footer.js` 1 次。

当前 LENS / SERVICES / PROJECTS / ABOUT 都是 `ENABLED:false` + `MENU.VISIBLE:true`，
渲染成 disabled 项是有意设计。但这条规则被复制了 4 份，
任何一处漏判就会渲染出指向 404 的可点击链接——`matchRoute` 本轮新增了
`route.ENABLED !== false` 过滤，被禁用的路由现在真的会落到 NOT_FOUND。

#### T-10　`updateTrace` 的入场动画被 await 进路由提交路径

跨区域切换时 `traceUpdate = updateTrace(..., true)` 进了 `Promise.all`，
入场动画时长为 `900ms + 70ms × 链接数`。CN 有 6 个可见细分，约 1.25s。

这段时间 `updateRoute` 未返回，page-manager 尚未提交 `page.routeResult`，
也没有 loading 状态（见 T-4）。

#### T-11　四条 TRAVEL 路由逐字重复同一组配置

`site-manifest.json` 中 `NAVIGATION.VARIANT`、`SHELL.FOOTER`、`DATA.GEOGRAPHY`、`TITLE`
在 TRAVEL / TRAVEL_AREA / TRAVEL_SUBDIVISION / TRAVEL_PHOTO 四处完全一样。
改 geography 路径要改 4 个地方，漏一个只在特定深链下暴露。

#### T-12　manifest 校验不对称

`validateRouterConfig` 校验了 NAVIGATION / SHELL / DATA，但不校验：

- `NAME` 唯一性——重名会被 `findRouteByName` 静默取首个
- `VARIANT` 是否属于已知集合——拼错成 `GLOBLE` 能过校验，运行时静默回落 DEFAULT
- `TITLE` / `MENU` / `LAYOUT` / `REGION` 的结构

### 1.3 轻微

| 编号 | 位置 | 问题 |
|------|------|------|
| T-13 | `app-config.js` PAGES.NOT_FOUND | 声明 `I18N: []`，但 `not-found.json` 用了 `lang: "SHELL"` + key `NOT_FOUND`，路由 TITLE 也是 SHELL 命名空间。当前能显示只因为 navigation/footer 先加载了 SHELL。依赖没有被声明。 |
| T-14 | `site-manifest.json` PATH_ALIASES | `"/travel": "/travel"` 是恒等项，`applyPathAliases` 走一趟没有效果。 |
| T-15 | 4 个文件 | `prefers-reduced-motion` 每次读取都新建 MediaQueryList（`travel.js` 的 `previewTitle`/`updateTrace`、`travel-gallery.js:90,342`、`travel-photo-viewer.js:222`），而 `travel-map.js:483` 是构造时读一次存 `this.reducedMotion` 后不再更新。同一功能内两种策略，且**没有任何一处订阅 `change`**，会话中途改系统设置不生效。 |
| T-16 | `i18n-service.js` loadNamespace | `if (namespacePath) { if (!isNonEmptyString(namespacePath)) throw }` —— 外层已排除空串和全部 falsy，内层只在传入非字符串 truthy 时才有意义。 |
| T-17 | `travel.js` createTraceLinkLayout | 5 个形参只写了 4 个 `@param`，`namespace` 未记录。 |
| T-18 | `travel-repository.js` / `travel-map-repository.js` | `SeeChenTravelAreaRepository` 没有任何 `this`，是零实例状态的 class，每次 `loadTravelState` 都 `new` 一个；`SeeChenTravelMapRepository` 同样。项目其余数据层是 `SEECHEN_I18N` / `SEECHEN_RESOURCE` / `SEECHEN_LAYOUT` 这类冻结单例对象。Travel 引入了第二套风格。 |
| T-19 | `page-manager.js` updateActivePageRoute | 只检查 `canUpdateRoute` 是函数，不检查 `updateRoute`。页面模块若只实现前者，直接 TypeError。 |
| T-20 | `page-manager.js` navigate | `page.ready = true` 之后重复 `updateDocumentTitle(routeResult)`，渲染后已调过一次，两次之间没有任何影响标题的状态变化。 |
| T-21 | `travel-repository.js` resolveTravelRoute | `geography.subdivisionAliases.get(area.ID)` 之后直接 `.get(...)`，未防 undefined。`normalizeGeography` 目前对每个 area 都写入了条目所以不可达，但这是该文件唯一一处没有防御的连续取值。 |
| T-22 | `travel.js` mount | `lifecycleContext.isActive()` 为 false 时 root 取 null，然后抛 `Mounted Travel page root was not found`。page-manager 靠 `wasCancelled` 降级成 debug，行为正确，但"导航被取消"和"DOM 真的缺失"共用同一条错误消息。 |
| T-23 | `travel.js` unmount | `mapController.destroy()` 末尾 `this.onPreview('TRAVEL', '')` 会回调进尚未置空的 `titleController`，起一个 100ms 定时器；该定时器最终被后面的 `interactionCleanup?.()` → `cancelTitleRestore()` 清掉。不泄漏，但正确性完全依赖 `unmount()` 里这四行的先后顺序。 |

---

## 2. 判定为产品设计 / 不列为缺陷

- Travel 四条路由共用一个页面模块，靠 `canUpdateRoute` 保持地图 Canvas 不重挂载。
- `SHELL.FOOTER: false`：Travel 全程隐藏 footer；`NAVIGATION.VARIANT: GLOBE` 为 Travel 专用变体。
- 17 张照片中只有 1 张（`MY-14 / kuala-lumpur-night-skyline`）有 `DETAIL` 文件，
  其余走 `createFallbackDetail(payload)` 用 PREVIEW 与 TAGS 兜底。
  这是渐进增强而非缺口——但内容补齐进度值得单独跟踪。
- `resolvePhotoId` 对无法解析的 photoId 记 warn 后降级为不打开详情，保留 URL 原样。
- `PARAM_ALIASES` 从 router 移除、别名下沉到 geography.json 的 `ALIASES` / `SLUG`：
  把路由别名从全局配置改成领域数据，方向合理。canonical 问题另见 T-8。
- 首帧渲染未填充的 layout、`load()` 解析后再替换：延续 Home 已确认的"shell 保持可见"交互。

### 一个需要定性的遗留

`paginated-repository.js` 在 HOME-REVIEW 中被列为"未来增量数据加载地基"。
Travel 是全站最需要分页的页面，却自己实现了 `loadGalleryPage` / `loadGalleryFilters`，
**没有复用它**。它现在究竟是预留地基还是已被绕过的死代码，
应当在 Lens 开工前有个结论，而不是继续挂着。

---

## 3. 尚需实机回归

1. **单张照片的细分**。CN-YN、MY-07、MY-16 各只有 1 张照片。
   `getRelatedItems` 返回空数组，`navigatePhoto` 前后翻页无目标。
   需确认相关推荐条与前后翻页按钮此时是隐藏，还是留下空的可点击控件。
2. **相关推荐的排列顺序**。`getRelatedItems` 按 `[index+1, index-1, index+2]` 推入，
   不是连续序列。MY-14（4 张）打开第 2 张时推荐条会是 3、1、4。
   需确认这是有意的"就近推荐"还是应当排序。
3. **768–1023px**。`travel.css` 只有一个 `max-width: 767px` 断点，tablet 与 desktop 共用一套；
   Home 那边有专门的 768–1023 规则。需在 iPad 竖屏实测地图 HUD、MY TRACE 横向链接、照片墙栅格。
   与 HOME-REVIEW §3 的 1024–1199px 是同一类遗留。
4. **语言切换 × 四个层级**。世界 / 区域 / 细分 / 照片详情各切一次语言，
   重点看 T-1 的 trace 是否闪烁或错位、地图标签、照片详情的 `locationLabel`、以及 `document.title`。
5. **快速连点导航**。地图上连续快速点击不同区域，验证 `routeUpdateController.abort()`
   与 `navigationSequence` 的双重竞态防护，特别是叠加 T-10 的 ~1.25s 动画时。
6. **浏览器前进/后退**。`router.back()` 依赖 `previousRoutePath` 元数据，两条分支都要测：
   直接深链进入 `/travel/CN/beijing` 后点返回（走 replace 分支），
   与逐级进入后点返回（走 `history.back()` 分支）。
7. **SG 的展示**。SG 的 `PHOTO_COUNT` 为 0，`createTraceLinks` 在世界级会过滤掉它，
   但 `world.geojson` 里 SG 仍是一个 feature。需确认地图上点击新加坡的行为
   （不可点，还是能进到一个空区域页）。
8. **Slow 3G 首次进入 `/travel`**。world.geojson gzip 后约 103KB，
   解析后还要同步走 T-2 的深冻结。需观察白屏/卡顿时长与 loading 状态（叠加 T-4）。

---

## 4. 静态与数据验证结果

以下为本轮实际跑过的机械核对，**全部通过**：

- **i18n 键位对齐**：8 组 en_US / zh_CN 双语键集完全一致——
  `pages/travel` 62、`pages/travel/CN` 17、`pages/travel/MY` 10、`pages/travel/SG` 5、
  `pages/home/travel` 61、`general/shell` 10、`general/footer` 29、`general/media-player` 18。
- **NAME_KEY 覆盖**：geography.json 中 3 个区域与 18 个细分的 `NAME_KEY`
  在对应命名空间中均有条目，无缺失。
- **数据完整性**：
  - world index 的 `PHOTO_COUNT` 与各区域 index 的细分之和一致；
  - 各细分 index 的 `PHOTO_COUNT` 与实际 page 文件里的 ITEMS 数一致；
  - `filters.json` 条目数与 items 数一致；
  - `AVAILABLE_SUBDIVISIONS` 与"照片数 > 0 的细分"一致；
  - 全部 boundary / index / page / filters / detail / 图片资源路径均存在（17 个 item 全查，0 缺失）。
- **布局契约**：`travel.json` 提供了 `travel.js` 需要的全部 7 个 slot
  与 5 个 querySelector 属性，无缺口。
- **CSS**：`travel.css` 无 `!important`。

未做：headless Chrome 运行验证。§3 的 8 条目前都没有运行时证据。

---

## 5. 结构性建议与护栏

1. **把数据校验固化成脚本**。本轮临时跑的那套核对应当进 `scripts/`（Node 原生，无依赖），
   至少覆盖：双语键位对齐、NAME_KEY 覆盖、PHOTO_COUNT 三方一致、filters 与 items 一致、
   所有 JSON 内引用路径存在。`filters.json` 与 `pages/*.json` 目前是**手工维持同步的双份真相源**，
   这是最容易悄悄坏掉的地方，而 `scripts/maps/` 只覆盖了 GeoJSON 生成。
2. **定一条硬规则：region 托管的 DOM 子树不允许直接 `replaceChildren` / `textContent` 写入**，
   要改就走 `lifecycleContext.updateRegion()`。如果 trace 指示器这类"不属于 VDOM 的装饰节点"
   必须存在，就让它进 VDOM（layout 里的固定 slot），或者把 trace 划成 VDOM 不管辖的独立容器。
   现在这种半托管状态是 T-1 的根因，也是后续每个交互复杂页面都会踩的坑。
3. **把 `ENABLED` 过滤收进 `getMenuRoutes()`**，消费端不再各自复制（T-9）。
4. **manifest 校验补上 NAME 唯一性与 VARIANT 白名单**——这两条是"配置写错但静默生效"的典型（T-12）。
5. **给 `SEECHEN_RESOURCE.getJson` 加一层与 style/module 同样的 loader Map 缓存**
   （或至少给地图边界单开一个），T-3 自然消失。
6. **在 Lens 开工前给 `paginated-repository.js` 定性**（见 §2 末）。

---

## 6. 后续审查原则（延续并补充 HOME-REVIEW §5）

1. 先确认产品约束，再判断数据结构差异是否属于不一致。
2. 将"当前未使用"与"没有实现"分开，预留地基需检查是否有明确用途。
3. 静态推导无法确认的交互必须标为待实测，不直接列为用户可见 bug。
4. 通用抽象应消除真实重复，不为统一字段外观抹平不同领域语义。
5. **新增**：区分"结果正确"与"设计正确"。靠调用顺序、靠后续步骤覆盖、
   靠某条分支恰好不可达而得到的正确结果，应当作为问题记录（T-1、T-21、T-23 均属此类），
   因为它们在下一次改动时会无声地失效。
6. **新增**：一个页面新增的核心模块改动，必须连带回归已验收的页面。
   本轮 vDom 的文本解析时机从 render/diff 前移到 create、page-manager 的布局克隆位置变更、
   route 的 `ENABLED` 过滤与 history 元数据，都直接作用在 Home 上。
