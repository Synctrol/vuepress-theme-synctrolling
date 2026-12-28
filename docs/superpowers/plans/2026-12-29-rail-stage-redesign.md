# 侧幕舞台主题重设计 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `vuepress-theme-synctrolling` 整体迁移到方案 A「侧幕舞台」：新壳层与组件、单 URL 页内多语言、分语言 Sitemap、4 色双作用域调色板、媒体背景与 `OnlinePlayer`，并移除旧主题模式、音频、背景提供者与旧平台 YAML 契约。

**Architecture:** 编译期把每个内容包编译成单一 `PageEntity`（全部语言正文/视图数据与全语言 meta 都在页面数据中），客户端以本地语言状态切换渲染；主题内置侧幕壳层、媒体背景层、调色板 CSS 变量注入与页面模板（首页四模块 / 专辑顶部区域）。所有依赖均由主题内置，不再接受背景提供者、音频、字体/排版配置或 YAML 平台定义。

**Tech Stack:** TypeScript 5.7 NodeNext、Vue 3.5、VuePress 2.0.0-rc.24、Vite 6、Vitest 4、markdown-it 15、YAML。

**Spec:** `docs/superpowers/specs/2026-12-29-rail-stage-redesign-design.md`  
**Reference pages:** `docs/prototypes/index.html`、`docs/prototypes/prototype.html`、`docs/prototypes/component-library.html`

## Global Constraints

- `src/**` 内部 import 必须带 `.js` 后缀；Node.js `^20.9.0 || >=22.0.0`，Vue `^3.5.0`，VuePress `^2.0.0-rc.24`。
- 全站固定深色，所有 UI 颜色只能来自 4 色槽（`base/surface/accent/highlight`），语义色通过 `color-mix()`/透明度派生；封面与 Logo 图片资产保持自身颜色。
- Typography 不进入配置：固定 5 类角色（展示 119%/200、标题 120%/300、正文 120%/400、导航 140%/400、辅助 140%/600），最终像素/rem 值写入 `tokens.css` 并在 README 记录表格。
- 语言共用单一 URL，不使用 `/{locale}/`、`?lang=` 与根语言路由页；每页 `meta` 包含所有语言信息；Sitemap 输出 `sitemap.xml` 索引及 `sitemap.{locale}.xml`。
- 移除项必须真正删除（源码、类型、客户端、测试、文档、资源）：`defaultColorMode`、ThemeMode/亮色 token、`topbarText`、`footbarText`、`featureFont`、`linkCloud`、`sounds`（交互音效）、`music`（背景音乐/频谱）、`background` provider 模块、`platforms` 平台 YAML 契约、`AlbumArtwork`/`AlbumIdentity`/`AlbumCovers`/`AlbumPlatform`/`NewAlbumReleased`/`LinkCloud`。
- `OnlinePlayer` 只支持 `netease` / `spotify` / `soundcloud` / `youtube` / `bilibili` / `apple_music` / `audio`；普通外链用 `Button`，不再有 `link`/`taobao` 播放器类型。
- `book.yml` 移除 `album.covers`、`album.links`、`gift.items[].links`；`hint/logo/palette/backdrop` 在 release 的 `content.yml`；每个 release 的 `palette` 必填；`backdrop` 支持视频/GIF/图片，缺省回退 `artwork`；`logo` 缺省回退当前语言标题文字。
- `brand.logo` 与 `brand.textBrand` 为图片资产（透明蒙版，以 `highlight` 着色）；`background.src` / `backdrop` 为单一资源路径，按扩展名自动判定视频/GIF/图片。
- 原型/组件库网页必须随仓库保留：`docs/prototypes/index.html`、`prototype.html`、`component-library.html` 及 `assets/`。
- 所有任务遵循 TDD：先写失败测试、确认失败、最小实现、通过后提交。

## Review Focus

- **公共链接/AJAX**：旧平台链接、`AlbumPlatform` 与 `book.yml links` 被删除后，若 Markdown 仍含旧组件或 YAML 旧字段，构建应明确报错而非静默丢弃或产生空区域。
- **语言数据完整性**：某页缺失某语言 Markdown 时，该语言视图应回退 `mainLocale` 并标记 `isFallback`；meta 仍列出所有配置语言，语言切换不出现空白。
- **资源缺失/加载失败**：`background.src`、`backdrop`、`brand.logo`、`brand.textBrand`、`OnlinePlayer link` 加载失败或格式不支持时，页面保持可读、媒体层回退上一状态并只警告一次。
- **无 `window` 的 SSR/构建阶段**：媒体类型判定、颜色派生、多语言渲染、Sitemap 生成、CSP 扫描不得依赖浏览器 API；客户端挂载前初始 HTML 已带默认主语言内容与正确主题色。
- **旧配置/旧内容兼容错误**：出现已移除选项（如 `sounds`、`music`、`background` 字符串、`linkCloud`、`defaultColorMode`、`typography`）或旧 YAML 字段（`platforms`、`links`、`covers`）时，校验应给出明确失败诊断，禁止静默忽略。

---

## 文件结构总览

- `src/shared/options.ts` / `options-validation.ts` / `client-options.ts`：新主题选项（palette/brand/background、移除旧选项）。
- `src/shared/types.ts`：`Palette4`、`MediaBackground`、`MediaSourceType`、`PageMeta`、`LocalizedPageVariant`、`RenderUnit`；book 类型删 fields。
- `src/shared/background.ts`、`src/shared/messages.ts`、`src/shared/release/*`：删除 provider/音频/旧 link 类型，更新文案键。
- `src/compiler/manifest.ts`：release `content.yml` 新字段（hint/logo/palette/backdrop/path string）；未知字段报错。
- `src/compiler/book.ts`：删除 `links`、`covers` 解析与平台校验。
- `src/compiler/definitions.ts`：仅 tags；`platforms` 字段删除。
- `src/compiler/route-packages.ts`、`compile-content.ts`、`collection-routes.ts`、`detail-routes.ts`、`package-availability.ts`、`home-availability.ts`：按 PageEntity 单路由生成。
- `src/compiler/content/`（新增）：`markdown-to-render-units.ts`、`locale-content.ts`、`online-player-scan.ts`、`media-sources.ts`。
- `src/compiler/theme.ts`、`home/build-home-frontmatter.ts`、`release/inject-release-frontmatter.ts`、`news/attach-news-page-data.ts`、`page/attach-page-page-data.ts`、`seo/*`：页面数据、meta、月份/多语言视图、Sitemap/RSS。
- `src/compiler/feeds/sitemap.ts`：分语言 Sitemap + index。
- `src/compiler/assets/collect-package-refs.ts`、`theme-pipeline.ts`：收集 logo/backdrop/artwork/background/brand 资产。
- `src/compiler/platforms/*`、`src/platforms/*`：删除 YAML 平台校验；新增 OnlinePlayer 类型注册表与 CSP 扫描。
- `src/client/config.ts`、`layouts/Layout.vue`、`components/Shell/*`、`components/OnlinePlayer.vue`、`components/MediaBackground.vue`、`components/Home/*`、`components/release/*`、`components/LocaleContent.vue`。
- `src/client/styles/tokens.css`、`shell.css`、`release.css`、`news.css`、`article.css`、`typography.css`（新）：按组件库重写。
- `scripts/scrape-cdcat.mjs`、`examples/showcase/`（新）：测试网站抓取与内容。
- `docs/prototypes/*`（已创建）：最终原型与组件库网页。

---

### Task 1: 主题选项与客户端选项重构

**Files:**
- Modify: `src/shared/options.ts`, `src/shared/options-validation.ts`, `src/shared/client-options.ts`
- Test: `tests/shared/options.test.ts`, `tests/shared/client-options.test.ts`

**Interfaces:**
- Consumes: 无
- Produces: `Palette4 { base: string; surface: string; accent: string; highlight: string }`；`MediaBackgroundConfig { src: string; credits?: Multilanguage }`；`BrandOptions { logo: string; textBrand: string }`；`SynctrolThemeOptions` 新增必填 `palette`、`brand`、`background`，移除 `defaultColorMode/topbarText/footbarText/featureFont/linkCloud/background(provider string)/sounds/music/platforms`；`ResolvedSynctrolThemeOptions` 对应新字段；`LocaleOptions` 去掉路由路径依赖（保留 `lang/label/messages?/dateFormat?`）。

- [ ] Step 1: 在 `tests/shared/options.test.ts` 写失败测试：合法最小配置解析出默认/给定 palette、brand、background；`palette` 必须四键均为合法 hex；`background.src` 非空且按扩展名判定类型；`brand.logo/textBrand` 非空；旧选项 `defaultColorMode/linkCloud/sounds/music/featureFont/topbarText/footbarText/platforms` 与 `background` 字符串（旧 provider）均抛明确错误；`typography` 未知字段报错。
- [ ] Step 2: 运行 `npx vitest run tests/shared/options.test.ts tests/shared/client-options.test.ts`，确认失败。
- [ ] Step 3: 在 `options.ts` 定义并解析新类型/默认值（`palette`/`brand`/`background` 进入 resolved 与 client options；`background.credits` Multilanguage）；`options-validation.ts` 增加颜色格式、路径、移除项诊断；`client-options.ts` 仅输出客户端需要的 `mainLocale/locales/palette/brand/background/messages/navigation` 等。
- [ ] Step 4: 重跑测试确认通过；更新 `tests/client/config.test.ts` 等受影响类型断言。
- [ ] Step 5: Commit `feat(options): add palette brand background and remove legacy options`。

### Task 2: 内容清单、book.yml、definitions 与资产收集

**Files:**
- Modify: `src/compiler/manifest.ts`, `src/compiler/book.ts`, `src/compiler/definitions.ts`, `src/compiler/assets/collect-package-refs.ts`, `src/compiler/assets/global-pipeline.ts`, `src/shared/types.ts`, `src/compiler/compile-content.ts`
- Test: `tests/compiler/manifest.test.ts`, `tests/compiler/book-album.test.ts`, `tests/compiler/book-gift.test.ts`, `tests/compiler/definitions.test.ts`, 新增 `tests/compiler/assets/palette-media-refs.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `Palette4`、`MediaBackgroundConfig`
- Produces: `ReleaseManifest` 新增 `hint?: Multilanguage`、`logo?: AssetPath`、`palette: Palette4`、`backdrop?: AssetPath`；`path` 仅为 `string`；`ContentDefinitions = { tags: Record<string, TagDefinition> }`；book 仅含 album discs / gift item covers；`collectPackageDeclaredPaths` 收集 `artwork/cover/logo/backdrop` 与 gift covers。

- [ ] Step 1: 写失败测试：
  - release `content.yml` 接受 `hint/logo/palette/backdrop`；缺 `palette`、非法颜色、非字符串 path、`path` 使用语言 map → 对应诊断错误。
  - `book.yml` 含 `album.links` / `album.covers` / `gift.items[].links` → `UNKNOWN_FIELD`；合法 album discs/credits/gift covers 仍通过。
  - `definitions.yml` 含 `platforms` → 明确错误；只含 `tags` 通过。
  - 资产声明收集返回 `artwork/cover/logo/backdrop` 及 gift covers 路径，并去重。
- [ ] Step 2: 运行上述测试确认失败。
- [ ] Step 3: 实现 `manifest.ts` 字段校验（palette helper 复用 options-validation 颜色校验）、`book.ts` 删除 links/covers/平台解析、`definitions.ts` 删除 platforms、`collect-package-refs.ts` 更新收集；`compile-content.ts` 同步移除 `book.links` 相关类型字段。
- [ ] Step 4: 运行测试通过。
- [ ] Step 5: Commit `feat(compiler): move release presentation fields and drop yaml platforms`。

### Task 3: 单 URL 页面实体、路由与语言变体编译

**Files:**
- Modify: `src/compiler/route-packages.ts`, `src/compiler/compile-content.ts`, `src/compiler/collection-routes.ts`, `src/compiler/detail-routes.ts`, `src/compiler/detail-routes.ts`, `src/compiler/package-availability.ts`, `src/compiler/home-availability.ts`, `src/compiler/locale-markdown.ts`, `src/compiler/root-router-html.ts`（删除/停用）
- Create: `src/compiler/content/markdown-to-render-units.ts`, `src/compiler/content/locale-content.ts`, `src/shared/render-unit.ts`
- Test: `tests/compiler/detail-routes.test.ts`, `tests/compiler/collection-routes.test.ts`, `tests/compiler/compile-content.test.ts`, `tests/compiler/home-availability.test.ts`, `tests/compiler/root-router-html.test.ts`（删除/替换），新增 `tests/compiler/content/markdown-render-units.test.ts`

**Interfaces:**
- Consumes: Task 2 manifest/book 类型
- Produces: 路由不含 locale 前缀；每个内容包一个页面、一个 `PageEntity`；`CompiledPageEntity` 同路径包含 `locales` 变体；`RenderUnit` 定义（`heading/paragraph/text/list/blockquote/code/hr/image/component` 等）；`compileMarkdownToRenderUnits(markdown: string, context): RenderUnit[]`；缺失非主语言正文回退主语言并标记 `fallback`；Home 全站唯一（不再按 locale 要求多个 Home）。

- [ ] Step 1: 写失败测试：
  - 一个 release/news/page 生成一个路由（`/releases/foo/` 而非 `/zh/...` 与 `/en/...`），主/非主语言数据都在同一实体；缺英文 md 仍生成 en 变体且 `isFallback: true`。
  - 体积测试：两个 Home 包报错（全站只能一个 Home），不再按语言计数。
  - `markdown-to-render-units` 将段落/标题/列表/引用/图片/代码/自定义组件标签解析成稳定 AST（快照），并能保留组件 props 供 `LocaleContent` 渲染。
  - 根路由器不再生成；旧 `/zh/`、`/en/` 路径断言移除。
- [ ] Step 2: 运行测试确认失败。
- [ ] Step 3: 实现页面实体编译与单 URL 路由、单一 Home 校验、语言变体 fallback、Markdown → `RenderUnit` 编译器（自定义组件标签解析并与组件名映射）；删除/停用 root router 输出及相关文件。
- [ ] Step 4: 运行编译器测试通过。
- [ ] Step 5: Commit `feat(compiler): single-url localized page entities`。

### Task 4: 全语言 Meta、页面数据与分语言 Sitemap / RSS

**Files:**
- Modify: `src/compiler/theme.ts`, `src/compiler/home/build-home-frontmatter.ts`, `src/compiler/release/inject-release-frontmatter.ts`, `src/compiler/news/attach-news-page-data.ts`, `src/compiler/page/attach-page-page-data.ts`, `src/compiler/news/build-news-list-items.ts`, `src/compiler/release/list-model.ts`, `src/compiler/seo/*`, `src/compiler/feeds/sitemap.ts`, `src/compiler/feeds/rss.ts`, `src/shared/seo/types.ts`, `src/shared/types/news.ts`
- Test: `tests/compiler/build-site.test.ts`, `tests/compiler/theme.integration.test.ts`, `tests/compiler/seo/*`, 新增 `tests/compiler/feeds/sitemap-locales.test.ts`、`tests/compiler/meta-locales.test.ts`、`tests/compiler/home-data.test.ts`

**Interfaces:**
- Consumes: Task 3 的页面实体/语言变体与 `RenderUnit`
- Produces: `SynctrolPageData`（`meta: PageMeta`、`locales: Record<LocaleKey, LocalizedPageVariant>`、`palette`、`brand`、`background`、`album?`）；`buildHomeFrontmatterForPage` 输出首页数据（latestRelease、7 张最近作品 + 第 8 张为全部作品入口、4 条新闻、releases/news 索引 href、About units）；`emitLocalizedSitemaps` 输出 `sitemap.xml` + `sitemap.{locale}.xml`；RSS 输出 `rss.{locale}.xml`；head 输出主语言 meta + `og:locale:alternate` + 所有语言 alternate 信息。

- [ ] Step 1: 写失败测试：
  - 页面 `frontmatter.synctrol.meta.locales` 含全部配置语言 title/description/lang/isFallback；`locales` 含每种语言正文 `RenderUnit[]` 与视图数据。
  - Home 数据：作品按日期倒序取最多 8 张，前 7 张 `href=detail`，第 8 张 `href=releasesIndex` 且 `isAllReleasesEntry=true`；不足 8 张仍让最后一张为入口；新闻取最多 4 条；无索引页时不生成死链。
  - Sitemap：生成 `sitemap.xml`（列出 `sitemap.zh.xml`/`sitemap.en.xml`）与每个 locale 的 URL set；排除草稿；`feeds.sitemap:false` 全部关闭；默认语言 URL 为干净路径，所有语言 sitemap 的 `loc` 为同一批页面路径；RSS 生成 `rss.{locale}.xml`。
- [ ] Step 2: 运行测试失败确认。
- [ ] Step 3: 实现页面数据/meta 注入、跨语言集合视图生成、本地化 Home 视图与 About 正文、分语言 Sitemap/RSS、head meta 输出（去掉旧 locale 路由 alternate）。
- [ ] Step 4: 运行测试通过；更新相关旧集成测试期望。
- [ ] Step 5: Commit `feat(compiler): localized meta and per-locale sitemaps`。

### Task 5: `OnlinePlayer` 与 CSP 扫描、移除 YAML 平台体系

**Files:**
- Create: `src/platforms/online-player.ts`、`src/platforms/online-player-types.ts`、`src/client/components/OnlinePlayer.vue`、`src/compiler/content/online-player-scan.ts`
- Modify: `src/client/config.ts`, `src/platforms/registry.ts`、`src/platforms/collect-csp.ts`、`src/compiler/platforms/collect-visible-platform-entries.ts`、`src/compiler/platforms/write-csp-artifact.ts`、`src/compiler/platform-entry.ts`（删除/重写）、`src/client/components/platforms/*`（内部 renderer 复用）
- Test: `tests/platforms/online-player.test.ts`（新）、`tests/platforms/collect-csp.test.ts`、`tests/platforms/registry.test.ts`（重写/删旧）、`tests/compiler/platform-entry.test.ts`（删/替换）、新增 `tests/compiler/content/online-player-scan.test.ts`

**Interfaces:**
- Consumes: Task 3 的 `RenderUnit`/组件解析
- Produces: `ONLINE_PLAYER_TYPES = ['netease','spotify','soundcloud','youtube','bilibili','apple_music','audio'] as const`；`resolveOnlinePlayer(type, link, label?)` 返回 `{ mode:'iframe'|'audio'|'fallback', src, cspOrigins, title }`；`scanOnlinePlayers(units: RenderUnit[]): Array<{ type: string; link: string }>`；`OnlinePlayer` Vue 组件 props `{ type: string; link: string; label?: string }`，懒加载与失败回退；CSP 从扫描结果生成 `frame-src/media-src/connect-src`。

- [ ] Step 1: 写失败测试：各内置播放类型解析 URL/iframe/audio 来源与 CSP origins；不支持类型与缺 `link` 产生诊断/回退；`link`、`taobao` 不再被接受为播放器类型；扫描 Markdown RenderUnit 中 `OnlinePlayer` 组件并生成 CSP（含 youtube/bilibili/spotify/soundcloud/netease/apple music 域名与 audio media-src）；旧 YAML `definitions.platforms` 相关代码路径删除。
- [ ] Step 2: 运行测试确认失败。
- [ ] Step 3: 实现 `OnlinePlayer` 类型注册表/解析器、客户端组件（点击激活、TabPanel 激活自动加载、失败警告一次并显示文字回退链接）、Markdown 组件注册；改 CSP 收集链为扫描 RenderUnit；删除 `AlbumPlatform`/`PlatformLinks` 及 YAML 平台校验/收集旧文件。
- [ ] Step 4: 运行测试通过。
- [ ] Step 5: Commit `feat: replace yaml platforms with OnlinePlayer component`。

### Task 6: 媒体背景层与背景提供者移除

**Files:**
- Create: `src/client/components/MediaBackground.vue`、`src/client/media/background.ts`、`src/client/media/type.ts`、`src/client/styles/background.css`
- Modify: `src/client/layouts/Layout.vue`、`src/client/config.ts`、`src/compiler/theme.ts`
- Delete: `src/compiler/backgrounds/*`、`src/client/background/*`、`src/client/background/BackgroundSurface.vue`、豁免相关测试文件
- Test: `tests/client/media/background.test.ts`（新）、`tests/client/media/media-background.test.ts`（新）；删除 `tests/client/background/*`、`tests/compiler/backgrounds/*`

**Interfaces:**
- Consumes: Task 1 的 `background`、Task 2/4 的 `album.backdrop`/页面背景数据
- Produces: `detectMediaKind(src: string): 'video'|'gif'|'image'`；`MediaBackground.vue` props `{ background: MediaBackgroundData; albumBackdrop?: string; isAlbum: boolean; reducedMotion: boolean }`；全局背景 `<video>`/`<img>` 常驻；专辑叠层淡入/淡出/交叉淡化；固定滚动遮罩层（首页首屏内随滚动由浅到深（独立滚轮/滚动监听），超过一屏保持固定；其他页面恒定深度）。

- [ ] Step 1: 写失败测试：扩展名判定（mp4/webm、gif、png/jpg/webp/avif）；扩展名未知返回错误或默认 image 并有诊断；专辑媒体切换状态机（进入/离开/专辑间/加载失败/reducedMotion）；滚动遮罩函数 `computeVeilDepth({ page, scrollTop, viewportHeight })` 首页在 0..viewportHeight 从浅到深、超过后保持，非首页恒定；不再存在 `IBackgroundHost`/`src/client/background` 引用。
- [ ] Step 2: 运行测试确认失败。
- [ ] Step 3: 实现媒体背景层、扩展名检测、布局接入、发布固定遮罩层、删除 provider 虚拟模块/vite 插件/类型/测试/文档；更新 `Layout.vue` 不再渲染 `BackgroundSurface`。
- [ ] Step 4: 运行测试通过，`grep` 确认无 background provider 残留导入。
- [ ] Step 5: Commit `feat: replace background provider with media background layer`。

### Task 7: 调色板、固定深色与 Typography 令牌

**Files:**
- Modify/Create: `src/client/styles/tokens.css`、`src/client/styles/typography.css`（新）、`src/client/color-mode/*`（精简为固定深色 + 兼容层）、`src/client/components/Shell/ThemeBoot`/`ThemeMode.vue`（删除）
- Modify: `src/client/layouts/Layout.vue`, `src/client/composables/useColorMode.ts`, `src/client/config.ts`
- Test: `tests/client/tokens.test.ts`、新增 `tests/client/styles/typography.test.ts`、`tests/client/theme-compat.test.ts`

**Interfaces:**
- Consumes: Task 1 palette/locales；Task 4 页面数据 palette
- Produces: `applyPaletteVars(el, palette): void`（写入 `--syn-color-base` 等与 rgb 三元组）；CSS 令牌全部由 4 色槽派生；固定深色兼容层（`color-scheme: dark`、`@media (prefers-color-scheme: light/dark)` 同色值、`data-theme="dark"` 固定）；硬编码 typography 角色字号/字重 token（展示 119/200、标题 120/300、正文 120/400、导航 140/400、辅助 140/600，最终像素/rem 表落到 tokens/comments/README）；无 `[data-theme=light]` 配色与 ThemeMode 组件。

- [ ] Step 1: 写失败测试：
  - tokens 中 UI 颜色声明只引用 palette 变量，不出现独立浅色 token/硬编码颜色（允许封面资产样式例外）。
  - `applyPaletteVars` 输出 4 色及派生 rgb 变量；SSR 页面根样式可输出专辑 palette。
  - typography token 测试：5 个角色对应字号/字重固定值、无 `typography` 主题选项引用。
  - 兼容测试：渲染后 `data-theme=dark` 固定，`prefers-color-scheme: light` 下无颜色变化；源码无 ThemeMode/ThemeCycle 残留。
- [ ] Step 2: 运行测试确认失败。
- [ ] Step 3: 重写 tokens/typography、固定深色兼容层、删除颜色切换逻辑与组件及旧测试；更新 `client-options` 不再传 `defaultColorMode`。
- [ ] Step 4: 运行测试通过。
- [ ] Step 5: Commit `feat(styles): four-color palette and hardcoded typography tokens`。

### Task 8: 侧幕壳层、品牌图片与导航/语言标签

**Files:**
- Create: `src/client/components/shell/SideRail.vue`, `SiteBrand.vue`, `LanguageTag.vue`, `MobileHeader.vue`, `RailNav.vue`
- Rewrite: `src/client/components/ShellLayout.vue`、`src/client/components/NavDrawer.vue`、`src/client/components/LanguageSwitcher.vue`（并入 LanguageTag）
- Delete: `HeaderBar.vue`, `Navigation.vue`, `SiteFooter.vue`, `LinkCloud.vue`, `SoundToggle.vue`, `MusicToggle.vue`, `ThemeMode.vue`, `SocialLinks.vue`（图并入 SideRail 或保留重写）
- Modify: `src/client/config.ts`（组件注册）、`src/client/styles/shell.css`
- Test: `tests/client/components/shell.test.ts`（新/重写）、`tests/client/components/language-switcher.test.ts`、`tests/client/styles/shell-css.test.ts`

**Interfaces:**
- Consumes: Task 1 brand/locales/palette；Task 4 语言状态/页面数据；Task 7 tokens
- Produces: `useLocale()`（`locale`, `setLocale`, `messages`, 保存语言偏好、更新 `<html lang>`/document meta）；`SideRail` 桌面固定右侧 240px（60% 半透明 + blur），移动抽屉复用的导航/社媒/语言标签；`SiteBrand` 渲染 `brand.logo` 蒙版图（居中侧幕顶部，highlight 着色）；`LanguageTag` 图标+当前语言文字、无边框无底色，点击按配置语言切换（2 语言直接切换，>2 语言弹出列表）；移动端顶部条（Logo + 汉堡）与焦点陷阱/ESC/滚动锁定。

- [ ] Step 1: 写失败测试：
  - 渲染 ShellLayout 含 SideRail + SiteBrand + LanguageTag，不含 HeaderBar/Navigation/SiteFooter/LinkCloud/音量/主题按钮；移动端菜单按钮与抽屉可打开关闭、焦点归位。
  - 语言标签点击切换 locale、更新页面标题/`html lang`/保存偏好；`LanguageSwitcher` 旧 URL 跳转断言删除。
  - 外部导航链接与内部同 class/样式，仅追加 `↗`；当前项 aria-current 与激活样式；无数字小标。
  - 侧幕分割线 80px 右对齐、语言标签无边框无背景 CSS 断言。
- [ ] Step 2: 运行测试失败确认。
- [ ] Step 3: 实现 `useLocale` 语言状态（共享 provide/inject；初始 已保存→浏览器→mainLocale；切换同步所有 locale 数据与 meta），新壳层组件与样式，删除旧组件与样式。
- [ ] Step 4: 运行测试通过。
- [ ] Step 5: Commit `feat(shell): rail stage shell with language tag and image brand`。

### Task 9: 页面模板：首页四模块、专辑顶部、品牌图片与背景叠层

**Files:**
- Create: `src/client/components/home/HomeHero.vue`, `LatestReleaseCard.vue`, `HomeReleases.vue`, `HomeNews.vue`, `HomeAbout.vue`
- Create: `src/client/components/release/AlbumPageHero.vue`, `AlbumBrandSlot.vue`
- Modify: `src/client/layouts/Layout.vue`, `src/client/layouts/ReleaseDetail.vue`, `src/client/components/ReleaseIndex.vue`, `News*`, `PageDetailLayout.vue`, `ArticleMeta.vue`, `NotFoundView.vue`
- Delete: `src/client/components/home/NewAlbumReleased.vue`, `release/AlbumArtwork.vue`, `release/AlbumIdentity.vue`, `release/AlbumCovers.vue`, `release/AlbumPlatform.vue`
- Test: `tests/client/home/*`（重写/新）、`tests/client/release/*`、`tests/client/layouts/*`、`tests/client/components/brand-swap.test.ts`

**Interfaces:**
- Consumes: Task 4 的 home 数据与本地化视图；Task 6 的 MediaBackground；Task 7 调色板；Task 8 useLocale/SiteBrand
- Produces: 首页四模块组件（欢迎区含 downloadable/inline 背景署名、Text Brand 蒙版图、最新作品卡片：贴边封面、单语言标签、日期、右下角 SVG 箭头；作品 7+1 网格只显示名称；新闻 4 条 hover 14px 内边距与底部唯一 All News；About 正文 + CTA）；`AlbumPageHero` 模板组装（封面、本地化标题、`hint`、专辑 Logo 图片或标题回退），专辑导航时 CSS palette/brand/backdrop 状态同步；页面内隐藏旧组件注册与引用。

- [ ] Step 1: 写失败测试：
  - Home 渲染四模块且满屏高度 class/结构；只有当前语言标签文本（无 `Latest Release / 最新作品` 双语）；作品 7+1 入口 href、最多 8 格的空态；新闻 4 条 + 唯一 allNews 链接。
  - Album 页模板渲染 `hint`（不重复标题）、专辑 Logo（图片优先/标题文字回退）、背景媒体；进入/离开专辑时 palette、brand 和 backdrop 状态切换（含 reducedMotion/加载失败）。
  - Text Brand 是 `brand.textBrand` 图片蒙版（非文本节点）；旧组件名不再注册/渲染。
  - 所有旧组件导入/快照测试移除。
- [ ] Step 2: 运行测试确认失败。
- [ ] Step 3: 实现模板组件、语言切换驱动所有本地化视图/正文渲染（`LocaleContent` 渲染 `RenderUnit[]`、可交互组件挂载）、调色板/品牌/背景过渡；删除旧组件与注册。
- [ ] Step 4: 运行测试通过。
- [ ] Step 5: Commit `feat: home four modules and album template hero`。

### Task 10: 组件库样式落地（Markdown 组件与文章/新闻页）

**Files:**
- Rewrite: `src/client/components/Button.vue`, `ButtonGroup.vue`, `Box.vue`, `Notice.vue`, `Accordion.vue`, `Divider.vue`, `Figure.vue`, `Tabs/Release`（TabView/TabPanel/AlbumTracklist/AlbumCredit/GiftItem）
- Modify: `ContentColumn.vue`, `ContentCover.vue`, `ArticleMeta.vue`, `DraftBadge.vue`, `TranslationUnavailableBadge.vue`, `NewsList*.vue`, `PaginationNav.vue`, `styles/shell.css`, `release.css`, `news.css`, `article.css`
- Create: `src/client/components/LocaleContent.vue`
- Test: `tests/client/components/*` 更新/新增、`tests/client/styles/*`

**Interfaces:**
- Consumes: Task 3/4 `RenderUnit`/本地化视图；Task 5 OnlinePlayer；Task 7 tokens
- Produces: 所有 Markdown 组件新 DOM/类名/CSS：Button 内箭头 SVG 垂直居中；Badges 共享同一基类规格仅颜色不同；Pagination `PREV`/`NEXT`；News hover 背景 + 左右 14px 内边距；Tabs 下划线；Notice 3 类型（颜色由 palette 混合）；Accordion `<details>`/button 可访问；文章正文样式；LocaleContent 根据当前 locale 渲染对应正文与组件。

- [ ] Step 1: 写失败测试：上述各组件结构与 CSS 断言；Badge 参数共享（尺寸/内边距/字号/字重/边宽一致）；OnlinePlayer 在 TabPanel 激活时加载；LocaleContent 切换 locale 替换正文并保持组件上下文；旧样式断言更新。
- [ ] Step 2: 运行测试确认失败。
- [ ] Step 3: 按 `docs/prototypes/component-library.html` 改写组件模板与样式，移除 3px 边框/旧布局/旧颜色；清理旧 CSS 与组件导出。
- [ ] Step 4: 运行测试通过。
- [ ] Step 5: Commit `feat(ui): restyle markdown components to component library`。

### Task 11: 清理音频、旧主题模式与旧文档契约

**Files:**
- Delete: `src/client/sounds/*`, `src/client/music/*`, `src/client/components/SoundToggle.vue`, `src/client/components/MusicToggle.vue`, `src/client/color-mode/*`（旧切换部分）, 资源/测试（`tests/client/sounds/*`、`tests/client/music/*`、`tests/client/background/*` 等已删/清理）
- Modify: `src/shared/options.ts`, `src/shared/client-options.ts`, `src/shared/messages.ts`, `src/shared/types.ts`, `src/client/config.ts`, `src/shared/background.ts`（删）
- Test: `tests/shared/messages.test.ts`、`tests/shared/sounds-options.test.ts`（删除/改为拒绝）、`tests/shared/music-options.test.ts`（删除/改为拒绝）、`tests/shared/client-options.test.ts`

**Interfaces:**
- Consumes: Task 1/5/6/7 的移除决策
- Produces: 主题无任何音效/音乐/背景 provider/ThemeMode 运行时代码与依赖；`LocaleMessages` 删除 `soundOn/soundOff/musicOn/musicOff`；旧选项出现在配置时报错；移除旧资源与文档条目。

- [ ] Step 1: 写失败/回归测试：旧 `sounds/music` 选项被拒绝；源码/公开导出无 `src/client/sounds`、`src/client/music`、`BackgroundReactiveContext`、`spectrum`；messages 无音频键；构建产物不包含音频资源。
- [ ] Step 2: 运行测试确认失败。
- [ ] Step 3: 删除音频源码/资源/测试/消息键/选项解析；删除残留 provider 与旧主题模式文件；更新公开类型导出。
- [ ] Step 4: 运行测试通过。
- [ ] Step 5: Commit `chore: remove audio theme features and legacy options`。

### Task 12: 文档、发布契约与旧测试清理

**Files:**
- Modify: `README.md`, `AGENTS.md`, `tests/publish/readme.test.ts`, `tests/publish/theme-docs.test.ts`, `tests/publish/package-json.test.ts`, `tests/publish/changelog.test.ts`, `tests/package-contract.test.ts`, `tests/public-exports.test.ts`
- Update: `tests/fixtures/sites/consumer-smoke/*` 以满足新契约（或按 Task 13 重建 showcase）

**Interfaces:**
- Consumes: Task 1-11 最终 API/内容格式
- Produces: README（中文作者文档，不提及 AGENTS/内部计划）完整说明新配置、内容格式、`OnlinePlayer`、测试网站/原型页；AGENTS 更新主题契约与移除清单；发布测试锁定新文档与导出。

- [ ] Step 1: 写/更新发布测试断言（README 不含旧选项/旧组件/旧路由说明，包含新 palettes、brand、background、OnlinePlayer、Typography 表；AGENTS 同步约束；公开导出匹配）。
- [ ] Step 2: 运行失败确认。
- [ ] Step 3: 重写 README/AGENTS 相关章节，删除废弃契约与示例，加入原型/组件库页面路径；更新 smoke fixture 或标注由 Task 13 重建。
- [ ] Step 4: 运行 `tests/publish/*` 与 `tests/public-exports.test.ts` 通过。
- [ ] Step 5: Commit `docs: rewrite theme contract for rail stage redesign`。

### Task 13: 测试网站、CDCat 抓取与资产落地

**Files:**
- Create: `scripts/scrape-cdcat.mjs`
- Create: `examples/showcase/`（VuePress 站点：`.vuepress/config.ts`、`content/...`、`.vuepress/public/media/...`、`.vuepress/assets/...`、package.json/README）
- Copy assets: 背景 YOKU 视频、Logo 提供的 PNG（处理为透明蒙版/合适尺寸）、`docs/prototypes/assets/text-brand.png`
- Test: `tests/showcase/showcase-content.test.ts`（内容/资产声明/抓取产物验证）、`scripts/assert-showcase-build.mjs`（或复用 build 检查）
- Scripts: `package.json` 增加 `build:showcase` / `test:showcase`（不打包进 npm）

**Interfaces:**
- Consumes: Task 1-12 的配置/内容/组件/构建
- Produces: `scrape-cdcat.mjs` 使用 `https://cdcat.net/albums/{id}.md`（259→250；缺失 253/250 跳过并记录）抓取 title/artist/date/desc/credits/discs/tracks/duration/links/cover URL；下载 cover 作为 `artwork`/`cover`/`backdrop`；从封面提取 4 色（主色分桶/中位切分）生成 `content.yml palette`；生成所有语言 md（en/zh 可保留原文或简明翻译）、`OnlinePlayer` 平台组件（netease/spotify/soundcloud/youtube/bilibili/apple_music）与 `Button` 外链；不写 `logo` 字段（使用标题回退）；生成 8 个可用专辑、首页 4 条新闻/About/普通页与中英文文案。

- [ ] Step 1: 写失败测试：scrape 函数对样本 markdown 输出合法 content 结构与 palette；缺失页面跳过；生成的 8 个 release content.yml 通过 manifest/palette/backdrop 校验；showcase 配置含 `background.src`、`brand.logo/textBrand`、`palette`；首页数据 7+1、4 新闻；无 YAML 平台/links。
- [ ] Step 2: 运行测试失败确认。
- [ ] Step 3: 实现抓取脚本并在本机抓取 8 张可用专辑；复制给定视频/处理 Logo/TextBrand；生成 showcase 内容与英文/中文页面；配置 VuePress 新主题。
- [ ] Step 4: 运行 `npm run build:showcase` + 测试通过；用浏览器打开构建产物检查原型要求的视觉行为（样式/动效/语言切换/调色板/背景）。
- [ ] Step 5: Commit `feat(showcase): build test site with cdcat albums and assets`。

### Task 14: 最终整合验证

**Files:**
- Modify: 仅修复验证中发现的遗留引用（不得引入新功能）
- Test: 全量

**Interfaces:**
- Consumes: 全部前置任务
- Produces: 可发布主题 + 参考网页 + showcase 构建验收

- [ ] Step 1: 全局搜索确认移除项无残留：`rg "sounds|music|MusicToggle|SoundToggle|ThemeMode|defaultColorMode|linkCloud|IBackgroundHost|BackgroundSurface|AlbumCovers|AlbumArtwork|AlbumIdentity|AlbumPlatform|NewAlbumReleased|home-logo|definition.*platform"` 仅允许出现在“拒绝/迁移测试”与 changelog/docs 说明中。
- [ ] Step 2: 运行 `npm test`；运行 `npm run build`；运行 `npm run assert:build-artifacts`、`npm run assert:pack`、`npm run assert:exports`、`npm run test:consumer-smoke`、`npm run build:showcase`、`npm run test:showcase`，全部通过。
- [ ] Step 3: 将本地测试站点构建打开，对照 `docs/prototypes/prototype.html` 与 `component-library.html` 逐项检查：侧幕 240px/60% 透明、首页四模块满屏、7+1 作品、4 新闻、关于 CTA、专辑背景淡入/恢复、专辑 Logo/标题回退与右上位置、双作用域调色板、页内中英切换与 meta、固定深色+兼容层、无音频/主题开关/链接云。
- [ ] Step 4: 修复验证问题并重跑全部验证；提交最终 `chore: verify redesign implementation`。

---

## Self-Review 记录（计划写作时）

- Spec 覆盖：视觉/壳层（Task 7-10）、首页四模块（Task 9）、专辑模板与双调色板/背景/Logo（Task 6/7/9）、单 URL 多语言与 meta/分语言 Sitemap/RSS（Task 3/4/8）、OnlinePlayer 与删除 YAML 平台（Task 5）、配置/内容 schema（Task 1/2）、Type/字重硬编码（Task 7）、清理音频/主题模式/Provider/LinkCloud/旧组件（Task 6/11/12）、测试网站与资产抓取（Task 13）、参考网页与验证（Spec/原型已提交 + Task 14）。
- 类型一致性：`Palette4`/`MediaBackgroundConfig`/`RenderUnit`/`PageMeta`/`LocalizedPageVariant`/`OnlinePlayer` 类型在 Task 1-9 中按同名定义引用；`useLocale`、`MediaBackground`、`AlbumPageHero`/`Home*` 名称在计划中唯一。
- Review Focus 对应测试：公共外链/旧组件由 Task 2/5/9/10 测试覆盖；语言 fallback 由 Task 3/4 覆盖；资源失败/媒体回退由 Task 6/9 覆盖；SSR 无 window 由 Task 4/6/7 覆盖；旧配置/旧 YAML 拒绝由 Task 1/2/11 覆盖。
