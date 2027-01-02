// Also inlined before the first paint. Keep the source valid JavaScript.
export function sizeContributionCells(weekPitch = 12) {
  const ratio = window.devicePixelRatio || 1
  // Zoom determines the spacing. A narrow viewport scrolls the full year.
  const pitch = Math.max(2, Math.round(weekPitch * ratio))
  let day = Math.min(pitch - 1, Math.round(pitch * 0.75))
  const grid = document.querySelector('.cg-grid')
  const scroller = grid?.closest('.cg-scroller')
  let offset = 0
  let gutter = 13
  if (grid && scroller) {
    const rect = scroller.getBoundingClientRect()
    const left = Math.round(rect.left * ratio)
    const right = Math.round(rect.right * ratio)
    const span = (grid.childElementCount - 1) * pitch
    // Match the full column's pixel parity once per scale. Matching the live
    // viewport instead would resize every day on alternate pixels of a drag.
    const column = scroller.closest('.cg')
    const maxWidth = column && parseFloat(getComputedStyle(column).maxWidth)
    if (maxWidth && (Math.round(maxWidth * ratio) - span - day) % 2 && pitch > 2) {
      day += day < pitch - 1 && day <= pitch * 0.75 ? 1 : -1
    }
    if (right - left >= span + day) {
      offset = (left + right) / (2 * ratio) - (rect.left + rect.right) / 2
      gutter = 0
    }
  }
  const style = document.documentElement.style
  style.setProperty('--cg-gutter', gutter + 'px')
  style.setProperty('--cg-offset', offset + 'px')
  style.setProperty('--cg-day-size', day / ratio + 'px')
  style.setProperty('--cg-pitch', pitch / ratio + 'px')
  return ratio
}
