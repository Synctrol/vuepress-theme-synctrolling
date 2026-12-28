export const CDCAT_ALBUM_IDS: number[]
export const ALBUM_SLUGS: Record<number, string>
export interface ScrapedTrack {
  title: string
  duration: number
  composer: string
}
export interface ScrapedDisc {
  title: string
  tracks: ScrapedTrack[]
}
export interface ScrapedAlbum {
  albumId: number
  title: string
  catalogNumber: string
  releaseDate: string
  dateLabel: string
  kind: string
  publisher: string
  artist: string
  discCount: number
  trackCount: number
  totalTime: string
  coverUrl: string
  intro: string
  credits: Record<string, string>
  discs: ScrapedDisc[]
  links: Array<{ label: string; url: string }>
  palette?: {
    base: string
    surface: string
    accent: string
    highlight: string
  }
}
export function parseReleaseDate(raw: string | undefined): string
export function parseAlbumMarkdown(
  markdown: string,
  options: { albumId: number },
): ScrapedAlbum
export function classifyLinks(
  links: ReadonlyArray<{ label: string; url: string }>,
): {
  players: Array<{
    type: string
    link: string
    label: string
  }>
  buttons: Array<{ label: string; href: string }>
}
export function parseBmpPixels(buffer: Buffer, step?: number): number[][]
export function extractPaletteFromPixels(pixels: number[][]): {
  base: string
  surface: string
  accent: string
  highlight: string
}
export function extractPaletteFromImage(imagePath: string): {
  base: string
  surface: string
  accent: string
  highlight: string
}
