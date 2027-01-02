import { LinkArrow } from './LinkArrow'
import { useEffect, useId, useRef, useState } from 'react'
import type { AnimationItem } from 'lottie-web'
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { invariant, exampleLanguages } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useTranslate } from '../lib/i18n'
import { afterMorph } from '../lib/afterMorph'
import { useRememberedState } from '../hooks/usePageMemory'
import { memory } from '../lib/pageMemory'
import { Copy } from './Copy'
import '../styles/translation-examples.css'

const c = ui.gt
type Example = { language: string; choose: (value: string) => void }
function Languages({ language, choose }: Example) {
  const gt = useTranslate()
  return (
    <div className="gt-options" role="group" aria-label={gt(c.example)}>
      {Object.entries(exampleLanguages).map(([code, name]) => (
        <button
          type="button"
          lang={code}
          key={code}
          aria-pressed={language === code}
          onClick={() => choose(code)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

const previewPage = 3
function SlidePreview({ url, page }: { url: string; page: number }) {
  const [pdf, setPdf] = useState<{ url: string; doc: PDFDocumentProxy }>()
  // These are the existing 1440px PDF.js renders. Don't download the PDF or
  // start a PDF worker unless the reader visits a different slide.
  const preview = url.replace('slidesgo.pdf', 'slide-3.webp')
  const [missing, setMissing] = useState('')
  const showPreview = page === previewPage && missing !== preview
  // Wait for Navmemo's layout effect before committing even the first image.
  const [image, setImage] = useState('')
  const [failed, setFailed] = useState(false)
  // Release a failed load. Only a new selection or an explicit retry reopens it.
  const pdfUrl = !failed && (!showPreview || pdf?.url === url) ? url : undefined
  const gt = useTranslate()
  useEffect(() => {
    setFailed(false)
  }, [page, url])
  function fail() {
    setImage('')
    setFailed(true)
  }
  useEffect(() => {
    if (!showPreview) return
    if (image === preview) return
    let active = true
    const next = new Image()
    next.src = preview
    next.decode().then(
      () => {
        if (active) setImage(preview)
      },
      () => {
        if (active) setMissing(preview)
      },
    )
    return () => {
      active = false
    }
  }, [showPreview, image, preview])
  useEffect(() => {
    if (!pdfUrl) return
    let active = true,
      task: PDFDocumentLoadingTask | undefined
    async function open() {
      const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
      if (!active) return
      GlobalWorkerOptions.workerSrc = workerUrl
      task = getDocument({ url: pdfUrl })
      const doc = await task.promise
      if (active) setPdf({ url, doc })
    }
    const cancel = afterMorph(
      () =>
        void open().catch(() => {
          if (active) fail()
        }),
    )
    return () => {
      cancel()
      active = false
      setPdf(undefined)
      void task?.destroy()
    }
  }, [url, pdfUrl])
  useEffect(() => {
    if (showPreview || pdf?.url !== url) return
    let active = true,
      task: RenderTask | undefined
    pdf.doc
      .getPage(page)
      .then(async (slide) => {
        if (!active) return
        const canvas = document.createElement('canvas')
        const viewport = slide.getViewport({ scale: 1440 / slide.getViewport({ scale: 1 }).width })
        canvas.width = Math.round(viewport.width)
        canvas.height = Math.round(viewport.height)
        task = slide.render({ canvas, viewport })
        await task.promise
        // A normal image also survives rrweb playback without recording canvas commands.
        if (!active) return
        const next = new Image()
        next.src = canvas.toDataURL('image/webp', 0.94)
        await next.decode()
        if (active) setImage(next.src)
      })
      .catch(() => {
        if (active) fail()
      })
    return () => {
      active = false
      task?.cancel()
    }
  }, [page, pdf, url, showPreview])
  return (
    <div className="gt-slide">
      {failed ? (
        <LoadFailure retry={() => setFailed(false)} />
      ) : (
        image && <img src={image} alt={gt(c.slide) + ' ' + page} />
      )}
    </div>
  )
}

function LoadFailure({ retry }: { retry: () => void }) {
  return (
    <div className="gt-failure">
      <span role="alert">
        <Copy text={ui.walkthrough.failed} />
      </span>
      <button type="button" onClick={retry}>
        <Copy text={ui.recording.retry} />
      </button>
    </div>
  )
}

export function Slides(props: Example) {
  const gt = useTranslate()
  const [page, select] = useRememberedState('gt:slide', previewPage)
  const url = '/gt-contributions/slides/' + props.language + '/slidesgo.pdf'
  const count = 14
  return (
    <div className="gt-example">
      <Languages {...props} />
      <SlidePreview url={url} page={page} />
      <div className="gt-transport">
        <button aria-label={gt(c.previous)} disabled={page === 1} onClick={() => select(page - 1)}>
          ←
        </button>
        <output>
          {page} / {count}
        </output>
        <div className="gt-range">
          <i style={{ left: ((page - 1) / (count - 1)) * 100 + '%' }} />
          <input
            type="range"
            min={1}
            max={count}
            value={page}
            aria-label={gt(c.slide)}
            onChange={(e) => select(e.target.valueAsNumber)}
          />
        </div>
        <button aria-label={gt(c.next)} disabled={page === count} onClick={() => select(page + 1)}>
          →
        </button>
      </div>
      <a href={url + '#page=' + page} target="_blank" rel="noreferrer nofollow">
        <Copy text={c.pdf} /> <LinkArrow />
      </a>
    </div>
  )
}

const collections = {
  databricks: {
    analytics: c.analytics,
    agents: c.agents,
    database: c.database,
    hero: c.homepage,
    lakehouse: c.lakehouse,
    lineage: c.lineage,
    pipeline: c.pipeline,
    platform: c.platform,
  },
  mongodb: {
    analytical: c.analytics,
    graph: c.graph,
    operational: c.operational,
    text: c.text,
    transactional: c.transactional,
    vector: c.vector,
  },
  ramp: {
    'ai-accounting': c.accounting,
    'card-expenses': c.expenses,
    'home-new-way': c.homepage,
    'procure-to-pay': c.procure,
    'stack-kanban': c.kanban,
    'stack-questions': c.questions,
  },
}
const groups = Object.entries(collections).map(([group, items]) => ({
  name: invariant[group as keyof typeof collections],
  items: Object.entries(items).map(([slug, label]) => ({ group, slug, label })),
}))
const clips = groups.flatMap((g) => g.items)
type Clip = (typeof clips)[number]

export function Animation(props: Example) {
  const gt = useTranslate()
  const menuId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const button = trigger.current!
    const list = menu.current!
    const viewport = window.visualViewport
    function position() {
      if (!list.matches(':popover-open')) return
      const rect = button.getBoundingClientRect()
      const x = viewport?.offsetLeft ?? 0
      const y = viewport?.offsetTop ?? 0
      const width = viewport?.width ?? document.documentElement.clientWidth
      const height = viewport?.height ?? window.innerHeight
      const above = rect.top - y
      const below = y + height - rect.bottom
      const space = Math.max(above, below)
      const size = Math.min(rect.width, width - 16)
      list.style.width = size + 'px'
      list.style.left = Math.max(x + 8, Math.min(rect.left, x + width - size - 8)) + 'px'
      list.style.maxHeight = Math.min(360, height - 16, Math.max(140, space - 12)) + 'px'
      const top = below >= above ? rect.bottom + 4 : rect.top - list.offsetHeight - 4
      list.style.top = Math.max(y + 8, Math.min(top, y + height - list.offsetHeight - 8)) + 'px'
    }
    function opened() {
      requestAnimationFrame(() => {
        if (!list.matches(':popover-open')) return
        position()
        list.querySelector('button[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
      })
    }
    list.addEventListener('beforetoggle', opened)
    const events = new AbortController()
    for (const target of [window, viewport]) {
      target?.addEventListener('resize', position, { signal: events.signal })
      target?.addEventListener('scroll', position, { signal: events.signal })
    }
    return () => {
      events.abort()
      list.removeEventListener('beforetoggle', opened)
    }
  }, [])
  const [slug, choose] = useRememberedState('gt:clip', 'stack-kanban')
  const clip = clips.find((item) => item.slug === slug) ?? clips[0]
  return (
    <div className="gt-example">
      <Languages {...props} />
      <button type="button" className="gt-picker" ref={trigger} popoverTarget={menuId}>
        <span>
          {invariant[clip.group as keyof typeof collections]} / <Copy text={clip.label} />
        </span>
      </button>
      <div
        id={menuId}
        ref={menu}
        popover="auto"
        className="gt-menu"
        role="group"
        aria-label={gt(c.animation)}
      >
        {groups.map((group) => (
          <div key={group.name}>
            <strong>{group.name}</strong>
            {group.items.map((item) => (
              <button
                type="button"
                key={item.slug}
                aria-pressed={clip.slug === item.slug}
                onClick={() => {
                  choose(item.slug)
                  menu.current?.hidePopover()
                  trigger.current?.focus({ preventScroll: true })
                }}
              >
                <Copy text={item.label} />
              </button>
            ))}
          </div>
        ))}
      </div>
      <Player key={clip.slug} clip={clip} language={props.language} />
    </div>
  )
}

function Player({ language, clip }: { language: string; clip: Clip }) {
  const gt = useTranslate()
  const container = useRef<HTMLDivElement>(null)
  const player = useRef<AnimationItem | null>(null)
  const progress = useRef(0)
  const [paused, setPaused] = useRememberedState('gt:paused', false)
  const [motionAllowed, allowMotion] = useState(false)
  const playing = motionAllowed && !paused
  const [visible, setVisible] = useState(false)
  const [loaded, setLoaded] = useState<AnimationItem>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const range = useRef<HTMLInputElement>(null)
  const thumb = useRef<HTMLElement>(null)
  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const saved = memory.read('gt:frame:' + clip.slug)
    progress.current = typeof saved === 'number' ? saved : reduced.matches ? 0.65 : 0
    allowMotion(!reduced.matches)
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(container.current!)
    const stop = () => {
      allowMotion(!reduced.matches)
    }
    reduced.addEventListener('change', stop)
    const unsubscribe = memory.onCapture((values) => {
      values['gt:frame:' + clip.slug] = progress.current
    })
    return () => {
      unsubscribe()
      observer.disconnect()
      reduced.removeEventListener('change', stop)
    }
  }, [clip])
  function toggle(value: boolean) {
    if (value) allowMotion(true)
    setPaused(!value)
  }
  useEffect(
    () => () => {
      player.current?.destroy()
      player.current = null
    },
    [],
  )
  useEffect(() => {
    const abort = new AbortController()
    let pending: AnimationItem | undefined
    setError(false)
    async function load() {
      const [response, { default: lottie }, { unzipSync, strFromU8 }] = await Promise.all([
        fetch(`/gt-contributions/${clip.group}/${language}/${clip.group}-${clip.slug}.lottie`, {
          signal: abort.signal,
        }),
        import('lottie-web/build/player/lottie_light'),
        import('fflate'),
      ])
      if (!response.ok) throw Error('Animation unavailable')
      const bytes = await response.arrayBuffer()
      if (abort.signal.aborted) return
      const files = unzipSync(new Uint8Array(bytes))
      const key = Object.keys(files).find(
        (path) => path.startsWith('animations/') && path.endsWith('.json'),
      )
      if (!key) throw Error('Missing animation')
      const animationData = JSON.parse(strFromU8(files[key]))
      for (const asset of animationData.assets ?? []) {
        if (!asset.p || asset.p.startsWith('data:')) continue
        const image = files['images/' + asset.p]
        if (!image) throw Error('Missing image')
        asset.p = 'data:image/webp;base64,' + btoa(strFromU8(image, true))
        asset.e = 1
      }
      // Build the replacement offscreen. The active player keeps its clock
      // until the translated SVG can take over on the same frame.
      const stage = document.createElement('div')
      // The enclosing image already has a localized name. Lottie's internal
      // drawing groups include duplicate labels, even on invisible frames.
      stage.setAttribute('aria-hidden', 'true')
      const item = (pending = lottie.loadAnimation({
        container: stage,
        animationData,
        renderer: 'svg',
        autoplay: false,
        loop: true,
      }))
      await new Promise<void>((resolve) => item.addEventListener('DOMLoaded', () => resolve()))
      if (abort.signal.aborted) return
      const previous = player.current
      item.addEventListener('enterFrame', () => {
        progress.current = Math.min(1, item.currentFrame / (item.totalFrames - 1))
        if (range.current) range.current.valueAsNumber = Math.round(progress.current * 1000)
        if (thumb.current) thumb.current.style.left = progress.current * 100 + '%'
      })
      item.goToAndStop(progress.current * (item.totalFrames - 1), true)
      container.current!.replaceChildren(stage)
      player.current = item
      pending = undefined
      previous?.destroy()
      setLoaded(item)
    }
    const cancel = afterMorph(
      () =>
        void load().catch(() => {
          if (abort.signal.aborted) return
          // Keep the outgoing animation only during a successful handoff.
          // progress.current survives so retry can resume the same frame.
          player.current?.destroy()
          player.current = null
          setLoaded(undefined)
          setError(true)
        }),
    )
    return () => {
      cancel()
      abort.abort()
      pending?.destroy()
    }
  }, [language, clip, attempt])
  useEffect(() => {
    if (playing && visible) loaded?.play()
    else loaded?.pause()
  }, [playing, visible, loaded])
  return (
    <>
      <div
        className="gt-chart"
        hidden={error}
        ref={container}
        role="img"
        aria-label={gt(clip.label)}
      />
      {error ? (
        <LoadFailure retry={() => setAttempt((n) => n + 1)} />
      ) : (
        <div className="gt-transport">
          <button
            type="button"
            disabled={!loaded}
            className="gt-playback"
            onClick={() => {
              if (!playing && progress.current >= 0.999) player.current?.goToAndStop(0, true)
              toggle(!playing)
            }}
          >
            <span aria-hidden={playing}>
              <Copy text={ui.pqueue.play} />
            </span>
            <span aria-hidden={!playing}>
              <Copy text={ui.pqueue.pause} />
            </span>
          </button>
          <div className="gt-range">
            <i ref={thumb} />
            <input
              type="range"
              ref={range}
              disabled={!loaded}
              aria-label={gt(c.scrub)}
              min="0"
              max="1000"
              defaultValue="0"
              // Playback writes valueAsNumber outside React. A seek back to
              // React's last tracked value must still reach the renderer.
              onInput={(e) => {
                toggle(false)
                const item = player.current
                if (item)
                  item.goToAndStop(
                    (e.currentTarget.valueAsNumber / 1000) * (item.totalFrames - 1),
                    true,
                  )
              }}
            />
          </div>
        </div>
      )}
    </>
  )
}
