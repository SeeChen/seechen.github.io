<!--
seechen.github.io
https://github.com/SeeChen/seechen.github.io

Copyright (C) 2024-2026 LEE SEE CHEN.

SPDX-License-Identifier: LicenseRef-MITNC-1.1
Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
-->

# Home 页面复核报告

> 审阅范围：Home 页面相关的 JS、CSS、JSON、i18n、数据与页面生命周期。
> 复核方式：逐文件静态审阅、生命周期追踪、素材内容核对与 Headless Chrome 运行验证。
> 产品约束：设备差异化内容、按需加载、英文编辑编号与未来地基不作为缺陷。

---

## 1. 本轮已修正

### 页面组件注册时序

Home 页面现在通过 `PAGES.HOME.COMPONENTS` 声明 `MEDIA_PLAYER` 依赖。
`page-manager.js` 会在 `preparePage()` 阶段并行加载页面模块、布局、样式、
i18n 与当前页面组件，因此首帧创建 VDOM 时播放器已经注册。

没有调用 `registerConfiguredComponents()` 预加载全部组件，仍保留按页面加载能力。
该无调用者方法已经移除。

### Home 布局转换

- `page-manager.js` 保留原始缓存布局，只在交给页面转换前创建页面所有的副本。
- `home.js` 直接填充这个页面副本，不再重复执行 `structuredClone()`。
- 响应式刷新复用页面拥有的布局，不再为每次命名断点变化深克隆整棵树。
- `transformLayout()` 不再调用播放器 DOM 方法。

### 语言刷新生命周期

Page Manager 在翻译 VDOM 提交后调用页面可选的 `refreshLanguage()` 钩子。
Home 使用该钩子刷新播放器中取决于实时播放状态的无障碍标签。

页面布局转换和真实 DOM 副作用现在位于不同的生命周期阶段。

### 重复逻辑与静态布局

- 三组文本 key 检查合并为参数化的 `hasTextKeys()`。
- 三组可见项读取合并为 `getVisibleItems()`，各区块仍保留自己的可见性语义。
- Work、Current State 与 Chronicle 共用明确的 `HOME_NAMESPACE`。
- Travel track 的 `role`、`tabindex` 与 Current State 的 `role` 已移回布局 JSON。
- Chronicle 的详细配置校验由 Media Player 与 fMP4 transport 各自负责。
- `createHomeLayout` 的过时注释与函数命名已经修正。

### KL 素材命名

实际素材内容曾与文件名相反：

- 原 `kuala-lumpur-city-fragments.avif` 是夜间天际线。
- 原 `kuala-lumpur-nightfall.avif` 是白天城市与列车。

现已交换素材内容，使文件名与画面一致，并同步 Travel 与 Current State 引用。
页面展示内容保持不变。

### 格式

已移除 `travel-highlights.json` 中的尾随空格。

---

## 2. 明确保留的产品设计

以下内容来自已确认的产品需求，不作为待修复项：

- 页面切换保留可见 shell，不使用全屏 Loading 阻断内容。
- 香港电车使用同一故事，并在桌面端和移动端展示不同图片。
- Work、Travel 与 Current State 使用符合各自领域的 `ENABLED` 结构。
- Travel 保留按设备设置的 `MAX_VISIBLE`、稀疏 `ORDER` 与图片焦点配置。
- Current State 保留暂未使用的 Lens、Journey、Study 与 Food 图标。
- 一个区块禁用图片，不限制其他区块复用同一资产。
- 英文章节编号、SEECHEN 品牌写法和专有名称保持不翻译。
- `paginated-repository.js` 作为未来增量数据加载地基继续保留。
- Home 前几个章节吸附，进入 Chronicle 后释放为普通连续滚动。

---

## 3. 尚需实机回归

### 加载期 shell

shell 在数据请求期间保持可见属于既定交互。仍应在 Slow 3G 下观察空数据槽的视觉，
只有出现明显布局跳动时才补占位尺寸或轻量骨架。

### Travel 语言切换

静态追踪不支持“语言切换会把高亮点强制改回第一项”的原结论：
旧 VDOM 与新 VDOM 的初始 class 相同，diff 不会覆盖用户操作后的真实 DOM class。

仍应回归以下流程：

1. 移动到第三张 Travel 卡片。
2. 切换语言。
3. 确认滚动位置、圆点、方向按钮与翻译内容一致。

### 1024–1199px

该范围会使用 Home 基础样式，不是无样式区间。`768–1023px` 的媒体查询只专门将
Current State 改为两列。是否需要让 1024px 也使用两列，应以实际视觉结果决定。

### 路由规范

fallback alias 可以继续接受拼音、英文和本地简称。正式上线前仍应为内部链接确定
唯一 canonical slug，避免搜索引擎收录多个等价地址。

---

## 4. 运行验证

Headless Chrome 已验证：

- Home 页面成功挂载。
- Media Player 组件在页面中展开，`video` 节点存在。
- Work 渲染 2 项。
- 当前测试视口的 Travel 渲染 9 项。
- Current State 渲染 4 项。
- BODY 页面状态为 `ready`。
- 本轮页面资源请求没有出现 404。

---

## 5. 后续审查原则

1. 先确认产品约束，再判断不同数据结构是否属于不一致。
2. 将“当前未使用”和“没有实现”分开，预留地基需检查是否有明确用途。
3. 静态推导无法确认的交互必须标为待实测，不直接列为用户可见 bug。
4. 通用抽象应消除真实重复，不为统一字段外观抹平不同领域语义。
