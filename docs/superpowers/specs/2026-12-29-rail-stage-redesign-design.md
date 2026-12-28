# 侧幕舞台主题重设计设计（最终版）

日期:2026-12-29  
状态:待审核  
关联参考网页:`docs/prototypes/index.html`

## 1. 目标

把 `vuepress-theme-synctrolling` 从旧的双栏工业壳层整体重设计为方案 A「侧幕舞台」，并同步完成内容模型、多语言、SEO、背景媒体、主题色、播放器组件与依赖清理。视觉参考定稿为:

- `docs/prototypes/prototype.html`：方案 A 侧幕的模拟真实网站演示（最终交互原型）
- `docs/prototypes/component-library.html`：全部组件的定稿样式与状态（组件库）
- `docs/prototypes/index.html`：以上两个网页的入口

本设计取代旧的 `2026-08-11`～`2026-08-15` 各设计文档中与壳层、颜色、背景、语言路由、播放器定义、核心组件相关的部分。

## 2. 定稿的视觉与交互规范

### 2.1 设计令牌（硬编码）

- 固定深色主题，不支持真实亮暗切换；不提供主题切换按钮、`defaultColorMode` 或亮色 token。
- 提供兼容性假支持：输出 `<meta name="color-scheme" content="light dark">`，CSS 中保留 `prefers-color-scheme: light/dark` 同名同值响应与固定 `color-scheme: dark`，页面外观始终为深色；`data-theme` 固定为 `dark`，不响应外部切换。
- 页面所有 UI 颜色只能来自 4 个调色板槽位（见第 5 节），禁止再写死 UI 颜色；语义色（信息/警告/成功、hover 等）通过 `color-mix()` 与透明度从 4 色派生。专辑封面、Logo 图片等图片资产保持自身颜色。
- 几何：直角（`border-radius: 0`），1px 细线（常规 `rgba(highlight,.18)`、强线 `rgba(highlight,.36)`）；圆形仅用于社交/播放圆形图标与少量圆形指示。
- 侧幕：桌面固定右侧 `240px`，背景 `rgba(base, .6)` + `backdrop-filter: blur(14px)`，左侧 1px 细线；内部导航垂直居中、右对齐；右上文案不再存在。
- 字体固定为英文 `Plus Jakarta Sans`、中文 `Noto Sans SC`（打包/自托管字体文件），不再提供 `featureFont` 配置项。
- **Typography 不设配置项**：五类文字角色固定写死在主题 token 与文档中，按“字号 / 字重 / 行高 / 字距”记录：

| 角色 | 字号配置来源（定稿比例） | 字重 | 说明 |
| --- | --- | --- | --- |
| 展示 Display | 页面大标题等基准 × 1.19 | 200 | 页面主标题、区块大标题、专辑标题 |
| 标题 Heading | 条目标题基准 × 1.20 | 300 | 作品/新闻/曲目标题 |
| 正文 Body | 正文基准 × 1.20 | 400 | 段落、摘要、正文 |
| 导航 Nav | 操作文字基准 × 1.40 | 400 | 侧幕导航、按钮、标签页、分页、文字链接 |
| 辅助 Meta | 元信息基准 × 1.40 | 600 | 日期、标签、kicker 之外的元信息、曲目信息、说明文字 |

实现时把最终像素/rem 值写入 `tokens.css` 的 CSS 变量，并在 README 中记录“用途 / 字号 / 字重 / 行高 / 字距”表；不提供运行时调整界面。

### 2.2 壳层与品牌

- 桌面（`min-width: 901px`）：右侧 240px 侧幕，左侧舞台可随文档流滚动；无顶栏、无底栏、无旧左右分栏。
- 侧幕顶部：社团 Logo 图片（完整 Logo lockup）水平居中。Logo 是图片资产，通过 CSS mask 以 `highlight` 色着色。
- 侧幕中部：导航列表（首页 / 作品 / 新闻 / 关于 / 外部链接等），无数字提示；当前项与 hover 使用 `accent` 底色、`base` 深色文字、无文字阴影；外部链接样式与内部链接完全一致，仅末尾追加 `↗`。
- 侧幕底部：社交图标行 + 80px 宽靠右水平分割线 + 语言标签（图标 + 当前语言，无边框无底色，点击切换语言；支持多语言时点击循环或弹出列表）。删除旧的音效/音乐/颜色/主题工具行与 `footbarText`。
- 移动端：顶部窄条（社团 Logo 图片 + 汉堡按钮），导航/语言/社媒放入全屏抽屉，保留焦点陷阱、Esc 关闭、滚动锁定与焦点归还。
- 首页欢迎区左下：`Text Brand` 图片资产（`SYNCTROL` 文字标 + `WE SHAPE WAVE / AND DESCRIBE SOUND` 标语，作为一张透明蒙版图，以 `highlight` 色着色），与右下最新作品卡片底部对齐。
- 背景署名位于首页右上角，显示 `background.credits` 的当前语言文字。

### 2.3 首页四模块

固定顺序，每个模块占满 `100dvh`（演示画板中为 900px）：

1. **欢迎区**
   - 全局背景媒体（视频 / GIF / 图片）固定铺满舞台，右上角显示背景署名。
   - 左下 `Text Brand` 图片。
   - 右下「最新作品」卡片：左侧封面图案贴边出血；标签按当前语言仅显示一种（`最新作品` / `Latest Release`）；标题为当前语言作品名；下方只放日期或自定义辅助信息；箭头无圆圈、位于卡片右下角，使用 SVG 图标。
2. **最近作品**
   - 标题 `Releases`，中文环境追加 `作品` 小标题，英文环境不显示。
   - 网格固定 7 张专辑 + 1 个「全部作品」入口（桌面 4×2），只显示当前语言作品名称，不显示副标题/年份等额外信息。
   - 卡片 hover 时封面放大变暗，名称上方红色短线延长；「全部作品」入口使用第 8 张专辑封面作底，覆盖本地化文案与箭头。
   - 作品不足时按实际数量展示，空则不渲染模块。
3. **最近新闻**
   - 标题 `News` + 中文环境 `新闻` 小标题。
   - 最多 4 条新闻（日期 / 标题 / 摘要 / 标签），hover 或选中态背景为 `rgba(accent,.14)` 且左右内边距 `14px`。
   - 唯一「全部新闻 / All News」入口位于列表底部右侧；标题行不放重复入口。
4. **关于我们**
   - 标题 `关于我们 / About us`（按语言）+ `We shape wave and describe sound.`。
   - 正文来自首页内容包当前语言的 Markdown（不再有 `home-logo` formatter）。
   - 按钮使用 `<Button>` / `<ButtonGroup>` 组件，可配置跳转。

### 2.4 专辑详情页

- 顶部区域由页面模板组装，不再由 Markdown 组件拼装：
  - 展示封面、当前语言标题、`hint` 自定义提示（不重复标题）、右上角专辑 Logo（位置与社团 Logo 原位一致）；无 `logo` 时回退为当前语言标题文字。
  - 进入专辑页时：背景淡入为专辑 `backdrop`，整站 UI 切换到该专辑 4 色 `palette`，右上角社团 Logo 淡出/专辑 Logo 淡入。
  - 离开专辑页时：背景淡出恢复全局背景媒体，配色恢复全局 `palette`，品牌恢复社团 Logo。
  - 专辑 → 另一专辑：背景/Logo/配色交叉过渡；`prefers-reduced-motion` 下即时切换；媒体加载失败保持原状态并只警告一次。
- 正文可保留以下 Markdown 组件（由作者组装）：
  - `AlbumTracklist`（曲名列表；仅显示名称/艺人/时长）、`TabView` / `TabPanel`、`AlbumCredit`（固定 credit 字段与 copyright 最后一行）、`GiftItem`、`OnlinePlayer`。
  - 删除 `AlbumArtwork`、`AlbumIdentity`、`AlbumCovers`、`AlbumPlatform`、`NewAlbumReleased`。
- 专辑页组件规格与组件库一致：标签页下划线高亮、播放器/Embed 占位、平台入口使用 `OnlinePlayer` 或 `Button`；制作名单字段顺序固定；`GiftItem` 的 `covers` 保留，不再含 links。

### 2.5 通用组件规范（以组件库为准）

- 按钮：细描边/透明底，hover `accent` 填充 + `base` 文字；内部箭头使用 SVG，与文字垂直居中。
- 按钮组：细线外框 + 内部分隔线；支持 left / center / right / stretch。
- 文字链接 `.sec-link`：大写宽字距，尾部 `→`；hover 变亮并位移。
- 标签页：活动项高光文字 + 1px 下划线；悬停项变亮。
- 分页：`PREV` / `Page 01 / 04` / `NEXT`，上方 1px 强线。
- 语言标签：仅图标 + 文字，无边框无底色。
- 标签页/链接/导航：外部链接与内部链接同规格，仅追加 `↗`。
- Badges：草稿、暂无译文、分类标签共用完全相同的尺寸、内边距、细线描边、字号、字重、字距；仅颜色不同。
- 新闻条目、文章正文、关于区块、Box/Notice/Accordion/Divider/Figure/404/空态/草稿/回退提示均按组件库样式实现；Notice 三种状态色由 4 色槽派生。
- 按钮箭头、引文、分割线、细线框等所有尺寸遵循组件库网页。

### 2.6 背景媒体与滚动遮罩

- 删除背景提供者（见第 8 节），由主题内置媒体背景层负责：
  - 全局 `background: { src, credits? }`：`src` 为单个路径，按扩展名自动判断类型（`.mp4/.webm` 视频、`.gif` GIF、图片扩展名静态图）；视频使用 `<video autoplay muted loop playsinline preload="metadata">`；GIF/图片使用 `<img>`。
  - 专辑 `backdrop` 为单个资源路径，支持视频 / GIF / 图片；缺省回退 `artwork`。
- 首页滚动遮罩是固定在画板/视口上的独立渐变层，不随内容滚动：首屏内随滚动从浅到深，完全离开首屏（滚动 ≥ 一屏高度）后保持固定深度，不再继续加深；其他页面从进入起保持固定固定深度，不随滚动变化。专辑背景叠层保留淡入淡出。
- 保留 `prefers-reduced-motion`：媒体过渡即时、视频背景可暂停/使用首帧静态回退，背景淡入淡出即时。

## 3. 多语言、路由与 SEO 数据结构

### 3.1 语言与路由

- **所有语言共用同一个 URL**：每个内容包只编译为一个页面实体与一个路由，不再生成 `/zh/`、`/en/` 页面副本，不再生成根语言路由器，不使用 `?lang=` 作为页面地址。
- URL 规则保持清爽：`/`、`/releases/`、`/releases/{slug}/`、`/news/`、`/news/{articleUrlSegment}/{slug}/`、`/news/{news.urlSegment}/{tags.urlSegment}/...`、`/{pageSlug}/`。
- 语言切换是客户端页面内切换：
  - 初始语言优先级：已保存语言 → 浏览器语言匹配 → `mainLocale`；
  - 切换语言不刷新页面、不改变 URL，只切换所有界面文案、页面标题、正文/组件树、当前语言元信息、`<html lang>` 与表单状态；
  - 语言偏好写入本地存储（可移除或保留现有语言存储键）。
- 内容包只有一个 `PageEntity`：`identity` 不再含语言，`content.yml` 描述实体属性；每个语言对应同目录 `{locale}.md`（缺失语言回退 `mainLocale` 并在页面数据中标记 `isFallback`）。
- Home 内容包全站唯一（不再每语言一个 Home）。
- News/Release 集合条目跨语言统一排序，每个语言视图使用本地化字段；标签定义仍在 `definitions.yml`，标签标题支持 Multilanguage。
- VuePress `locales` 仍用于语言配置（`lang`/`label`/`messages`/`dateFormat`），但不再要求 locale path 必须对应路由前缀；文档移除旧的 `/{locale}/` 路由说明。

### 3.2 页面数据与 Meta

每个页面编译后的 `frontmatter.synctrol` 至少包含：

```ts
interface SynctrolPageData {
  identity: string
  routePath: string
  contentType: ContentType | 'release-collection' | 'news-collection'
  mainLocale: LocaleKey
  palette: Palette4                 // 当前页面生效的 4 色（专辑页为专辑色，其余为全局色）
  brand: { logo: string; textBrand: string }
  background: MediaBackground       // 当前页面背景（专辑页为专辑 backdrop，否则全局）
  meta: PageMeta                    // 所有语言版本信息
  locales: Record<LocaleKey, LocalizedPageVariant>
  album?: AlbumPageData
}

interface LocaleMeta {
  locale: LocaleKey
  lang: string
  title: string
  description: string
  isFallback: boolean
  ogImage?: string
  role?: 'alternate' | 'main'
}

interface PageMeta {
  canonical: string
  locales: Record<LocaleKey, LocaleMeta>
}

interface LocalizedPageVariant {
  lang: string
  title: string
  description: string
  isFallback: boolean
  body: RenderUnit[]                // 预编译的多语言正文与组件树
  view: LocalizedPageViewModel      // 首页/作品/新闻/页面/专辑等本地化视图数据
}
```

- 一个页面的 meta 数据必须携带所有语言的 `title/description/lang/isFallback/og` 信息，不依赖单独语言页面。
- HTML head 由编译器输出默认主语言标题/描述/canonical/OG，同时输出所有语言的 `og:locale:alternate` 与 `link rel="alternate" hreflang`（同一 URL 下指向相同地址，供外部读取；若未来引入独立语言 URL 只需替换 href 生成器）。客户端切换语言时同步更新 `document.title`、description、OG title/locale、`html lang`、JSON-LD 等。
- 所有正文 Markdown 与组件在构建时编译为可按语言渲染的 `RenderUnit[]`，避免同一页面生成多个 VuePress 路由；缺省静态 HTML 呈现主语言正文。

### 3.3 Sitemap 与 RSS

- Sitemap 采用分语言文件结构：
  - `/sitemap.xml`：sitemapindex，列出所有语言 sitemap；
  - `/sitemap.{locale}.xml`：每个语言一个 URL set，包含所有已发布内容页（首页、作品索引、作品详情、新闻索引/文章/标签索引/标签归档、普通页），不包含草稿；
  - 受 `feeds.sitemap` 开关控制；关闭时不写任何 sitemap 文件。
- 按“所有语言共用同一 URL”的决策，各语言 sitemap 的 `<loc>` 为同一批 URL（同一页面 URL 在每个语言文件中出现）；每个语言文件的生成器独立，以便未来改为语言 URL 时只改 URL 生成器。
- RSS 保持 `feeds.rss` 开关，按语言输出 `/rss.{locale}.xml`（默认语言也可保留或重定向，实现按此命名）。
- 删除根语言路由器页面输出、`/{locale}/` sitemap 条目与旧 alternate 路由逻辑。

## 4. 内容与配置数据结构

### 4.1 主题配置 `.vuepress/config.ts`

```ts
synctrolTheme({
  siteUrl: 'https://example.com',
  mainLocale: 'zh',
  locales: {
    zh: { lang: 'zh-CN', label: '中文', messages?: ... },
    en: { lang: 'en-US', label: 'English', messages?: ... },
  },
  palette: {                       // 通常配置（全局 4 色，必填）
    base: '#001f42',
    surface: '#00345d',
    accent: '#79a1c0',
    highlight: '#d0dee8',
  },
  brand: {                         // 品牌图片资产
    logo: './assets/brand-logo.svg',
    textBrand: './assets/text-brand.png',
  },
  background: {                    // 全局背景媒体（必填或默认占位）
    src: './media/yoku.mp4',
    credits?: { zh: '...', en: '...' },
  },
  definitionsPath?: './content/definitions.yml',
  showDrafts?: false,
  navigation, socialLinks, seo, release, news,
})
```

- 移除选项：`defaultColorMode`、`topbarText`、`footbarText`、`featureFont`、`linkCloud`、`background`（provider 模块字符串）、`sounds`、`music`、`platforms`；保留 `release.urlSegment` / `news.urlSegment` 等路径段配置；移除 `locales.*.path` 路由前缀要求与 `path` 的语言映射写法。具体保留项以第 8 节清理清单为准。
- `palette`、`background.src`、`brand.logo`、`brand.textBrand` 的配置资产通过全局资产管线输出带哈希 URL。
- 不再有 `typography` 选项（写死在主题内）。

### 4.2 内容目录

```text
content/
├── definitions.yml              # 只保留 tags 定义（platforms 移除）
├── home/                        # 全站唯一
│   ├── content.yml              # type: home, draft?
│   ├── zh.md                    # 关于我们正文 + Button / OnlinePlayer 等组件
│   └── en.md
├── releases/
│   └── {slug}/
│       ├── content.yml
│       ├── book.yml             # 可选，仅专辑/周边内容数据
│       ├── zh.md
│       ├── en.md
│       └── assets/
├── news/{slug}/...
└── pages/{slug}/...
```

### 4.3 `content.yml`

- Home：
  ```yaml
  type: home
  draft: false
  ```
- Release（`hint / logo / palette / backdrop` 属于页面展示配置，放 `content.yml`）：
  ```yaml
  type: release
  slug: museum
  date: 2026-12-19
  artwork: ./assets/artwork.webp
  cover: ./assets/cover.webp        # 社交分享图
  hint:                             # 可选，自定义提示信息
    zh: '2026.12.19 · 专辑'
    en: '2026.12.19 · Album'
  logo: ./assets/museum-logo.svg    # 可选，专辑 Logo 图片；缺省用标题文字
  palette:                          # 必填：专辑配置 4 色
    base: '#001b33'
    surface: '#0e4a5c'
    accent: '#7fb7c4'
    highlight: '#d8eef2'
  backdrop: ./assets/backdrop.mp4   # 可选，视频/GIF/图片；缺省回退 artwork
  ```
- News/Page 字段沿用现有定义（`tags/cover/slug/date/updated/draft` 等），不再带语言路由字段；`path` 只接受单个字符串，表示所有语言共用的路径覆盖。
- 校验：`palette` 四色完整且为合法颜色；`hint` 符合 Multilanguage；`backdrop/logo` 为合法包内资产或 URL；未知字段报错规则保留。

### 4.4 `book.yml`

- 仅保留专辑内容数据（`type`、`title`、`copyright`、`credit`、`album.discs`）与周边数据（`gift.items[].covers` 等）；删除 `album.covers`、`album.links`、`gift.items[].links`。
- 不再允许在 YAML 中定义平台/播放器信息。

### 4.5 `OnlinePlayer`

- Markdown 中直接声明：
  ```md
  <OnlinePlayer type="netease" link="https://music.163.com/#/album?id=..." />
  <OnlinePlayer type="youtube" link="https://www.youtube.com/watch?v=..." />
  ```
- 属性：`type`（内置播放类型，必填）、`link`（必填 URL）、`label?`（可选显示名）。
- 仅支持播放/复杂嵌入类型：`netease`、`spotify`、`soundcloud`、`youtube`、`bilibili`、`apple_music`、`audio`。不再包含 `link`、`taobao` 等外链类型。
- 普通外链、购买链接、淘宝、Bandcamp、Diverse Direct 等使用 `<Button href="...">` 或 `<ButtonGroup>`；不再存在 `AlbumPlatform`、`PlatformLinks` 与 YAML links。
- 懒加载：`TabView` 活动面板内的 `OnlinePlayer` 在激活时自动加载；其余位置在用户交互/进入视口后加载；加载失败显示文字/链接回退。
- CSP：构建时扫描 Markdown 中的 `OnlinePlayer` 标签，按内置类型注册表收集 `frame-src` / `connect-src` / `media-src` 等写入 `synctrol-csp.json`；不再从 YAML 收集。

## 5. 调色板两处独立配置

- 全局主题配置 `palette`：站点“通常配置”，所有非专辑页使用。
- 每个 release 的 `content.yml` `palette`：专辑配置，必填；进入该 release 详情页时整站切换到该 4 色，离开恢复全局 `palette`。
- 运行时与 SSR：
  - 页面初始 HTML 的根变量/样式直接输出该页面生效的 palette，避免进入专辑页首帧闪色；
  - SPA 导航时更新 CSS 变量（建议立即切换或短过渡，滚动遮罩/侧幕/按钮/文字/边框全部随变量变化）；
  - 原型中出现的调色板面板仅为设计原型演示，最终网站不渲染调色板编辑 UI。
- 组件 CSS 只允许引用 palette 派生变量或由它们通过 `color-mix()` 派生的语义色，禁止写死 UI 颜色值。

## 6. 品牌资产

- `brand.logo`：社团完整 Logo 图片（图形 + 文字）作为透明蒙版图，渲染在侧幕顶部水平居中，使用 `highlight` 着色。
- `brand.textBrand`：首页左下 Text Brand 图片（`SYNCTROL` + 标语），透明蒙版图，使用 `highlight` 着色；不再由文字排版或旧 `home-logo` Markdown 生成。
- 专辑 `content.yml` 的 `logo`：专辑 Logo 图片（可带自身颜色，原样显示在右上角，不随 palette 重新着色）；缺省时回退为当前语言标题文字。
- 所有 logo/text brand 都按图片资源处理，通过资产管线输出 URL；`home-logo` Markdown formatter 与 `NewAlbumReleased` 组件删除。

## 7. 测试网站与抓取资产

用于实现验收的测试网站（实现计划中建立，如 `examples/showcase` 或独立 fixture 站点）：

- 站点品牌资产：
  - 社团 Logo 使用提供的 `微信图片_20261229005431_188_41.png`（处理成透明蒙版/所需尺寸）；
  - Text Brand 使用定稿生成的 `text-brand.png`；
  - 背景视频使用提供的 YOKU MV（同时可提供 GIF/封面帧作为降级与测试）。
- 测试专辑：从 CDCat 抓取 `https://cdcat.net/albums/259` 到 `250`（可用其 Markdown 端点 `https://cdcat.net/albums/{id}.md`，必要时用 OpenChamber 浏览器辅助处理动态页面/图片下载）：
  - 当前可用页面为 259、258、257、256、255、254、252、251（253、250 当前 404，抓取脚本跳过并记录警告）；共 8 张正好验证首页 7 + 1 入口。
  - 每张专辑的内容映射：title/artist/date/description/credits/description/discs/tracks/duration 等写入内容包；封面图片下载到包内 assets 作为 `artwork`/`cover`；
  - **所有测试专辑的 `backdrop` 直接使用其 cover 图片**；**专辑 Logo 不单独制作图片，直接使用专辑名称**（不填 `logo`，走标题回退）；
  - 每个专辑的 4 色调色板从封面图片取样生成（提取主色并派生 base/surface/accent/highlight，确保对比度可用）；抓取脚本/生成结果提交入库，便于复现。
  - 播放平台链接：网易云/Spotify/SoundCloud/YouTube/Bilibili/Apple Music 等映射为 `<OnlinePlayer>`；淘宝、Bandcamp、Dizzylab 等外链用 `<Button>`；不写入 YAML 平台定义。
  - 测试站点准备中英文内容/语言切换，首页展示 4 条新闻与关于正文、作品索引、专辑详情、新闻列表与普通页，覆盖所有新组件与新导航/背景/主题色行为。
  - 注意 CDCat 内容许可与内部测试用途限制；抓取脚本与生成文件注明来源。

## 8. 清理与移除清单

- 删除主题配置项及其实现：`defaultColorMode`、`topbarText`、`footbarText`、`featureFont`、`linkCloud`、`background`（provider 模块路径）、`sounds`、`music`、`platforms`（类型/加载策略配置）、`locales` 的路由 path 要求；不新增 `typography` 配置项。
- 删除音频相关全部逻辑：
  - `sounds` 交互音效：`SoundToggle.vue`、`src/client/sounds/*`、音效资源、存储、文案键 `soundOn/soundOff`、导航抑制逻辑、测试与 README 章节；
  - `music` 背景音乐：`MusicToggle.vue`、`src/client/music/*`（含 analyser/runtime/spectrum-channel）、音频资源、文案键 `musicOn/musicOff`、测试与 README 章节；
  - 主题音效/音乐顶栏控件不再存在。
- 删除背景提供者：`src/compiler/backgrounds/*`、`src/client/background/*`、`BackgroundSurface.vue`、虚拟模块、`IBackgroundHost`/`BackgroundRequest` 等类型、相关测试与文档；内置媒体背景层替代。
- 删除主题模式：ThemeMode 组件、亮色 token、切换存储/文案/测试；仅保留固定深色 + 兼容性假支持层。
- 删除 `linkCloud`：配置、`LinkCloud.vue`、样式、文档、测试。
- 删除旧语言路由：根语言路由页、locale 路由前缀、按语言页面/集合拆分、alternate 跳转、相关测试；保留标签/平台多语言字段中的 Multilanguage。
- 删除平台 YAML 契约：`definitions.yml` 的 `platforms`、`book.yml` 的 `album.links` / `gift.items[].links` / `album.covers`、`AlbumPlatform`、`PlatformLinks`、旧平台校验与 CSP-from-YAML 收集；改为 `OnlinePlayer` 与 `Button`。
- 删除组件：`AlbumArtwork`、`AlbumIdentity`、`AlbumCovers`、`AlbumPlatform`、`NewAlbumReleased`、`LinkCloud`、`SoundToggle`、`MusicToggle`、`ThemeMode`；旧 `HeaderBar`/`Navigation`/`SiteFooter` 结构重写为侧幕壳层，`NavDrawer` 适配；保留并重设计其他组件。
- 删除 `home-logo` formatter 与相关解析/测试；首页 markdown 仅作为 About 正文。
- 删除旧测试与文档断言：旧壳层/双栏/3px 边框/浅色模式/根路由/音频/平台 YAML 契约测试；更新 README、AGENTS 契约与发布测试。

## 9. 验收与测试

- 单测/契约测试覆盖：新配置 schema（移除项报错、palette 必填、background/brand 资产校验）、content.yml/book.yml 新字段、OnlinePlayer 渲染与 CSP 扫描、媒体背景类型检测、多语言页面数据与 meta、分语言 Sitemap/RSS、语言切换状态、调色板切换、歌词本/曲目/组件渲染。
- 构建产物质检：`npm test`、`npm run build`、`assert:build-artifacts`、`assert:pack`、`assert:exports`、`test:consumer-smoke` 全部通过；新增测试网站构建验收。
- 视觉检查以 `docs/prototypes/prototype.html`、`docs/prototypes/component-library.html` 为基准：桌面侧幕、移动抽屉、首页四模块、7+1 作品、4 条新闻、关于按钮、专辑背景/Logo/主题色切换、中英文切换、调色板两处独立配置、固定深色及兼容假支持。
- 可访问性：键盘焦点、动效减弱、加载失败回退、替代文本、aria 状态与对比度满足现有标准；语言切换更新 `lang` 与页面标题。

## 10. 非目标（YAGNI）

- 不实现主题色/字号/字重的用户界面或配置项（原型里的调节面板仅作设计参考）。
- 不恢复语言独立 URL、亮暗切换、音频功能、背景 provider、linkCloud、YAML 平台定义。
- 不改变现有内容文件命名（`content.yml`、`book.yml`、`{locale}.md`）之外的内容体系。
