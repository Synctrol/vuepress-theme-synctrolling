import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { viteBundler } from '@vuepress/bundler-vite'
import { defineUserConfig } from 'vuepress'
import {
  enMessages,
  synctrolTheme,
  zhMessages,
} from '../../../dist/index.js'

const configDir = resolve(fileURLToPath(new URL('.', import.meta.url)))

export default defineUserConfig({
  base: '/',
  dest: resolve(configDir, 'dist'),
  bundler: viteBundler(),
  shouldPrefetch: false,
  theme: synctrolTheme({
    siteUrl: 'https://showcase.example.com',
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
      src: './media/yoku.mp4',
      credits: {
        zh: '背景影像：Eve × 米山舞 × KATE「YOKU」MV（测试素材）',
        en: 'Background: Eve × Yama Mai × KATE “YOKU” MV (test asset)',
      },
    },
    navigation: {
      items: [
        { label: { zh: '首页', en: 'Home' }, href: '/' },
        { label: { zh: '作品', en: 'Releases' }, href: '/releases/' },
        { label: { zh: '新闻', en: 'News' }, href: '/news/' },
        { label: { zh: '关于', en: 'About' }, href: '/about/' },
        {
          label: { zh: 'CDCat', en: 'CDCat' },
          href: 'https://cdcat.net/',
        },
      ],
    },
    socialLinks: {
      items: [
        {
          label: 'GitHub',
          icon: '/assets/icons/github.svg',
          url: 'https://github.com/synctrol',
        },
        {
          label: 'Bilibili',
          icon: '/assets/icons/bilibili.svg',
          url: 'https://www.bilibili.com/',
        },
      ],
    },
    seo: {
      name: { zh: 'Synctrol 展示站', en: 'Synctrol Showcase' },
      description: {
        zh: 'Synctrol 主题测试站点，收录 CDCat 专辑资料与新闻。',
        en: 'Synctrol theme showcase with CDCat album data and news.',
      },
      defaultImage: './assets/social-default.png',
      organization: {
        name: 'Synctrol',
        logo: './assets/logo.png',
      },
      collections: {
        release: {
          title: { zh: '作品', en: 'Releases' },
          description: {
            zh: '全部作品与专辑，按发行日期倒序。',
            en: 'All releases and albums, newest first.',
          },
        },
        news: {
          title: { zh: '新闻', en: 'News' },
          description: {
            zh: '发布公告、活动信息与站点更新。',
            en: 'Announcements, events and site updates.',
          },
        },
      },
    },
  }),
})
