const BRAND_OVERLAP_MARGIN = 8

/**
 * Whether the album hero has scrolled up behind the fixed album brand slot.
 * The small overlap margin triggers the treatment just as content reaches it.
 */
export function isAlbumBrandOverContent(
  heroBottom: number,
  brandBottom: number,
): boolean {
  return (
    Number.isFinite(heroBottom) &&
    Number.isFinite(brandBottom) &&
    heroBottom <= brandBottom + BRAND_OVERLAP_MARGIN
  )
}
