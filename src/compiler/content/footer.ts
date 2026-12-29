import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fail } from '../diagnostics.js'
import type {
  FooterContent,
  FooterLocaleMarkdown,
  LocaleKey,
} from '../../shared/types.js'

export interface CompileFooterOptions {
  contentRoot: string
  localeKeys: readonly LocaleKey[]
  mainLocale: LocaleKey
}

function isMissingPath(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT'
}

function invalidFooter(message: string, path: string): never {
  fail({
    severity: 'error',
    code: 'INVALID_FOOTER',
    message,
    path,
  })
}

/**
 * Load optional navigation-footer Markdown from `<contentRoot>/footer/<locale>.md`.
 * Footer files are plain Markdown partials: no frontmatter or content.yml is required.
 */
export function compileFooter(
  input: CompileFooterOptions,
): FooterContent | undefined {
  const dir = join(input.contentRoot, 'footer')
  let dirStat
  try {
    dirStat = lstatSync(dir)
  } catch (error) {
    if (isMissingPath(error)) return undefined
    invalidFooter(
      `Unable to inspect footer directory: ${
        error instanceof Error ? error.message : String(error)
      }`,
      dir,
    )
  }
  if (!dirStat.isDirectory()) {
    invalidFooter('Footer path content/footer must be a directory', dir)
  }

  const locales: Partial<Record<LocaleKey, FooterLocaleMarkdown>> = {}
  for (const locale of input.localeKeys) {
    const filePath = join(dir, `${locale}.md`)
    try {
      const fileStat = lstatSync(filePath)
      if (!fileStat.isFile()) continue
      const raw = readFileSync(filePath, 'utf8')
      locales[locale] = {
        filePath,
        body: raw.startsWith('\uFEFF') ? raw.slice(1) : raw,
      }
    } catch (error) {
      if (isMissingPath(error)) continue
      invalidFooter(
        `Unable to read footer Markdown: ${
          error instanceof Error ? error.message : String(error)
        }`,
        filePath,
      )
    }
  }

  if (Object.keys(locales).length === 0) return undefined
  if (locales[input.mainLocale] === undefined) {
    fail({
      severity: 'error',
      code: 'MISSING_FOOTER_MAIN_LOCALE',
      message: `Footer content requires ${input.mainLocale}.md when content/footer contains locale Markdown files`,
      path: dir,
    })
  }
  return { dir, locales }
}
