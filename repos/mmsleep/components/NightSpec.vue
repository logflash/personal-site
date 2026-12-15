<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import N0 from '../data/night.json'

const props = defineProps({
  data: { type: Object, default: null },
  unit: { type: String, default: 'bpm' },
  ticks: { type: Array, default: null }, // y-axis label; fixed ticks  // another night in night.json's format (default: night.json)
  slideAt: { type: Number, default: 1 },
  pillarAt: { type: Number, default: 2 },
  zoomAt: { type: Number, default: 3 },
  reportAt: { type: Number, default: 3 },
  behindAt: { type: Number, default: Infinity },
  pillarMs: { type: Number, default: 600 },
  pillarAlpha: { type: Number, default: 0.8 },
  pillarColor: { type: String, default: '#ff00ff' },
  pillarAlphaReport: { type: Number, default: 0.3 }, // once in the report colors
  reportMs: { type: Number, default: 1400 },
  zoomTop: { type: Number, default: 40 },
  zoomMs: { type: Number, default: 1400 },
  sweepMs: { type: Number, default: 4500 },
  fallMs: { type: Number, default: 280 },
  behindMs: { type: Number, default: 900 },
  x0: { type: Number, default: 70 },
  x1: { type: Number, default: 950 },
  traceY: { type: Number, default: 50 },
  traceH: { type: Number, default: 110 },
  specY: { type: Number, default: 200 },
  specH: { type: Number, default: 200 },
  hypAt: { type: Number, default: 4 },
  hypMs: { type: Number, default: 1200 },
  hypGap: { type: Number, default: 24 },
  hypH: { type: Number, default: 80 },
  hourColor: { type: String, default: 'rgba(128, 128, 128, 0.18)' }, // 1 h marks  // hypnogram under the spectrogram, drawn in left to right
})
const { $clicks } = useSlideContext()
const N = props.data || N0
const W = 980,
  H = 552
const canvas = ref(null)
const dpr = Math.min(3, (window.devicePixelRatio || 1) * 2)
const font = "font: 400 12px 'IBM Plex Sans', sans-serif"

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const pal = N.colors.map(hex)
const dec = (b64) => Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
const A = dec(N.spec),
  Bl = dec(N.lin),
  R = N.rows
const ok = new Uint8Array(N.cols) // column has data
const mRaw = new Float32Array(A.length),
  mBp = new Float32Array(A.length)
for (let i = 0; i < A.length; i++) {
  if (A[i] === 255) {
    mRaw[i] = -1
    continue
  }
  ok[Math.floor(i / R)] = 1
  mRaw[i] = 10 ** (((A[i] / 254 - 1) * N.db) / 20) // back to magnitude (column peak = 1)
  mBp[i] = Bl[i] === 255 ? 0 : Bl[i] / 254
}
const LUT = new Uint8Array(256 * 3) // jet, 256 steps
for (let q = 0; q < 256; q++) {
  const x = (q / 255) * (pal.length - 1),
    j = Math.min(Math.floor(x), pal.length - 2),
    t = x - j
  for (let k = 0; k < 3; k++) LUT[q * 3 + k] = pal[j][k] + (pal[j + 1][k] - pal[j][k]) * t
}
const img = document.createElement('canvas')
img.width = N.cols
img.height = R
const ictx = img.getContext('2d'),
  idata = ictx.createImageData(N.cols, R)
let painted = -1
function paint(k) {
  // recolor the whole image for blend k
  if (Math.abs(k - painted) < 0.004) return
  painted = k
  const d = idata.data
  for (let c = 0; c < N.cols; c++) {
    if (!ok[c]) continue
    for (let r = 0; r < R; r++) {
      const i = c * R + r,
        o = ((R - 1 - r) * N.cols + c) * 4
      if (mRaw[i] < 0) {
        d[o + 3] = 0
        continue
      }
      const m = mRaw[i] + (mBp[i] - mRaw[i]) * k
      const vlog = Math.min(1, Math.max(0, 1 + (20 * Math.log10(Math.max(m, 1e-9))) / N.db))
      const v = vlog + (Math.min(1, m) - vlog) * k
      const q = Math.round(v * 255) * 3
      d[o] = LUT[q]
      d[o + 1] = LUT[q + 1]
      d[o + 2] = LUT[q + 2]
      d[o + 3] = 255
    }
  }
  ictx.putImageData(idata, 0, 0)
}
paint(0)

const sweep = ref(0) // 0..1 window position (linear time)
const behind = ref(0) // 0..1
const zoom = ref(0) // 0..1
const rep = ref(0)
const pil = ref(0) // 0..1: noise pillars grayed
const hypv = ref(0) // 0..1: hypnogram drawn in
const top = () => N.top + (props.zoomTop - N.top) * ease(zoom.value) // bpm at the spectrogram's top edge
const rafs = {}
function go(v, key, to, ms, instant) {
  cancelAnimationFrame(rafs[key])
  const from = v.value,
    t0 = performance.now()
  const step = (now) => {
    const p = instant ? 1 : Math.min((now - t0) / (ms * Math.abs(to - from) || 1), 1)
    v.value = from + (to - from) * p
    draw(now)
    if (p < 1) rafs[key] = requestAnimationFrame(step)
    else if (key === 's') tail(now)
  }
  rafs[key] = requestAnimationFrame(step)
}
function tail(start) {
  // let the last columns finish falling
  const step = (now) => {
    draw(now)
    if (now - start < props.fallMs + 50) rafs.tail = requestAnimationFrame(step)
  }
  rafs.tail = requestAnimationFrame(step)
}
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
// window position in columns: cubic ease in and out, so it starts slow, races through the night and slows at the end
const pos = (s) => N.cols * ease(s)
function timeOf(col) {
  // inverse of pos (0..1), by bisection
  let a = 0,
    b = 1
  for (let i = 0; i < 30; i++) {
    const m = (a + b) / 2
    if (pos(m) < col) a = m
    else b = m
  }
  return (a + b) / 2
}

const X = (frac) => props.x0 + frac * (props.x1 - props.x0)
function specBox() {
  const e = ease(behind.value)
  const y = props.specY + (props.traceY - 10 - props.specY) * e
  const h = props.specH + (props.specY + props.specH - (props.traceY - 10) - props.specH) * e
  return { y, h }
}
function traceBox() {
  // the trace sits in the middle of the spectrogram once behind
  const e = ease(behind.value),
    sb = specBox()
  return { y: props.traceY + (sb.y + sb.h * 0.35 - props.traceY) * e, h: props.traceH }
}

function draw(now = performance.now()) {
  const cv = canvas.value
  if (!cv) return
  const ctx = cv.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.imageSmoothingEnabled = zoom.value > 0
  paint(ease(rep.value))
  const tp = top(),
    rpb = R / N.top,
    sy = R - tp * rpb,
    sh = tp * rpb // source rows shown: rate 0..tp
  const cw = (props.x1 - props.x0) / N.cols,
    sb = specBox(),
    tb = traceBox()
  // finished columns: one blit of everything left of the window minus those still falling
  const p = pos(sweep.value),
    done = Math.floor(p)
  // columns whose fall has finished: born before now - fallMs
  const settled = Math.max(
    0,
    Math.min(N.cols, Math.floor(pos(Math.max(0, sweep.value - props.fallMs / props.sweepMs))) - 1),
  )
  if (sweep.value >= 1) ctx.drawImage(img, 0, sy, N.cols, sh, props.x0, sb.y, N.cols * cw, sb.h)
  else if (settled > 0) ctx.drawImage(img, 0, sy, settled, sh, props.x0, sb.y, settled * cw, sb.h)
  if (pil.value > 0) {
    ctx.globalAlpha =
      (props.pillarAlpha + (props.pillarAlphaReport - props.pillarAlpha) * ease(rep.value)) *
      ease(pil.value)
    ctx.fillStyle = props.pillarColor
    for (const c of N.pillars) ctx.fillRect(props.x0 + c * cw, sb.y, cw + 0.3, sb.h)
    ctx.globalAlpha = 1
  }
  // falling columns: each drops from under the trace into place
  if (sweep.value < 1) {
    const tNow = sweep.value
    for (let c = settled; c < Math.min(done, N.cols); c++) {
      if (!ok[c]) continue
      const born = timeOf(c + 1) * props.sweepMs,
        age = tNow * props.sweepMs - born
      const f = ease(Math.min(1, Math.max(0, age / props.fallMs)))
      const y = tb.y + tb.h + (sb.y - tb.y - tb.h) * f
      ctx.globalAlpha = 0.3 + 0.7 * f
      ctx.drawImage(
        img,
        c,
        sy,
        1,
        sh,
        props.x0 + c * cw,
        y,
        Math.max(cw, 1),
        sb.h * (0.25 + 0.75 * f),
      )
    }
    ctx.globalAlpha = 1
  }
  // 1 h marks on the clock hours: very faint gray lines from the trace to the hypnogram's bottom, under the trace
  ctx.strokeStyle = props.hourColor
  ctx.lineWidth = 1
  const yTop = tb.y - 6,
    yBot = sb.y + sb.h + props.hypGap + props.hypH
  for (let h = Math.ceil(N.start_h); h <= N.start_h + N.seconds / 3600; h++) {
    const x = X(((h - N.start_h) * 3600) / N.seconds)
    ctx.beginPath()
    ctx.moveTo(x, yTop)
    ctx.lineTo(x, yBot)
    ctx.stroke()
  }
  // trace (min/max per bucket), gaps left empty
  const nb = N.lo.length,
    bw = (props.x1 - props.x0) / nb,
    mid = tb.y + tb.h / 2,
    amp = tb.h / 2
  const e = ease(behind.value)
  const mix = (a, b) => a.map((v, i) => Math.round(v + (b[i] - v) * e))
  const colors = {
    1: `rgb(${mix([74, 163, 224], [255, 255, 255]).join(',')})`,
    2: `rgb(${mix([170, 170, 170], [200, 200, 200]).join(',')})`,
  }
  for (const g of [2, 1]) {
    ctx.fillStyle = colors[g]
    for (let i = 0; i < nb; i++) {
      if (N.g[i] !== g) continue
      const top = mid - N.hi[i] * amp,
        bot = mid - N.lo[i] * amp
      ctx.fillRect(props.x0 + i * bw, top, bw + 0.4, Math.max(1, bot - top))
    }
  }
  // the sliding window
  if (sweep.value > 0 && sweep.value < 1) {
    const x = props.x0 + p * cw,
      w = Math.max(6, cw)
    ctx.strokeStyle = '#333'
    ctx.lineWidth = 1.2
    ctx.strokeRect(x - w, tb.y - 6, w, tb.h + 12)
  }
}

// axis (svg): bpm on the spectrogram's left (no clock times)
const sb = computed(() => {
  void behind.value
  return specBox()
})

const HCOL = { W: '#e8d44d', REM: '#e8803a', N1: '#7fb8e8', N2: '#3a8ee8', N3: '#1f4fa0' }
const hyp = computed(() => {
  const h = N.hyp
  if (!h) return null
  void behind.value
  const sb = specBox(),
    y0 = sb.y + sb.h + props.hypGap,
    rh = props.hypH / 5,
    span = N.seconds
  const xs = (t) => X(Math.min(1, Math.max(0, t / span)))
  const bars = h.lv.map((lv, i) => ({
    x: xs(h.t0 + i * h.step),
    w: xs(h.t0 + (i + 1) * h.step) - xs(h.t0 + i * h.step),
    y: y0 + (4 - lv) * rh,
    h: rh,
    c: h.g[i] ? '#888' : HCOL[h.names[4 - lv]],
  }))
  const labels = h.names.map((nm, k) => ({ nm, y: y0 + k * rh + rh / 2 + 4 }))
  return { y0, bars, labels, h: props.hypH }
})
const bpmTicks = computed(() => {
  // ticks for the current top, at a step that suits it
  if (props.ticks) return props.ticks
  const t = top(),
    st = t > 120 ? 60 : t > 60 ? 20 : 10,
    out = []
  for (let v = 0; v <= t + 0.01; v += st) out.push(v)
  return out
})
const topNow = computed(() => {
  void zoom.value
  return top()
})

function set(c, instant) {
  go(sweep, 's', c >= props.slideAt ? 1 : 0, props.sweepMs, instant || c < props.slideAt)
  go(pil, 'p', c >= props.pillarAt ? 1 : 0, props.pillarMs, instant)
  go(hypv, 'h', c >= props.hypAt ? 1 : 0, props.hypMs, instant)
  go(zoom, 'z', c >= props.zoomAt ? 1 : 0, props.zoomMs, instant)
  go(rep, 'r', c >= props.reportAt ? 1 : 0, props.reportMs, instant)
  go(behind, 'b', c >= props.behindAt ? 1 : 0, props.behindMs, instant)
}
watch($clicks, (c) => set(c))
onMounted(async () => {
  await document.fonts.load("12px 'IBM Plex Sans'")
  set($clicks.value, true)
})
onBeforeUnmount(() => Object.values(rafs).forEach(cancelAnimationFrame))
</script>

<template>
  <div class="absolute left-0 top-0" :style="{ width: W + 'px', height: H + 'px' }">
    <canvas
      ref="canvas"
      :width="W * dpr"
      :height="H * dpr"
      :style="{ width: W + 'px', height: H + 'px' }"
      class="absolute left-0 top-0"
    />
    <svg class="absolute left-0 top-0 pointer-events-none" :width="W" :height="H" :style="font">
      <g :opacity="sweep > 0 ? 1 : 0" style="transition: opacity 400ms">
        <text
          v-for="t in bpmTicks"
          :key="t"
          :x="x0 - 8"
          :y="sb.y + sb.h * (1 - t / topNow) + 4"
          text-anchor="end"
        >
          {{ t }}
        </text>
        <text
          :transform="`translate(${x0 - 44} ${sb.y + sb.h / 2}) rotate(-90)`"
          text-anchor="middle"
        >
          {{ unit }}
        </text>
      </g>
      <g v-if="hyp" :opacity="hypv > 0 ? 1 : 0">
        <clipPath id="hypclip">
          <rect :x="x0" :y="hyp.y0 - 2" :width="(x1 - x0) * hypv" :height="hyp.h + 4" />
        </clipPath>
        <g clip-path="url(#hypclip)">
          <rect
            v-for="(b, i) in hyp.bars"
            :key="i"
            :x="b.x"
            :y="b.y"
            :width="b.w + 0.3"
            :height="b.h"
            :fill="b.c"
          />
        </g>
        <text v-for="l in hyp.labels" :key="l.nm" :x="x0 - 8" :y="l.y" text-anchor="end">
          {{ l.nm }}
        </text>
      </g>
    </svg>
  </div>
</template>
