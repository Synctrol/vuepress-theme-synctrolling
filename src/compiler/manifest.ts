import { basename } from 'node:path'
import { assertRouteSegment, validatePalette } from '../shared/options-validation.js'
import { detectMediaKind } from '../shared/media.js'
import type {
  BackdropCenter,
  LocaleKey,
  LogoEffect,
  Multilanguage,
} from '../shared/types.js'
import { CONTENT_TYPES } from '../shared/types.js'
import type {
  ContentManifest,
  ContentType,
  NewsManifest,
  PageManifest,
  ReleaseManifest,
} from '../shared/types.js'
import { fail } from './diagnostics.js'
import { loadYamlFile } from './yaml.js'

type PlainObject = Record<string, unknown>

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const ALLOWED_FIELDS: Record<ContentType, readonly string[]> = {
  home: ['type', 'draft'],
  release: [
    'type',
    'slug',
    'date',
    'draft',
    'artwork',
    'sharingImage',
    'path',
    'hint',
    'logo',
    'logoEffect',
    'palette',
    'backdrop',
    'backdropCenter',
  ],
  news: [
    'type',
    'slug',
    'date',
    'updated',
    'draft',
    'tags',
    'artwork',
    'sharingImage',
    'backdrop',
    'path',
  ],
  page: ['type', 'slug', 'draft', 'artwork', 'sharingImage', 'path'],
}

function invalid(code: string, message: string, path: string): never {
  fail({
    severity: 'error',
    code,
    message,
    path,
  })
}

function isPlainObject(value: unknown): value is PlainObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }

  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function copyOwnDataFields(value: PlainObject, path: string): PlainObject {
  const copy = Object.create(null) as PlainObject

  for (const field of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, field)
    if (descriptor === undefined || !('value' in descriptor)) {
      invalid(
        'INVALID_MANIFEST',
        'content.yml mapping fields must be enumerable data properties',
        path,
      )
    }

    Object.defineProperty(copy, field, {
      configurable: true,
      enumerable: true,
      value: descriptor.value,
      writable: true,
    })
  }

  return copy
}

function isContentType(value: unknown): value is ContentType {
  return (
    typeof value === 'string' &&
    (CONTENT_TYPES as readonly string[]).includes(value)
  )
}

function rejectUnknownFields(
  raw: PlainObject,
  type: ContentType,
  path: string,
): void {
  const allowed = ALLOWED_FIELDS[type]

  for (const field of Object.keys(raw)) {
    if (allowed.includes(field)) continue

    if (field === 'background') {
      invalid(
        'ILLEGAL_BACKGROUND',
        'background is not a legal content.yml field',
        path,
      )
    }

    if (field === 'links') {
      invalid(
        'ILLEGAL_LINKS',
        'top-level links is not a legal content.yml field',
        path,
      )
    }

    invalid(
      'UNKNOWN_FIELD',
      `Field "${field}" is not allowed for ${type} content`,
      path,
    )
  }
}

function parseDraft(value: unknown, path: string): boolean {
  if (value === undefined) return false
  if (typeof value !== 'boolean') {
    invalid('INVALID_DRAFT', 'draft must be a boolean', path)
  }
  return value
}

function parseSlug(value: unknown, path: string): string {
  if (typeof value !== 'string') {
    invalid(
      'INVALID_SLUG',
      'slug must be a safe, non-empty route segment',
      path,
    )
  }

  try {
    assertRouteSegment(value, 'slug')
  } catch {
    invalid(
      'INVALID_SLUG',
      'slug must be a safe, non-empty route segment',
      path,
    )
  }

  return value
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

function isGregorianDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1 || month < 1 || month > 12 || day < 1) return false

  const daysInMonth = [
    31,
    isLeapYear(year) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ]
  return day <= daysInMonth[month - 1]
}

function parseDate(value: unknown, field: string, path: string): string {
  if (typeof value !== 'string' || !isGregorianDate(value)) {
    invalid(
      'INVALID_DATE',
      `${field} must be a real Gregorian calendar date in YYYY-MM-DD form`,
      path,
    )
  }
  return value
}

const ASSET_ERROR_CODES = {
  artwork: 'INVALID_ARTWORK',
  sharingImage: 'INVALID_SHARING_IMAGE',
  logo: 'INVALID_LOGO',
  backdrop: 'INVALID_BACKDROP',
} as const

function parseOptionalAsset(
  value: unknown,
  field: keyof typeof ASSET_ERROR_CODES,
  path: string,
): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.trim().length === 0) {
    invalid(ASSET_ERROR_CODES[field], `${field} must be a non-empty string`, path)
  }
  if (field === 'backdrop' && detectMediaKind(value) === null) {
    invalid(
      ASSET_ERROR_CODES[field],
      'backdrop must point to a video (.mp4/.webm), GIF/APNG, or image file',
      path,
    )
  }
  return value
}

function parseOptionalHint(
  value: unknown,
  mainLocale: LocaleKey | undefined,
  path: string,
): Multilanguage | undefined {
  if (value === undefined) return undefined
  if (typeof value === 'string') return value
  if (!isPlainObject(value)) {
    invalid('INVALID_HINT', 'hint must be a string or locale map', path)
  }
  const entries = Object.entries(value)
  if (
    entries.length === 0 ||
    entries.some(([, text]) => typeof text !== 'string')
  ) {
    invalid('INVALID_HINT', 'hint must be a string or locale map of strings', path)
  }
  if (
    mainLocale !== undefined &&
    (!Object.hasOwn(value, mainLocale) ||
      typeof value[mainLocale] !== 'string')
  ) {
    invalid(
      'INVALID_HINT',
      `hint.${mainLocale}: expected an own string for mainLocale "${mainLocale}"`,
      path,
    )
  }
  return { ...(value as Record<string, string>) }
}

function parseOptionalBackdropCenter(
  value: unknown,
  path: string,
): BackdropCenter | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.length !== 2) {
    invalid(
      'INVALID_BACKDROP_CENTER',
      'backdropCenter must be a [x, y] pair of numbers between 0 and 1',
      path,
    )
  }
  const [x, y] = value
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    x < 0 ||
    x > 1 ||
    y < 0 ||
    y > 1
  ) {
    invalid(
      'INVALID_BACKDROP_CENTER',
      'backdropCenter coordinates must be numbers between 0 and 1',
      path,
    )
  }
  return [x, y]
}

const LOGO_EFFECT_VALUES = ['none', 'dark', 'light'] as const

function parseOptionalLogoEffect(
  value: unknown,
  path: string,
): LogoEffect | undefined {
  if (value === undefined) return undefined
  if (
    typeof value !== 'string' ||
    !(LOGO_EFFECT_VALUES as readonly string[]).includes(value)
  ) {
    invalid(
      'INVALID_LOGO_EFFECT',
      'logoEffect must be "none", "dark", or "light"',
      path,
    )
  }
  return value as LogoEffect
}

function invalidPath(message: string, path: string): never {
  invalid('INVALID_PATH', message, path)
}

function parseOptionalPath(
  value: unknown,
  path: string,
): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.trim().length === 0) {
    invalidPath('path must be a non-empty string shared by all locales', path)
  }
  return value
}

function parseTags(value: unknown, path: string): string[] {
  if (
    !Array.isArray(value) ||
    value.some(
      (tag) => typeof tag !== 'string' || tag.trim().length === 0,
    )
  ) {
    invalid(
      'INVALID_TAGS',
      'tags must be an array of non-empty strings',
      path,
    )
  }
  return value.slice()
}

export function parseContentManifest(
  contentYmlPath: string,
  packageDir: string,
  mainLocale?: LocaleKey,
): ContentManifest {
  const rawValue = loadYamlFile(contentYmlPath)
  if (!isPlainObject(rawValue)) {
    invalid(
      'INVALID_MANIFEST',
      'content.yml must be a plain mapping',
      contentYmlPath,
    )
  }
  const raw = copyOwnDataFields(rawValue, contentYmlPath)

  if (!isContentType(raw.type)) {
    invalid(
      'UNKNOWN_CONTENT_TYPE',
      `type must be one of: ${CONTENT_TYPES.join(', ')}`,
      contentYmlPath,
    )
  }
  const type = raw.type

  rejectUnknownFields(raw, type, contentYmlPath)
  const draft = parseDraft(raw.draft, contentYmlPath)

  if (type === 'home') {
    return { type, draft }
  }

  const slug = parseSlug(
    raw.slug === undefined ? basename(packageDir) : raw.slug,
    contentYmlPath,
  )
  const path = parseOptionalPath(raw.path, contentYmlPath)

  if (type === 'release') {
    try {
      validatePalette(raw.palette, 'palette')
    } catch (error) {
      invalid(
        'INVALID_PALETTE',
        error instanceof Error ? error.message : 'invalid palette',
        contentYmlPath,
      )
    }
    const manifest: ReleaseManifest = {
      type,
      slug,
      date: parseDate(raw.date, 'date', contentYmlPath),
      draft,
      palette: {
        ...(raw.palette as Record<'base' | 'surface' | 'accent' | 'highlight', string>),
      } as ReleaseManifest['palette'],
    }
    const artwork = parseOptionalAsset(raw.artwork, 'artwork', contentYmlPath)
    const sharingImage = parseOptionalAsset(
      raw.sharingImage,
      'sharingImage',
      contentYmlPath,
    )
    const logo = parseOptionalAsset(raw.logo, 'logo', contentYmlPath)
    const logoEffect = parseOptionalLogoEffect(
      raw.logoEffect,
      contentYmlPath,
    )
    const backdrop = parseOptionalAsset(raw.backdrop, 'backdrop', contentYmlPath)
    const backdropCenter = parseOptionalBackdropCenter(
      raw.backdropCenter,
      contentYmlPath,
    )
    const hint = parseOptionalHint(raw.hint, mainLocale, contentYmlPath)
    if (artwork !== undefined) manifest.artwork = artwork
    if (sharingImage !== undefined) manifest.sharingImage = sharingImage
    if (logo !== undefined) manifest.logo = logo
    if (logoEffect !== undefined) manifest.logoEffect = logoEffect
    if (backdrop !== undefined) manifest.backdrop = backdrop
    if (backdropCenter !== undefined) manifest.backdropCenter = backdropCenter
    if (hint !== undefined) manifest.hint = hint
    if (path !== undefined) manifest.path = path
    return manifest
  }

  if (type === 'news') {
    const date = parseDate(raw.date, 'date', contentYmlPath)
    const updated =
      raw.updated === undefined
        ? undefined
        : parseDate(raw.updated, 'updated', contentYmlPath)
    if (updated !== undefined && updated < date) {
      invalid(
        'INVALID_DATE_ORDER',
        'updated cannot precede date',
        contentYmlPath,
      )
    }

    const manifest: NewsManifest = {
      type,
      slug,
      date,
      draft,
      tags: parseTags(raw.tags, contentYmlPath),
    }
    const artwork = parseOptionalAsset(raw.artwork, 'artwork', contentYmlPath)
    const sharingImage = parseOptionalAsset(
      raw.sharingImage,
      'sharingImage',
      contentYmlPath,
    )
    const backdrop = parseOptionalAsset(raw.backdrop, 'backdrop', contentYmlPath)
    if (updated !== undefined) manifest.updated = updated
    if (artwork !== undefined) manifest.artwork = artwork
    if (sharingImage !== undefined) manifest.sharingImage = sharingImage
    if (backdrop !== undefined) manifest.backdrop = backdrop
    if (path !== undefined) manifest.path = path
    return manifest
  }

  const manifest: PageManifest = { type, slug, draft }
  const artwork = parseOptionalAsset(raw.artwork, 'artwork', contentYmlPath)
  const sharingImage = parseOptionalAsset(
    raw.sharingImage,
    'sharingImage',
    contentYmlPath,
  )
  if (artwork !== undefined) manifest.artwork = artwork
  if (sharingImage !== undefined) manifest.sharingImage = sharingImage
  if (path !== undefined) manifest.path = path
  return manifest
}
