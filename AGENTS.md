# AGENTS

本文件给编码代理和维护者：说明仓库约定、现行主题契约，以及改代码时不要踩的坑。

`README.md` 只保留 Synctrol 内部使用声明（不提供技术支持、不处理 Issue、不接受 PR）与指向 `INSTRUCTION.md` 的入口及品牌 Logo。安装、配置、部署、内容模型与组件说明全部写在 `INSTRUCTION.md`（中文）；两者都严禁提及本文件、任何 AGENTS 文件，或「权威参考」之类人类作者不需要的信息。

## 仓库约定

- `README.md` 只放内部使用声明、Synctrol Logo 与 `INSTRUCTION.md` 链接，不再放安装/配置正文。
- `INSTRUCTION.md` 面向站点维护者与 AI 配置助手：维护安装、部署、主题选项、内容模型、组件、交互契约与命令说明。
- 本仓库发布的是主题 npm 包，不是 Synctrol.com。不要把本仓库的构建产物当成官网部署。
- 这是专用主题：不要新增配色、圆角、断点、壳层几何或展示字体的自由定制项。品牌 token 固定在 `src/client/styles/tokens.css`。
- 源码使用 TypeScript NodeNext：`src/**` 内部 import 必须带 `.js` 后缀。
- `npm test` 只跑源码/单元测试。依赖 `dist/`、`npm pack`、消费端安装或测试站点构建的检查走 `npm run build` 之后的 `assert:*` / `test:consumer-smoke` / `build:showcase` / `test:showcase`。
- 已移除的公开能力：`defaultColorMode`、`topbarText`、`footbarText`、`featureFont`、`linkCloud`、`sounds`、`music`、`platforms`、背景提供者模块、根语言路由、`/{locale}/` 路由、`home-logo` formatter、YAML 平台契约（`definitions.yml` 的 `platforms`、`book.yml` 的 `links` / `album.covers`）。不得在文档或示例中重新引入。
- 视觉契约以 `docs/prototypes/index.html`（`prototype.html` 与 `component-library.html`）为准；原型/组件库网页必须随仓库保留。
- 测试网站位于 `examples/showcase/`；抓取脚本为 `scripts/scrape-cdcat.mjs`。测试专辑统一使用封面作为 `backdrop`，不单独制作专辑 Logo（标题回退）。

## 主题功能

本包是面向 Synctrol 音乐团队站点的专用 VuePress 2 主题，不是通用文档主题。黑白工业视觉已被方案 A「侧幕舞台」取代：

- 桌面右侧固定 `240px` 侧幕（`rgba(base, .6)` + `backdrop-filter: blur(14px)`），左侧全幅舞台；无顶栏/底栏。
- 固定深色主题，无真实亮暗切换；保留兼容性信号（`color-scheme: dark`、`color-scheme` meta、`@media (prefers-color-scheme)` 同色值、`data-theme="dark"`）。
- 四色槽 `base / surface / accent / highlight`：全局 `palette`（非专辑页）与每个 `release` 的 `content.yml` 必填 `palette`（专辑页实时切换）。所有非图片 UI 颜色必须通过这 4 个 CSS 变量或其 `color-mix()` / 透明度派生；`tokens.css` 仅保留 4 个默认 hex 与 `color-mix` 里的 `#000`。
- 固定排版角色（不可配置，rem，16px 根字号）：Display `3rem` / 200，Heading `1.5rem` / 300，Body `1rem` / 400，Nav `1rem` / 400，Meta `0.75rem` / 600；字体 `Plus Jakarta Sans` + `Noto Sans SC`。

主题提供：

1. **四种内容类型**：`home`、`release`、`news`、`page`。
2. **单 URL 页内多语言**：每个内容包只有一个页面/URL；`locales` 下所有语言正文与视图数据都编译进页面数据（`frontmatter.synctrol`）。缺失非主语言正文时回退 `mainLocale` 并标 `isFallback`。无根语言路由器，无 `/zh/`、`/en/`，无 `?lang=`。
3. **客户端语言切换**：初始语言优先级「已保存语言 → 浏览器语言匹配 → `mainLocale`」，切换不刷新页面、不改 URL，同步可见内容、`<html lang>`、标题、description、OG/JSON-LD；偏好存 `synctrol:locale`。
4. **首页四模块**（每块至少 `100dvh`）：欢迎区（背景媒体、右上背景署名、左下 Text Brand 图片蒙版、右下最新作品卡片）；最近作品 7 专辑 + 1「全部作品」入口（4×2，第 8 张封面作底）；最近新闻最多 4 条 + 唯一底部「全部新闻」链接；关于我们（首页 Markdown 正文 + 内容组件）。
5. **作品系统**：方图索引、专辑详情模板（封面、当前语言标题、`hint`、右上角专辑 Logo 图片或标题回退），背景淡入 `backdrop`、整站 palette 切换、品牌切换；离开恢复。详情页正文由作者用 Markdown 组件组装：`AlbumTracklist`、`AlbumCredit`、`GiftItem`、`TabView` / `TabPanel`、`OnlinePlayer`、`Button` / `ButtonGroup`、`Box`、`Notice`、`Accordion`、`Divider`、`Figure`、`Member` / `Social`。
6. **媒体背景**：全局 `background: { src, credits? }` 与专辑 `backdrop` 均为单一媒体路径，按扩展名自动识别 `.mp4/.webm` 视频、`.gif`、图片；专辑无 `backdrop` 回退 `artwork`。首页与专辑详情页的滚动遮罩只在首屏（hero）内由浅到深（`VEIL_LIGHT` 0.2 → `VEIL_DEEP` 0.92），过首屏固定；其他页恒定深色，专辑页不额外叠加独立背景渐变遮罩；全局背景层常驻，路由切换不重启视频/图片，专辑 `backdrop` 作为叠层淡入淡出；`backdrop` 完全遮住后暂停全局背景视频，淡出时恢复播放。
7. **品牌资产**：`brand.logo`（侧幕顶部方形槽）、`brand.mobileLogo`（移动端顶栏/抽屉横向 Logo：图案在左、文字在右）与 `brand.textBrand`（首页左下）为图片资产，CSS mask 用 `highlight` 着色；专辑 `logo` 图片原样显示在右上角，位置固定。
8. **OnlinePlayer**：内置类型仅 `netease`、`spotify`、`soundcloud`、`youtube`、`bilibili`、`apple_music`、`audio`；普通外链/购买链接用 `Button` / `ButtonGroup`。独立放置需点击激活；`TabView` 活动面板内自动加载；失败 console 警告一次并显示文字/外链回退。构建时扫描 Markdown 中 `OnlinePlayer` 生成 `synctrol-csp.json`（`frame-src`/`media-src`/`connect-src`），不注入 CSP meta。
9. **SEO 与订阅**：canonical、Open Graph、所有配置语言的 `hreflang` 与 `og:locale:alternate`（同一 URL）、JSON-LD；分语言 sitemap（`sitemap.xml` 索引 + `sitemap.{locale}.xml`，各语言同一批干净 URL，排除草稿）；分语言 RSS（`rss.{locale}.xml`）。
10. **内容与配置 schema**：
    - 主题选项：`siteUrl`、`mainLocale`、`locales`（`lang/label/messages?/dateFormat?`）、`palette`、`brand`、`background`、`definitionsPath?`、`showDrafts?`、`feeds?`、`navigation?`、`socialLinks?`、`release?`、`news?`、`seo`。未知/旧字段报错。
    - `release/content.yml`：`type`、`slug`、`date`、`artwork`、`cover`、可选 `hint`（Multilanguage）、`logo`、可选 `logoEffect`（`none` / `light`）、`backdrop`、必填 `palette`、`path`（仅单个字符串）。
    - `book.yml`：`type`、`title`、`copyright`、`credit`（固定键集合，允许字符串或字符串数组）、`album.discs`；`gift.items[]` 保留 `covers`；无 `links` / `album.covers`。
    - `definitions.yml` 只允许 `tags`。

## 主题重要概念

### 内容包

含 `content.yml` 的目录就是一个内容包；`{localeKey}.md` 为该语言正文；`book.yml` 仅允许出现在 `release` 包中。扫描递归普通目录，但内容包不能嵌套。

### 页面数据

`buildPageDataForPage`（`src/compiler/content/build-page-data.ts`）生成 `SynctrolPageData` 写入 `frontmatter.synctrol`：`identity`、`routePath`、`contentType`、`mainLocale`、`isDraft`、`palette`、`brand`、`background`、`meta { canonical, locales }`、`locales { [key]: LocalizedPageVariant }`、`contentAssets`、可选 `album`。每个 variant 含 `lang/title/description/isFallback/isDraft/noindex/body(RenderUnit[])/view`。

`RenderUnit` 由 `compileMarkdownToRenderUnits`（markdown-it token 转换）生成，支持标准 Markdown 块/行内语法与白名单组件标签；未知/已移除组件名、`home-logo` formatter、原始 HTML 标签均报错。客户端 `LocaleContent.vue` 按 `RenderUnit` 渲染组件。

### 语言键与 `lang`

`locales` 的 key 控制源文件名（`zh.md`）与 `Multilanguage` 查找键；`lang`（如 `zh-CN`）只用于 `<html lang>`、浏览器语言匹配、日期格式与 hreflang。VuePress `locales` 不再要求 `/{locale}/` 路径。

### 封面与资源角色

- `cover`：新闻/页面列表图与社交分享图（OG）；不进入作品索引方图。
- `artwork`：作品索引与详情主图。
- `backdrop`：专辑背景媒体，缺省回退 `artwork`。
- `logo`：专辑 Logo 图片；缺省回退当前语言标题。
- `logoEffect`：可选 `none`（默认）或 `light`；`light` 为深色 Logo 添加由调色板派生的柔和浅色辉光，并提亮导航栏与手机端顶部遮罩以衬托深色 Logo。
- 资产按声明路径走内容/全局哈希管线，输出带 `base` 的 public URL；客户端页面数据中已重写为最终 URL。

### 主题测试与构建

- 源码测试：`npm test`（typecheck + vitest；client 项目 happy-dom，node 项目默认 node）。
- 构建与包检查：`npm run build` 后依次 `assert:build-artifacts`、`assert:pack`、`assert:exports`、`test:consumer-smoke`。
- 测试站点：`npm run build:showcase`（内部先构建主题再 `vuepress build examples/showcase`）、`npm run test:showcase`（检查构建产物）。`examples/showcase/.vuepress/config.ts` 从仓库根 `dist/index.js` 导入主题。
- 抓取脚本 `scripts/scrape-cdcat.mjs` 通过 `https://cdcat.net/albums/{id}.md` 抓取 259→250（当前可用 8 张：259、258、257、256、255、254、252、251；253/250 404 跳过），下载封面存入包内 `assets/cover.webp`，用 `sips` 转 BMP 后采样提取四色调色板；封面同时作为 `artwork`/`cover`/`backdrop`。脚本已提交生成结果，可直接审查 `examples/showcase/content/`。

## 开发

```bash
npm install
npm test
npm run build
npm run assert:build-artifacts
npm run assert:pack
npm run assert:exports
npm run test:consumer-smoke
npm run build:showcase
npm run test:showcase
```

主要目录：

| 路径 | 职责 |
| --- | --- |
| `src/shared/` | 选项、类型、调色板、媒体类型、页面数据、RenderUnit、消息默认值 |
| `src/compiler/` | 内容发现/校验、单 URL 路由、页面数据、SEO/feeds、资产管线、Markdown 编译 |
| `src/client/` | 侧幕壳层、媒体背景、LocaleContent、页面模板与组件、样式 token |
| `src/platforms/` | `OnlinePlayer` URL 解析、校验、CSP 收集 |
| `docs/prototypes/` | 最终原型与组件库参考网页（含 assets） |
| `examples/showcase/` | 测试站点与抓取产物 |
| `tests/` | 与源码结构对应的单元/契约测试；`tests/publish/` 锁定包文档；`tests/showcase/` 锁定测试站点 |

改主题行为时先补测试。不要重新引入已删除的音频、背景提供者、主题切换、链接云、语言路由或 YAML 平台契约。
