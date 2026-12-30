/**
 * Resolve only after the browser has finished decoding the image for paint.
 * Falls back to the load-complete callback when HTMLImageElement.decode is
 * unavailable (or throws synchronously in older engines).
 */
export function whenImageDecoded(
  image: HTMLImageElement,
  onDecoded: () => void,
  onFailed: () => void,
): void {
  if (typeof image.decode !== 'function') {
    onDecoded()
    return
  }
  let decoding: Promise<void>
  try {
    decoding = image.decode()
  } catch {
    onFailed()
    return
  }
  Promise.resolve(decoding).then(
    () => onDecoded(),
    () => onFailed(),
  )
}
