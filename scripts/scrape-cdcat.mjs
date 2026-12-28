#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(__dirname, '..')

export const CDCAT_ALBUM_IDS = [259, 258, 257, 256, 255, 254, 253, 252, 251, 250]

export const ALBUM_SLUGS = {
  259: 'gemini-fables',
  258: 'alato-ef-ost',
  257: 'masterpiece',
  256: 'clannad-ost',
  255: 'candy-live',
  254: 'dtmwiki-tutorial-master-01',
  253: 'unknown-253',
  252: 'summer-pockets-ost',
  251: 'save-point',
  250: 'unknown-250',
}

const TAG_DEFINITIONS = {
  release: { zh: '作品发布', en: 'Releases' },
  update: { zh: '站点更新', en: 'Site Updates' },
  event: { zh: '活动', en: 'Events' },
}

function stripLinks(value) {
  return value.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim()
}

const MONTHS = {
  Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6,
  Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12,
}

export function parseReleaseDate(raw) {
  const japanese = /(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(raw ?? '')
  if (japanese) {
    return `${japanese[1]}-${String(japanese[2]).padStart(2, '0')}-${String(japanese[3]).padStart(2, '0')}`
  }
  const english = /([A-Z][a-z]{2})\s+(\d{1,2}),\s*(\d{4})/.exec(raw ?? '')
  if (english && MONTHS[english[1]]) {
    return `${english[3]}-${String(MONTHS[english[1]]).padStart(2, '0')}-${String(english[2]).padStart(2, '0')}`
  }
  return '2026-01-01'
}

function pickField(fields, names) {
  for (const name of names) {
    if (fields[name] !== undefined) return fields[name]
  }
  return ''
}

function pickSection(sections, names) {
  for (const name of names) {
    if (sections[name] !== undefined) return sections[name]
  }
  return ''
}

function parseCredits(section) {
  const credits = {}
  const mapping = {
    イラスト: 'illustrator',
    Illustrator: 'illustrator',
    デザイン: 'designer',
    Designer: 'designer',
    マスタリング: 'mastering',
    Mastering: 'mastering',
    ミックス: 'mix',
    Mix: 'mix',
    Mixing: 'mix',
    プロデューサー: 'producer',
    Producer: 'producer',
    制作: 'producer',
    スペシャルサンクス: 'specialThanks',
    'Special Thanks': 'specialThanks',
  }
  for (const line of section.split('\n')) {
    const match = /^-\s+\*\*(.+?)\*\*[：:]\s*(.*)$/.exec(line.trim())
    if (!match) continue
    const key = mapping[match[1]]
    if (key === undefined) continue
    const value = stripLinks(match[2])
    if (!value) continue
    if (credits[key] === undefined) credits[key] = value
  }
  return credits
}

function parseDuration(raw) {
  const parts = raw.trim().split(':').map(Number)
  if (parts.some((part) => !Number.isInteger(part) || part < 0)) return 0
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  return parts[0] ?? 0
}

function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

function parseTracks(section) {
  const chunks = section.split(/^###\s+/m).map((chunk) => chunk.trim()).filter(Boolean)
  const discChunks =
    chunks.length > 0 && /^Disc\s+\d+/i.test(chunks[0].split('\n')[0] ?? '')
      ? chunks
      : [section]
  const discs = []
  for (const [index, chunk] of discChunks.entries()) {
    const lines = chunk.split('\n')
    let title = `Disc ${index + 1}`
    let start = 0
    if (/^Disc\s+\d+/i.test(lines[0] ?? '')) {
      title = lines[0].trim()
      start = 1
    }
    let headers = null
    const tracks = []
    for (let i = start; i < lines.length; i += 1) {
      const line = lines[i].trim()
      if (!line.startsWith('|')) {
        if (headers !== null && tracks.length > 0) break
        continue
      }
      const cells = splitTableRow(line)
      if (cells.every((cell) => /^-+$/.test(cell.replaceAll(' ', '')))) continue
      if (headers === null) {
        if (cells[0] === '#' || cells[0] === 'No.' || cells[0] === 'No') {
          headers = cells
        }
        continue
      }
      if (!/^\d+$/.test(cells[0] ?? '')) continue
      const titleIndex = headers.findIndex((h) => /タイトル|Title/.test(h))
      const lengthIndex = headers.findIndex((h) => /長さ|Length|Duration|時間/.test(h))
      const composerIndex = headers.findIndex((h) => /作曲|Composer/.test(h))
      const arrangerIndex = headers.findIndex((h) => /編曲|Arranger/.test(h))
      const titleText = cells[titleIndex >= 0 ? titleIndex : 1] ?? ''
      if (!titleText) continue
      const composer =
        composerIndex >= 0 ? (cells[composerIndex] ?? '').trim() : ''
      const arranger =
        arrangerIndex >= 0 ? (cells[arrangerIndex] ?? '').trim() : ''
      tracks.push({
        title: titleText,
        duration:
          lengthIndex >= 0 ? parseDuration(cells[lengthIndex] ?? '0:00') : 0,
        composer: composer || arranger,
      })
    }
    if (tracks.length > 0) discs.push({ title, tracks })
  }
  return discs
}

function parseLinks(section) {
  const links = []
  for (const match of section.matchAll(/^-\s+\[([^\]]+)\]\(([^)]+)\)/gm)) {
    links.push({ label: match[1].trim(), url: match[2].trim() })
  }
  return links
}

export function parseAlbumMarkdown(markdown, { albumId }) {
  const text = markdown.replace(/\r\n/g, '\n')
  const title = /^#\s+(.+)$/m.exec(text)?.[1]?.trim() ?? `Album ${albumId}`
  const sections = {}
  const sectionMatches = [...text.matchAll(/^##\s+(.+)$/gm)]
  for (const [index, match] of sectionMatches.entries()) {
    const name = match[1].trim()
    const start = match.index + match[0].length
    const end = sectionMatches[index + 1]?.index ?? text.length
    sections[name] = text.slice(start, end).trim()
  }
  const header = text.slice(0, sectionMatches[0]?.index ?? text.length)
  const fields = {}
  for (const match of header.matchAll(
    /^-\s+\*\*(.+?)\*\*[：:]\s*(.*)$/gm,
  )) {
    fields[match[1].trim()] = match[2].trim()
  }
  const coverField = pickField(fields, ['ジャケット', 'Cover', 'Jacket'])
  const coverMatch =
    /\((https:\/\/img\.cdcat\.net\/[^)]+)\)/.exec(coverField) ??
    /(https:\/\/img\.cdcat\.net\/[^\s)\]]+)/.exec(coverField)
  const creditsSection = pickSection(sections, ['クレジット', 'Credits'])
  const credits = parseCredits(creditsSection)
  const publisher = stripLinks(pickField(fields, ['発売元', 'Publisher', 'Label']))
  let artist = stripLinks(pickField(fields, ['アーティスト', 'Artist']))
  if (!artist) {
    const creditArtist = /\*\*(?:アーティスト|Artist)\*\*[：:]\s*(.+)/.exec(creditsSection)
    artist = creditArtist ? stripLinks(creditArtist[1]) : publisher
  }
  const tracksSection = pickSection(sections, ['トラックリスト', 'Tracklist'])
  const discs = parseTracks(tracksSection)
  const intro = pickSection(sections, ['紹介', 'Description'])
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return {
    albumId,
    title,
    catalogNumber: stripLinks(pickField(fields, ['品番', 'Catalog number', 'Catalog Number'])),
    releaseDate: parseReleaseDate(pickField(fields, ['発売日', 'Release date'])),
    dateLabel: pickField(fields, ['発売日', 'Release date']),
    kind: stripLinks(pickField(fields, ['種類', 'Type'])) || 'Album',
    publisher,
    artist: artist || 'Unknown Artist',
    discCount: Number(pickField(fields, ['ディスク数', 'Discs']) || discs.length),
    trackCount: Number(pickField(fields, ['曲数', 'Tracks']) || 0),
    totalTime: pickField(fields, ['総時間', 'Total length']),
    coverUrl: coverMatch?.[1] ?? '',
    intro,
    credits,
    discs,
    links: parseLinks(pickSection(sections, ['関連リンク', 'Links'])),
  }
}

function normalizeUrl(raw) {
  try {
    const url = new URL(raw)
    url.protocol = 'https:'
    return url.href.replace(/\/$/, '')
  } catch {
    return raw
  }
}

/** Map CDCat related links to OnlinePlayer usages or plain buttons. */
export function classifyLinks(links) {
  const players = []
  const buttons = []
  const seenPlayers = new Set()
  const seenButtons = new Set()

  for (const entry of links) {
    const rawHref = normalizeUrl(entry.url)
    let url
    try {
      url = new URL(rawHref)
    } catch {
      continue
    }
    const host = url.hostname.replace(/^www\./, '')
    const baseLabel = entry.label.split('·')[0].trim()
    let player

    if (host === 'youtu.be' || host.endsWith('youtube.com')) {
      const videoId =
        host === 'youtu.be'
          ? url.pathname.slice(1).split('/')[0]
          : url.pathname === '/watch'
            ? url.searchParams.get('v')
            : null
      if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        player = {
          type: 'youtube',
          link:
            host === 'youtu.be'
              ? `https://www.youtube.com/watch?v=${videoId}`
              : `https://www.youtube.com/watch?v=${videoId}`,
          label: 'YouTube',
        }
      }
    } else if (host.endsWith('bilibili.com')) {
      const bv = /\/video\/(BV[A-Za-z0-9]{10})/.exec(url.pathname)?.[1]
      if (bv) {
        player = {
          type: 'bilibili',
          link: `https://www.bilibili.com/video/${bv}/`,
          label: 'Bilibili',
        }
      }
    } else if (host === 'music.163.com') {
      let resource = null
      let id = null
      const pathMatch = /\/(song|album|playlist)\/(\d+)/.exec(url.pathname)
      if (pathMatch) {
        resource = pathMatch[1]
        id = pathMatch[2]
      } else {
        const hashMatch = /(song|album|playlist)\?/.exec(url.hash)
        if (hashMatch) {
          resource = hashMatch[1]
          id = new URLSearchParams(url.hash.split('?')[1] ?? '').get('id')
        }
      }
      if (resource && id && /^\d+$/.test(id)) {
        player = {
          type: 'netease',
          link: `https://music.163.com/#/${resource}?id=${id}`,
          label: 'NetEase Music',
        }
      }
    } else if (host === 'open.spotify.com') {
      const match =
        /^\/(?:intl-[a-z]{2}\/)?(album|track|playlist)\/([A-Za-z0-9]+)/.exec(
          url.pathname,
        )
      if (match) {
        player = {
          type: 'spotify',
          link: `https://open.spotify.com/${match[1]}/${match[2]}`,
          label: 'Spotify',
        }
      }
    } else if (host.endsWith('soundcloud.com')) {
      player = { type: 'soundcloud', link: rawHref, label: 'SoundCloud' }
    } else if (host === 'music.apple.com') {
      if (/\/album\//.test(url.pathname)) {
        player = { type: 'apple_music', link: rawHref, label: 'Apple Music' }
      }
    }

    if (player) {
      const key = `${player.type}:${player.link}`
      if (!seenPlayers.has(key)) {
        seenPlayers.add(key)
        players.push(player)
      }
    } else {
      const href = rawHref
      if (seenButtons.has(href)) continue
      seenButtons.add(href)
      buttons.push({ label: entry.label || baseLabel || host, href })
    }
  }
  return { players, buttons }
}

// ── color extraction ──────────────────────────────────────
function rgbToHsl(r, g, b) {
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h
  if (max === red) h = (green - blue) / d + (green < blue ? 6 : 0)
  else if (max === green) h = (blue - red) / d + 2
  else h = (red - green) / d + 4
  return { h: h * 60, s, l }
}

function hslToHex(h, s, l) {
  const hue = ((h % 360) + 360) % 360
  const sat = Math.min(1, Math.max(0, s))
  const light = Math.min(1, Math.max(0, l))
  const c = (1 - Math.abs(2 * light - 1)) * sat
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = light - c / 2
  let rgb
  if (hue < 60) rgb = [c, x, 0]
  else if (hue < 120) rgb = [x, c, 0]
  else if (hue < 180) rgb = [0, c, x]
  else if (hue < 240) rgb = [0, x, c]
  else if (hue < 300) rgb = [x, 0, c]
  else rgb = [c, 0, x]
  return `#${rgb
    .map((value) =>
      Math.round((value + m) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase()}`
}

export function parseBmpPixels(buffer, step = 8) {
  const offset = buffer.readUInt32LE(10)
  const width = buffer.readInt32LE(18)
  const heightRaw = buffer.readInt32LE(22)
  const bpp = buffer.readUInt16LE(28)
  const compression = buffer.readUInt32LE(30)
  if (compression !== 0 || (bpp !== 24 && bpp !== 32)) {
    throw new Error(`Unsupported BMP format (bpp=${bpp}, compression=${compression})`)
  }
  const height = Math.abs(heightRaw)
  const topDown = heightRaw < 0
  const bytesPerPixel = bpp / 8
  const rowSize = Math.ceil((width * bpp) / 32) * 4
  const pixels = []
  for (let y = 0; y < height; y += step) {
    const row = offset + (topDown ? y : height - 1 - y) * rowSize
    for (let x = 0; x < width; x += step) {
      const index = row + x * bytesPerPixel
      pixels.push([buffer[index + 2], buffer[index + 1], buffer[index]])
    }
  }
  return pixels
}

export function extractPaletteFromPixels(pixels) {
  const buckets = new Map()
  for (const [r, g, b] of pixels) {
    const key = `${r >> 4},${g >> 4},${b >> 4}`
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = { r: 0, g: 0, b: 0, count: 0 }
      buckets.set(key, bucket)
    }
    bucket.r += r
    bucket.g += g
    bucket.b += b
    bucket.count += 1
  }
  const colors = [...buckets.values()]
    .map((bucket) => {
      const r = bucket.r / bucket.count
      const g = bucket.g / bucket.count
      const b = bucket.b / bucket.count
      return { rgb: [r, g, b], count: bucket.count, ...rgbToHsl(r, g, b) }
    })
    .sort((left, right) => right.count - left.count)

  const dominant = colors[0] ?? { h: 210, s: 0.4, l: 0.3, count: 1 }
  const accentCandidate =
    colors
      .filter(
        (color) =>
          color.s >= 0.16 && color.l >= 0.25 && color.l <= 0.8 && color.count > 3,
      )
      .sort(
        (left, right) =>
          right.count * (0.4 + right.s * 2.2) * (0.5 + right.l) -
          left.count * (0.4 + left.s * 2.2) * (0.5 + left.l),
      )[0] ?? dominant
  const accentHue = accentCandidate.s >= 0.08 ? accentCandidate.h : 210
  const baseHue = dominant.s >= 0.05 ? dominant.h : accentHue

  const base = hslToHex(baseHue, Math.max(0.34, Math.min(0.68, dominant.s)), 0.12)
  const surface = hslToHex(
    baseHue,
    Math.max(0.3, Math.min(0.62, dominant.s * 0.9)),
    0.24,
  )
  const accent = hslToHex(
    accentHue,
    Math.max(0.38, Math.min(0.68, accentCandidate.s || 0.4)),
    Math.max(0.5, Math.min(0.68, accentCandidate.l || 0.58)),
  )
  const highlight = hslToHex(accentHue, 0.32, 0.9)
  return { base, surface, accent, highlight }
}

export function extractPaletteFromImage(imagePath) {
  const temp = mkdtempSync(join(tmpdir(), 'synctrol-palette-'))
  try {
    const bmpPath = join(temp, 'cover.bmp')
    execFileSync('sips', ['-s', 'format', 'bmp', imagePath, '--out', bmpPath], {
      stdio: 'ignore',
    })
    const pixels = parseBmpPixels(readFileSync(bmpPath))
    return extractPaletteFromPixels(pixels)
  } catch {
    return {
      base: '#001B33',
      surface: '#0E4A5C',
      accent: '#7FB7C4',
      highlight: '#D8EEF2',
    }
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

// ── content generation ────────────────────────────────────
function paletteYaml(palette) {
  return `palette:\n  base: '${palette.base}'\n  surface: '${palette.surface}'\n  accent: '${palette.accent}'\n  highlight: '${palette.highlight}'\n`
}

function yamlString(value) {
  return `'${String(value).replaceAll("'", "''")}'`
}

function bookYaml(album) {
  const credit = { ...album.credits }
  if (album.catalogNumber) credit.catalogNumber = album.catalogNumber
  const creditLines = []
  for (const key of [
    'catalogNumber',
    'illustrator',
    'designer',
    'mastering',
    'mix',
    'producer',
    'specialThanks',
  ]) {
    if (credit[key]) creditLines.push(`  ${key}: ${yamlString(credit[key])}`)
  }
  const lines = [
    'type: album',
    'title:',
    `  zh: ${yamlString(album.title)}`,
    `  en: ${yamlString(album.title)}`,
    `copyright: ${yamlString(`© ${album.publisher || album.artist} · Data from CDCat (CC BY-SA 4.0)`)}`,
  ]
  if (creditLines.length > 0) {
    lines.push('credit:', ...creditLines)
  }
  lines.push('album:', '  discs:')
  for (const [discIndex, disc] of album.discs.entries()) {
    lines.push(`    - title:`)
    lines.push(`        zh: ${yamlString(`Disc ${discIndex + 1}`)}`)
    lines.push(`        en: ${yamlString(`Disc ${discIndex + 1}`)}`)
    lines.push('      tracks:')
    for (const track of disc.tracks) {
      lines.push(`        - title: ${yamlString(track.title)}`)
      lines.push(
        `          artists: [${yamlString(track.composer || album.artist)}]`,
      )
      lines.push(`          duration: ${track.duration}`)
    }
  }
  return `${lines.join('\n')}\n`
}

function releaseContentYaml(album, slug) {
  return [
    'type: release',
    `slug: ${slug}`,
    `date: ${album.releaseDate}`,
    'artwork: ./assets/cover.webp',
    'cover: ./assets/cover.webp',
    'backdrop: ./assets/cover.webp',
  ]
    .join('\n')
    .concat(
      '\n',
      'hint:\n',
      `  zh: ${yamlString(`${album.releaseDate.replaceAll('-', '.')} · 专辑`)}\n`,
      `  en: ${yamlString(`${album.releaseDate.replaceAll('-', '.')} · Album`)}\n`,
      paletteYaml(album.palette),
    )
}

function externalButtonsMarkdown(buttons, headingZh, headingEn, lang) {
  if (buttons.length === 0) return ''
  const heading = lang === 'zh' ? headingZh : headingEn
  const group = `<ButtonGroup>\n${buttons
    .map((button) => `<Button href="${button.href}">${button.label}</Button>`)
    .join('\n')}\n</ButtonGroup>`
  return `## ${heading}\n\n${group}\n`
}

function buildAlbumMarkdown(album, { zh }) {
  const { players, buttons } = classifyLinks(album.links)
  const intro = album.intro || (zh ? ' album' : ' album')
  const paragraphs = [intro]
  if (album.artist) {
    paragraphs.push(
      zh
        ? `艺术家：${album.artist}${album.publisher ? ` · 发行：${album.publisher}` : ''}`
        : `Artist: ${album.artist}${album.publisher ? ` · Released by ${album.publisher}` : ''}`,
    )
  }
  const frontTitle = album.title
  const frontDesc = zh
    ? `${album.title}${album.artist ? ` — ${album.artist}` : ''}`
    : `${album.title}${album.artist ? ` — ${album.artist}` : ''}`
  const lines = [
    '---',
    `title: ${yamlString(frontTitle)}`,
    `description: ${yamlString(frontDesc)}`,
    '---',
    '',
    ...paragraphs,
    '',
    '<AlbumTracklist />',
    '',
  ]
  if (players.length > 0) {
    const panelLabel = zh ? '试听' : 'Preview'
    const body = players
      .map(
        (player) =>
          `<OnlinePlayer type="${player.type}" link="${player.link}" label="${player.label}" />`,
      )
      .join('\n')
    lines.push('## ' + (zh ? '试听' : 'Listen'))
    lines.push('')
    lines.push('<TabView>')
    lines.push(`<TabPanel label="${panelLabel}">`)
    lines.push('')
    lines.push(body)
    lines.push('')
    lines.push('</TabPanel>')
    lines.push('</TabView>')
    lines.push('')
  }
  lines.push('<AlbumCredit />', '')
  const buttonsMd = externalButtonsMarkdown(
    buttons,
    '收听与获取',
    'Listen & Get',
    zh ? 'zh' : 'en',
  )
  if (buttonsMd) lines.push(buttonsMd)
  lines.push(
    zh
      ? '> 数据与封面整理自 [CDCat](https://cdcat.net)，采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 许可。'
      : '> Data and cover art adapted from [CDCat](https://cdcat.net), licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).',
  )
  return lines.join('\n') + '\n'
}

function writeFile(path, content, bytes = false) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content, bytes ? undefined : 'utf8')
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { 'user-agent': 'synctrol-theme-scraper/1.0' },
  })
  return response
}

async function writeCoreContent(siteRoot) {
  const contentRoot = join(siteRoot, 'content')

  const definitions = ['tags:']
  for (const [key, title] of Object.entries(TAG_DEFINITIONS)) {
    definitions.push(`  ${key}:`)
    definitions.push(`    title:`)
    definitions.push(`      zh: ${yamlString(title.zh)}`)
    definitions.push(`      en: ${yamlString(title.en)}`)
  }
  writeFile(join(contentRoot, 'definitions.yml'), definitions.join('\n') + '\n')

  writeFile(join(contentRoot, 'home/content.yml'), 'type: home\n')
  writeFile(
    join(contentRoot, 'home/zh.md'),
    `---
title: SYNCROL 展示站
description: Synctrol 主题测试站点，收录 CDCat 专辑与新闻示例。
---

我们记录声音，也描述波动。这里展示 Synctrol 主题的首页、作品、新闻与页面模板。

<ButtonGroup>
<Button href="/releases/">浏览全部作品</Button>
<Button href="/news/">阅读新闻</Button>
</ButtonGroup>
`,
  )
  writeFile(
    join(contentRoot, 'home/en.md'),
    `---
title: SYNCTROL Showcase
description: Synctrol theme test site with CDCat albums and sample news.
---

We shape wave and describe sound. This showcase demonstrates the Synctrol theme's home, releases, news and page templates.

<ButtonGroup>
<Button href="/releases/">Browse Releases</Button>
<Button href="/news/">Read News</Button>
</ButtonGroup>
`,
  )

  const newsItems = [
    {
      slug: 'showcase-launched',
      date: '2026-12-28',
      tag: 'update',
      title: { zh: '侧幕舞台主题展示站上线', en: 'Rail Stage theme showcase launched' },
      desc: {
        zh: '新版主题测试站点正式启用，收录来自 CDCat 的专辑资料。',
        en: 'The redesigned theme showcase is live with album data from CDCat.',
      },
    },
    {
      slug: 'masterpiece-added',
      date: '2026-12-26',
      tag: 'release',
      title: { zh: '《Masterpiece》收录', en: '“Masterpiece” added' },
      desc: {
        zh: 'La prière 的《Masterpiece》已加入作品索引。',
        en: 'La prière’s Masterpiece is now part of the releases index.',
      },
    },
    {
      slug: 'winter-event',
      date: '2026-12-20',
      tag: 'event',
      title: { zh: '冬季活动信息', en: 'Winter event notes' },
      desc: {
        zh: '关于近期音乐活动与展会信息的整理。',
        en: 'Notes on upcoming music events and exhibitions.',
      },
    },
    {
      slug: 'save-point-release',
      date: '2026-10-25',
      tag: 'release',
      title: { zh: '《SAVE POINT》发售', en: '“SAVE POINT” released' },
      desc: {
        zh: '感情市街記録的《SAVE POINT》正式发售。',
        en: 'SAVE POINT by 感情市街記録 is out now.',
      },
    },
    {
      slug: 'archive-catalog',
      date: '2026-08-01',
      tag: 'update',
      title: { zh: '资料库整理进度', en: 'Catalog archive progress' },
      desc: {
        zh: '持续整理 CDCat 条目与专辑信息。',
        en: 'Ongoing curation of CDCat entries and album metadata.',
      },
    },
  ]
  for (const item of newsItems) {
    const dir = join(contentRoot, 'news', item.slug)
    writeFile(
      join(dir, 'content.yml'),
      `type: news\nslug: ${item.slug}\ndate: ${item.date}\ntags: [${item.tag}]\n`,
    )
    for (const locale of ['zh', 'en']) {
      const body = [
        '---',
        `title: ${yamlString(item.title[locale])}`,
        `description: ${yamlString(item.desc[locale])}`,
        '---',
        '',
        item.desc[locale],
        '',
        locale === 'zh'
          ? '这是用于验证列表、标签归档与文章详情页的测试内容。'
          : 'This is sample content for testing lists, tag archives and article detail pages.',
        '',
      ].join('\n')
      writeFile(join(dir, `${locale}.md`), body)
    }
  }

  const aboutDir = join(contentRoot, 'pages/about')
  writeFile(join(aboutDir, 'content.yml'), 'type: page\nslug: about\n')
  writeFile(
    join(aboutDir, 'zh.md'),
    `---
title: 关于
description: 关于 Synctrol 与本站点。
---

Synctrol 是一个音乐团队，关注声音、图形与网页呈现之间的连接。

本站点是主题测试站点，用于验证侧幕导航、作品与新闻模板、专辑主题色与背景切换。

<Notice type="info" title="测试说明">
  专辑数据与封面整理自 CDCat，遵循 CC BY-SA 4.0 许可。
</Notice>

<Accordion label="更多信息">
本站点仅用于主题开发与视觉验收，不代表原作品版权方立场。
</Accordion>
`,
  )
  writeFile(
    join(aboutDir, 'en.md'),
    `---
title: About
description: About Synctrol and this site.
---

Synctrol is a music team exploring the link between sound, graphics and the web.

This is a theme showcase site used to validate the rail navigation, release and news templates, album palette swaps and background transitions.

<Notice type="info" title="Test Note">
  Album data and cover art are adapted from CDCat under CC BY-SA 4.0.
</Notice>

<Accordion label="More Information">
This site is used only for theme development and visual review.
</Accordion>
`,
  )
}

function writeShowcaseConfig(siteRoot) {
  const config = `import { resolve } from 'node:path'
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
  head: [
    [
      'link',
      {
        rel: 'preconnect',
        href: 'https://fonts.googleapis.com',
      },
    ],
    [
      'link',
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@200;300;400;600&family=Plus+Jakarta+Sans:wght@200;300;400;600&display=swap',
      },
    ],
  ],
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
`
  writeFile(join(siteRoot, '.vuepress/config.ts'), config)
}

function writeShowcaseMeta(siteRoot) {
  writeFile(
    join(siteRoot, 'package.json'),
    JSON.stringify(
      {
        name: 'synctrol-theme-showcase',
        private: true,
        type: 'module',
        scripts: {
          build: 'vuepress build .',
          dev: 'vuepress dev .',
        },
        devDependencies: {
          '@vuepress/bundler-vite': '^2.0.0-rc.24',
          vue: '^3.5.0',
          vuepress: '^2.0.0-rc.24',
          'vuepress-theme-synctrolling': 'file:../..',
        },
      },
      null,
      2,
    ) + '\n',
  )
  writeFile(
    join(siteRoot, '..', 'README.md'),
    `# Synctrol Theme Showcase

测试站点，用于验证 \`vuepress-theme-synctrolling\` 的侧幕舞台主题。

- 背景视频：YOKU MV 测试素材
- 品牌 Logo 与 Text Brand：仓库提供素材
- 专辑资料与封面：抓取自 [CDCat](https://cdcat.net)（CC BY-SA 4.0），运行 \`node scripts/scrape-cdcat.mjs\` 可重新生成内容。

构建（先在仓库根目录执行 \`npm run build\`）：

\`\`\`bash
npm run build
npx vuepress build examples/showcase
\`\`\`
`,
  )
}

async function scrape(siteRoot) {
  await writeCoreContent(siteRoot)
  writeShowcaseConfig(siteRoot)
  writeShowcaseMeta(siteRoot)

  const contentRoot = join(siteRoot, 'content')
  for (const albumId of CDCAT_ALBUM_IDS) {
    const response = await fetchText(`https://cdcat.net/albums/${albumId}.md`)
    if (!response.ok) {
      console.warn(`[scrape] album ${albumId} unavailable (${response.status}); skipped`)
      continue
    }
    const markdown = await response.text()
    const album = parseAlbumMarkdown(markdown, { albumId })
    const slug = ALBUM_SLUGS[albumId]
    const dir = join(contentRoot, 'releases', slug)
    console.log(`[scrape] album ${albumId}: ${album.title} (${album.discs.reduce((sum, disc) => sum + disc.tracks.length, 0)} tracks)`)

    const coverPath = join(dir, 'assets/cover.webp')
    if (album.coverUrl) {
      const imageResponse = await fetchText(album.coverUrl)
      if (!imageResponse.ok) {
        throw new Error(`Failed to download cover for ${albumId}: ${imageResponse.status}`)
      }
      writeFile(coverPath, Buffer.from(await imageResponse.arrayBuffer()), true)
      album.palette = extractPaletteFromImage(coverPath)
    } else {
      album.palette = {
        base: '#001B33',
        surface: '#0E4A5C',
        accent: '#7FB7C4',
        highlight: '#D8EEF2',
      }
    }

    writeFile(join(dir, 'content.yml'), releaseContentYaml(album, slug))
    writeFile(join(dir, 'book.yml'), bookYaml(album))
    writeFile(join(dir, 'zh.md'), buildAlbumMarkdown(album, { zh: true }))
    writeFile(join(dir, 'en.md'), buildAlbumMarkdown(album, { zh: false }))
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const siteRootArg = process.argv.find((arg) => arg.startsWith('--site-root='))
  const siteRoot = siteRootArg
    ? resolve(siteRootArg.slice('--site-root='.length))
    : resolve(REPO_ROOT, 'examples/showcase')
  await scrape(siteRoot)
}
