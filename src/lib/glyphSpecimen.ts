import { createFontMorphProgressController, type FontMorphProgressController } from 'glyphflux'
import './fontMorph'

// The recorder stores the slider value, never a viewport-sized bitmap. Both the
// page and the replay measure the actual localized endpoints in their own DOM.
export function mountSpecimen(stage: HTMLElement, overlay?: HTMLElement) {
  const doc = stage.ownerDocument
  const source = stage.querySelector<HTMLElement>('.glyph-start')!
  const target = stage.querySelector<HTMLElement>('.glyph-end')!
  let controller: FontMorphProgressController | undefined
  // The script-disabled rrweb iframe can measure text, but its canvas backing
  // store may not composite. Present only the specimen region in the director.
  let replayCanvas: HTMLCanvasElement | undefined
  const align = () => {
    if (!replayCanvas) return
    const rect = stage.getBoundingClientRect()
    const origin = doc.querySelector('.layout')?.getBoundingClientRect()
    replayCanvas.style.transform = `translate(${rect.left - (origin?.left ?? 0)}px,${rect.top - (origin?.top ?? 0)}px)`
  }
  let disposed = false
  const progress = () => Number(stage.dataset.progress) / 1000
  // Store geometry in stage coordinates. Scrolling now moves the artwork and
  // selection together, even in the recorder's transformed viewport.
  const selection = stage.querySelector<HTMLElement>('.glyph-selection')
  let layout: ReturnType<typeof measure> | undefined
  function measure() {
    const area = stage.getBoundingClientRect()
    const scale = area.width / parseFloat(doc.defaultView!.getComputedStyle(stage).width)
    const capture = doc.documentElement.classList.contains('gt-recording')
      ? doc.querySelector('.layout')?.getBoundingClientRect()
      : null
    const a = source.getBoundingClientRect()
    const b = target.getBoundingClientRect()
    const native = selection && doc.defaultView!.getComputedStyle(selection)
    return {
      a,
      b,
      scale,
      left: area.left - (capture?.left ?? 0),
      top: area.top - (capture?.top ?? 0),
      width: native ? parseFloat(native.width) * scale : undefined,
      height: native ? parseFloat(native.height) * scale : undefined,
    }
  }
  const paint = () => {
    if (!controller || !stage.isConnected || !layout) return
    const { a, b, scale, left, top, width, height } = layout
    const t = progress()
    const mix = (x: number, y: number) => x + (y - x) * t
    const box = {
      left: mix(a.left, b.left),
      top: mix(a.top, b.top),
      width: mix(a.width, b.width),
      height: mix(a.height, b.height),
    }
    if (selection && width && height && doc === document) {
      const x = (box.left - a.left) / scale
      const y = (box.top - a.top) / scale
      selection.style.transform = `translate(${x}px,${y}px) scale(${box.width / width},${box.height / height})`
    }
    controller.setProgress(
      t,
      controller.renderer === 'sdf'
        ? { ...box, left: box.left - left, top: box.top - top }
        : undefined,
    )
    if (replayCanvas && controller.element.tagName === 'CANVAS') {
      const layer = controller.element as HTMLCanvasElement
      const rect = stage.getBoundingClientRect()
      const ratio = layer.width / parseFloat(layer.style.width)
      const w = Math.round(rect.width * ratio),
        h = Math.round(rect.height * ratio)
      if (replayCanvas.width !== w) replayCanvas.width = w
      if (replayCanvas.height !== h) replayCanvas.height = h
      replayCanvas.style.width = rect.width + 'px'
      replayCanvas.style.height = rect.height + 'px'
      const context = replayCanvas.getContext('2d')!
      context.clearRect(0, 0, w, h)
      context.drawImage(layer, 0, 0)
      align()
    }
  }
  const refresh = () => {
    if (!controller || !stage.isConnected || !stage.offsetWidth) return
    layout = measure()
    controller.element.style.setProperty('--artwork-scale', String(1 / layout.scale))
    controller.refresh()
    paint()
  }
  const change = new MutationObserver(paint)
  change.observe(stage, { attributes: true, attributeFilter: ['data-progress'] })
  const theme = new MutationObserver(refresh)
  theme.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] })
  const resize = new ResizeObserver(refresh)
  resize.observe(stage)
  resize.observe(source)
  resize.observe(target)
  void createFontMorphProgressController({ source, target, initialProgress: progress() })
    .then((c) => {
      if (disposed || !stage.isConnected) {
        c.destroy()
        return
      }
      controller = c
      c.element.classList.add('tool-artwork')
      if (c.renderer === 'sdf') {
        const root = c.element.parentElement
        if (overlay) {
          replayCanvas = overlay.ownerDocument.createElement('canvas')
          replayCanvas.className = 'tool-artwork'
          replayCanvas.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none'
          overlay.append(replayCanvas)
          doc.addEventListener('scroll', align, true)
          c.element.style.visibility = 'hidden'
        } else {
          stage.querySelector('.glyph-surface')!.append(c.element)
          root?.remove()
        }
      } else doc.addEventListener('scroll', refresh, true)
      refresh()
      stage.dataset.rendered = ''
    })
    .catch(() => {
      // Keep the nearest native endpoint if this browser cannot draw the outlines.
    })
  return () => {
    disposed = true
    change.disconnect()
    theme.disconnect()
    resize.disconnect()
    doc.removeEventListener('scroll', refresh, true)
    doc.removeEventListener('scroll', align, true)
    replayCanvas?.remove()
    controller?.destroy()
    delete stage.dataset.rendered
  }
}

export function createSpecimenReplay() {
  let previous: HTMLElement | null = null
  let dispose: (() => void) | undefined
  let text: string | undefined
  return (doc?: Document | null, overlay?: HTMLElement | null) => {
    const stage = doc?.querySelector<HTMLElement>('.glyph-track') ?? null
    if (stage) {
      // rrweb may restore the original input property even after applying
      // React's value attribute, particularly when seeking backwards.
      const range = stage.parentElement?.querySelector('input')
      const progress = Number(stage.dataset.progress)
      if (range && Number.isFinite(progress) && range.valueAsNumber !== progress)
        range.valueAsNumber = progress
    }
    if (stage === previous && stage?.textContent === text) return
    dispose?.()
    dispose = undefined
    previous = null
    text = undefined
    if (stage) {
      delete stage.dataset.rendered
      const source = stage.querySelector('.glyph-start')
      const target = stage.querySelector('.glyph-end')
      if (
        !stage.querySelector('.glyph-surface') ||
        !source?.textContent ||
        source.textContent !== target?.textContent
      )
        return
      // During a seek the replayer inserts text before restoring its styles.
      // Measuring both endpoints in the fallback face loses the compiled pair.
      const win = stage.ownerDocument.defaultView
      if (
        !win ||
        !stage.offsetWidth ||
        win.getComputedStyle(source).fontFamily === win.getComputedStyle(target).fontFamily
      )
        return
      previous = stage
      text = stage.textContent
      dispose = mountSpecimen(stage, overlay ?? undefined)
    }
  }
}
