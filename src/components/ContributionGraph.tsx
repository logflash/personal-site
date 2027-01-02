import type { InvariantText } from '../lib/displayText'
import type { LocalizedText } from '../lib/displayText'
import ui from '../content/ui/labels'
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { sizeContributionCells } from '../lib/sizeContributionCells'
import { profile } from '../data/site'
import {
  CONTRIBUTION_SCROLL_CUE_STORAGE_KEY,
  CONTRIBUTION_WEEK_PITCH_PX,
} from '../lib/contributionGraphLayout'
import type { ContributionDay, ContributionsResponse } from '../lib/contributions'
import { DailyContribution, ContributionSummary, useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'

const DAYS_PER_WEEK = 7
const MIN_LABEL_GAP_WEEKS = 3
const DEFAULT_SUMMARY_RESTORE_MS = 1000

// A fixed range keeps the same count the same color across visits.
const CONTRIBUTION_COLOR_MAX = 64
const thresholds = [1, 2, 4, 8, 16, 32]

function contributionColor(count: number) {
  if (count <= 0) return 'var(--cg-empty)'
  const percent =
    (Math.log2(Math.max(1, Math.min(count, CONTRIBUTION_COLOR_MAX))) /
      Math.log2(CONTRIBUTION_COLOR_MAX)) *
    100
  return `color-mix(in oklab, var(--cg-min), var(--cg-full) ${percent}%)`
}

// Dates and thresholds share a single sticky selection.
function cellValue(target: EventTarget | null) {
  if (!(target instanceof Element)) return
  const cell = target.closest<HTMLElement>('.cg-cell')
  if (cell?.dataset.minimum) return Number(cell.dataset.minimum)
  return cell?.dataset.contributionDate
}

function contributionDateFor(target: EventTarget | null): string | undefined {
  const value = cellValue(target)
  return typeof value === 'string' ? value : undefined
}

/** Column-major weeks, padded so each column starts on Sunday. */
function toWeeks(days: ContributionDay[]): (ContributionDay | null)[][] {
  const cells: (ContributionDay | null)[] = []
  if (days.length > 0) {
    const firstWeekday = new Date(`${days[0].date}T00:00:00Z`).getUTCDay()
    for (let i = 0; i < firstWeekday; i++) cells.push(null)
  }
  cells.push(...days)
  const weeks: (ContributionDay | null)[][] = []
  for (let i = 0; i < cells.length; i += DAYS_PER_WEEK) {
    weeks.push(cells.slice(i, i + DAYS_PER_WEEK))
  }
  return weeks
}

/** GitHub-style month labels: one at each column where a new month starts. */
function toMonthLabels(
  weeks: (ContributionDay | null)[][],
  monthLabels: LocalizedText[],
): { week: number; name: LocalizedText }[] {
  const labels: { week: number; name: LocalizedText }[] = []
  let prevMonth = -1
  weeks.forEach((week, w) => {
    const first = week.find((day) => day !== null)
    if (!first) return
    const month = new Date(`${first.date}T00:00:00Z`).getUTCMonth()
    if (month !== prevMonth) {
      labels.push({ week: w, name: monthLabels[month] })
      prevMonth = month
    }
  })
  // Drop a label that would crowd the next one (partial month at the left edge).
  return labels.filter(
    (label, i) => i === labels.length - 1 || labels[i + 1].week - label.week >= MIN_LABEL_GAP_WEEKS,
  )
}

interface ContributionGraphProps {
  /** Fetched in the route loader (SSR) — null when the API was unreachable. */
  data: ContributionsResponse | null
  dailySummaries: Record<string, LocalizedText>
}

/**
 * GitHub contribution calendar, restyled with the site's accent scale.
 * Keyboard- and pointer-explorable; renders nothing without data. Memoized — the page
 * re-renders on every scroll-spy change, and this subtree is by far its
 * largest (~400 nodes).
 */
export const ContributionGraph = memo(function ContributionGraph({
  data,
  dailySummaries,
}: ContributionGraphProps) {
  const gt = useTranslate()
  const [preview, setPreview] = useState<number | null>(null)
  const [keyboardHint, setKeyboardHint] = useState(false)
  const hint = useRef<HTMLSpanElement>(null)
  const [hoveredDate, setHoveredDate] = useState<string | null>(null)
  const [tapped, setTapped] = useState<string | number | null>(null)
  const tappedDate = typeof tapped === 'string' ? tapped : null
  const minimum = preview ?? (typeof tapped === 'number' ? tapped : null)
  const toggleCell = (value: string | number) =>
    setTapped((current) => (current === value ? null : value))
  const [focusedDate, setFocusedDate] = useState<string | null>(null)
  const [tabDate, setTabDate] = useState<string | null>(null)
  const keyboardHelpId = useId()
  const [showDefaultSummary, setShowDefaultSummary] = useState(true)
  const defaultRestoreTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastGraphPointerType = useRef<string | null>(null)
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const scrollCueRef = useRef<HTMLButtonElement | null>(null)

  const dismissScrollCue = useCallback(() => {
    // Keep dismissal on the recorded element too, not only the document root.
    if (scrollCueRef.current) scrollCueRef.current.hidden = true
    if (document.documentElement.hasAttribute('data-contribution-scroll-cue-dismissed')) return
    document.documentElement.dataset.contributionScrollCueDismissed = ''
    try {
      sessionStorage.setItem(CONTRIBUTION_SCROLL_CUE_STORAGE_KEY, '1')
    } catch {
      // The cue still dismisses for this document if storage is unavailable.
    }
  }, [])

  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    const cue = scrollCueRef.current
    if (!scroller || !cue) return
    const grid = scroller.querySelector<HTMLElement>('.cg-grid')!
    const months = scroller.querySelector<HTMLElement>('.cg-months')!
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let animations: Animation[] = []
    let previous: { max: number; left: number; ratio: number } | undefined
    // Only an explicit visit to the newest day follows the right edge.
    // Zero and intermediate offsets stay anchored to the left.
    const readAnchor = (max: number) =>
      max > 0 && scroller.scrollLeft > 0 && scroller.scrollLeft >= max - 1
        ? 'newest'
        : scroller.scrollLeft
    let anchor: number | 'newest' = 0
    let appliedScroll = scroller.scrollLeft
    const stopSlide = () => {
      for (const animation of animations) animation.cancel()
      animations = []
    }
    let resolution: MediaQueryList | undefined
    const sizeCells = () => {
      const ratio = sizeContributionCells(CONTRIBUTION_WEEK_PITCH_PX)
      const max = scroller.scrollWidth - scroller.clientWidth
      const scrollable = max > 0
      // Browsers clamp scrollLeft as the viewport grows. Keep the reader's
      // chosen position for the next time those weeks are scrollable.
      if (!previous) anchor = readAnchor(max)
      const targetScroll = anchor === 'newest' ? max : Math.min(anchor, max)
      if (previous && scrollable && scroller.scrollLeft !== targetScroll) {
        scroller.scrollLeft = targetScroll
      }
      appliedScroll = scroller.scrollLeft
      // offsetLeft excludes the animated transform, even during a reversal.
      const left = grid.offsetLeft - appliedScroll
      if (previous && (previous.max > 0 !== scrollable || previous.ratio !== ratio)) {
        const transform = getComputedStyle(grid).transform
        const carry = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m41
        stopSlide()
        const delta = previous.left + carry - left
        if (previous.ratio === ratio && !reducedMotion.matches && Math.abs(delta) >= 0.5) {
          const easing = getComputedStyle(scroller).getPropertyValue('--cg-spring').trim()
          animations = [grid, months].map((element) =>
            element.animate(
              [{ transform: 'translateX(' + delta + 'px)' }, { transform: 'translateX(0)' }],
              { duration: 350, easing },
            ),
          )
        }
      }
      const scaleChanged = previous?.ratio !== ratio
      previous = { max, left, ratio }
      if (!scaleChanged) return
      // Media queries and devicePixelRatio can round fractional scales differently.
      resolution?.removeEventListener('change', sizeCells)
      resolution = window.matchMedia(
        `(min-resolution: ${ratio - 0.001}dppx) and (max-resolution: ${ratio + 0.001}dppx)`,
      )
      resolution.addEventListener('change', sizeCells)
    }
    sizeCells()
    window.addEventListener('resize', sizeCells)
    const update = () => {
      const max = scroller.scrollWidth - scroller.clientWidth
      const atRightEdge = scroller.scrollLeft >= max - 1
      cue.hidden =
        atRightEdge ||
        document.documentElement.hasAttribute('data-contribution-scroll-cue-dismissed')
      if (max > 1 && atRightEdge) dismissScrollCue()
    }
    // Also handles scrolls before hydration and a resize reaching the edge.
    update()
    const onScroll = () => {
      const max = scroller.scrollWidth - scroller.clientWidth
      // A resize can deliver a clamp scroll before the resize event.
      if (previous && max === previous.max && scroller.scrollLeft !== appliedScroll) {
        stopSlide()
        appliedScroll = scroller.scrollLeft
        previous.left = grid.offsetLeft - appliedScroll
        anchor = readAnchor(max)
      }
      update()
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    scroller.addEventListener('pointerdown', stopSlide)
    scroller.addEventListener('wheel', stopSlide, { passive: true })
    reducedMotion.addEventListener('change', stopSlide)
    const observer = new ResizeObserver(update)
    observer.observe(scroller)
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild)
    return () => {
      window.removeEventListener('resize', sizeCells)
      resolution?.removeEventListener('change', sizeCells)
      scroller.removeEventListener('scroll', onScroll)
      scroller.removeEventListener('pointerdown', stopSlide)
      scroller.removeEventListener('wheel', stopSlide)
      reducedMotion.removeEventListener('change', stopSlide)
      stopSlide()
      observer.disconnect()
    }
  }, [data, dismissScrollCue])
  const monthLabels = ui.calendar.months.map(gt)
  const weeks = useMemo(() => (data ? toWeeks(data.contributions) : []), [data])
  const activeDate = focusedDate ?? hoveredDate ?? tappedDate
  const activeDay = useMemo(
    () => data?.contributions.find((day) => day.date === activeDate),
    [activeDate, data],
  )
  const longestDailySummary = useMemo(() => {
    let longestDailySummary: LocalizedText | '' = ''
    for (const summary of Object.values(dailySummaries)) {
      if (summary.length > longestDailySummary.length) longestDailySummary = summary
    }
    return longestDailySummary
  }, [dailySummaries])

  const cancelDefaultRestore = () => {
    if (defaultRestoreTimer.current === null) return
    clearTimeout(defaultRestoreTimer.current)
    defaultRestoreTimer.current = null
  }

  const restoreDefaultAfterDelay = () => {
    cancelDefaultRestore()
    setShowDefaultSummary(false)
    defaultRestoreTimer.current = setTimeout(() => {
      defaultRestoreTimer.current = null
      setShowDefaultSummary(true)
    }, DEFAULT_SUMMARY_RESTORE_MS)
  }

  useEffect(
    () => () => {
      if (defaultRestoreTimer.current !== null) clearTimeout(defaultRestoreTimer.current)
    },
    [],
  )

  useEffect(() => {
    if (tapped === null) return

    const releaseTappedCell = (event: MouseEvent) => {
      if (cellValue(event.target) !== tapped) setTapped(null)
    }
    document.addEventListener('click', releaseTappedCell, true)
    return () => document.removeEventListener('click', releaseTappedCell, true)
  }, [tapped])

  const showHint = minimum !== null && (preview !== null || keyboardHint)
  useLayoutEffect(() => {
    const popup = hint.current
    if (!popup || !showHint) return
    const align = () => {
      const legend = popup.parentElement!.getBoundingClientRect()
      popup.toggleAttribute('data-above', legend.bottom + popup.offsetHeight + 14 > innerHeight)
    }
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreview(null)
        setKeyboardHint(false)
      }
    }
    align()
    window.addEventListener('keydown', dismiss)
    window.addEventListener('resize', align)
    window.addEventListener('scroll', align, true)
    return () => {
      window.removeEventListener('keydown', dismiss)
      window.removeEventListener('resize', align)
      window.removeEventListener('scroll', align, true)
    }
  }, [showHint])

  if (!data) return null

  const level = minimum === null ? 0 : thresholds.indexOf(minimum) + 1
  const previewThreshold = (count: number) => ({
    onPointerEnter(event: React.PointerEvent) {
      if (event.pointerType === 'mouse') setPreview(count)
    },
    onPointerLeave({ relatedTarget }: React.PointerEvent) {
      if (
        relatedTarget instanceof Element &&
        relatedTarget.closest('.cg-swatch, .cg-more, .cg-hint')
      )
        return
      setPreview(null)
    },
  })

  return (
    <section
      className="section cg"
      aria-label={gt(ui.calendar.label)}
      onPointerDown={(event) => {
        lastGraphPointerType.current = event.pointerType
      }}
      onClick={(event) => {
        // WebKit can report a touch-generated click as a mouse event.
        const pointerType =
          lastGraphPointerType.current || (event.nativeEvent as PointerEvent).pointerType
        lastGraphPointerType.current = null
        if (pointerType === 'mouse' || (!pointerType && event.detail !== 0)) return
        const value = cellValue(event.target)
        if (value !== undefined) toggleCell(value)
      }}
      onPointerCancel={() => {
        lastGraphPointerType.current = null
      }}
    >
      <p
        id={keyboardHelpId}
        className="sr-only"
        data-_gt-hash={translationHash(ui.calendar.keyboard)}
      >
        {gt(ui.calendar.keyboard)}
      </p>
      <div className="cg-scroll-viewport">
        <div className="cg-scroller" ref={scrollerRef} onScroll={dismissScrollCue}>
          <div className="cg-inner">
            <div className="cg-months" aria-hidden="true">
              {toMonthLabels(weeks, monthLabels).map(({ week, name }) => (
                <span key={week} style={{ left: `calc(${week} * var(--cg-pitch, 12px))` }}>
                  {name}
                </span>
              ))}
            </div>
            <div
              className="cg-grid"
              style={{
                width: `calc(${weeks.length - 1} * var(--cg-pitch, 12px) + var(--cg-day-size, 9px))`,
              }}
              onKeyDown={(event) => {
                if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
                const date = contributionDateFor(event.target)
                const index = data.contributions.findIndex((day) => day.date === date)
                if (index < 0) return
                const offsets: Record<string, number> = {
                  ArrowLeft: -DAYS_PER_WEEK,
                  ArrowRight: DAYS_PER_WEEK,
                  ArrowUp: -1,
                  ArrowDown: 1,
                }
                let next = index
                if (event.key === 'Home') next = 0
                else if (event.key === 'End') next = data.contributions.length - 1
                else if (event.key in offsets) next += offsets[event.key]
                else return
                event.preventDefault()
                next = Math.max(0, Math.min(data.contributions.length - 1, next))
                const nextDate = data.contributions[next].date
                event.currentTarget
                  .querySelector<HTMLElement>(`[data-contribution-date="${nextDate}"]`)
                  ?.focus({ preventScroll: true })
              }}
              onPointerMove={(event) => {
                if (event.pointerType !== 'mouse') return
                const date = contributionDateFor(event.target) ?? null
                if (!date) {
                  if (!showDefaultSummary && !defaultRestoreTimer.current)
                    restoreDefaultAfterDelay()
                } else {
                  cancelDefaultRestore()
                  setShowDefaultSummary(false)
                }
                setHoveredDate(date)
              }}
              onPointerLeave={(event) => {
                if (event.pointerType !== 'mouse') return
                setHoveredDate(null)
                restoreDefaultAfterDelay()
              }}
            >
              {weeks.map((week, w) => (
                <div key={w} className="cg-week">
                  {week.map((day, d) =>
                    day ? (
                      <span
                        key={day.date}
                        role="button"
                        tabIndex={
                          day.date === (tabDate ?? data.contributions.at(-1)?.date) ? 0 : -1
                        }
                        aria-label={dailySummaries[day.date]}
                        aria-describedby={keyboardHelpId}
                        aria-pressed={tappedDate === day.date}
                        onFocus={(event) => {
                          setTabDate(day.date)
                          if (!event.currentTarget.matches(':focus-visible')) return
                          setFocusedDate(day.date)
                          event.currentTarget.scrollIntoView({
                            block: 'nearest',
                            inline: 'nearest',
                            behavior: 'instant',
                          })
                        }}
                        onBlur={() => setFocusedDate(null)}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter' && event.key !== ' ') return
                          event.preventDefault()
                          toggleCell(day.date)
                        }}
                        className={`cg-cell${tappedDate === day.date ? ' cg-touch-active' : ''}`}
                        style={{ background: contributionColor(day.count) }}
                        data-contribution-date={day.date}
                        data-muted={(minimum !== null && day.count < minimum) || undefined}
                        title={`${day.count} ${day.count === 1 ? gt(ui.calendar.one) : gt(ui.calendar.many)} · ${day.date as InvariantText}`}
                      />
                    ) : (
                      <span key={`pad-${d}`} className="cg-cell cg-pad" />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
        <button
          ref={scrollCueRef}
          className="cg-scroll-hint"
          type="button"
          onClick={() => {
            dismissScrollCue()
            const scroller = scrollerRef.current
            scroller?.scrollTo({
              left: scroller.scrollWidth,
              behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                ? 'instant'
                : 'smooth',
            })
          }}
        >
          <svg width="10" height="16" viewBox="0 0 10 16" fill="none" aria-hidden="true">
            <path
              d="m2 2 6 6-6 6"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="cg-scroll-hint-text" data-_gt-hash={translationHash(ui.calendar.scroll)}>
            {gt(ui.calendar.scroll)}
          </span>
        </button>
      </div>
      <div className="cg-meta">
        {/* Halves are nowrap, so a line break can only happen between them */}
        <a
          className="cg-summary"
          href={`https://github.com/${profile.githubUser}`}
          target="_blank"
          rel="noreferrer"
        >
          <span className="cg-summary-slot">
            {activeDay ? (
              <DailyContribution
                content={dailySummaries[activeDay.date]}
                variables={{ count: activeDay.count, date: Date.parse(activeDay.date) }}
              />
            ) : showDefaultSummary ? (
              <ContributionSummary total={data.total.lastYear} />
            ) : (
              <span aria-hidden="true">&nbsp;</span>
            )}
          </span>
          <span className="cg-summary-slot cg-summary-reserve" aria-hidden="true">
            <ContributionSummary total={data.total.lastYear} />
          </span>
          <span className="cg-summary-slot cg-summary-reserve" aria-hidden="true">
            {longestDailySummary}
          </span>
        </a>
        <span className="cg-legend">
          {gt(ui.calendar.less)}
          <span
            className="cg-scale"
            role="slider"
            tabIndex={0}
            aria-label={gt(ui.calendar.minimum)}
            aria-valuemin={0}
            aria-valuemax={thresholds.length}
            aria-valuenow={level}
            onFocus={(event) => setKeyboardHint(event.currentTarget.matches(':focus-visible'))}
            onBlur={() => setKeyboardHint(false)}
            aria-valuetext={
              minimum === null
                ? gt(ui.calendar.unfiltered)
                : `${(minimum + '+') as InvariantText} ${gt(ui.calendar.many)}`
            }
            onKeyDown={(event) => {
              if (event.altKey || event.ctrlKey || event.metaKey) return
              let next = level
              switch (event.key) {
                case 'ArrowRight':
                case 'ArrowUp':
                  next = Math.min(level + 1, thresholds.length)
                  break
                case 'ArrowLeft':
                case 'ArrowDown':
                  next = Math.max(0, level - 1)
                  break
                case 'Home':
                case 'Escape':
                  next = 0
                  break
                case 'End':
                  next = thresholds.length
                  break
                default:
                  return
              }
              event.preventDefault()
              setPreview(null)
              setKeyboardHint(next !== 0)
              setTapped(thresholds[next - 1] ?? null)
            }}
          >
            <span className="cg-cell" aria-hidden="true" />
            {thresholds.map((count) => (
              <span
                key={count}
                className="cg-cell cg-swatch"
                style={{ background: contributionColor(count) }}
                data-minimum={count}
                data-active={minimum === count || undefined}
                {...previewThreshold(count)}
              />
            ))}
          </span>
          <span className="cg-more" {...previewThreshold(thresholds[thresholds.length - 1])}>
            {gt(ui.calendar.more)}
          </span>
          {showHint && (
            <span
              ref={hint}
              className="cg-hint"
              aria-hidden="true"
              onPointerLeave={() => setPreview(null)}
            >
              {(minimum + '+') as InvariantText}{' '}
              <span data-_gt-hash={translationHash(ui.calendar.many)}>{gt(ui.calendar.many)}</span>
            </span>
          )}
        </span>
      </div>
    </section>
  )
})
