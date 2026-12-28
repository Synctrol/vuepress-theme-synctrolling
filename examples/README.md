# Synctrol Theme Showcase

测试站点，用于验证 `vuepress-theme-synctrolling` 的侧幕舞台主题。

- 背景视频：YOKU MV 测试素材
- 品牌 Logo 与 Text Brand：仓库提供素材
- 专辑资料与封面：抓取自 [CDCat](https://cdcat.net)（CC BY-SA 4.0），运行 `node scripts/scrape-cdcat.mjs` 可重新生成内容。

构建（先在仓库根目录执行 `npm run build`）：

```bash
npm run build
npx vuepress build examples/showcase
```
