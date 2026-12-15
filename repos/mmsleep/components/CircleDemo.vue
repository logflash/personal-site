<script setup>
// Circle demo (from the circle-demo capture from 2026-11-22 01:28:12), driven by slide clicks.
// Props say what each click does: play from `play`, freeze at `freezeS` seconds from `freeze`, fade in the circle
// center + radius from `center`, zoom the second IQ plot onto its arc from `zoom`. Tweens: `ms` long, ease in-out.
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'
import D from '../data/circle-demo.json'

const props = defineProps({
  clicks: { type: Number, default: 0 },
  play: { type: Number, default: 1 },
  freeze: { type: Number, default: 2 },
  freezeS: { type: Number, default: 12 },
  center: { type: Number, default: 3 },
  zoom: { type: Number, default: 4 },
  ms: { type: Number, default: 900 },
})
const N = D.t.length,
  TRAIL = 32,
  FPS = 32
const iqBox = ref(null),
  moBox = ref(null)
const charts = []
let i = 0,
  raf = 0,
  last = 0
const tw = { center: 0, zoom: 0 } // 0..1, tweened
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)

function tween(key, to) {
  const from = tw[key],
    t0 = performance.now()
  const step = (now) => {
    const a = Math.min((now - t0) / props.ms, 1)
    tw[key] = from + (to - from) * ease(a)
    redraw()
    if (a < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

function iqChart(P, k) {
  const lo = Math.min(0, P.cx - P.r),
    hi = Math.max(0, P.cx + P.r)
  const lo2 = Math.min(0, P.cy - P.r),
    hi2 = Math.max(0, P.cy + P.r)
  const half = 0.56 * Math.max(hi - lo, hi2 - lo2),
    mx = (lo + hi) / 2,
    my = (lo2 + hi2) / 2
  // zoom target (second person only): box around its points
  const xs = P.x,
    ys = P.y
  const zx = (Math.min(...xs) + Math.max(...xs)) / 2,
    zy = (Math.min(...ys) + Math.max(...ys)) / 2
  const zh = 0.6 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  const view = () => {
    const z = k === 1 ? tw.zoom : 0
    return [mx + (zx - mx) * z, my + (zy - my) * z, half + (zh - half) * z]
  }
  function draw(u) {
    const c = u.ctx,
      dpr = uPlot.pxRatio,
      X = (v) => u.valToPos(v, 'x', true),
      Y = (v) => u.valToPos(v, 'y', true)
    c.save()
    c.beginPath()
    c.rect(u.bbox.left, u.bbox.top, u.bbox.width, u.bbox.height)
    c.clip()
    c.strokeStyle = '#222'
    c.lineWidth = 1.5 * dpr
    c.beginPath()
    c.moveTo(X(-1e4), Y(0))
    c.lineTo(X(1e4), Y(0))
    c.moveTo(X(0), Y(-1e4))
    c.lineTo(X(0), Y(1e4))
    c.stroke()
    c.fillStyle = '#c8d2db'
    for (let j = 0; j < N; j++) c.fillRect(X(P.x[j]) - dpr, Y(P.y[j]) - dpr, 2 * dpr, 2 * dpr)
    const a = tw.center,
      cx = X(P.cx),
      cy = Y(P.cy),
      kk = 6 * dpr
    if (a > 0) {
      c.globalAlpha = a
      c.setLineDash([6 * dpr, 5 * dpr])
      c.strokeStyle = '#9aa5b1'
      c.lineWidth = 1.5 * dpr
      c.beginPath()
      c.arc(cx, cy, Math.abs(X(P.cx + P.r) - cx), 0, 2 * Math.PI)
      c.stroke()
      c.setLineDash([])
      c.strokeStyle = '#333'
      c.lineWidth = 2.5 * dpr
      c.beginPath()
      c.moveTo(cx - kk, cy - kk)
      c.lineTo(cx + kk, cy + kk)
      c.moveTo(cx + kk, cy - kk)
      c.lineTo(cx - kk, cy + kk)
      c.stroke()
      c.strokeStyle = '#555'
      c.lineWidth = 2 * dpr
      c.beginPath()
      c.moveTo(cx, cy)
      c.lineTo(X(P.x[i]), Y(P.y[i]))
      c.stroke()
      c.globalAlpha = 1
    }
    c.strokeStyle = P.color
    c.globalAlpha = 0.75
    c.lineWidth = 2.5 * dpr
    c.beginPath()
    const j0 = Math.max(0, i - TRAIL)
    c.moveTo(X(P.x[j0]), Y(P.y[j0]))
    for (let j = j0 + 1; j <= i; j++) c.lineTo(X(P.x[j]), Y(P.y[j]))
    c.stroke()
    c.globalAlpha = 1
    c.fillStyle = P.color
    c.strokeStyle = '#fff'
    c.lineWidth = 2 * dpr
    c.beginPath()
    c.arc(X(P.x[i]), Y(P.y[i]), 7 * dpr, 0, 2 * Math.PI)
    c.fill()
    c.stroke()
    c.restore()
  }
  const el = document.createElement('div')
  el.innerHTML = `<div class="cap" style="color:${P.color}">${P.name} <span>raw IQ, ${P.vox}</span></div>`
  iqBox.value.appendChild(el)
  const u = new uPlot(
    {
      width: 250,
      height: 250,
      mode: 2,
      legend: { show: false },
      cursor: { show: false },
      scales: { x: { time: false, auto: false }, y: { auto: false } },
      axes: [
        { size: 24, font: '10px "IBM Plex Sans", sans-serif' },
        { size: 36, font: '10px "IBM Plex Sans", sans-serif' },
      ],
      series: [
        {},
        {
          paths: () => null,
          points: { show: false },
          facets: [
            { scale: 'x', auto: false },
            { scale: 'y', auto: false },
          ],
        },
      ],
      hooks: { draw: [draw] },
    },
    [null, [[0], [0]]],
    el,
  )
  u.view = view
  charts.push(u)
}

function drawMark(u) {
  const c = u.ctx,
    dpr = uPlot.pxRatio,
    x = u.valToPos(D.t[i], 'x', true)
  c.save()
  c.strokeStyle = 'rgba(0,0,0,0.25)'
  c.lineWidth = 1.5 * dpr
  c.beginPath()
  c.moveTo(x, u.bbox.top)
  c.lineTo(x, u.bbox.top + u.bbox.height)
  c.stroke()
  D.people.forEach((P) => {
    const y = u.valToPos(P.d[i], 'y', true)
    c.fillStyle = P.color
    c.strokeStyle = '#fff'
    c.lineWidth = 2 * dpr
    c.beginPath()
    c.arc(x, y, 6 * dpr, 0, 2 * Math.PI)
    c.fill()
    c.stroke()
  })
  c.restore()
}

function redraw() {
  // IQ plots re-range (zoom tween); the motion plot only repaints its marker
  charts.forEach((u) => {
    if (!u.view) return u.redraw(false, false)
    const [x, y, h] = u.view()
    u.batch(() => {
      u.setScale('x', { min: x - h, max: x + h })
      u.setScale('y', { min: y - h, max: y + h })
    })
  })
}

function tick(now) {
  if (!last) last = now
  const steps = Math.floor((now - last) / (1000 / FPS))
  if (steps) {
    i = (i + steps) % N
    last += steps * (1000 / FPS)
    redraw()
  }
  raf = requestAnimationFrame(tick)
}
function stop() {
  cancelAnimationFrame(raf)
  raf = 0
  last = 0
}

function apply(cl, prev = -1) {
  if (cl >= props.play && cl < props.freeze) {
    if (!raf) raf = requestAnimationFrame(tick)
  } else stop()
  if (cl >= props.freeze) i = Math.min(Math.round(props.freezeS * FPS), N - 1)
  if (cl < props.play) i = 0
  const c = cl >= props.center ? 1 : 0,
    z = cl >= props.zoom ? 1 : 0
  if (c !== tw.center) prev < 0 ? (tw.center = c) : tween('center', c)
  if (z !== tw.zoom) prev < 0 ? (tw.zoom = z) : tween('zoom', z)
  redraw()
}

onMounted(async () => {
  await document.fonts.load('12px "IBM Plex Sans"') // canvas text needs the font loaded first
  D.people.forEach(iqChart)
  charts.push(
    new uPlot(
      {
        width: 860,
        height: 150,
        legend: { show: false },
        cursor: { show: false },
        scales: { x: { time: false } },
        axes: [
          { label: 'seconds', size: 36, font: '10px "IBM Plex Sans", sans-serif' },
          { label: 'mm', size: 40, font: '10px "IBM Plex Sans", sans-serif' },
        ],
        series: [{}, ...D.people.map((P) => ({ stroke: P.color, width: 1.6 }))],
        hooks: { draw: [drawMark] },
      },
      [D.t, ...D.people.map((P) => P.d)],
      moBox.value,
    ),
  )
  apply(props.clicks)
})
watch(
  () => props.clicks,
  (cl, prev) => apply(cl, prev),
)
onBeforeUnmount(stop)
</script>

<template>
  <div class="circle-demo">
    <div ref="iqBox" class="row" />
    <div ref="moBox" class="row" />
  </div>
</template>

<style scoped>
.circle-demo :deep(.row) {
  display: flex;
  gap: 40px;
  justify-content: center;
}
.circle-demo :deep(.cap) {
  text-align: center;
  font-weight: 600;
  font-size: 14px;
}
.circle-demo :deep(.cap span) {
  font-weight: 400;
  color: #777;
  font-size: 12px;
}
.circle-demo :deep(.u-legend) {
  display: none;
}
</style>
