# AGENTS

本文件给编码代理与维护者：说明项目如何开发、代码与样式规范、验证方式，以及必须保持的当前主题契约。

面向站点作者的安装、配置、部署与内容模型说明在 `INSTRUCTION.md`；`README.md` 只保留内部使用声明、Synctrol Logo 与 `INSTRUCTION.md` 链接。`README.md` 与 `INSTRUCTION.md` 都不得提及本文件、任何 AGENTS 文件或「权威参考」之类表述。

## 项目定位

- 本项目是 Synctrol 内部使用的 VuePress 2 主题 npm 包，不是站点；不要把本仓库的构建产物当作官网部署。
- 当前包版本以 `package.json` 为准；面向消费端的使用契约见 `INSTRUCTION.md`。
- 运行时要求：Node.js `^20.9.0 || >=22.0.0`、Vue `^3.5.0`、VuePress `^2.0.0-rc.24`。
- 视觉系统为固定深色「侧幕舞台」：桌面右侧 `240px` 侧幕、移动端顶栏与全屏抽屉、四色调色板、硬编码排版角色与直角几何。不要新增配色、圆角、断点、壳层几何或展示字体的自由配置项。

## 技术栈与目录

TypeScript（NodeNext ESM）+ Vue 3 `<script setup>` + VuePress 2 + markdown-it + yaml + Vite + Vitest（client 用 happy-dom，node 用默认 node 环境）。

| 路径 | 职责 |
| --- | --- |
| `src/shared/` | 主题选项类型与校验、内容/Book 类型、调色板、媒体类型、多语言、页面数据、RenderUnit、消息文案、OnlinePlayer URL 解析 |
| `src/compiler/content/` | Markdown 与自定义组件解析/校验、`content/footer/<locale>.md` 加载、RenderUnit 编译、链接与资源改写、页面数据组装 |
| `src/compiler/assets/` | 内容包与全局资源哈希管线、语义角色缩放/缩略图与 `synctrol-assets.json` 清单、Markdown 资源提取、旧 public 镜像检查 |
| `src/compiler/seo/`、`src/compiler/feeds/` | canonical/Open Graph/hreflang/JSON-LD、分语言 sitemap 与 RSS |
| `src/compiler/theme.ts` | VuePress 主题入口：编译内容、生成页面数据、写入 SEO/feeds、`synctrol-csp.json` 与 `synctrol-assets.json` |
| `src/client/components/` | `LocaleContent`（Markdown RenderUnit 渲染）、`NavFooter`（侧幕/抽屉页脚）、页面模板、壳层、专辑/内容组件 |
| `src/client/layouts/`、`src/client/composables/`、`src/client/i18n/` | 布局壳层、Synctrol 上下文、页内语言状态与 head 同步 |
| `src/client/media/`、`src/client/navigation/`、`src/client/assets/` | 调色板/滚动遮罩纯函数、内部链接拦截、内容资产解析辅助 |
| `src/client/styles/` | `tokens.css`、`typography.css`、`shell.css`、`components.css`、`article.css`、`release.css`、`news.css`、`background.css` |
| `src/platforms/` | `OnlinePlayer` 扫描、校验与 CSP 汇总 |
| `examples/showcase/` | 主题测试站点；`scripts/scrape-cdcat.mjs` 可重新生成 CDCat 内容 |
| `tests/` | 与源码结构对应的单元/契约测试；`tests/architecture/` 检查依赖边界与客户端包；`tests/publish/` 检查文档与包发布契约 |
| `scripts/` | 构建、断言、消费者冒烟、测试站点与发布辅助脚本 |
| `.github/workflows/` | `ci.yml`（main 推送检查）与 `publish.yml`（`v*` tag 发布到 npm） |

仓库不保留 `docs/` 目录；开发依据写在代码、测试、`INSTRUCTION.md` 与 `CHANGELOG.md` 中。

## 开发命令

```bash
npm install
npm test                         # typecheck + vitest（源码/单元测试）
npm run build                    # 清理 dist、tsc、复制 client .vue/.css 资源
npm run assert:build-artifacts
npm run assert:pack
npm run assert:exports
npm run test:consumer-smoke
npm run verify:release           # 发布前全套门禁（test + build + 上述断言 + consumer smoke）
npm run build:showcase           # 构建主题并构建 examples/showcase
npm run test:showcase            # 校验 showcase 产物、客户端行为与边界构建
npm run test:navigation-browser  # 真实 Chromium 下验证原生历史后退/前进/恢复（无可用浏览器时跳过）
node scripts/scrape-cdcat.mjs    # 重新抓取 CDCat 专辑内容到 examples/showcase
```

注意：

- `npm test` 只跑源码/单元测试；任何依赖 `dist/`、`npm pack`、消费端安装或 showcase 产物的检查都必须先 `npm run build`（`verify:release` 已包含）。
- `examples/showcase/.vuepress/config.ts` 从仓库根 `dist/index.js` 导入主题；手动运行 `npx vuepress build examples/showcase` 前先 `npm run build`，或直接 `npm run build:showcase`。
- 不要提交 `dist/`、`*.tgz`、`**/.vuepress/dist/`、`showcase-dist.zip` 等构建产物。
- 发布前运行 `npm run verify:release`；版本号、`CHANGELOG.md` 与 tag 必须一致。推送 `v*` tag 会触发 `.github/workflows/publish.yml`（npm Trusted Publishing/OIDC，不要写入任何 token）。

## 开发流程

1. 先读相关源码、测试与 `INSTRUCTION.md`，保持周围命名、目录与模式一致。
2. 改主题行为前先补测试；修 bug 先写能复现的失败测试。
3. 实现后运行 `npm test`；改动构建、资源复制、导出、打包、内容编译或客户端 bundle 时，再运行 `npm run build` 及对应 `assert:*` / `test:consumer-smoke` / showcase 检查。
4. 公共配置、内容字段、组件、输出产物或部署行为变化时，同步更新 `INSTRUCTION.md`、相关文档契约测试与 `examples/showcase/`（如适用）。
5. 在 `CHANGELOG.md` 的 `[Unreleased]` 下记录面向用户的变更；发版时再整理到版本段。
6. 不提交与任务无关的重构或生成文件；提交信息使用英文。

## 编码规范

### TypeScript 与 Vue

- 源码使用 TypeScript NodeNext：`src/**` 内部相对 import 必须带 `.js` 后缀（即使源文件是 `.ts`）。
- 优先复用现有类型与纯函数；避免 `any`、无依据的新依赖与重复抽象。
- Vue 组件使用 `<script setup lang="ts">` 与 Composition API；需要被 VNode 名称检查的组件使用 `defineOptions({ name: '...' })`（如 `TabPanel`、`Social`）。
- 页面 Markdown 组件通过 `src/client/components/LocaleContent.vue` 的 `componentMap` 渲染，不依赖全局组件注册；新增/修改组件必须同时更新 `src/compiler/content/component-schema.ts` 与 `CONTENT_COMPONENTS` 白名单。
- 客户端隔离：`src/client/**` 与 `src/shared/**` 不得导入 `src/compiler/**`、`src/platforms/**`、Node 内置模块、`markdown-it`、`yaml`；`tests/architecture/dependency-boundaries.test.ts` 会检查。
- 客户端生产 bundle 不得引入 markdown-it、yaml、编译器或 Node 模块；`tests/architecture/bundle-graph.test.ts` 会检查。
- 标识符、文件与提交信息使用英文；面向用户的中文文案放在语言消息或内容示例中。

### CSS 与视觉

- 四个色槽固定在 `src/client/styles/tokens.css`：`--palette-base`、`--palette-surface`、`--palette-accent`、`--palette-highlight`（及其 `--*-rgb`、语义别名）。
- 除 `tokens.css` 四色默认值、固定导航失败红 `--syn-route-loader-error` 与 `color-mix` 中的 `#000` 外，其他样式不得出现硬编码 hex/rgb 颜色；所有 UI 颜色通过四色变量、`rgba(var(--*-rgb), α)` 或 `color-mix()` 派生。`tests/client/styles/tokens.test.ts` 会检查。
- 固定深色主题，不提供真实亮暗切换；保留 `color-scheme: dark`、`data-theme="dark"` 与兼容性媒体查询。
- 排版角色固定在 `typography.css`/`tokens.css`：Display `3rem`/200、Heading `1.5rem`/300、Body `1rem`/400、Nav `1rem`/400、Meta `0.75rem`/600；字体 `Plus Jakarta Sans` + `Noto Sans SC`。不要用 `var(--fs-*)` 旧变量或新增字体配置。
- 断点与壳层几何沿用现有规范：移动壳层 ≤ `900px`、桌面侧幕 `min-width: 901px`、较窄桌面/平板调整 ≤ `1199px`；侧幕宽度 `240px` 固定；桌面侧幕、移动顶栏、导航抽屉/面板及导航项保持直角（`border-radius: 0`）。
- 背景与品牌过渡要支持 `prefers-reduced-motion: reduce`；从普通页进入独立 backdrop 时新 overlay 立即播放、全局保持播放直到 overlay 具备可见内容（poster 或定位完成的高清媒体）且淡入完成并接管后再暂停并保留进度，独立 backdrop 之间切换全局保持暂停，返回全局背景时 overlay 开始离场即恢复，overlay 离场完成后暂停清理；reduced-motion、页面隐藏与用户交互不改变播放归属；媒体加载失败保持上一状态并只在 console 警告一次。
- CSS 选择器使用 `syn-` 前缀；组件样式集中在 `components.css`，壳层在 `shell.css`，内容排版在 `article.css`。

### 编译器与 Schema

- 所有配置、内容与组件校验都采用严格失败策略：未知字段、缺失必填、错误类型、非法枚举、不安全 URL、未知标签、缺失资源、路由冲突都必须在构建期报错，不静默忽略。
- 主题选项校验在 `src/shared/options-validation.ts` 与 `src/shared/options.ts`；`content.yml` 在 `src/compiler/manifest.ts`；`book.yml` 在 `src/compiler/book.ts`；`definitions.yml` 在 `src/compiler/definitions.ts`；Markdown 组件在 `src/compiler/content/component-schema.ts`。新增字段时同步更新 `src/shared/types.ts`、页面数据构造与测试。
- `Multilanguage` 必须是字符串或每个值都是字符串的对象，且对象必须包含 `mainLocale` 的 own 条目；语言 key 必须是安全路由段；缺失语言回退到 `mainLocale`。`content.yml` 的 `path` 只接受单个字符串。
- 单 URL 页内多语言：每个内容包只生成一个路由与 `frontmatter.synctrol` 页面数据，包含所有语言 variant；不要生成 `/{locale}/` 路由、根语言跳转页或 `?lang=`。
- Markdown 在构建期编译为 `RenderUnit[]`；只允许 `CONTENT_COMPONENTS` 中的自定义组件与安全 Markdown；原始 HTML 标签、`home-logo` formatter、未知/旧组件必须报错。`RenderUnit` 类型的客户端渲染只在 `LocaleContent.vue` 实现。
- 资源统一走哈希管线：内容包资源使用包内 `./assets/...`，输出 `/assets/content/{type}/{slug}/{name}.{hash}.{ext}`（home 为 `/assets/content/home/...`）；配置目录相对全局资源输出 `/assets/global/...`；根路径 public 资源只按 `base` 拼 URL；所有公开 URL 的 `base` 只应用一次。不要绕过管线直接拼内容资产路径。
- `.vuepress/public` 只用于固定文件名资源；旧 `.vuepress/public/assets/content/` 镜像的处理逻辑在 `src/compiler/assets/legacy-public-mirror.ts`，修改时保留安全校验与 warning 行为。
- `OnlinePlayer` 类型固定为 `netease`、`spotify`、`soundcloud`、`youtube`、`bilibili`、`apple_music`、`audio`；URL 解析在 `src/shared/online-player.ts`，CSP 收集在 `src/platforms/online-player.ts`；构建产物写出 `synctrol-csp.json`，不注入 CSP meta。
- SEO/feeds 保持 canonical、Open Graph、所有语言 `hreflang`/`og:locale:alternate`（同一 URL）、JSON-LD、`sitemap.xml` 索引 + `sitemap.{locale}.xml`、`rss.{locale}.xml`；草稿与回退页 `noindex`，所有绝对 URL 使用 `siteUrl`。

### 测试规范

- 测试与源码对应放置：`tests/client/**`（happy-dom）、`tests/compiler/**`、`tests/shared/**`、`tests/platforms/**`、`tests/publish/**`、`tests/showcase/**`。
- 组件测试使用 `@vue/test-utils` 与 `tests/client/helpers/context.ts`；SSR 场景用 `vue/server-renderer`。CSS 契约测试在 `tests/client/styles/tokens.test.ts`。
- 新行为必须覆盖正常、边界与错误路径；不要通过删除/放宽断言让测试通过。
- 修改 `INSTRUCTION.md` 中带 Markdown 代码块的示例时要保持示例可编译（`tests/compiler/content/readme-example.test.ts`、`tests/client/components/LocaleContent.test.ts` 与 `scripts/test-edge-builds.mjs` 会读取其中的 `TabView` 示例）。
- 修改 README/INSTRUCTION 同步检查 `tests/publish/readme.test.ts` 与 `tests/publish/theme-docs.test.ts`。

### 文档规范

- `README.md`：只保留 Synctrol Logo（仓库根 `synctrol-logo.png`）、内部使用声明（不提供技术支持、不处理 Issue、不接受 PR）与指向 `INSTRUCTION.md` 的入口；不要放安装/配置正文，不得提及 AGENTS。
- `INSTRUCTION.md`：面向站点维护者与 AI 配置助手的中文完整说明，维护安装、部署、主题选项、内容模型、组件、交互/输出契约、常用命令与错误排查。公共行为变化时同步更新。
- `CHANGELOG.md`：遵循 Keep a Changelog；变更写入 `[Unreleased]`，发版时整理为版本段。不要写入未证实的承诺或历史流水账。
- 不新增 `docs/` 归档目录；设计依据放在当前代码、测试与 `INSTRUCTION.md`。

## 当前必须保持的主题契约

### 内容与路由

- 四种内容类型：`home` / `release` / `news` / `page`；全站恰好一个可发布 Home；内容包是含 `content.yml` 的普通目录，不能嵌套；`book.yml` 仅允许放在 `release` 包；`{locale}.md` 对应 `options.locales` key。
- `content.yml`、frontmatter、`book.yml`、`definitions.yml` 字段集合固定且严格校验；`definitions.yml` 只允许 `tags`，news 引用的 tag 必须已声明。
- 导航页脚由 `content/footer/<locale>.md`（纯 Markdown，无 frontmatter/`content.yml`）配置，不是路由内容包；存在页脚文件时必须包含 `mainLocale` 文件，缺失其他语言回退 `mainLocale`；完全不存在页脚文件时回退默认页脚（`<SocialLinks />` + `<Divider />` + `<LanguageSwitcher />`）。页脚资源输出到 `/assets/content/footer/`。
- 默认路由：`/`、`/{release.urlSegment}/`、`/{release.urlSegment}/{slug}/`、`/{news.urlSegment}/`、`/{news.articleUrlSegment}/{slug}/`、`/{news.urlSegment}/{tags.urlSegment}/...`、`/{pageSlug}/`；集合分页从 `/page/2/` 起；`content.yml` 的 `path` 可覆盖非 Home 详情路径。
- 草稿与回退：manifest/frontmatter `draft` 生效；非主语言缺失或草稿回退主语言并 `isFallback`/`noindex`；`showDrafts` 控制草稿是否可见；Home 不可发布时构建报错。
- 作品（release）展示字段在 `content.yml`：`hint`、`logo`、`palette`（必填四色）、`backdrop`（缺省回退 `artwork`）、`backdropCenter`（归一化 `[x, y]`，默认 `[0.5, 0.5]`；桌面端在左侧假设等宽侧幕虚拟区域并以 `object-position` 调整重心，移动端直接使用视口；不额外缩放）、`logoEffect`（默认 `none`；可选 `none`/`dark`/`light`）；`artwork` 用于方图/详情主视觉，`sharingImage` 仅用于分享/OG；Gift 商品多图字段为 `gift.items[].giftDetails`；`book.title` 存在时覆盖展示标题。
- `book.yml`：`type: album` 分支只含 `album.discs`；`type: gift` 分支只含 `gift.items`；公共字段 `title`/`copyright`/`credit`；credit 固定 key 与顺序；沿用严格字段校验。

### 壳层、页面与交互

- 桌面右侧固定 `240px` 半透明侧幕（品牌 Logo、导航、可配置页脚）；移动端顶部条（菜单左、站点 Logo 右）与全屏抽屉（关闭左、站点 Logo 右，专辑页也始终显示社团 Logo）；侧幕底部与抽屉底部共用 `NavFooter`，内容由 `content/footer/<locale>.md`（默认 `<SocialLinks />` + `<Divider />` + `<LanguageSwitcher />`）渲染。页脚元素间距保持桌面 `18px` / 抽屉 `16px`；页脚正文行距为 `0.2rem`（`line-height: calc(var(--syn-font-size-meta) + 0.2rem)`），含正文与 `<Divider />` 时分割线通过上下 `0.18125rem` 外边距吸收收窄的行距空间。
- 首页四模块固定顺序：欢迎区（背景媒体、credits、Text Brand、最新作品卡）、最近作品（方图网格，启用索引时 7 专辑 + 1 全部作品入口）、最近新闻（最多 4 条 + 全部新闻入口）、关于我们（Home Markdown 正文）。
- 专辑详情页：模板组装封面、本地化标题、`hint`、右上角专辑 Logo/标题回退；进入专辑切换整站 `palette` 与 `backdrop`，离开恢复。`logoEffect` 三态：`none`（默认，无 Logo 阴影、无移动端顶部遮罩、不改变 navbar 明暗）、`dark`（深色 Logo 阴影 + 移动端深色遮罩，不改变 navbar 明暗）、`light`（浅色辉光 + 提亮侧幕/移动端顶栏与浅色遮罩）。
- 专辑桌面端悬停专辑 Logo 480ms 后切换显示社团 Logo，移出恢复（`AlbumBrandSlot.vue` 中 `SITE_PREVIEW_DELAY_MS`），仅桌面宽度生效；手机端不受影响。
- 媒体背景：全局背景层常驻；`backdrop` 叠层淡入淡出（release 专辑虚拟盒 / news 视口居中）；backdrop/global 的 LQIP poster 保持不透明且在高清媒体下层，高清媒体淡入完成后直接硬切隐藏（零时长延迟过渡，避免露出底层背景）；专辑页 backdrop 桌面端使用左侧补侧幕宽度的虚拟盒（从 -rail 到视口右缘，中心对齐 hero），移动端直接使用视口，`object-fit: cover` 铺满不额外缩放，`backdropCenter` 控制 `object-position`（默认 `[0.5, 0.5]`），其他页面保持视口居中；全局与 overlay 视频无原生 `autoplay` 且使用 `preload="none"`，文档 `load` 完成且连接不受限（无 `saveData`、非慢速 `effectiveType`、`downlink >= 2`、`rtt <= 400`）后才由状态机按实际展示层加载/播放，受限连接保持 LQIP poster 并监听连接变化：全局背景可见时播放；从普通页进入独立 backdrop 时新 overlay 立即播放、全局持续到 overlay 实际可见并完成淡入接管后再暂停并保留同一 DOM/currentTime；独立 backdrop 间切换全局保持暂停；返回全局背景时 overlay 开始离场即恢复，overlay 离场完成后暂停清理；自动播放被拒绝或浏览器被动暂停时仅对允许播放的视频按冷却重试；直达专辑页首屏不加载也不播放全局视频，且直到首次 SPA 导航前关闭所有首屏自动过渡/动画；背景媒体/图片按 `SynImage` 渐进淡入（骨架占位、原生 `loading="lazy"`/`loading="eager"`、`fetchpriority`、`decoding="async"`；Cover（含入口缩略图）与 Backdrop/全局背景图片须在 `load` 后继续等待 `HTMLImageElement.decode()` 成功才标记就绪并淡入，decode 失败按加载失败处理，视频按首帧/可播放就绪除外；SSR 直接输出真实 `src`，由浏览器原生懒加载策略接管；不手工中断图片、背景视频或背景图片请求，路由 chunk 由动态 `import()` 按浏览器原生高优先级并行加载），`OnlinePlayer` 显示加载态且 iframe 使用不含 `allow-modals` 的 `sandbox` 阻止第三方弹窗；首页/专辑首屏滚动遮罩 0.2 → 0.92，过首屏固定；其他页恒定深色；`prefers-reduced-motion` 下仅关闭过渡，不改变背景播放归属。
- LQIP / 页面过渡：release artwork、backdrop、全局 background 在构建期生成 32px WebP LQIP（视频/动图首帧；视频依赖 ffmpeg，可用 `SYNCTROL_FFMPEG_PATH`，失败只警告跳过）；SPA 页面在目标数据加载完成后做 0.2s 淡出/淡入，跨页滚动等待目标页面挂载，背景定位通过注册的实际 hero 元素计算；站内链接仅主鼠标/触控笔 pointerdown（触摸/键盘在点击时）立即开始路由导航，路由 chunk 由动态 `import()` 按浏览器原生高优先级并行请求加载；图片使用原生懒加载与 `fetchpriority` 提示，不手工撤回图片 `src`、不中止背景视频/背景图片或重启其请求；悬停/聚焦不触发路由预取或请求操作。
- 图片尺寸与资产分类：`options.imageSizes` 按可调整语义角色配置最大边界盒（默认 `releaseArtwork 800×800`、`newsArtwork 1400×1400`、`giftDetails 800×800`、`sharingImage 500×500`、`backdrop 2000×2000`、`albumLogo 840×220`、`textBrand 800×800`、`desktopLogo 256×256`、`mobileLogo 160×48`、`avatar 100×100`、`embedded 1400×1400`、`thumbnail 400×400`；`unmanaged` 仅分类，不进入 `imageSizes` 且严格校验拒绝该键）；上游只按边界盒等比缩小、不放大、不改格式/扩展名/alpha（视频、SVG、GIF/APNG 原样保留）；同一源图多角色按 `releaseArtwork > newsArtwork > giftDetails > backdrop > albumLogo > textBrand > desktopLogo > mobileLogo > sharingImage > avatar > embedded > unmanaged` 优先。release `artwork` 与 `release.artworkPlaceholder`（包括 page `artwork`）归入 `releaseArtwork`；news `artwork` 归入 `newsArtwork`；`sharingImage` 归入 `sharingImage`；`gift.items[].giftDetails` 归入 `giftDetails`。仅 release 的 `artwork` 与 `release.artworkPlaceholder` 生成入口缩略图；news `artwork` 生成 LQIP（页面最大展示 700×700）但不生成缩略图；page `artwork` / `sharingImage` / `giftDetails` 不生成缩略图（`giftDetails` 不生成 LQIP；同源同时是入口封面时仍按 release 入口生成缩略图）；`Member.avatar` 归入 `avatar`；Markdown 图片/`Figure`/`Social` 图标/页脚媒体/相对路径社交图标等页面实际渲染媒体归入 `embedded`；附件、SEO 独占资源与其余哈希文件归入 `unmanaged`；public 资源不进入清单。首页与作品目录入口封面生成同格式 400px 级 `.thumb.<hash>` 缩略图，`ReleaseTileView`/`LatestReleaseView` 带 `artworkThumbnail` 且组件缺失时回退 `artwork`，专辑详情仍用完整 `artwork`；构建输出 `synctrol-assets.json` 分类清单（`version`/`base`/`imageSizes`/`assets`，每项 role 非空，含 role、path、publicPath、format、尺寸、resized、thumbnail/source/sourceRole），不得写入绝对本机路径。
- 导航加载提示：30px 调色板圆环（6px 线宽，完整轨道 + 圆角旋转弧段，填充率从 30% 时间驱动渐增至 95% 并始终保留至少 5% 缺口持续旋转，加载中不显示满环；按左上、左下、右上、右下的顺序临场选择首个能完整放入安全区的象限，圆环与点击点在横纵方向各保持 1.5rem 间距，避免被鼠标/手指/笔遮挡；整个环夹取在 viewport 内距四边至少 1rem，四个象限都放不下时才向内夹取，无点击坐标时回退到左上角 1rem 安全位置；`z-index: 70`，高于移动端全屏抽屉的 `60`；新点击开始新导航时旧环淡出约 0.22s 后移除 DOM，新环在新点击位置对应象限同时淡入）；只响应最新导航 token，旧导航完成/失败/取消/延迟重定向一律忽略，重定向继承原 token，失效重定向取消；同页 hash/query 与重复导航清理旧提示且不报错；成功补满后淡出，失败（guard abort/loader error）立即补满、整体变红并左右抖动后淡出；加载失败不留下未处理 Promise；使用持续挂载的视觉隐藏 live region 播报 loading/failed、成功清空；`prefers-reduced-motion` 下关闭旋转/抖动；不阻塞点击，连续点击由最新导航决定最终页面；浏览器原生前进/后退与失败回滚保持页面、地址与加载状态一致，Web 历史与 Memory 历史分别走保留 forward/state 的恢复路径；显式静默 `history.go(delta, false)` 保持原生调用语义并按设计绕过导航监听。标准 VuePress 通过 `enhance` 在首次导航前安装状态机且 route meta 可注入时，完整支持重定向、并发隔离与历史恢复；手动晚安装或 route meta 不可注入执行标记只提供尽力而为的单次直接导航兼容，不保证进度守卫之前发生的直接失败/重定向，也不保证前置异步守卫存在时的并发历史隔离，应避免依赖这些用法。Memory History 的完整既有历史边界与并发恢复同样要求在首次导航前安装；晚安装不会探测或改写既有历史游标。Memory 历史恢复目标固定为原始历史导航的目标条目，期间外部静默移动不改变待恢复目标；恢复成功后以该目标条目作为已提交位置并保留 forward/state。
- 语言切换不刷新、不改 URL，初始优先级「`synctrol:locale` → 浏览器语言 → `mainLocale`」，同步 `<html lang>`、title/description、OG 与 JSON-LD。

### Markdown 组件白名单

- 通用：`Button`、`ButtonGroup`、`Box`、`Notice`、`Accordion`、`Divider`、`LanguageSwitcher`、`SocialLinks`、`Figure`、`Member`、`Social`。
- 专辑/播放：`TabView`、`TabPanel`、`AlbumTracklist`、`AlbumCredit`、`GiftItem`、`OnlinePlayer`。
- 结构约束：`Button` 仅单段非交互 inline 内容且不可嵌套组件/链接；`ButtonGroup` 只直接包含 `Button`；`TabView` 只直接包含 `TabPanel`，`TabPanel` 只允许在 `TabView` 内；`Social` 与 `LanguageSwitcher` 可 block/inline 且无子组件；`SocialLinks` 仅 block 且无子组件；其余块级组件不能内联在段落中。
- `Member` 插槽中的 `Social`（直接子级或只含 `Social` 的段落）自动归入底部社交行，混排正文的 `Social` 留在正文；头像与图标都经过资源/链接解析，`Social` 图标以 CSS mask 用当前色着色。
- 组件的新增、删除、prop 变更或结构约束变更必须同步：`component-schema.ts`、`CONTENT_COMPONENTS`、`LocaleContent.vue`、组件实现、样式、测试与 `INSTRUCTION.md`。

### 禁止重新引入的旧契约

不要新增或恢复：`defaultColorMode`、`topbarText`、`footbarText`、`featureFont`、`linkCloud`、`sounds`、`music`、`platforms` 选项、背景提供者模块/虚拟模块、根语言路由与 `/{locale}/` 路由、`home-logo` formatter、`definitions.yml` 的 `platforms`、`book.yml` 的 `links` / `album.covers` / 顶层 `desc`/`authors`、旧组件 `AlbumArtwork` / `AlbumIdentity` / `AlbumCovers` / `AlbumPlatform` / `NewAlbumReleased` / 旧 `Player` 等。
