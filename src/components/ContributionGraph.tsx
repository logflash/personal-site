import type { InvariantText } from '../lib/displayText'
import type { LocalizedText } from '../lib/displayText'
import ui from '../content/ui/labels'
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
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
// Midpoints between swatches on the log2 scale, with zero kept separate.
const levels = [0, 1, 4, 16, CONTRIBUTION_COLOR_MAX]
const ranges = ['0', '1', '2–7', '8–31', '32+']
function contributionLevel(count: number) {
  return count === 0 ? 0 : Math.min(4, 1 + Math.round(Math.log2(count) / 2))
}

function contributionColor(count: number) {
  if (count <= 0) return 'var(--cg-empty)'
  const percent =
    (Math.log2(Math.max(1, Math.min(count, CONTRIBUTION_COLOR_MAX))) /
      Math.log2(CONTRIBUTION_COLOR_MAX)) *
    100
  return `color-mix(in oklab, var(--cg-min), var(--cg-full) ${percent}%)`
}

function contributionDateFor(target: EventTarget | null): string | undefined {
  const cell = (target as Element | null)?.closest<HTMLElement>('.cg-cell:not(.cg-pad)')
  return cell?.dataset.contributionDate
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
  const [selected, setSelected] = useState<number | null>(null)
  const level = preview ?? selected
  const [hoveredDate, setHoveredDate] = useState<string | null>(null)
  const [tappedDate, setTappedDate] = useState<string | null>(null)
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

  useEffect(() => {
    const scroller = scrollerRef.current
    const cue = scrollCueRef.current
    if (!scroller || !cue) return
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
    scroller.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(scroller)
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild)
    return () => {
      scroller.removeEventListener('scroll', update)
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
    if (!tappedDate) return

    const releaseTappedCell = (event: MouseEvent) => {
      if (contributionDateFor(event.target) !== tappedDate) setTappedDate(null)
    }
    document.addEventListener('click', releaseTappedCell, true)
    return () => document.removeEventListener('click', releaseTappedCell, true)
  }, [tappedDate])

  if (!data) return null

  return (
    <section className="section cg" aria-label={gt(ui.calendar.label)}>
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
                <span key={week} style={{ left: week * CONTRIBUTION_WEEK_PITCH_PX }}>
                  {name}
                </span>
              ))}
            </div>
            <div
              className="cg-grid"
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
              onPointerDown={(event) => {
                lastGraphPointerType.current = event.pointerType
              }}
              onClick={(event) => {
                const pointerType =
                  (event.nativeEvent as PointerEvent).pointerType || lastGraphPointerType.current
                lastGraphPointerType.current = null
                if (pointerType === 'mouse' || (!pointerType && event.detail !== 0)) return
                const date = contributionDateFor(event.target)
                if (date) setTappedDate((current) => (current === date ? null : date))
              }}
              onPointerCancel={() => {
                lastGraphPointerType.current = null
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
                          setTappedDate((date) => (date === day.date ? null : day.date))
                        }}
                        className={`cg-cell${tappedDate === day.date ? ' cg-touch-active' : ''}`}
                        style={{ background: contributionColor(day.count) }}
                        data-contribution-date={day.date}
                        data-muted={
                          (level !== null && contributionLevel(day.count) !== level) || undefined
                        }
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
        <span
          className="cg-legend"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setPreview(null)
              setSelected(null)
            }
          }}
        >
          {gt(ui.calendar.less)}
          {levels.map((count, index) => {
            return (
              <button
                key={count}
                type="button"
                title={`${ranges[index] as InvariantText} ${gt(count === 1 ? ui.calendar.one : ui.calendar.many)}`}
                aria-label={`${ranges[index] as InvariantText} ${gt(count === 1 ? ui.calendar.one : ui.calendar.many)}`}
                aria-pressed={selected === index}
                data-active={level === index || undefined}
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse') setPreview(index)
                }}
                onPointerLeave={() => setPreview(null)}
                onFocus={(event) => {
                  if (event.currentTarget.matches(':focus-visible')) setPreview(index)
                }}
                onBlur={() => setPreview(null)}
                onClick={() => {
                  setPreview(null)
                  setSelected(selected === index ? null : index)
                }}
              >
                <span className="cg-cell" style={{ background: contributionColor(count) }} />
              </button>
            )
          })}
          {gt(ui.calendar.more)}
        </span>
      </div>
    </section>
  )
})
