# Changelog

All notable changes to `vuepress-theme-synctrolling` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- 构建期 LQIP + blur-up：为 release artwork、release backdrop 与全局 background 自动生成 32px WebP data URI 占位图，写入 `artworkLqip` / `background.lqip` / `globalBackground.lqip` 等可选页面数据字段；`SynImage` 与 `MediaBackground` 支持模糊占位、高清媒体就绪后的淡入，并兼容无 LQIP 的旧数据。
- 视频与动图 LQIP：对视频（mp4/webm）提取第一帧作为 LQIP，对 GIF/动态图片读取首帧；视频首帧依赖构建环境中的 `ffmpeg`（可用 `SYNCTROL_FFMPEG_PATH` 指定），缺失或提取失败时仅跳过对应 LQIP 并警告，不阻断构建。
- `sharp` 加入主题运行时依赖，仅在编译器端按需加载生成缩略图，不进入客户端 bundle。
- SPA 页面切换加入 0.2s 淡出 / 0.2s 淡入过渡；切换在当前页面数据加载完成后才开始，缓存命中的路由同样执行过渡。
- 背景视频播放状态机：全局视频改为无原生 `autoplay`（`preload="auto"` 可预加载），按实际展示层播放：从普通页进入独立 backdrop 时新 overlay 视频立即播放、全局视频在进入过渡期间继续播放，待 overlay 实际可展示（LQIP poster 或已定位的高清媒体）且进入淡入完成并接管后再暂停并保留同一 DOM/播放进度；独立 backdrop 之间切换全局保持暂停；返回全局背景时 overlay 开始离场即恢复；overlay 视频离场完成后暂停清理；失败回退按恢复层决定；`prefers-reduced-motion`、页面隐藏/恢复与用户交互不改变播放归属；直达独立背景专辑页时全局视频只预加载、不播放。
- 修复 SPA 页面过渡与背景定位：页面过渡统一使用真实单根容器；专辑 hero 挂载后重新计算 backdrop 定位；跨页锚点与历史滚动恢复等待目标页面挂载；缓存背景与锚点导航的定位/滚动时序恢复正常。
- 媒体类型补充 `.apng` 支持；LQIP 媒体类型优先基于 URL 编码后的公开路径判断，修复含 `#`/`?` 的视频文件误判；对默认图像独立于动画帧的 APNG 提取第一动画帧并保留 `PLTE`/`tRNS` 等必要元数据；FFmpeg 首帧先缩小到 64px 再输出 PNG，并加强子进程结束处理。
- 自动播放被拒绝或浏览器被动暂停时，仅对当前允许播放的视频在用户交互、媒体就绪、可见性变化或背景切换时重试，并按视频使用冷却窗口避免重试循环；overlay 离场时保留其最后一次有效定位，避免高清背景回退到 poster。
- 直达专辑详情页首屏在首次 SPA 导航前关闭全部自动过渡/动画（页面、封面、Logo、背景/poster、底色与滚动遮罩），全局背景被独立 backdrop 覆盖时隐藏并禁止播放。
- 404 未匹配路由的 SPA 过渡 key 与 enter 通知使用实际路由路径，与滚动协调路径保持一致。
- 修复 reduced-motion 下 overlay poster 过渡优先级，以及首页「全部作品」卡片的滤镜/缩放覆盖 LQIP 占位层的问题。

## [0.4.6] - 2026-12-30

### Fixed

- 专辑页 backdrop 重心计算补齐桌面端左侧等宽侧幕的虚拟区域（盒从左 -rail 到视口右缘，中心对齐 `.syn-album-hero`），移动端仍直接以视口为盒；`backdropCenter` 仅通过 `object-position` 在溢出内对齐重心，不额外缩放。

## [0.4.5] - 2026-12-30

### Fixed

- 重做 `backdropCenter`：专辑页 backdrop 元素与视口完全贴边（全视口 `object-fit: cover`），移除 JS 尺寸缩放；`backdropCenter` 直接映射为 `object-position` 调整取景重心。

## [0.4.4] - 2026-12-30

### Fixed

- 修复 `backdropCenter` 靠近图像边缘时 backdrop 被额外放大（过度缩放）的问题：铺满视口的缩放比例固定为默认居中布局的比例，`backdropCenter` 只在可用溢出范围内平移取景，达到图像边界时贴边停靠。
- 移动端首页 `home-releases` 区块顶部间距调整为 `14vh`。

## [0.4.3] - 2026-12-30

### Added

- 新增 release `content.yml` 的 `backdropCenter` 配置（归一化 `[x, y]`，默认 `[0.5, 0.5]`）：专辑页 backdrop 以 `.syn-album-hero` 区域中心点为重心并铺满视口（延伸至桌面侧幕下方直到画面边缘）；非专辑页面背景保持视口居中。专辑 backdrop 在定位计算完成前隐藏，避免从默认居中位置切换到 hero 居中时产生跳变。

### Changed

- 专辑曲目列表调整为曲名独占第一行，艺人/曲目说明在第二行排布；专辑编号、时长列与现有文字样式保持不变。
- 慢网络媒体加载体验优化：图片统一启用异步解码与渐进淡入（首屏/专辑封面 `fetchpriority="high"`，列表/成员图 `loading="lazy"` + `fetchpriority="low"`，加载期间显示骨架微光）；全局背景与专辑 backdrop 在媒体首帧/图像就绪后再淡入；页面不可见时暂停背景视频、返回时按当前背景恢复播放；`OnlinePlayer` 的 iframe/audio 加载完成前显示加载态并在就绪后淡入；离屏首页区块与专辑正文启用 `content-visibility: auto`，并补齐 `prefers-reduced-motion` 降级。
- 调整导航页脚文本排版：页脚正文行距由 `1.75` 行高收窄为 `0.2rem`（行盒高度为字号 + `0.2rem`）；页脚元素间距保持桌面 `18px` / 移动抽屉 `16px` 不变，收窄产生的空间加到 `<Divider />`（上下各 `0.18125rem` 外边距）上。

## [0.4.2] - 2026-12-30

### Added

- 专辑页首屏新增制品编号展示：读取 `book.yml` 的 `credit.catalogNumber`，桌面端右对齐显示在日期上方；移动端与日期并排并用 `·` 连接；多个编号用 ` / ` 连接。

### Changed

- 专辑 Logo 容器与 Logo 尺寸规则：桌面端容器高 `110px`、`top: 60px`，社团 Logo `128×128px`；移动端容器保持 `100px` 高；两端 Logo 均等比填充容器可用空间、靠右并垂直居中。
- 首页封面区与 Release 区之间新增 `30vh` 空白；首页 Text Brand 改为由宽度按 `354 / 130` 比例自动决定高度，并在 PC 端将最大宽度调整为 `486px`；欢迎区「最新作品」卡片在横向空间不足时立即换行并以左对齐方式与 Text Brand 堆叠，不压缩宽度；可通过主题配置 `showLatestRelease: false` 隐藏（默认显示）。
- 毛玻璃背景透明度调整为原值的 70%（四舍五入到 `0.02` 的倍数）：桌面侧幕 `0.42`、移动顶栏与抽屉遮罩 `0.5`、抽屉面板 `0.66`、首页最新作品卡 `0.5`（悬停 `0.58`）；浅色模式侧幕 `58%`、移动顶栏 `62%`。

## [0.4.1] - 2026-12-29

### Added

- 新增导航栏页脚配置：`content/footer/<locale>.md` 可按语言提供页脚 Markdown；新增 `<SocialLinks />`、`<LanguageSwitcher />` 页脚组件并与 `<Divider />` 一起同时渲染在桌面侧幕与移动端抽屉底部；未配置页脚文件时保留原默认页脚。

### Changed

- 调整专辑 `logoEffect`：原 `none` 重命名为 `dark`（保留深色 Logo 阴影与移动端顶部遮罩，不改变 navbar 明暗度）；新增无 Logo 阴影、无移动端顶部遮罩且不改变 navbar 的 `none` 模式并作为默认值；`light` 保持浅色辉光与提亮导航/遮罩。
- 仓库 `README.md` 精简为内部使用声明与 `INSTRUCTION.md` 入口；完整安装、配置、部署与内容模型说明迁移到 `INSTRUCTION.md`；移除 `docs/` 目录与其中的原型/历史设计文档。

## [0.4.0] - 2026-12-29

### Added

- 重新实现 `Member` / `Social` 内容组件：`Member` 渲染横向成员资料卡（方图头像、姓名、介绍与底部社交行），插槽内嵌套的 `Social` 自动归入社交行；`Social` 使用 CSS mask 图标外链，支持内容包资源、站点根路径与远程 URL。

### Changed

- 整体重设计为方案 A「侧幕舞台」：固定 `240px` 右侧侧幕、全幅舞台、固定深色、硬编码排版角色与四色调色板；定稿原型与组件库保存在 `docs/prototypes/`。
- 所有内容包改为单 URL 页面实体：取消 `/{locale}/` 路由与根语言路由器，语言切换在客户端页内完成；页面数据携带全部语言正文/视图与 meta；Sitemap 改为 `sitemap.xml` 索引 + `sitemap.{locale}.xml`，RSS 改为 `rss.{locale}.xml`。
- `release` 的展示字段移至 `content.yml`：`hint`、`logo`、必填 `palette`、`backdrop`；`book.yml` 只保留 `album.discs`、`gift.items[].covers` 等内容字段。
- 平台体系改为 Markdown `<OnlinePlayer>`（仅 `netease`/`spotify`/`soundcloud`/`youtube`/`bilibili`/`apple_music`/`audio`），CSP 从 Markdown 扫描生成；普通外链用 `<Button>` / `<ButtonGroup>`。
- 背景提供者架构替换为主题内置媒体背景层（单一媒体路径，自动识别视频/GIF/图片），首页滚动遮罩仅在首屏内加深。
- 新增测试站点 `examples/showcase/` 与 CDCat 抓取脚本 `scripts/scrape-cdcat.mjs`。

### Removed

- 移除交互音效（`sounds`、`SoundToggle` 等）、背景音乐与频谱（`music`、`MusicToggle` 等）。
- 移除主题亮暗切换（`defaultColorMode`、`ThemeMode`）与兼容假支持之外的旧模式逻辑。
- 移除 `topbarText`、`footbarText`、`featureFont`、`linkCloud`、`platforms` 选项、背景提供者虚拟模块、`home-logo` formatter。
- 移除 `AlbumArtwork`、`AlbumIdentity`、`AlbumCovers`、`AlbumPlatform`、`NewAlbumReleased`、`LinkCloud`、`ThemeMode` 等旧组件与旧 YAML 平台契约。

## [0.3.1] - 2026-11-20

### Added

- 新增 Markdown `<Member>` 横向成员介绍组件（头像 / 名称 / 介绍插槽）。
- 新增通用 Markdown `<Social>` 社交图标外链；写在 `<Member>` 插槽内时自动归入社交行。

### Changed

- `.syn-social` 图标尺寸为 `--syn-dock-control-size` 的一半，默认 `margin-inline: 8px`、`margin-block: 4px`。

## [0.3.0]

### Added

- 新增作品旁路元数据文件 `album.yml`；`AlbumIdentity`、`AlbumTracklist`、`AlbumCredit`、`AlbumCovers` 通过 `src` 引用。
- 新增 Markdown `<Player>` 组件，直接使用主题内置播放器类型；外部收听与购买链接使用 `<Button>`。

### Changed

- **Breaking:** 新闻标签词汇迁移到 `synctrolTheme({ tags })`；删除 `definitionsPath`，构建不再读取 `content/definitions.yml`。
- **Breaking:** 删除 `book.yml`、Gift 内容线、`definitions.yml` 的 `platforms`、`platforms.types` 自定义播放器注册、`AlbumPlatform` 与 `GiftItem`。旧内容必须迁移到 `album.yml`、`<Player>` 和 `<Button>`。
- `synctrol-csp.json` 改为按页面实际使用的 Player 汇总来源。

## [0.2.0] - 2026-08-15

### Added

- 平台条目可直接粘贴分享链接：`youtube_player` / `bilibili_player` / `netease_player` / `spotify_player` 新增 `url` 字段，自动解析为内嵌参数。
- 作品平台区块新增 `video` / `player` / `fixed-height` 三种嵌入尺寸：视频 4:3、音频播放器 2:1（窄屏 1:1）、Apple Music 固定 450px。

### Changed

- 重写中文 README：按步骤说明如何安装和配置主题；标明仅供 Synctrol 团队使用，改设计请自行 fork。
- 新闻文章详情 URL 与新闻索引/标签 URL 解耦：新增 `news.articleUrlSegment`（默认 `article`），详情 URL 改为 `/{news.articleUrlSegment}/{slug}/`，索引与标签仍用 `news.urlSegment`。
- 网易云 outchain 播放器以 sandbox 内嵌，抑制其接口限流时的阻塞弹窗。

### Fixed

- 消费端冒烟检查与现行根语言路由器对齐：根页只做跳转，不再要求可见语言链接。

## [0.1.0] - 2026-08-11

### Added

- First public release of the Synctrol VuePress 2 theme package.
- Content compiler for colocated `home`, `release`, `news`, and `page` packages.
- Locale route compiler with mandatory locale prefixes, fallback handling, drafts, collections, and root language router emission for static hosts.
- Asset pipeline with hashed content/global/theme URLs.
- Global shell with navigation, footer, social links, language switching, and color mode.
- Background runtime by content type.
- Platform registry, embeds, links, and `synctrol-csp.json` audit artifact.
- Release index/detail rendering with optional Album/Gift books.
- News indexes, tag archives, pagination, and general Page/Home rendering.
- SEO metadata, JSON-LD, locale RSS, and Sitemap generation.
- Publish pipeline with `dist/` build, pack/export assertions, consumer fixture smoke, and tag-based npm publish workflow.
