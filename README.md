# vuepress-theme-synctrolling

面向 Synctrol 音乐团队站点的 VuePress 2 专用主题：方案 A「侧幕舞台」视觉系统、四种内容类型、单 URL 页内多语言、四色双作用域调色板、媒体背景、专辑页面模板与 `OnlinePlayer` 播放组件。

主题内置固定深色外观、直角几何与固定排版角色，**不提供**配色、圆角、断点或字体的自由配置项。站点作者通过内容包与主题选项运营站点，而不是 fork 主题修改外观。

- 视觉与组件定稿参考：`docs/prototypes/index.html`
- 最终交互原型：`docs/prototypes/prototype.html`
- 组件库：`docs/prototypes/component-library.html`
- 完整测试站点：`examples/showcase/`

## 主题功能

1. **四种内容类型**：`home`（语言首页）、`release`（作品/专辑）、`news`（新闻）、`page`（普通页）。
2. **单 URL 页内多语言**：所有语言共享同一干净 URL，没有 `/zh/`、`/en/` 路由，没有根语言路由页，也不使用 `?lang=`。页面内切换语言会更新全部可见内容、页面标题、meta 与 `<html lang>`。
3. **四种首页模块**：欢迎区（全屏背景媒体、Text Brand、最新作品卡片）、最近作品（最多 7 张专辑 + 1 个「全部作品」入口）、最近新闻（最多 4 条 + 唯一「全部新闻」入口）、关于我们（首页 Markdown 正文与 `<Button>`）。
4. **作品系统**：方图密排索引、专辑详情页模板（封面、本地化标题、自定义 `hint`、右上角专辑 Logo/标题回退）、曲目列表、制作名单与周边展示。
5. **专辑主题体验**：进入专辑页时背景淡入为该专辑的 `backdrop`，整站四色配色切换为该专辑的 `palette`，右上角品牌区域切换为专辑 Logo 或标题；离开专辑页后恢复全局背景与全局配色。
6. **调色板两处独立配置**：主题选项中的全局 `palette` 与每个 `release` 的 `content.yml` 中必填的 `palette`；所有 UI 颜色只来自四个色槽 `base / surface / accent / highlight`。
7. **媒体背景**：全局 `background` 与专辑 `backdrop` 均为单一媒体路径，按扩展名自动识别视频（`.mp4` / `.webm`）、GIF 或图片；专辑未设置 `backdrop` 时回退到 `artwork`。
8. **固定深色外观**：仅支持深色外观，不提供主题切换按钮；输出 `color-scheme: dark` 与兼容性 meta 以保持第三方工具兼容。
9. **导航壳层**：桌面右侧固定 240px 半透明侧幕，移动端顶部条与全屏抽屉；侧幕底部包含社交图标、分隔线与语言标签。
10. **播放与外链**：`<OnlinePlayer>` 支持 `netease`、`spotify`、`soundcloud`、`youtube`、`bilibili`、`apple_music`、`audio` 七种内置类型；普通外链与购买链接使用 `<Button>` / `<ButtonGroup>`。构建时自动扫描 Markdown 中的 `OnlinePlayer` 并写出 `synctrol-csp.json`。
11. **SEO 与订阅**：canonical、Open Graph、所有语言版本的 `hreflang` / `og:locale:alternate`、JSON-LD、每语言 `rss.{locale}.xml`、分语言 sitemap（`sitemap.xml` 索引 + `sitemap.{locale}.xml`）。
12. **草稿预览**：`showDrafts: true` 时生成草稿页并显示草稿标记。
13. **品牌资产**：`brand.logo`（侧幕顶部完整 Logo）、`brand.mobileLogo`（移动端横向 Logo：图案在左、文字在右）与 `brand.textBrand`（首页左下 Text Brand）均为图片资产，以 CSS mask 方式用 `highlight` 色着色。

## 主题重要概念

### 内容包

含 `content.yml` 的目录就是一个内容包。同目录下的 `{localeKey}.md` 是该语言的正文 frontmatter 与 Markdown 正文；`book.yml` 仅允许出现在 `release` 包中。源目录层级不决定类型或 URL。

### 单 URL 与页面数据

每个内容包只会生成一个 URL 和一个页面实体。构建时所有配置语言的正文都会编译进页面数据，缺失非主语言 Markdown 时回退到 `mainLocale` 正文并标记回退状态；客户端切换语言不刷新页面、不改变 URL。

默认路径后缀：

| 页面 | suffix |
| --- | --- |
| Home | `/` |
| Release 索引 | `/{release.urlSegment}/` |
| Release 详情 | `/{release.urlSegment}/{slug}/` |
| News 索引 | `/{news.urlSegment}/` |
| News 详情 | `/{news.articleUrlSegment}/{slug}/` |
| News 标签索引 | `/{news.urlSegment}/{news.tags.urlSegment}/` |
| News 标签归档 | `/{news.urlSegment}/{news.tags.urlSegment}/{tag}/` |
| Page 详情 | `/{slug}/` |

分页从第 2 页起使用 `/page/{page}/`，第 1 页始终是索引路由。

### 多语言字段 `Multilanguage`

```ts
type Multilanguage = string | Record<LocaleKey, string>
```

标量字符串对所有语言生效。对象按当前 locale key 取值，缺失时回退到 `mainLocale`；对象必须包含 `mainLocale` 条目。`content.yml` 的 `path` 例外：只接受单个字符串，所有语言共享。

### 封面与图片角色

- `cover`：新闻/页面列表或页头图以及社交分享图（Open Graph）；不用于作品索引方图。
- `artwork`：作品索引与详情主图。
- `backdrop`：专辑详情页背景媒体；未设置时回退到 `artwork`。
- `logo`：专辑 Logo 图片；未设置时在页面右上角回退为当前语言专辑标题。
- `logoEffect`：可选，`none`（默认）或 `light`；`light` 为深色专辑 Logo 增加由当前调色板派生的柔和浅色辉光，并提亮导航栏与手机端顶部遮罩以衬托深色 Logo。
- `palette`：仅 `release` 的 `content.yml` 必填。

### 调色板

四个色槽：

```ts
interface Palette4 {
  base: string
  surface: string
  accent: string
  highlight: string
}
```

- 主题选项 `palette`：全局「通常配置」，用于非专辑页与未覆盖的页面。
- 每个 `release` 的 `content.yml` 中 `palette`：该专辑的调色板，必填。专辑页整站切换到该配色。

颜色值为十六进制（`#RGB` 或 `#RRGGBB`）。服务端渲染时为页面根元素输出当前调色板变量；客户端切换路由或语言时同步更新。

### 固定排版角色

排版角色写在主题内，不提供配置项。字号以 16px 根字号为基准、按 rem 定义（`--syn-font-size-*`）：

| 角色 | 字号 | 字重 | 行高 | 字距 | 用途 |
| --- | --- | --- | --- | --- | --- |
| 展示 Display | `3rem` / 48px (`--syn-font-size-display`) | 200 (`--fw-display`) | 1.05 | 0.02em | 页面大标题、区块标题、专辑标题 |
| 标题 Heading | `1.5rem` / 24px (`--syn-font-size-heading`) | 300 (`--fw-heading`) | 1.25 | 0.04em | 条目标题、曲目标题 |
| 正文 Body | `1rem` / 16px (`--syn-font-size-body`) | 400 (`--fw-body`) | 1.9 | 0.04em | 段落、摘要、正文 |
| 导航 Nav | `1rem` / 16px (`--syn-font-size-nav`) | 400 (`--fw-nav`) | 1 | 0.24em | 侧幕导航、按钮、标签页、分页 |
| 辅助 Meta | `0.75rem` / 12px (`--syn-font-size-meta`) | 600 (`--fw-meta`) | 1 | 0.2em | 日期、标签、曲目信息、说明文字 |

页面使用 `'Plus Jakarta Sans'`（英文）与 `'Noto Sans SC'`（中文）字体栈，可在站点页面 head 中自行引入字体文件或使用系统回退。

### 媒体背景与滚动遮罩

- 全局 `background: { src, credits? }`；`credits` 支持 `Multilanguage`，显示在首页右上角。
- 背景媒体固定铺满视口；全局背景层常驻，页面切换不会重新加载或从头播放；专辑 `backdrop` 完全遮住后全局背景视频暂停，遮罩淡出时恢复播放；首页与专辑详情页滚动时遮罩在第一屏内由浅到深，超过一屏后保持固定深度；其他页面从进入起保持固定深度。
- `prefers-reduced-motion: reduce` 下背景切换即时完成，视频不自动播放。

### 品牌资产

- `brand.logo`：完整站点 Logo 图片（建议透明蒙版/底色透明 PNG），渲染在侧幕顶部并可用 `highlight` 着色。
- `brand.mobileLogo`：移动端顶栏与抽屉使用的横向 Logo（图案在左、文字在右），同样以 mask 着色。
- `brand.textBrand`：首页左下角 Text Brand 图片（如 `SYNCTROL` 标语组合），同样以 mask 着色。
- 两张图片的相对路径相对 VuePress 配置目录解析，通过全局资产管线输出带哈希 URL。

### 专辑页组件

专辑页顶部区域由主题模板自动组装（封面、当前语言标题、`hint`、右上角专辑 Logo/标题），正文 Markdown 中按需使用以下组件：

```md
<AlbumTracklist />

<TabView>
  <TabPanel label="试听">
    <OnlinePlayer type="netease" link="https://music.163.com/#/album?id=368479005" />
  </TabPanel>
  <TabPanel label="Video">
    <OnlinePlayer type="youtube" link="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />
  </TabPanel>
</TabView>

<AlbumCredit />

<GiftItem id="poster" />
```

- `<AlbumTracklist :showArtist="true" :showDesc="false" />`：曲目列表，数据来自 `book.yml` 的 `album.discs`。
- `<AlbumCredit />`：读取 `book.yml` 的 `credit`（固定键集合）与 `copyright`，`copyright` 渲染为最后一行。
- `<GiftItem id="poster" />`：读取 `book.yml` 的 `gift.items`。
- `<TabView>` / `<TabPanel>`：默认选中第一个面板；活动面板内的 `OnlinePlayer` 在激活（含初始面板）时自动加载。
- `<OnlinePlayer type="..." link="..." label="..." />`：独立放置时需点击激活；失败时显示文字与外链回退。内置类型：`netease`、`spotify`、`soundcloud`、`youtube`、`bilibili`、`apple_music`、`audio`。
- `<Button href="...">`、`<ButtonGroup>`：普通外链、购买链接与行动按钮；外部链接自动设置 `target="_blank"` 与 `rel`。
- 其他内容组件：`<Box>`、`<Notice type="info|warning|success" title="...">`、`<Accordion label="...">`、`<Divider>`、`<Figure src="..." caption="..." />`、`<Member name="..." avatar="./assets/avatar.webp">`、`<Social icon="./assets/github.svg" href="..." label="..." />`。`Member` 渲染横向成员资料卡（头像、姓名、介绍与底部社交行），插槽正文中的 `<Social>` 自动归入社交行；`Social` 也可独立使用，图标以 CSS mask 用当前主题色着色。`Member` 的 `avatar` 与 `Social` 的 `icon` 支持内容包相对路径（`./assets/...`）、站点根路径与远程 URL。
- 组件属性：字符串属性写 `prop="value"`；布尔属性支持 `prop`、`prop="true|false"` 以及动态绑定语法 `:prop="true|false"`（也支持 `v-bind:prop`）。属性名可使用 camelCase 或 kebab-case（如 `showArtist` / `show-artist`）。未知属性、重复属性、缺失必填属性、空必填值、错误类型、非法枚举值或不安全 URL 都会导致构建失败。`TabPanel` 只能直接放在 `TabView` 中，`ButtonGroup` 只能包含 `Button`，`Button` 仅允许单段非交互 inline 内容且链接中不能嵌套 `Button`，`Box` 等块级组件不能内联在段落文本中。Markdown 正文支持标准表格与 `~~删除线~~`。

### 关于我们与内容组件

首页、新闻、页面与专辑的 Markdown 正文在构建时编译为可按语言渲染的组件树；缺失非主语言时回退主语言正文并显示提示徽章。`home` 的 Markdown 正文只用于首页「关于我们」模块，不再需要旧式 Logo 占位块。

### `book.yml` 契约

顶层字段：`type`（`album` / `gift`）、`title`、`copyright`、`credit`、`album` 或 `gift`。

- `credit` 固定键集合：`catalogNumber`、`illustrator`、`designer`、`mastering`、`mix`、`webDesign`、`producer`、`specialThanks`；值为字符串或非空字符串数组（数组每个值单独一行渲染）；未知键是构建错误。
- `album` 只包含 `discs`（`title`、`desc?`、`tracks`：`title`、`artists`、`duration` 秒、`desc?`、`copyright?`）。
- `gift.items[]` 包含 `id`、`title`、`desc?`、`covers?`、`copyright?`。
- 顶层 `desc`、`authors`、`album.covers`、`album.links`、`gift.items[].links` 均为未知字段并导致构建失败。专辑展示字段（`hint`、`logo`、`palette`、`backdrop`）写在 `content.yml`。

### `definitions.yml`

只声明新闻标签：

```yaml
tags:
  release:
    title:
      zh: 作品发布
      en: Releases
```

其他字段（例如旧平台定义）会导致构建失败。

### 背景与平台

- 背景由主题 `background` 配置与专辑 `backdrop` 决定，内容包不能选择全局背景提供者。
- 播放器不再从 YAML 定义；外链使用 `<Button>`，播放/嵌入使用 `<OnlinePlayer>`。

## 主题配置方法

### 1. 准备站点

需要 Node.js `^20.9.0 || >=22.0.0`、Vue `^3.5.0`、VuePress `^2.0.0-rc.24`。

如需以本仓库作为参考搭建自己的站点，请自行 fork 一个独立的站点仓库使用主题，而不要把本仓库当作站点部署。

### 2. 安装主题

```bash
npm install vuepress vuepress-theme-synctrolling
```

### 3. 写下站点配置

在 `.vuepress/config.ts` 中调用 `synctrolTheme()`：

```ts
import { defineUserConfig } from 'vuepress'
import {
  enMessages,
  synctrolTheme,
  zhMessages,
} from 'vuepress-theme-synctrolling'

export default defineUserConfig({
  base: '/',
  theme: synctrolTheme({
    siteUrl: 'https://example.com',
    mainLocale: 'zh',
    locales: {
      zh: { lang: 'zh-CN', label: '中文', messages: zhMessages },
      en: { lang: 'en-US', label: 'English', messages: enMessages },
    },
    palette: {
      base: '#001F42',
      surface: '#00345D',
      accent: '#79A1C0',
      highlight: '#D0DEE8',
    },
    brand: {
      logo: './assets/logo.png',
      mobileLogo: './assets/mobile-logo.png',
      textBrand: './assets/text-brand.png',
    },
    background: {
      src: './media/background.mp4',
      credits: {
        zh: '背景影像：示例素材',
        en: 'Background: sample footage',
      },
    },
    navigation: {
      items: [
        { label: { zh: '首页', en: 'Home' }, href: '/' },
        { label: { zh: '作品', en: 'Releases' }, href: '/releases/' },
        { label: { zh: '新闻', en: 'News' }, href: '/news/' },
        { label: { zh: '关于', en: 'About' }, href: '/about/' },
        { label: 'CDCat', href: 'https://cdcat.net/' },
      ],
    },
    socialLinks: {
      items: [
        {
          label: 'GitHub',
          icon: '/assets/icons/github.svg',
          url: 'https://github.com/synctrol',
        },
      ],
    },
    seo: {
      name: { zh: '示例站点', en: 'Example' },
      description: { zh: '站点简介', en: 'Site description' },
      defaultImage: './assets/social-default.png',
      organization: { name: 'Example', logo: './assets/logo.png' },
      collections: {
        release: {
          title: { zh: '作品', en: 'Releases' },
          description: { zh: '作品列表', en: 'Releases list' },
        },
        news: {
          title: { zh: '新闻', en: 'News' },
          description: { zh: '新闻列表', en: 'News list' },
        },
      },
    },
  }),
})
```

### 主题选项

必填：`siteUrl`、`mainLocale`、`locales`、`palette`、`brand`、`background`、`seo`。

| 选项 | 默认 | 说明 |
| --- | --- | --- |
| `siteUrl` | 必填 | 无路径、无查询、无 hash、无尾斜杠的绝对 `http:` / `https:` origin |
| `mainLocale` | 必填 | 主语言 key，必须出现在 `locales` 中 |
| `locales` | 必填 | 每项 `{ lang, label, messages?, dateFormat? }`；`zh` / `en` 可部分覆盖内置文案，其他 key 需完整 `LocaleMessages`；默认英文日期 `Dec 28, 2026`、中文日期 `2026年12月28日`，可用 `dateFormat` 覆盖 |
| `palette` | 必填 | 全局四色调色板 `base / surface / accent / highlight` |
| `brand` | 必填 | `{ logo, mobileLogo, textBrand }` 图片资产路径（相对配置目录） |
| `background` | 必填 | `{ src, credits? }`；`src` 可为视频 / GIF / 图片路径（相对配置目录） |
| `definitionsPath` | `<sourceDir>/content/definitions.yml` | 标签定义文件 |
| `showDrafts` | `false` | 生成草稿页并显示草稿标记 |
| `feeds.rss` / `feeds.sitemap` | `true` | 控制 `rss.{locale}.xml` 与分语言 sitemap |
| `navigation.items` | `[]` | 内部 href 以 `/` 开头且不含语言前缀；外部链接样式一致并自动追加 `↗` |
| `navigation.externalTarget` | `'_blank'` | 外部链接目标 |
| `socialLinks.items` | `[]` | 侧幕底部社交图标链接；`icon` 为站点公开路径或地址 |
| `release.urlSegment` | `'releases'` | 作品 URL 段 |
| `release.index.pagination` | `12` | 正整数或 `false` |
| `news.urlSegment` / `articleUrlSegment` / `tags.urlSegment` | `'news'` / `'article'` / `'tags'` | 新闻 URL 段 |
| `news.index.pagination` | `12` | 正整数或 `false` |

已移除的旧版选项不再被接受；未知字段、已移除字段与非法值都会导致构建失败。`locales` 不再要求声明语言路由路径。

### 内容目录

默认内容根是 VuePress source 下的 `content/`：

```text
content/
├── definitions.yml
├── home/
│   ├── content.yml
│   ├── zh.md
│   └── en.md
├── releases/
│   └── my-release/
│       ├── content.yml
│       ├── book.yml
│       ├── zh.md
│       ├── en.md
│       └── assets/
├── news/
│   └── hello/
│       ├── content.yml
│       ├── zh.md
│       └── en.md
└── pages/
    └── about/
        ├── content.yml
        ├── zh.md
        └── en.md
```

`home/content.yml`：

```yaml
type: home
draft: false
```

`releases/my-release/content.yml`：

```yaml
type: release
slug: my-release
date: 2026-08-11
artwork: ./assets/artwork.webp
cover: ./assets/cover.webp
backdrop: ./assets/backdrop.mp4
logo: ./assets/album-logo.svg
logoEffect: light
hint:
  zh: 2026.08.11 · 专辑
  en: 2026.08.11 · Album
palette:
  base: '#001B33'
  surface: '#0E4A5C'
  accent: '#7FB7C4'
  highlight: '#D8EEF2'
```

`releases/my-release/book.yml`：

```yaml
type: album
title:
  zh: 我的专辑
  en: My Album
copyright: © 2026 Example
credit:
  catalogNumber: SYN-001
  illustrator: 插画师
  mastering: Mastering Studio
album:
  discs:
    - title:
        zh: 第一碟
        en: Disc One
      tracks:
        - title:
            zh: 第一曲
            en: Track One
          artists: [Synctrol]
          duration: 272
```

`news/hello/content.yml`：

```yaml
type: news
slug: hello
date: 2026-08-11
tags:
  - release
```

`pages/about/content.yml`：

```yaml
type: page
slug: about
```

首页 Markdown 直接写「关于我们」正文与按钮组件（不再需要任何 Logo 占位块）：

```md
---
title: 示例站点
description: 首页 SEO 摘要
---

我们记录声音，也描述波动。

<ButtonGroup>
<Button href="/releases/">查看作品</Button>
<Button href="/news/">阅读新闻</Button>
</ButtonGroup>
```

## 主题使用要求

运行时与包契约：

- Node.js `^20.9.0 || >=22.0.0`
- Vue `^3.5.0`
- VuePress `^2.0.0-rc.24`
- 本包是主题；请在自己的站点仓库安装使用。

配置与托管：

1. `siteUrl` 必填，必须是无路径、无查询、无 hash、无尾斜杠的绝对 `http:` / `https:` origin。
2. 自定义域名使用 VuePress `base: '/'`；项目页托管使用带尾斜杠的子路径，例如 `/repo-name/`。
3. 所有页面共用单一 URL 与单一根 `/index.html`；不再生成语言路由或根语言跳转页。
4. `locales` 需要覆盖每一个主题 locale key；`lang` 用于 `<html lang>`、浏览器语言匹配与日期格式。

内容与构建：

- 必须恰好有一个可发布的 Home 包。
- 引用未声明的 tag、未知 YAML 字段、嵌套内容包、重复 slug、最终路由冲突、缺失资源、未知 Markdown 组件（包括已移除的旧组件）都会导致构建失败。
- `date` / `updated` 必须是 `YYYY-MM-DD`；`updated` 不得早于 `date`。
- 每个 `release` 必须提供完整四色 `palette`；`backdrop` 支持视频 / GIF / 图片，缺省回退 `artwork`。
- `background.src` 与 `backdrop` 使用单一资源路径，按扩展名自动识别媒体类型。
- `.vuepress/public` 只放固定文件名资源（如 `CNAME`、`robots.txt`、社交图标）；品牌与背景资产建议放在配置目录的 `assets/`、`media/` 中走哈希管线。
- 从旧版本升级：旧版本曾把内容哈希资产镜像到 `.vuepress/public/assets/content/`。新版本不再写入该目录，仅对初始化阶段校验过文件名哈希与内容哈希的 public 旧镜像候选，在最终输出仍为相同内容时将其从 `dist` 排除（不跟随符号链接，也不会删除你的 `public` 文件）；如果 `public/assets` 或 `public/assets/content` 迁移路径各级存在符号链接，构建会报错并要求先改为真实文件或整理旧镜像。请逐项核对 warning 列出的候选文件后再清理，不要笼统删除整个目录。
- SEO 产物：`sitemap.xml` 为 sitemap 索引，`sitemap.{locale}.xml` 为各语言 URL 列表（同一批干净 URL），`rss.{locale}.xml` 为各语言 RSS；同时输出 `synctrol-csp.json`，不向 HTML 注入 CSP meta。
- `prefers-reduced-motion: reduce` 下所有背景与品牌过渡即时完成；媒体加载失败保持上一状态并只在 console 警告一次。

## 设计参考与测试站点

- 最终原型与组件库随仓库保存：打开 `docs/prototypes/index.html`。
- 测试站点位于 `examples/showcase/`，包含提供的背景视频、品牌 Logo、Text Brand，以及从 [CDCat](https://cdcat.net) 抓取的专辑资料（CC BY-SA 4.0）；测试专辑均以封面作为 `backdrop`，不单独制作专辑 Logo 并使用专辑标题回退。
- 重新生成测试站点内容：

```bash
node scripts/scrape-cdcat.mjs
npm run build
npm run build:showcase
npm run test:showcase
```

开发命令：

```bash
npm install
npm test
npm run build
npm run assert:build-artifacts
npm run assert:pack
npm run assert:exports
npm run test:consumer-smoke
```
