# vuepress-theme-synctrolling INSTRUCTION

本文件是 `vuepress-theme-synctrolling` 的使用说明，面向站点维护者与需要自动生成站点配置的 AI 助手。内容包括快速开始、部署、完整主题配置模型、内容模型、Markdown 组件契约、视觉/交互契约与常用命令。

当前文档对应主题版本 `0.4.0`。`README.md` 只保留内部使用声明；实际安装、配置与部署以本文件为准。

## 1. 快速开始

### 1.1 运行环境

- Node.js `^20.9.0 || >=22.0.0`
- Vue `^3.5.0`
- VuePress `^2.0.0-rc.24`
- 主题包：`vuepress-theme-synctrolling`

本仓库发布的是主题 npm 包，不是可直接部署的 Synctrol 官网。请在自己的站点仓库中安装主题；不要在本仓库根目录运行站点构建并把产物当作官网。

### 1.2 安装主题

在自己的 VuePress 2 站点仓库中安装：

```bash
npm install vuepress vuepress-theme-synctrolling
```

若使用 Vite 构建器（推荐，与测试站点一致）：

```bash
npm install @vuepress/bundler-vite
```

主题的 peerDependencies 为 `vue ^3.5.0` 与 `vuepress ^2.0.0-rc.24`；版本不匹配可能导致 VuePress 运行时错误。

### 1.3 最小站点结构

```text
my-site/
├── package.json
├── .vuepress/
│   ├── config.ts
│   ├── assets/
│   │   ├── logo.png
│   │   ├── mobile-logo.png
│   │   └── text-brand.png
│   ├── media/
│   │   └── background.mp4
│   └── public/
│       ├── CNAME              # 可选，固定文件名资源
│       └── robots.txt         # 可选
└── content/
    ├── definitions.yml        # 必须存在；至少声明用到的新闻 tags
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
    ├── footer/
    │   ├── zh.md
    │   └── en.md
    └── pages/
        └── about/
            ├── content.yml
            ├── zh.md
            └── en.md
```

### 1.4 最小可运行配置

`.vuepress/config.ts`：

```ts
import { defineUserConfig } from 'vuepress'
import { viteBundler } from '@vuepress/bundler-vite'
import {
  enMessages,
  synctrolTheme,
  zhMessages,
} from 'vuepress-theme-synctrolling'

export default defineUserConfig({
  base: '/',
  bundler: viteBundler(),
  shouldPrefetch: false,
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

`shouldPrefetch: false` 关闭 VuePress 默认在所有页面预取全部路由 chunk 的行为，避免慢网下预取流量占满连接、拖慢首屏与点击后的跳转；主题不做全量或 hover 预取，目标路由 chunk 在点击时才开始加载。

`content/definitions.yml`（即使暂时没有新闻，也必须提供定义文件；内容可为空 `tags: {}`）：

```yaml
tags:
  release:
    title:
      zh: 作品发布
      en: Releases
```

`content/home/content.yml`：

```yaml
type: home
```

`content/home/zh.md`：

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

`content/home/en.md`：

```md
---
title: Example Site
description: Home SEO description
---

We record sound and describe waves.

<ButtonGroup>
<Button href="/releases/">Releases</Button>
<Button href="/news/">News</Button>
</ButtonGroup>
```

`package.json` 可添加：

```json
{
  "scripts": {
    "dev": "vuepress dev .",
    "build": "vuepress build ."
  }
}
```

本地开发与构建：

```bash
npx vuepress dev .
npx vuepress build .
```

默认输出目录为 `.vuepress/dist`；也可以在 `defineUserConfig` 中用 `dest` 指定绝对路径。

### 1.5 字体与 head

主题字体栈使用 `'Plus Jakarta Sans'` 与 `'Noto Sans SC'`（不随主题打包字体文件）；不引入网络字体时自动回退到系统中文字体与无衬线字体栈，这也是慢网下最快的方案。

如需自定义字体，请将裁剪后的字体子集随站点自托管（`@font-face` + `font-display: swap`），不要把第三方字体 CSS 当作阻塞样式表直接引用；同步加载的外部字体列表在慢网或受限网络中会阻塞渲染并占用大量连接，点击其他页面前请确保站点没有这类请求。演示站默认使用系统字体回退，不加载外部字体。

## 2. 部署

### 2.1 构建产物

`vuepress build .` 生成纯静态站点（输出到 `dest`，默认 `.vuepress/dist`），不需要 Node 服务端或数据库。主要产物：

- 每个路由的 `index.html`（单一 URL，不生成 `/zh/`、`/en/` 语言页面副本）
- `404.html`
- `assets/global/...`：配置目录中声明的全局品牌/背景/SEO 资源（带内容哈希）
- `assets/content/{type}/{slug}/...`（`home` 为 `assets/content/home/...`，导航页脚为 `assets/content/footer/...`）：内容包与页脚资源（带内容哈希）
- `sitemap.xml`（sitemap 索引）与 `sitemap.{locale}.xml`（由 `feeds.sitemap` 控制）
- `rss.{locale}.xml`（由 `feeds.rss` 控制）
- `synctrol-csp.json`（根据页面实际使用的 `OnlinePlayer` 汇总 `frame-src` / `media-src` / `connect-src`）
- `synctrol-assets.json`（资产的语义角色、缩放前后尺寸、格式与缩略图分类清单，供下游压缩/后处理读取）

将整个输出目录上传到任意静态托管/CDN 即可。静态服务器需要支持目录 `index.html`：

- Nginx：`try_files $uri $uri/ =404;`，`error_page 404 /404.html;`
- GitHub Pages / Cloudflare Pages / Netlify / Vercel 等按默认静态目录处理
- 不要只部署 `index.html` 而遗漏 `assets/` 与根目录的 XML/JSON 文件

### 2.2 `base` 与 `siteUrl`

这是最容易配置错的两项：

- VuePress `base` 是**部署路径**，必须以 `/` 开头并以 `/` 结尾：
  - 自定义域名或根路径部署：`base: '/'`
  - GitHub Pages 项目页：`base: '/仓库名/'`
- 主题 `siteUrl` 是**站点 origin**，必须是绝对 `http://` 或 `https://` 地址，不带路径、查询串、hash、凭据或末尾斜杠：
  - 正确：`https://example.com`、`https://synctrol.example`
  - 注意：末尾斜杠会被规范化掉，但规范写法不要带；`https://example.com/site`、`/` 会构建失败
  - 错误：`http://...` 不能用于 SEO 资源的绝对 URL（SEO 资源要求 HTTPS）

资源 URL、canonical、Open Graph、sitemap、RSS 都会使用这两个值。`base` 会被 VuePress 自动加到站内链接与静态资源公开 URL 前面；`siteUrl` 用于生成绝对地址。

### 2.3 常见托管方式

**GitHub Pages**

- 项目页：`base: '/仓库名/'`，`siteUrl` 填 `https://用户名.github.io`（`siteUrl` 仍不带路径）
- 用户/组织页或自定义域名：`base: '/'`
- 自定义域名使用 `.vuepress/public/CNAME`（固定文件名，不要走内容哈希管线）
- 构建命令：`npm ci && npm run build`，发布目录：`.vuepress/dist`

**Cloudflare Pages / Netlify / Vercel**

- Framework preset 选 None / 自定义静态构建
- Build command：`npm run build`（或 `npx vuepress build .`）
- Output directory：`.vuepress/dist`
- Node 版本：20 或 22 及以上
- 404 页面已自动生成 `404.html`，平台可设置为 404 fallback

**自建静态服务器**

- 将 `.vuepress/dist` 作为站点根目录
- 正确配置 MIME：`.xml` 为 `application/xml` 或 `text/xml`，`.json` 为 `application/json`，`.js` 为 `text/javascript`
- 如果使用自定义安全头，可按 `synctrol-csp.json` 合并 CSP 指令；主题不会向 HTML 注入 CSP `<meta>`

### 2.4 `.vuepress/public` 规则

`.vuepress/public` 只放固定文件名资源（如 `CNAME`、`robots.txt`、固定路径的社交图标）：

- 不要把手动文件放进 `.vuepress/public/assets/content/` 作为内容资源镜像；内容资源由主题哈希管线输出到 `assets/content/...`
- 主题配置中相对配置目录的路径（如 `./assets/logo.png`、`./media/bg.mp4`）会自动进入全局哈希管线，输出到 `assets/global/...`
- 根路径 `/assets/icons/github.svg` 属于 public 静态资源，主题只按 `base` 拼 URL，不做哈希
- 从旧版本升级时，若 `.vuepress/public/assets/content/` 存在旧镜像，构建会警告部分候选文件；需要逐项核对 warning 后手动清理，不要整目录盲删。若 `public/assets` 或 `public/assets/content` 迁移路径各级存在符号链接，构建会直接报错，需先改为真实文件

### 2.5 主题仓库发布流程（维护者）

本仓库不是站点，发布的是 npm 包。仓库包含：

- `.github/workflows/ci.yml`：推送到 `main` 时运行 `npm test`、构建、`assert:*`、`test:consumer-smoke`
- `.github/workflows/publish.yml`：推送 `v*` tag 时使用 Node 24 + npm Trusted Publishing（OIDC）发布到 npm，并运行 `prepublishOnly` 全套检查

发布前在 `main` 上：

```bash
npm run verify:release
```

确认 `package.json`、`package-lock.json` 版本与 tag 一致，更新 `CHANGELOG.md`，提交后创建并推送 tag：

```bash
git tag -a vX.Y.Z -m "vX.Y.Z"
git push origin main
git push origin vX.Y.Z
```

## 3. 主题配置模型

### 3.1 `SynctrolThemeOptions` 完整形状

```ts
interface SynctrolThemeOptions {
  siteUrl: string
  definitionsPath?: string
  mainLocale: string
  locales: Record<string, LocaleOptions>
  showDrafts?: boolean
  showLatestRelease?: boolean
  palette: Palette4
  brand: BrandOptions
  background: MediaBackgroundConfig
  feeds?: {
    rss?: boolean
    sitemap?: boolean
  }
  navigation?: NavigationOptions
  socialLinks?: SocialLinksOptions
  release?: ReleaseOptions
  news?: NewsOptions
  imageSizes?: ImageSizesInput
  seo: SeoOptions
}

type ImageSourceRole =
  | 'releaseArtwork'
  | 'newsArtwork'
  | 'giftDetails'
  | 'backdrop'
  | 'albumLogo'
  | 'textBrand'
  | 'desktopLogo'
  | 'mobileLogo'
  | 'sharingImage'
  | 'avatar'
  | 'embedded'
  | 'unmanaged'
type ImageSizeRole =
  | 'releaseArtwork'
  | 'newsArtwork'
  | 'giftDetails'
  | 'backdrop'
  | 'albumLogo'
  | 'textBrand'
  | 'desktopLogo'
  | 'mobileLogo'
  | 'sharingImage'
  | 'avatar'
  | 'embedded'
  | 'thumbnail'
type ImageRole = ImageSourceRole | 'thumbnail'

interface ImageSizeRule {
  width: number
  height: number
}

type ImageSizesInput = Partial<Record<ImageSizeRole, Partial<ImageSizeRule>>>

interface Palette4 {
  base: string
  surface: string
  accent: string
  highlight: string
}

interface LocaleOptions {
  lang: string
  label: string
  dateFormat?: Intl.DateTimeFormatOptions
  messages?: Partial<LocaleMessages>
}

interface BrandOptions {
  logo: string
  mobileLogo: string
  textBrand: string
}

interface MediaBackgroundConfig {
  src: string
  credits?: Multilanguage
}

interface NavigationOptions {
  items?: NavigationItem[]
  externalTarget?: '_blank' | '_self'
}

interface NavigationItem {
  label: Multilanguage
  href: Multilanguage
  icon?: string
}

interface SocialLinksOptions {
  items?: SocialLink[]
}

interface SocialLink {
  label: Multilanguage
  icon: string
  url: string
}

interface ReleaseOptions {
  urlSegment?: string
  index?: {
    enabled?: boolean
    pagination?: number | false
  }
  artworkPlaceholder?: string
}

interface NewsOptions {
  urlSegment?: string
  articleUrlSegment?: string
  index?: {
    enabled?: boolean
    pagination?: number | false
  }
  tags?: {
    urlSegment?: string
    index?: {
      enabled?: boolean
    }
  }
}

interface SeoOptions {
  name: Multilanguage
  description: Multilanguage
  defaultImage: string
  organization: {
    name: string
    logo: string
  }
  collections: {
    release: {
      title: Multilanguage
      description: Multilanguage
    }
    news: {
      title: Multilanguage
      description: Multilanguage
    }
  }
}
```

### 3.2 顶层字段默认值与约束

| 字段 | 必填 | 默认 | 约束 |
| --- | --- | --- | --- |
| `siteUrl` | 是 | — | 绝对 `http:` / `https:` origin；无路径、查询、hash、凭据；末尾斜杠会被规范化，推荐不写 |
| `definitionsPath` | 否 | `<sourceDir>/content/definitions.yml` | 相对路径相对 `.vuepress` 配置目录解析；绝对路径原样使用；也可指向外部文件 |
| `mainLocale` | 是 | — | 必须是 `locales` 的 own key；同时用于 `Multilanguage` 必填项与回退 |
| `locales` | 是 | — | 至少包含 `mainLocale`；每项只允许 `lang` / `label` / `dateFormat` / `messages` |
| `showDrafts` | 否 | `false` | `true` 时生成草稿页并显示草稿标记；否则隐藏草稿（Home 不可发布时报错） |
| `showLatestRelease` | 否 | `true` | 是否在首页欢迎区显示「最新作品」卡片；设为 `false` 时标题区仅保留 Text Brand |
| `palette` | 是 | — | 恰好 `base` / `surface` / `accent` / `highlight` 四色，值为 `#RGB` 或 `#RRGGBB` |
| `brand` | 是 | — | 恰好 `logo` / `mobileLogo` / `textBrand`，均为非空字符串 |
| `background` | 是 | — | 恰好 `src` / `credits?`；`src` 扩展名必须是视频、GIF 或图片 |
| `feeds` | 否 | `{ rss: true, sitemap: true }` | `rss` / `sitemap` 必须为布尔值 |
| `navigation` | 否 | `{ items: [], externalTarget: '_blank' }` | `items` 为数组；`externalTarget` 只允许 `_blank` / `_self` |
| `socialLinks` | 否 | `{ items: [] }` | `items` 为数组；每项 `label` / `icon` / `url` 均必填 |
| `release` | 否 | 见下表 | 可配置 URL 段、索引开关/分页与缺图占位 |
| `news` | 否 | 见下表 | 可配置新闻索引/文章/标签 URL 段与开关/分页 |
| `imageSizes` | 否 | 见 3.8 | 按可调整语义角色覆盖最大宽高；只缩放不放大，不改格式；`unmanaged` 不可配置 |
| `seo` | 是 | — | 所有字段必填，包含 `release` 与 `news` 两个集合文案 |

验证是严格的：任何未知字段、已移除字段、缺失必填字段、空必填字符串、错误类型、非法枚举或不安全键（`__proto__` / `prototype` / `constructor`）都会导致构建失败。

### 3.3 `locales` 与 `LocaleMessages`

- key 控制源文件名（`zh.md`、`en.md`）与 `Multilanguage` 查找键。
- `lang` 用于 `<html lang>`、浏览器语言匹配、`Intl` 日期格式与 hreflang；例如 `zh-CN`、`en-US`。
- `label` 显示在语言切换入口。
- `dateFormat` 可选，类型为 `Intl.DateTimeFormatOptions`。默认：
  - `lang` 以 `zh` 开头：`{ year: 'numeric', month: 'long', day: 'numeric' }` → `2026年12月28日`
  - 其他：`{ year: 'numeric', month: 'short', day: 'numeric' }` → `Dec 28, 2026`
  - 格式化固定使用 UTC，`YYYY-MM-DD` 不会因本地时区偏移到前一天。
- `messages`：
  - key 为 `zh` / `en` 时可直接复用导出的 `zhMessages` / `enMessages`，也可只传部分字段覆盖；
  - 其他语言 key 必须提供完整 `LocaleMessages` 对象；
  - 允许的字段集合固定（未知字段会报错）：
    `draft`、`translationUnavailable`、`menu`、`close`、`home`、`language`、`published`、`previousPage`、`nextPage`、`updated`、`album`、`disc`、`track`、`giftDetails`、`gifts`、`giftItems`、`readMore`、`allReleases`、`allNews`、`latestRelease`、`listenAndGet`、`activateEmbed`、`embedFailed`、`openExternal`、`emptyReleases`、`emptyNews`、`notFoundTitle`、`notFoundDescription`、`notFoundBackHome`、`paginatedTitle`、`tagArchiveTitle`、`credits`、`creditCopyright`、`creditReleaseDate`、`creditCatalogNumber`、`creditIllustrator`、`creditDesigner`、`creditMastering`、`creditMix`、`creditWebDesign`、`creditProducer`、`creditSpecialThanks`、`navigationLoading`、`navigationFailed`
  - 文案模板占位符：`disc` / `track` 用 `{number}`；`activateEmbed` / `embedFailed` / `openExternal` 用 `{platform}`；`paginatedTitle` 用 `{title}` / `{page}`；`tagArchiveTitle` 用 `{tag}` / `{title}`。

### 3.4 调色板与固定视觉 token

- `palette` 只有四个槽位：`base`（舞台深底）、`surface`（面板/次级底）、`accent`（强调/交互）、`highlight`（文字/高亮）。
- 所有非图片 UI 颜色通过四个 CSS 变量或其 `color-mix()` / 透明度派生；不允许新增硬编码 UI 颜色。唯一例外是 SPA 导航失败提示的固定语义红色 `--syn-route-loader-error`（定义在 `tokens.css`）。
- 固定深色主题，不支持真实亮暗切换；不提供 `defaultColorMode` 等选项。
- 固定排版角色不可配置（16px 根字号，rem）：

| 角色 | 字号 | 字重 | 行高 | 字距 | CSS 变量/用途 |
| --- | --- | --- | --- | --- | --- |
| 展示 Display | `3rem` / 48px (`--syn-font-size-display`) | 200 (`--fw-display`) | 1.05 | 0.02em | 页面大标题、区块标题、专辑标题 |
| 标题 Heading | `1.5rem` / 24px (`--syn-font-size-heading`) | 300 (`--fw-heading`) | 1.25 | 0.04em | 条目标题、曲目标题 |
| 正文 Body | `1rem` / 16px (`--syn-font-size-body`) | 400 (`--fw-body`) | 1.9 | 0.04em | 段落、摘要、正文 |
| 导航 Nav | `1rem` / 16px (`--syn-font-size-nav`) | 400 (`--fw-nav`) | 1 | 0.24em | 侧幕导航、按钮、标签页、分页 |
| 辅助 Meta | `0.75rem` / 12px (`--syn-font-size-meta`) | 600 (`--fw-meta`) | 1 | 0.2em | 日期、标签、曲目信息、说明文字 |

字体：`'Plus Jakarta Sans'`、`'Noto Sans SC'`，系统回退。不要新增配色、圆角、断点、壳层几何或展示字体的配置项。

### 3.5 品牌、背景与资源路径

资源引用三种形式：

1. **配置目录相对路径**（推荐品牌/背景资源）：`./assets/logo.png`、`./media/background.mp4`。由全局资源管线复制并哈希，输出 `/assets/global/{name}.{hash}.{ext}`。
2. **站点根路径**（固定 public 资源）：`/assets/icons/github.svg`。不会哈希，运行时自动加 `base`。
3. **远程 HTTPS URL**：用于社交/内容组件等；SEO 的 `defaultImage` 与 `organization.logo` 若为远程地址必须是 `https://`（`http://` 报错）。

具体选项：

- `brand.logo`：完整站点 Logo lockup 图片，渲染在桌面侧幕顶部方形槽；CSS mask 用 `highlight` 着色。建议透明底、单色 PNG/SVG。
- `brand.mobileLogo`：移动端顶栏/抽屉横向 Logo（图案在左、文字在右），同样 mask 着色。
- `brand.textBrand`：首页欢迎区左下 Text Brand 图片，mask 着色；PC 端最大宽度 `486px`，高度按宽度与 `354 / 130` 比例自动计算；空间不足时「最新作品」卡片整体换行而不压缩。
- `background.src`：全局背景媒体单一路径，按扩展名识别：
  - 视频：`.mp4`、`.webm`
  - GIF：`.gif`
  - APNG：`.apng`
  - 图片：`.png`、`.jpg`、`.jpeg`、`.webp`、`.avif`、`.svg`
- `background.credits`：可选 `Multilanguage`，显示在首页右上角背景署名位置。
- `release.artworkPlaceholder`：可选，作品缺少 `artwork` 时用于作品索引、首页作品网格与最新作品卡片的占位图；不会自动作为专辑详情页主图。
- `seo.defaultImage`：默认社交分享图/Open Graph 缺省图。
- `seo.organization.logo`：组织 Logo（JSON-LD 等 SEO 使用）。
- `socialLinks.items[].icon`：侧幕/抽屉社交图标的 mask 图源。

专辑 `backdrop`、`artwork` 与 `sharingImage` 属于内容包声明资产，语言为包内相对路径（见第 4 节），按内容哈希管线输出。

### 3.6 `navigation`、`socialLinks` 与 `seo`

`navigation`：

```ts
navigation: {
  items: [
    { label: { zh: '首页', en: 'Home' }, href: '/' },
    { label: { zh: '作品', en: 'Releases' }, href: '/releases/' },
    { label: { zh: '新闻', en: 'News' }, href: '/news/' },
    { label: { zh: '关于', en: 'About' }, href: '/about/' },
    { label: 'CDCat', href: 'https://cdcat.net/' },
  ],
  externalTarget: '_blank',
}
```

- `href` 支持 `Multilanguage` 字符串或按语言 map。
- 以 `/` 开头的内部链接必须语言无关：不能以已配置的 locale key 作为第一段（例如不能写 `/zh/releases/`，应写 `/releases/`）。
- 外部链接（协议或 `//` 开头）自动追加 `↗`，并按 `externalTarget` 设置 `target` 与 `rel`。
- `icon` 字段在类型与校验中保留为非空字符串，但当前侧幕/抽屉导航模板只渲染文字标签，不渲染图标。

`socialLinks`：

```ts
socialLinks: {
  items: [
    {
      label: 'GitHub',
      icon: '/assets/icons/github.svg',
      url: 'https://github.com/synctrol',
    },
  ],
}
```

- `label` 支持 `Multilanguage`；`icon` 支持全局资产相对路径、根路径或 URL；`url` 为非空字符串。
- 通过 `<SocialLinks />` 组件渲染为图标外链行，固定 `target="_blank" rel="noopener noreferrer"`；默认导航页脚包含 `<SocialLinks />`，也可以在 `content/footer/<locale>.md` 中移动到任意位置。

`seo`：

- `name` / `description` 支持 `Multilanguage`；用于页面默认描述、RSS channel 等。
- `collections.release` / `collections.news` 的 `title` 与 `description` 用于集合页标题/描述及分页标题模板。
- `organization.name` 与 `organization.logo` 用于结构化数据。
- `defaultImage` 与 `organization.logo` 相对配置目录时进入全局哈希管线。

### 3.7 `release` 与 `news` 路由/索引选项

| 选项 | 默认 | 说明 |
| --- | --- | --- |
| `release.urlSegment` | `'releases'` | 作品索引段；合法路由段（无 `/?#`、不能 `.`/`..`、不能以 `_` 开头） |
| `release.index.enabled` | `true` | `false` 时不生成作品索引页；首页不显示「全部作品」入口，最多直接展示 8 张作品卡 |
| `release.index.pagination` | `12` | 正整数或 `false`；`false` 表示不分页，仅生成第一页 |
| `release.artworkPlaceholder` | 无 | 作品缺 `artwork` 时的全局资产占位图 |
| `news.urlSegment` | `'news'` | 新闻索引段 |
| `news.articleUrlSegment` | `'article'` | 新闻详情段（例如 `/article/{slug}/`） |
| `news.index.enabled` | `true` | 是否生成新闻索引页；关闭时首页不显示「全部新闻」链接 |
| `news.index.pagination` | `12` | 正整数或 `false` |
| `news.tags.urlSegment` | `'tags'` | 新闻标签索引/归档段 |
| `news.tags.index.enabled` | `true` | 是否生成标签总索引页；单个标签归档仍按实际新闻生成 |

分页从第 2 页起使用 `/page/{page}/`，第 1 页是索引本身。

### 3.8 图片尺寸、缩略图与资产分类清单

`imageSizes` 用于按语义角色调整图片最大尺寸，可只覆盖 `width` 或 `height`，其余字段沿用默认值；所有值必须是正整数。上游只做尺寸缩放：保持宽高比与原始文件格式/扩展名，不放大、不转换格式、不清理 alpha；需要重编码时保持原格式并使用高保真设置，进一步的压缩由下游完成。

| 角色 | 默认最大尺寸 | 作用对象 |
| --- | --- | --- |
| `releaseArtwork` | `800×800` | release `artwork`、`release.artworkPlaceholder`、page `artwork` |
| `newsArtwork` | `1400×1400` | news `artwork`（生成 LQIP 占位；页面最大展示 700×700） |
| `giftDetails` | `800×800` | `gift.items[].giftDetails`（Gift 商品多图；不生成 LQIP 与缩略图） |
| `sharingImage` | `500×500` | release/news/page 的 `sharingImage`（仅 OG/分享，不用于页面展示） |
| `backdrop` | `2000×2000` | release/news `backdrop`、全局 `background.src`（仅栅格静态图；视频/SVG/GIF 原样保留） |
| `albumLogo` | `840×220` | release `logo` |
| `textBrand` | `800×800` | `brand.textBrand` |
| `desktopLogo` | `256×256` | `brand.logo` |
| `mobileLogo` | `160×48` | `brand.mobileLogo` |
| `avatar` | `100×100` | `<Member avatar="...">` 头像 |
| `embedded` | `1400×1400` | 其余页面实际渲染的图片/视频，例如 Markdown 图片、`Figure`、`Social` 图标、页脚 Markdown 媒体、配置为相对路径的 `socialLinks.items[].icon`（视频/SVG/GIF 原样保留） |
| `thumbnail` | `400×400` | 首页与作品目录入口封面（release `artwork` / `release.artworkPlaceholder`）的缩略图 |
| `unmanaged` | — | 其余进入哈希管线的文件，例如 PDF 等附件、仅用于 SEO 的 `seo.defaultImage` / 独立 `organization.logo`、未命中的配置资源；仅作分类，不缩放、不生成缩略图，也不可写入 `imageSizes` |

- 缩放方式为 `fit: inside` + `withoutEnlargement`：宽高是最大边界盒，源图已小于边界盒时不重写文件；需要缩放时使用原格式输出，并在内容哈希路径中写入新哈希。
- 同一源图被多个角色引用时，按 `releaseArtwork → newsArtwork → giftDetails → backdrop → albumLogo → textBrand → desktopLogo → mobileLogo → sharingImage → avatar → embedded → unmanaged` 的优先级选定一个角色。
- 入口封面缩略图以 `<name>.thumb.<hash>.<ext>` 同目录输出（源图本身不超过 `thumbnail` 边界时直接复用主图 URL）；首页最新作品卡、首页作品网格与作品目录卡片的 `artworkThumbnail` 使用该缩略图，组件在缺失时回退到 `artwork`。专辑详情页仍使用完整 `artwork`。`gift.items[].giftDetails` 归入 `giftDetails` 但默认不生成 LQIP 或缩略图；同一源图若同时是入口封面，仍会生成并关联缩略图；news `artwork` 生成 LQIP 且不生成缩略图，page `artwork` 与 `sharingImage` 不生成缩略图。
- 内容包 Markdown 中实际渲染的图片与组件媒体（如 `Figure`、`Social` 图标、`Member.avatar`）、页脚 Markdown 媒体及全局 `socialLinks` 相对路径图标会被归入对应角色；Markdown 中仅作为链接出现的附件、仅用于 SEO 元数据的图片与未命中角色的哈希资源归入 `unmanaged`。`.vuepress/public` 下的固定路径资源不进入清单。
- 构建会在输出根目录写出 `synctrol-assets.json`：包含 `version`、`base`、解析后的 `imageSizes` 以及 `assets` 清单；每项均带明确的 `role`（不会再出现 `null`），记录 `kind`、`role`、`path`、`publicPath`、`format`、缩放前后宽高与 `resized`，有缩略图的主资源带 `thumbnail`，独立缩略图条目角色为 `thumbnail` 并带 `source` / `sourceRole`。清单不包含本机绝对路径。

### 3.9 已移除/禁止的配置

以下旧配置或写法不再接受，出现会直接失败：

- `defaultColorMode`、`topbarText`、`footbarText`、`featureFont`、`linkCloud`、`sounds`、`music`、`platforms`
- 背景提供者模块字符串/虚拟模块；背景只能是 `background: { src, credits? }`
- `locales.*.path` 或任何语言路由前缀；没有 `/{locale}/` 页面、根语言路由页或 `?lang=`
- `definitions.yml` 中的 `platforms` 或标签之外字段
- `book.yml` 的 `links`、`album.covers`、顶层 `desc` / `authors` 等字段
- Gift `book.yml` 的旧字段 `gift.items[].covers`（已改名为 `gift.items[].giftDetails`）
- `content.yml` 的旧字段 `cover`（已改名为 `sharingImage`；News/Page 另增 `artwork` 作为页面主图）
- `home-logo` formatter
- 旧组件：`AlbumArtwork`、`AlbumIdentity`、`AlbumCovers`、`AlbumPlatform`、`NewAlbumReleased`、`LinkCloud`、`ThemeMode`、旧 `Player` 等；请使用当前组件表

## 4. 内容模型

### 4.1 内容包与发现规则

- 默认内容根：VuePress source dir 下的 `content/`。
- 含 `content.yml` 的目录就是一个**内容包**；递归扫描普通目录。
- 内容包不能嵌套：`content.yml` 目录内不能再有另一个含 `content.yml` 的目录。
- 同目录下的 `{localeKey}.md` 是该语言的 Markdown 正文（例如 `zh.md`、`en.md`）；文件名必须对应 `options.locales` 中的 key。
- `book.yml` 只允许出现在 `release` 包中。
- `content/footer/` 是导航栏页脚的特殊目录，不是内容包：它不需要也不应放 `content.yml`，按语言读取 `footer/<locale>.md`（见 4.8）。
- 必须恰好有一个可发布的 Home 包（`type: home`）；缺失或存在多个会报错。
- `slug` 相同的同类型（release / news / page）包视为冲突；不同内容类型可以共用 slug。
- 所有诊断错误会中止构建；未知字段、未知 markdown 组件、缺失资源、路由冲突都不会被静默忽略。

### 4.2 语言文件 frontmatter

每个 `{localeKey}.md` 必须以 `---` frontmatter 开头，只允许以下字段：

```yaml
---
title: 必填，非空字符串
description: 可选，非空字符串；home 必填（作为首页 SEO 描述）
draft: false  # 可选布尔值
---
```

- 未知 frontmatter 字段报错。
- Home 的 `description` 必填；其他类型可省略，省略时使用 `seo.description`。
- `draft: true` 隐藏该语言版本（`showDrafts: true` 时显示草稿标记）。
- 缺失非主语言 Markdown 或其为草稿时，回退到 `mainLocale` 正文并标记 `isFallback`（页面显示译文不可用标记、`noindex`）；缺失主语言或主语言草稿时，该包跳过并产生 warning；Home 在 `showDrafts: false` 下不可发布则构建报错。

### 4.3 `Multilanguage` 模型

```ts
type Multilanguage = string | Record<string, string>
```

- 字符串对所有语言生效。
- 对象必须包含 `mainLocale` 的 own string 条目，其余语言可缺失；缺失时回退到 `mainLocale`。
- 对象的所有 key 必须是安全路由段（非空、无 `/`、`?`、`#`、控制字符等），所有 value 必须是字符串。
- `content.yml` 的 `path` 例外：只能是单个字符串，所有语言共享。

### 4.4 URL 与路由规则

| 内容 | 默认 URL |
| --- | --- |
| Home | `/`（固定，不能改路径） |
| Release 索引 | `/{release.urlSegment}/` |
| Release 详情 | `/{release.urlSegment}/{slug}/` |
| News 索引 | `/{news.urlSegment}/` |
| News 详情 | `/{news.articleUrlSegment}/{slug}/` |
| News 标签总索引 | `/{news.urlSegment}/{news.tags.urlSegment}/` |
| News 标签归档 | `/{news.urlSegment}/{news.tags.urlSegment}/{tag}/` |
| Page 详情 | `/{slug}/` |

- `slug` 默认取内容包目录名；必须是安全非空路由段。
- `content.yml` 可选 `path` 可覆盖非 Home 详情页路径，必须同时以 `/` 开头和结尾，不能是 `/`，不能包含 `?` / `#`，每段都需安全；所有语言共用同一路径。
- 路由段不能以 `_` 开头，也不能包含 VuePress 会改写的字符（`! " # $ % & ' ( ) * + , : ; < = > ? @ [ \ ] ^ ` { | }` 等）；中文、字母、数字、空格、`-`、`.`、`~` 可用。
- 最终路由冲突（包括与集合页/自定义 `path` 冲突）会报错。
- Release 与 News 列表按 `date` 倒序、相同日期按 `slug` 字典序升序排列。
- 首页：作品最多取 8 个条目；若作品索引启用，前 7 个为作品，第 8 个位置显示「全部作品」入口并以第 8 个作品封面作底（不足 8 个时调整）；新闻最多 4 条。
- 单一 URL 页面实体：每个内容包只生成一个路由；客户端切换语言不刷新、不改 URL，同步更新页面正文、`html lang`、title/description、Open Graph 与 JSON-LD。

### 4.5 `definitions.yml`

路径由 `options.definitionsPath` 或默认 `<sourceDir>/content/definitions.yml` 决定。文件必须存在；只允许顶层 `tags` 字段：

```yaml
tags:
  release:
    title:
      zh: 作品发布
      en: Releases
```

- 每个 tag key 必须是安全非空路由段；每个 tag 只允许 `title`（必填 `Multilanguage`）。
- 其他字段（包括旧 `platforms`）报错。
- News 的 `tags` 中引用的每个 key 都必须在定义文件中存在，否则 `UNKNOWN_TAG` 报错。
- 标签总索引页按定义顺序列出所有 tags，并统计已发布新闻数量；单个标签归档只在有已发布新闻时生成。

### 4.6 `content.yml` 共同规则

- 文件必须是 YAML 普通映射。
- `type` 必填，只允许 `home` / `release` / `news` / `page`。
- `draft` 可选布尔值，默认 `false`；与 Markdown frontmatter 的 `draft` 取逻辑或。

#### Home

允许字段只有：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `type` | `'home'` | 必填 |
| `draft` | boolean | 可选，默认 `false` |

#### Release

允许字段：

| 字段 | 类型 | 必填/默认 | 说明 |
| --- | --- | --- | --- |
| `type` | `'release'` | 必填 | |
| `slug` | string | 默认目录名 | 安全路由段 |
| `date` | `YYYY-MM-DD` | 必填 | 真实公历日期 |
| `draft` | boolean | 默认 `false` | |
| `artwork` | string | 可选 | 作品索引、首页作品卡片与详情页主视觉；缺省列表使用 `release.artworkPlaceholder`；作为 backdrop 缺省回退 |
| `sharingImage` | string | 可选 | 仅用于社交分享/OG 图（旧字段 `cover` 已移除） |
| `path` | string | 可选 | 单字符串共享路径覆盖 |
| `hint` | Multilanguage | 可选 | 专辑页顶部辅助提示（不重复标题） |
| `logo` | string | 可选 | 专辑 Logo 图片；缺省回退当前语言标题 |
| `logoEffect` | `'none' \| 'dark' \| 'light'` | 默认 `none` | `none`：无 Logo 阴影、无移动端顶部遮罩、不改变 navbar 明暗；`dark`：深色 Logo 阴影（滚动加强）与移动端深色顶部遮罩，不改变 navbar 明暗；`light`：浅色辉光、提亮侧幕/移动端顶栏并使用浅色顶部遮罩 |
| `backdrop` | string | 可选 | 专辑背景媒体（视频/GIF/图片）；缺省回退 `artwork` |
| `backdropCenter` | `[number, number]` | 默认 `[0.5, 0.5]` | backdrop 图像重心，归一化 `[x, y]`（值域 0–1），映射为 `object-position`；backdrop 在 desktop 使用左侧补一个侧幕宽度的虚拟盒（从 -rail 到视口右缘），移动端直接使用视口，`object-fit: cover` 铺满且不额外缩放 |
| `palette` | Palette4 | **必填** | 专辑四色，完整 `base/surface/accent/highlight` 且为合法 hex |

示例：

```yaml
type: release
slug: my-release
date: 2026-08-11
artwork: ./assets/artwork.webp
sharingImage: ./assets/share.webp
backdrop: ./assets/backdrop.mp4
backdropCenter: [0.5, 0.5]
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

说明：

- `artwork` 用于作品方图/详情主视觉与入口卡片（优先 `artworkThumbnail` 400px 缩略图）；`sharingImage` 只用于社交分享/OG 图，二者不要混用；`sharingImage` 不显示在详情页 Hero 或作品卡片上，也不生成缩略图。旧字段 `cover` 不再接受。
- Gift 与 Album 都使用 release 的 `artwork` / `sharingImage`；`book.yml` 中 `gift.items[].giftDetails` 是商品自身的多张详情图，与 release 级字段独立。
- `backdrop` 必须具有受支持的媒体扩展名（`.mp4/.webm/.gif/.apng/.png/.jpg/.jpeg/.webp/.avif/.svg`）。
- `backdropCenter` 是归一化 `[x, y]` 数组，默认 `[0.5, 0.5]`；仅影响专辑详情页的 backdrop 叠层。桌面端计算重心时在左侧假设存在一个与右侧侧幕等宽的区域，backdrop 盒从该假设区域左缘延伸到实际视口右缘（中心对齐 `.syn-album-hero` 中心）；移动端导航位于顶部，直接使用视口。盒内通过 `object-fit: cover` 铺满并延伸到侧幕下方，不做额外缩放；`backdropCenter` 控制 `object-position` 在可用溢出内调整取景重心。其他页面的全局背景保持视口居中。
- 桌面端专辑页悬停专辑 Logo 超过 480ms 会切换显示社团 Logo，移出恢复；该交互与 `logoEffect` 无关。手机端导航抽屉右上角始终显示社团 Logo。
- 内容包内的 `artwork` / `sharingImage` / `logo` / `backdrop` 请使用包内相对路径 `./assets/...`，会进入内容哈希管线。

#### News

允许字段：

| 字段 | 类型 | 必填/默认 | 说明 |
| --- | --- | --- | --- |
| `type` | `'news'` | 必填 | |
| `slug` | string | 默认目录名 | 安全路由段 |
| `date` | `YYYY-MM-DD` | 必填 | 真实公历日期 |
| `updated` | `YYYY-MM-DD` | 可选 | 不得早于 `date` |
| `draft` | boolean | 默认 `false` | |
| `tags` | string[] | 必填 | 每个元素为非空字符串，且必须在 `definitions.yml` 中声明 |
| `artwork` | string | 可选 | 新闻详情页顶部主图；生成 LQIP 占位，不生成缩略图；页面最大展示 700×700 |
| `sharingImage` | string | 可选 | 仅用于社交分享/OG 图 |
| `backdrop` | string | 可选 | 新闻详情页背景媒体（视频/GIF/图片，视口居中叠层） |
| `path` | string | 可选 | 单字符串共享路径覆盖 |

```yaml
type: news
slug: hello
date: 2026-08-11
updated: 2026-08-12
tags:
  - release
artwork: ./assets/artwork.webp
sharingImage: ./assets/share.webp
backdrop: ./assets/backdrop.webp
```

#### Page

允许字段：

| 字段 | 类型 | 必填/默认 | 说明 |
| --- | --- | --- | --- |
| `type` | `'page'` | 必填 | |
| `slug` | string | 默认目录名 | 安全路由段 |
| `draft` | boolean | 默认 `false` | |
| `artwork` | string | 可选 | 页面详情页头主图 |
| `sharingImage` | string | 可选 | 仅用于社交分享/OG 图 |
| `path` | string | 可选 | 单字符串共享路径覆盖 |

```yaml
type: page
slug: about
```

### 4.7 `book.yml` 模型（仅 release）

`book.yml` 可选，只放在 `release` 内容包中；不存在时专辑详情只显示模板与 Markdown 正文。

顶层公共字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `type` | `'album' \| 'gift'` | 必填，决定分支 |
| `title` | Multilanguage | 必填；存在时作品展示标题使用 `book.title`（覆盖 Markdown frontmatter title） |
| `copyright` | string | 可选 |
| `credit` | BookCredit | 可选；固定键集合 |

`credit` 只允许：

```yaml
credit:
  catalogNumber: SYN-001
  illustrator: 插画师
  designer: 设计师
  mastering: Mastering Studio
  mix: 混音师
  webDesign: 网页设计
  producer: 制作人
  specialThanks:
    - 名单 A
    - 名单 B
```

- 固定顺序渲染：发行日期（来自 `date`）、`catalogNumber`、`illustrator`、`designer`、`mastering`、`mix`、`webDesign`、`producer`、`specialThanks`、`copyright`。
- 值为字符串或非空字符串数组；数组每项单独输出一行。未知 credit key 报错。
- 配置 `credit.catalogNumber` 时，专辑页首屏也会在右下方展示制品编号：桌面端位于日期上方并右对齐；移动端与日期并排并以 `·` 连接（数组以 ` / ` 连接）。

#### Album 分支

允许顶层字段：`type`、`title`、`copyright`、`credit`、`album`；禁止 `gift` 分支。`album` 只允许 `discs`（数组，可选）：

```yaml
type: album
title:
  zh: 我的专辑
  en: My Album
copyright: © 2026 Example
credit:
  catalogNumber: SYN-001
  mastering: Mastering Studio
album:
  discs:
    - title:
        zh: 第一碟
        en: Disc One
      desc:
        zh: 附加说明
        en: Optional note
      tracks:
        - title:
            zh: 第一曲
            en: Track One
          artists: [Synctrol]
          duration: 272
          desc:
            zh: 曲目说明
            en: Track note
          copyright: © 2026 Example
```

- 每张 disc：`title`（必填 Multilanguage）、`desc?`（Multilanguage）、`tracks`（必填数组）。
- 每首 track：`title`（必填 Multilanguage）、`artists`（必填非空 string[]）、`duration`（必填非负整数秒）、`desc?`（Multilanguage）、`copyright?`（string）。
- 未知字段报错。

#### Gift 分支

允许顶层字段：`type`、`title`、`copyright`、`credit`、`gift`；禁止 `album` 分支。`gift` 只允许 `items`（必填数组）：

```yaml
type: gift
title:
  zh: 周边
  en: Gifts
gift:
  items:
    - id: poster
      title:
        zh: 海报
        en: Poster
      desc:
        zh: 说明
        en: Description
      giftDetails:
        - ./assets/poster-1.webp
        - ./assets/poster-2.webp
      copyright: © 2026 Example
```

- 每项：`id`（必填非空且在 items 中唯一）、`title`（必填 Multilanguage）、`desc?`（Multilanguage）、`giftDetails?`（非空字符串数组，指向包内资源）、`copyright?`（string）。
- 未知字段报错。

### 4.8 导航栏页脚（`content/footer/<locale>.md`）

桌面侧幕底部与移动端抽屉底部共用同一个可配置页脚，来源是内容根下的 `content/footer/<localeKey>.md`：

```text
content/
└── footer/
    ├── zh.md
    └── en.md
```

例如 `content/footer/zh.md` 与 `content/footer/en.md` 都可以写：

```md
<SocialLinks />

<Divider />

<LanguageSwitcher />
```

规则：

- 文件名使用 `options.locales` 的 key（`zh.md`、`en.md`）；文件是纯 Markdown 片段，**不需要** frontmatter，也不写 `content.yml`，不会生成页面路由。
- 页脚 Markdown 支持标准 Markdown、`content/footer/assets/...` 包内资源（输出到 `/assets/content/footer/...`）以及第 5 节白名单组件；最常用的是 `<SocialLinks />`（当前 `socialLinks` 配置）、`<Divider />`（页脚分割线）与 `<LanguageSwitcher />`（当前语言切换）。
- 若存在任意 locale 页脚文件，必须提供 `mainLocale` 对应的 `footer/<mainLocale>.md`；缺失其他语言页脚时回退到 `mainLocale` 页脚；空文件表示该语言不显示页脚内容。
- 若没有任何页脚 Markdown 文件（或 `content/footer/` 不存在），保留默认页脚：`<SocialLinks />` + `<Divider />` + `<LanguageSwitcher />`，不破坏未配置页脚的旧站点。
- 页脚同时渲染在桌面侧幕底部（`.syn-rail__bottom`）与移动端抽屉底部（`.syn-drawer__bottom`）；内容右对齐。页脚元素间距保持桌面 `18px`、移动抽屉 `16px`。
- `<Divider />` 在页脚内的分割线宽度为桌面 `80px`、移动抽屉 `144px`。在页脚中写普通文字/链接也会按右对齐的辅助文字样式渲染；页脚正文行距为 `0.2rem`（行盒高度为字号 `0.75rem` + `0.2rem`），当页脚同时包含正文与 `<Divider />` 时，分割线上下各增加 `0.18125rem` 外边距以承接收窄的行距空间。

## 5. Markdown 与内容组件

### 5.1 Markdown 语法与限制

- 每个 `{locale}.md` 使用标准 Markdown；支持 GFM 表格与 `~~删除线~~`。
- 允许白名单自定义组件（见 5.2）；未知组件、已移除组件（如 `AlbumCovers`、`Player`）与原始 HTML 标签会报错；Markdown 注释可保留/忽略，`<br>` 可用。
- 原始 HTML 中若使用相对资源属性会被拒绝（`ASSET_RAW_HTML_RELATIVE`）；图片请用 Markdown 图片或 `Figure` 等组件，使资源进入哈希管线。
- 组件标签属性：
  - 字符串：`prop="value"` 或 `prop='value'`
  - 布尔：`prop`、`prop="true"`、`prop="false"`、`:prop="true"`、`:prop="false"`、`v-bind:prop="true|false"`
  - 属性名支持 camelCase 或 kebab-case（`showArtist` / `show-artist`）
  - 动态绑定只支持布尔 prop；字符串/枚举/链接/资源 prop 不能用 `:`
  - 未知属性、重复属性、缺失必填属性、空必填值、错误类型、非法枚举、不安全 URL 都会导致构建失败
- 链接 prop 安全策略：允许相对路径、根路径、查询、fragment、`//`，以及 `http:`、`https:`、`mailto:`、`tel:`；其他协议（如 `javascript:`、`data:` 用于链接）拒绝。
- 资源 prop 与 Markdown 图片/链接的包内资源（`./assets/...` 或 `assets/...`）会复制并哈希到内容资源管线；根路径 `/...` 加 `base` 使用；远程地址按规则透传。
- 组件块级与行内位置由 `placement` 约束：块级组件不能写在段落文字中；行内组件可单独成块或嵌入段落。组件容器按行解析，多行属性与自然缩进可用。

### 5.2 组件清单

| 组件 | 位置 | Props（`?` 可选） | 行为与约束 |
| --- | --- | --- | --- |
| `Button` | block / inline | `href?` link、`arrow?` boolean（默认 `true`） | 有安全 `href` 渲染为 `<a>`，否则 `<button>`；`http(s)` 链接自动 `target="_blank"` + `rel="noopener noreferrer"`；只允许单段非交互 inline 内容，不能包含链接或其他组件 |
| `ButtonGroup` | block | `align?`: `left` / `center` / `right` / `stretch`（默认 `stretch`） | 只能直接包含 `Button`，不允许其他文本/组件；生成紧贴按钮组 |
| `Box` | block | 无 | 通用细框容器，可包含 Markdown 与其他组件 |
| `Notice` | block | `type?`: `info` / `warning` / `success`（默认 `info`）、`title?` string | 提示块，正文放在标签内 |
| `Accordion` | block | `label` 必填非空 string、`open?` boolean（默认 `false`） | 可折叠面板，`<details>` 语义；正文放在标签内 |
| `Divider` | block | 无 | 水平分隔线；可放可选标签文字；位于 `.syn-nav-footer` 内时作为页脚分割线（桌面 80px / 抽屉 144px） |
| `LanguageSwitcher` | block / inline | 无 | 当前语言切换按钮：显示当前 locale 的 `label`，点击按 `locales` 顺序循环切换；仅配置一个语言时禁用；常用于 `content/footer/<locale>.md` |
| `SocialLinks` | block | 无 | 读取主题 `socialLinks.items` 渲染社交图标外链行；新窗口打开；常用于 `content/footer/<locale>.md` |
| `Figure` | block | `src` 必填 asset、`alt?` string、`caption?` string | 图片与说明文字；`src` 为包内资源时哈希输出 |
| `Member` | block | `name` 必填非空 string、`avatar` 必填 asset | 横向成员卡：头像（桌面 112px / 移动 78px）、姓名、Markdown 简介；插槽内的 `Social` 自动归入底部社交行（与正文同段的混排 `Social` 保留在正文）；无社交时不渲染社交行 |
| `Social` | block / inline | `icon` 必填 asset、`href` 必填 link、`label` 必填非空 string | 通用社交图标外链；图标用 CSS mask + 当前色着色；`http(s)` 自动新窗口打开；可独立使用或嵌入 `Member` |
| `TabView` | block | 无 | 标签页容器；只能直接包含 `TabPanel`；默认选中第一个面板；活动面板内的 `OnlinePlayer` 自动激活加载 |
| `TabPanel` | block | `label` 必填非空 string | 只能直接放在 `TabView` 内；包含面板正文/组件 |
| `AlbumTracklist` | block | `showArtist?` boolean（默认 `true`）、`showDesc?` boolean（默认 `false`） | 读取当前 release 的 `book.yml` album 分支 `album.discs`；无曲目时不渲染；每首曲目名称独占第一行，艺人/说明在第二行，曲目显示编号、标题、艺人、时长与可选描述 |
| `AlbumCredit` | block | 无 | 读取当前 release 的 `book.yml` credit/copyright 与发行日期，按固定顺序渲染；没有 credit 且没有 copyright 时不渲染 |
| `GiftItem` | block | `id` 必填非空 string | 读取当前 release 的 gift 分支 `gift.items` 中匹配项，渲染标题/说明/giftDetails/版权；未知 id 仅 console 警告且不渲染 |
| `OnlinePlayer` | block | `type` 必填 string、`link` 必填 link、`label?` string | 内置播放器；类型与链接格式在构建时校验；独立放置需点击激活；`TabView` 活动面板内自动加载；加载失败 console 警告一次并显示文字 + 外链回退 |

### 5.3 `OnlinePlayer` 链接与 CSP

`type` 只允许以下值，`link` 必须匹配对应格式：

| `type` | `link` 格式 | 模式 |
| --- | --- | --- |
| `netease` | `https://music.163.com/(#/)?<song\|album\|playlist>?id=<数字>`（支持 hash 路由与常规 URL） | iframe |
| `spotify` | `spotify:album:ID` / `spotify:track:ID` / `spotify:playlist:ID` 或 `https://open.spotify.com/[intl-xx/](album\|track\|playlist)/ID` | iframe |
| `soundcloud` | `https://soundcloud.com/...` | iframe |
| `youtube` | `youtube.com/watch?v=11位ID`、`youtu.be/11位ID`、`youtube.com/shorts/11位ID` | iframe |
| `bilibili` | `https://www.bilibili.com/video/BV...` | iframe |
| `apple_music` | `https://music.apple.com/...` | iframe |
| `audio` | 根路径 `/...`、包内资源 `./assets/...` 或 `https://...` | audio 元素 |

- 构建时扫描所有页面的 `OnlinePlayer`，在输出根目录写出 `synctrol-csp.json`：

```json
{
  "frame-src": ["https://www.youtube.com"],
  "media-src": ["'self'"],
  "connect-src": []
}
```

- 主题**不注入** CSP `<meta>`；需要 CSP 时在托管端读取/合并该 JSON 的 `frame-src`、`media-src`、`connect-src`，并补充 `default-src` 等指令。
- `label` 缺省使用内置平台名（如 `YouTube`、`NetEase Music`），用于按钮文案与 `title`。

### 5.4 内容组件使用示例

```md
<Member name="Alice Chen" avatar="./assets/alice.webp">
**编曲 / 制作。** 负责旋律、编曲与录音统筹。

<Social icon="./assets/github.svg" href="https://github.com/alice" label="GitHub" />
<Social icon="/assets/icons/bilibili.svg" href="https://www.bilibili.com/" label="Bilibili" />
</Member>

<Notice type="info" title="说明">
正文可以使用 Markdown。
</Notice>
```

标签页与播放器：

```md
<TabView>
  <TabPanel label="试听">
    <OnlinePlayer type="netease" link="https://music.163.com/#/album?id=368479005" />
  </TabPanel>
  <TabPanel label="Video">
    <OnlinePlayer type="youtube" link="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />
  </TabPanel>
</TabView>
```

专辑页正文可按需组合：

```md
<AlbumTracklist :showArtist="true" :showDesc="false" />

<AlbumCredit />

<GiftItem id="poster" />
```

## 6. 视觉、交互与输出契约

这一节帮助 AI/维护者判断哪些属于固定主题行为，不应尝试用配置改变：

- **壳层**：桌面端右侧固定 `240px` 半透明侧幕（含品牌、导航与可配置页脚），左侧全幅舞台；移动端顶栏 + 全屏抽屉（底部同样渲染页脚）。页脚默认包含社交图标、分割线与语言标签，来源为 `content/footer/<locale>.md`（见 4.8）。无旧顶栏/底栏/音效/音乐/主题切换按钮。
- **定位**：专辑页进入时整站切换到该专辑 `palette` 与 `backdrop`，右上角显示专辑 `logo` 或当前语言标题；`logoEffect` 三态：`none`（默认，无阴影、无移动端顶部遮罩、不改变 navbar 明暗）、`dark`（深色 Logo 阴影与移动端深色遮罩，不改变 navbar 明暗）、`light`（浅色辉光、提亮侧幕/移动端顶栏并使用浅色遮罩）；桌面端悬停专辑 Logo 超过 480ms 切换为社团 Logo，移出恢复；移动端抽屉右上角始终显示社团 Logo。
- **首页四模块**：欢迎区（背景媒体、credits、Text Brand、最新作品卡）、最近作品（方图网格 + 全部作品入口）、最近新闻（最多 4 条 + 全部新闻入口）、关于我们（首页 Markdown 正文）。`showLatestRelease: false` 时欢迎区隐藏最新作品卡；Text Brand 与最新作品卡在横向空间不足时立即换行并靠左堆叠，不压缩卡片宽度。
- **媒体背景**：全局背景层常驻；release/news `backdrop` 作为叠层淡入淡出（release 使用专辑虚拟盒，news 使用视口居中）；构建期会为 release artwork、release backdrop、news artwork、news backdrop 与全局 background 生成 32px WebP LQIP data URI（视频/动图取首帧，视频首帧依赖 ffmpeg，可用 `SYNCTROL_FFMPEG_PATH` 指定；缺失或失败时警告并跳过，不阻断构建）；全局与 overlay 视频均无原生 `autoplay` 并使用 `preload="none"`，不提前发起媒体请求；仅当文档 `load` 完成且连接不受限时才由播放状态机按实际展示层开始加载与播放（`navigator.connection` 的 `saveData`、`effectiveType` 为 `slow-2g`/`2g`/`3g`、`downlink < 2` 或 `rtt > 400` 视为受限连接，保留 LQIP poster 并在连接变化时重试）：全局背景实际展示时播放，从普通页进入独立 backdrop 页面时新 overlay 视频立即开始播放、全局视频在进入过渡期间继续播放，待 overlay 实际可展示（LQIP poster 已加载，或高清媒体已加载并完成定位与淡入）且进入过渡完成并接管后再暂停并保留同一 DOM、`currentTime` 与缓冲；独立 backdrop 之间切换时全局保持暂停；返回全局背景时 overlay 开始离场即恢复全局播放，旧 overlay 视频在离场淡出期间播放、离场完成或失败后暂停并清理；只有实际展示层决定播放权限，失败回退时按恢复到的层决定，`prefers-reduced-motion`、页面隐藏/恢复和用户交互不改变背景归属，只会在允许播放时按视频单独重试浏览器被动暂停（浏览器自身省电/自动播放策略仍可能限制实际播放）；直达专辑页（有独立 backdrop）时全局视频从不播放也不加载；桌面端专辑页 backdrop 使用左侧补侧幕宽度的虚拟盒（-rail 到视口右缘）并以 `object-fit: cover` 铺满，移动端直接使用视口；不额外缩放，`backdropCenter` 计算 `object-position` 在溢出内对齐 hero 中心并调整取景重心（默认 `[0.5, 0.5]`）；其他页面只使用视口居中的全局背景；列表/成员/正文等非 eager 图片使用原生 `loading="lazy"`（由浏览器按视口接近程度延迟请求）、`fetchpriority="low"` 与 `decoding="async"`，首屏 eager 图使用 `loading="eager"` + `fetchpriority="high"`，SSR 直接输出真实 `src`（由浏览器原生懒加载策略接管），图片需在 `load` 后再等待 `HTMLImageElement.decode()` 成功才标记就绪并淡入（Cover、Backdrop 及对应缩略图一致；decode 失败按加载失败处理；视频仍按首帧/可播放就绪，不等待完整下载）；主页最新作品卡、首页作品网格与作品目录入口优先使用 `artworkThumbnail` 缩略图并在缺失时回退 `artwork`；站内链接在主鼠标/触控笔按下时立即开始路由导航（触摸与键盘激活在点击时触发），路由 chunk 由 Vue Router 的动态 `import()` 作为浏览器原生高优先级并行请求加载，不手工撤回、中止或重启图片/背景视频/背景图片请求；悬停与聚焦不做路由预取，也不触发请求操作；全局背景与 backdrop 在图片 `load` + `decode()` 完成后淡入（视频按首帧/可播放就绪）；`OnlinePlayer` 在 iframe/audio 加载完成前显示加载态，iframe 启用 `sandbox`（含脚本/同源/全屏/弹窗权限，不含 `allow-modals`）以阻止第三方试听页弹窗阻断整页点击；需要 `prefers-reduced-motion: reduce` 时仅关闭过渡动画，不改变背景播放权限；背景/媒体加载失败保持上一状态并只在 console 警告一次；首页与专辑详情页滚动遮罩只在首屏由浅到深（0.2 → 0.92），过首屏固定；其他页恒定深色。
- **首屏直达专辑**：直接访问专辑详情页时，在第一次 SPA 导航之前关闭首屏自动过渡/动画（包括页面内容、封面骨架/淡入、专辑 Logo 进入动画、背景与 poster 淡入、底色与滚动遮罩过渡）；全局背景媒体若有独立 backdrop 覆盖则隐藏、不加载也不播放；后续 SPA 切换恢复正常过渡。
- **SPA 页面过渡与定位**：路由切换先等待目标页面 chunk/数据加载完成，再执行 0.2s 淡出 + 0.2s 淡入（`out-in`，单一 `.syn-page` 容器）；缓存命中的页面同样执行过渡；跨页锚点与历史滚动恢复等待目标页面挂载后再滚动，同页 hash 立即滚动；专辑 hero 元素挂载时注册给背景层，尺寸或挂载变化时重新计算 backdrop 定位。建议在站点配置设置 `shouldPrefetch: false`，避免首次加载时预取全部路由 chunk 与点击后的目标 chunk 争抢慢网带宽；关闭后按下/点击时才加载目标路由 chunk，主题不做预取。
- **SPA 导航加载提示**：30px 圆环加载提示出现在触发导航的点击点周围（按左上、左下、右上、右下的顺序临场选择首个能完整放入安全区的象限，圆环与点击点在横纵方向各保持 1.5rem 间距，避免被鼠标/手指/笔遮挡；整个圆环保持在 viewport 内且距四边至少 1rem，四个象限都放不下时才向内夹取；无点击坐标时回退到左上角 1rem 安全位置，层级高于全屏导航抽屉），环线宽 6px，底部完整轨道 + 圆角旋转弧段均从当前 `palette` 取色；新点击开始新导航时旧环约 0.22s 淡出后移除 DOM，同时新环在新点击位置对应象限淡入；弧段从 30% 开始随时间在 8s 内渐增至 95%，始终保留至少 5% 缺口并持续旋转（非真实字节进度，加载中不会假装满环），直到最新导航结束；只展示最新一次导航状态，旧导航即使稍后完成、失败、被取消或延迟重定向也不会覆盖/清除新导航提示；重定向继承原导航 token，已被取代的延迟重定向直接取消，同页 hash/query 与重复导航会结束被取代的旧导航提示但不显示失败；成功时弧段补满到 100% 后淡出，失败（含 guard 主动中止或 loader 错误）时立即补满 100%、整环（轨道与弧段）变红并左右抖动后淡出；`prefers-reduced-motion` 下停止旋转与抖动，仅保留颜色/淡出反馈；提示通过 `RouteLoader` 内持续挂载的视觉隐藏 live region 播报 `navigationLoading` / `navigationFailed`（成功/idle 清空），且不拦截点击；浏览器原生前进/后退与失败回滚保持页面、地址与加载状态一致，恢复失败回到已提交位置并保留 forward/state；显式静默 `history.go(delta, false)` 保持原生调用语义，按设计绕过导航监听，不要求页面随游标立即切换。标准 VuePress 生命周期下导航状态机在首次导航前安装，完整支持重定向、并发隔离与历史恢复；手动晚安装或 route meta 不可注入执行标记仅提供尽力而为的单次直接导航兼容，不保证进度守卫之前的直接失败/重定向，也不保证前置异步守卫存在时的并发历史隔离；Memory History 的完整既有历史边界与并发恢复需在首次导航前安装，晚安装不会探测或改写既有历史游标；Memory 历史恢复以原始历史导航的目标条目为准，期间外部静默移动不改变待恢复目标。
- **SEO 与订阅**：每页 canonical、Open Graph、所有配置语言的 `hreflang` 与 `og:locale:alternate`（同一 URL）、JSON-LD；草稿/回退页标 `noindex`；`sitemap.xml` 为索引，`sitemap.{locale}.xml` 与 `rss.{locale}.xml` 按语言输出；RSS 只收录非草稿且未回退的 news/release。
- **草稿标记**：`showDrafts: true` 时草稿页面/卡片显示本地化 `draft` 文案。
- **404**：生成 `404.html`，使用当前主题壳层与返回首页文案。
- **内容语言切换**：初始语言优先级「`synctrol:locale` 本地保存 → 浏览器语言匹配 → `mainLocale`」；切换不刷新、不改 URL，同步更新 `<html lang>`、标题、description、OG、JSON-LD、正文与组件。
- **测试站点**：`examples/showcase/` 是完整测试站点（含 CDCat 抓取内容，CC BY-SA 4.0）。

## 7. 常用指令

### 7.1 站点侧指令

```bash
npm install
npm run dev          # 或 npx vuepress dev .
npm run build        # 或 npx vuepress build .
```

### 7.2 主题仓库指令

```bash
npm install
npm test                         # typecheck + vitest（client happy-dom / node 两套项目）
npm run build                    # 清理 dist、tsc、复制 client .vue/.css 资源
npm run assert:build-artifacts   # 构建产物与导出检查
npm run assert:pack              # npm pack 内容检查
npm run assert:exports           # 已构建导出可导入检查
npm run test:consumer-smoke      # 打包安装到测试站点并构建
npm run verify:release           # 依次跑上面全部发布门禁
npm run build:showcase           # 构建主题并构建 examples/showcase
npm run test:showcase            # 校验 showcase 构建产物与客户端/边界构建
node scripts/scrape-cdcat.mjs    # 重新抓取 CDCat 专辑内容到 examples/showcase
```

注意：

- `npm test` 只跑源码/单元测试；依赖 `dist/` 或打包安装的检查需先 `npm run build`（`verify:release` 已包含）。
- `examples/showcase/.vuepress/config.ts` 从仓库根 `dist/index.js` 导入主题；手动运行 `npx vuepress build examples/showcase` 前先 `npm run build`，或直接 `npm run build:showcase`。
- 外部项目集成测试可使用 `tests/fixtures/sites/consumer-smoke` 作为参考。

## 8. 常见错误与排查

| 错误码/关键词 | 原因与修复 |
| --- | --- |
| `UNKNOWN_FIELD` / `ILLEGAL_BACKGROUND` / `ILLEGAL_LINKS` | `content.yml` 或 YAML 出现不允许字段；删掉未知字段，`background` 只能写在主题配置里 |
| `MISSING_HOME` / `DUPLICATE_HOME` / `HOME_UNPUBLISHABLE` / `HOME_ABSENT` | 内容树必须恰好一个 Home，且主语言可发布 |
| `NESTED_PACKAGE` | 内容包内又放了含 `content.yml` 的目录；把子包移出父包 |
| `BOOK_NOT_ALLOWED` | `book.yml` 只能放在 release 包 |
| `UNKNOWN_TAG` | news 使用了 `definitions.yml` 未声明的 tag |
| `INVALID_PALETTE` | release 缺少完整四色或 hex 不合法 |
| `INVALID_DATE` / `INVALID_DATE_ORDER` | 日期必须是真实 `YYYY-MM-DD`，`updated` 不能早于 `date` |
| `INVALID_ARTWORK` / `INVALID_SHARING_IMAGE` | `artwork` / `sharingImage` 不是非空字符串路径 |
| `INVALID_BACKDROP` | `backdrop` 不是支持扩展名的媒体路径 |
| `INVALID_BACKDROP_CENTER` | `backdropCenter` 不是 `[x, y]` 两个 0–1 之间的数字 |
| `INVALID_LOGO_EFFECT` | `logoEffect` 只允许 `none` / `dark` / `light` |
| `INVALID_HINT` | `hint` 不是字符串或缺少 `mainLocale` 的 locale map |
| `MISSING_FOOTER_MAIN_LOCALE` / `INVALID_FOOTER` | `content/footer/` 存在其他语言 Markdown 但缺少 `mainLocale.md`；或 `content/footer` 不是目录/无法读取 |
| `INVALID_PATH` / `UNROUTABLE_SEGMENT` / `HOME_PATH_REMAP` | `path` 必须 `/xxx/` 形式（非根）、不含 query/hash；slug/路由段含禁用字符或以 `_` 开头；Home 不能改路径 |
| `DUPLICATE_SLUG` / 路由冲突 | 同类型重复 slug，或自定义路径/集合页冲突 |
| `MISSING_FRONTMATTER` / `MISSING_TITLE` / `MISSING_DESCRIPTION` | 语言 md 缺少 `---` frontmatter、title，或 Home 缺少 description |
| `INVALID_COMPONENT_PROP` / `MISSING_COMPONENT_PROP` / `UNKNOWN_COMPONENT_PROP` / `DUPLICATE_COMPONENT_PROP` | 组件属性不符合第 5 节表；检查必填、类型、枚举、布尔写法、camelCase/kebab-case |
| `UNKNOWN_COMPONENT` / `INVALID_COMPONENT_PLACEMENT` | 使用了未知/已移除组件、块级组件内联、父组件不允许的子组件或按钮内嵌链接/组件 |
| `UNSAFE_LINK_URL` | 链接/资源 prop 为空或协议不在允许列表 |
| `INVALID_ONLINE_PLAYER` | `OnlinePlayer` 类型不受支持或链接格式与类型不匹配 |
| `INVALID_SITE_URL` | `siteUrl` 不是无路径的绝对 http(s) origin，或 SEO 资源使用 `http://` |
| legacy public mirror warning | `.vuepress/public/assets/content/` 有旧版本镜像；按 warning 逐项核对清理，勿整目录删除；存在符号链接时先替换为真实文件 |

### 配置检查清单（AI 生成站点时按此顺序自检）

1. `siteUrl` 为无路径、无尾斜杠的 `https://` origin；`base` 与部署路径一致。
2. `mainLocale` 在 `locales` 中；每个 locale 的 `lang`、`label` 完整；非 zh/en 提供完整 `messages`。
3. 提供全局 `palette`（四色 hex）、`brand`（3 个资产）、`background.src`（受支持媒体扩展名）、完整 `seo`。
4. `content/` 下恰好一个 Home；`content/definitions.yml` 存在且声明所有 news tags；如需配置导航页脚，准备 `content/footer/<locale>.md`（包含主语言）并用 `<SocialLinks />`、`<Divider />`、`<LanguageSwitcher />` 组合。
5. 每个内容包有 `content.yml` 与至少主语言 `{mainLocale}.md`；frontmatter 只有 `title` / `description` / `draft`。
6. Release 有 `date` 与完整 `palette`；图片/背景使用包内 `./assets/...`；`backdropCenter` 为可选 `[x, y]`（默认 `[0.5, 0.5]`，值域 0–1）；`logoEffect` 默认 `none`（无阴影/无遮罩/不改 navbar），需要深色阴影用 `dark`，需要浅色辉光用 `light`。
7. 组件只用第 5 节白名单与合法属性/嵌套；不要在 Markdown 写原始 HTML 标签。
8. 构建后检查 `dist/`：`index.html`、`404.html`、`assets/`、`sitemap.xml`、`sitemap.{locale}.xml`、`rss.{locale}.xml`、`synctrol-csp.json`、`synctrol-assets.json`。
