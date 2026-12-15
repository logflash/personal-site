<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import PSF from '../data/psf.json'
import DL from '../data/dials.json'
import CD from '../data/circle-demo.json' // the circle demo: P0's voxel 574 (0.93 m), Sat Nov 21-22, 01:28:12-01:28:42 EST

const props = defineProps({
  blue: { type: String, default: '#4aa3e0' },
  frozen: { type: Number, default: -1 },
  bare: { type: Boolean, default: false },
  box: { type: String, default: '0 0 980 552' },
  w: { type: Number, default: 980 },
  h: { type: Number, default: 552 },
  pulseAt: { type: Number, default: Infinity }, // a lone outgoing pulse (off: out-and-back says it)
  timeAt: { type: Number, default: 1 },
  binsAt: { type: Number, default: 2 },
  shellAt: { type: Number, default: 3 },
  profileAt: { type: Number, default: Infinity },
  voxAt: { type: Number, default: 4 },
  phasorAt: { type: Number, default: 5 },
  psfAt: { type: Number, default: 6 },
  p2At: { type: Number, default: 7 }, // profile: off
  rangeM: { type: Number, default: Math.hypot(0.7, 0.35, 0.5) }, // the chest (radar 0.5 m above it)
  binM: { type: Number, default: 0.04048859 },
  resM: { type: Number, default: 0.0439 },
  maxM: { type: Number, default: 2.6 },
})
const { $clicks: slideClicks } = useSlideContext()
// frozen >= 0: hold that click's picture (instant) instead of following the slide's clicks; bare: scene only
const clicksNow = computed(() => (props.frozen >= 0 ? props.frozen : slideClicks.value))
const $clicks = clicksNow
const BLUE = props.blue,
  INK = '#333' // blue: the scene's blue (shell, bins, antenna); slide 6 passes the cyan
// blur colors: cyan (you) and yellow (person 2) multiply to green where both land, no color jump between clicks
const blurA = '#0099d6'
const blurB = '#f2c200'
const RX = 120,
  RY = 282,
  S = 225 // radar position (slide px) and px per meter
const SY = 0.35,
  CX = 0.7 // the sleeper's side of the bed (m across; the other side stays empty) and chest (m along)
const H = 0.5 // the radar's height above the sleeper (about 0.5 m over the bed)
const TILT = (35.5 * Math.PI) / 180 // facing down at chest distance (0.7 m along), so the chest sits mid-voxel
// sensor frame (az, el about its facing) -> world, radar at (0, 0, H)
const dir = (az, el, r) => {
  const x = r * Math.cos(el) * Math.cos(az),
    y = r * Math.cos(el) * Math.sin(az),
    z = r * Math.sin(el)
  return [x * Math.cos(TILT) + z * Math.sin(TILT), y, H - x * Math.sin(TILT) + z * Math.cos(TILT)]
}
const CH = computed(() => [RX + CX * S, RY - SY * S]) // chest on the slide (top view)
const hr = (m) => Math.sqrt(Math.max(0, m * m - H * H)) // a range's circle on the sleeper's plane (top view)
const R = computed(() => hr(props.rangeM) * S) // chest, across the bed plane
const font = "font: 400 12px 'IBM Plex Sans', sans-serif"
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

// one progress value per stage, clock-timed
const st = {
  pulse: ref(0),
  time: ref(0),
  bins: ref(0),
  shell: ref(0),
  profile: ref(0),
  vox: ref(0),
  phasor: ref(0),
  psf: ref(0),
  p2: ref(0),
}
const MS = {
  pulse: 1100,
  time: 2400,
  bins: 900,
  shell: 1600,
  profile: 1200,
  vox: 600,
  phasor: 600,
  psf: 1600,
  p2: 900,
}
const AT = computed(() => ({
  pulse: props.pulseAt,
  time: props.timeAt,
  bins: props.binsAt,
  shell: props.shellAt,
  profile: props.profileAt,
  vox: props.voxAt,
  phasor: props.phasorAt,
  psf: props.psfAt,
  p2: props.p2At,
}))
const rafs = {}
function go(key, to, instant) {
  cancelAnimationFrame(rafs[key])
  const v = st[key],
    from = v.value,
    t0 = performance.now()
  if (instant || from === to) {
    v.value = to
    return
  }
  const step = (now) => {
    const p = Math.min((now - t0) / (MS[key] * Math.abs(to - from)), 1)
    v.value = from + (to - from) * p
    if (p < 1) rafs[key] = requestAnimationFrame(step)
  }
  rafs[key] = requestAnimationFrame(step)
}
let last = -1
function set(c, instant) {
  for (const k of Object.keys(st)) {
    const on = c >= AT.value[k]
    // animate only the stage just reached (or just left); everything else jumps
    go(
      k,
      on ? 1 : 0,
      instant || Math.abs(c - last) !== 1 || (c !== AT.value[k] && last !== AT.value[k]),
    )
  }
  last = c
}
// on load/refresh the clicks get restored (possibly a step at a time): jump, don't replay the animations
let born = performance.now()
set($clicks.value, true) // before the first paint, so it never shows frame 0
watch($clicks, (c) => set(c, props.frozen >= 0 || performance.now() - born < 800))
onMounted(() => {
  born = performance.now()
  set($clicks.value, true)
})
onBeforeUnmount(() => Object.values(rafs).forEach(cancelAnimationFrame))

// 3D: x = range forward, y = across (up on the slide, top view), z = height. The view turns (quaternion slerp) from
// straight down onto the bed to behind and above the radar, looking down the bed, with some perspective.
// up at the shell, down at the profile, up again for the blur (psf)
const turn = computed(() =>
  Math.max(ease(st.shell.value) * (1 - ease(st.profile.value)), ease(st.psf.value)),
)
const qmul = (a, b) => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
]
const qrot = (q, v) => {
  const p = qmul(qmul(q, [0, ...v]), [q[0], -q[1], -q[2], -q[3]])
  return [p[1], p[2], p[3]]
}
function slerp(a, b, t) {
  let d = a.reduce((s, v, i) => s + v * b[i], 0)
  if (d < 0) {
    b = b.map((v) => -v)
    d = -d
  }
  if (d > 0.9995) return a.map((v, i) => v + (b[i] - v) * t)
  const th = Math.acos(d),
    sn = Math.sin(th)
  return a.map((v, i) => (Math.sin((1 - t) * th) * v + Math.sin(t * th) * b[i]) / sn)
}
function fromRows(X, Y, Z) {
  // rotation whose rows are the camera axes (in world coords) -> quaternion
  const [m00, m01, m02] = X,
    [m10, m11, m12] = Y,
    [m20, m21, m22] = Z
  const w = Math.sqrt(Math.max(0, 1 + m00 + m11 + m22)) / 2
  return [w, (m21 - m12) / (4 * w), (m02 - m20) / (4 * w), (m10 - m01) / (4 * w)]
}
const PITCH = (22 * Math.PI) / 180 // how steeply the 3D view looks down the bed
const QB = fromRows(
  [0, -1, 0],
  [Math.sin(PITCH), 0, Math.cos(PITCH)],
  [-Math.cos(PITCH), 0, Math.sin(PITCH)],
)
const ORIGIN_B = [330, 250],
  DIST = 1.6 // where the radar sits in the 3D view; camera distance (m) for perspective
function P(x, y, z) {
  // meters -> slide px
  const t = turn.value,
    [cx, cy, cz] = qrot(slerp([1, 0, 0, 0], QB, t), [x, y, z])
  const f = 1 / (1 - (t * cz) / DIST) // nearer (cz > 0) is bigger
  // the radar (0, 0, H) slides to ORIGIN_B in the 3D view
  const [hx, hy, hz] = qrot(slerp([1, 0, 0, 0], QB, t), [0, 0, H]),
    hf = 1 / (1 - (t * hz) / DIST)
  const ox = RX + (ORIGIN_B[0] - RX) * t - t * hx * hf * S * (1 - 0.02 * t)
  const oy = RY + (ORIGIN_B[1] - RY) * t + t * hy * hf * S * (1 - 0.02 * t)
  const sc = S * (1 - 0.02 * t) // the 3D view a bit farther, so the whole shell fits
  return [ox + cx * f * sc, oy - cy * f * sc]
}
const radar = computed(() => P(0, 0, H))
// radar box in its own frame (x forward along its facing, y across, z its up), tilted down by TILT, at (0, 0, H)
const local = (x, y, z) => [
  x * Math.cos(TILT) + z * Math.sin(TILT),
  y,
  H - x * Math.sin(TILT) + z * Math.cos(TILT),
]
function depth(x, y, z) {
  // toward the camera
  return qrot(slerp([1, 0, 0, 0], QB, turn.value), [x, y, z])[2]
}
const radarBox = computed(() => {
  const X0 = -0.1,
    X1 = 0,
    Y = 0.09,
    Z = 0.05
  const faces = [
    [
      [X0, -Y, -Z],
      [X0, Y, -Z],
      [X0, Y, Z],
      [X0, -Y, Z],
    ], // back
    [
      [X1, -Y, -Z],
      [X1, Y, -Z],
      [X1, Y, Z],
      [X1, -Y, Z],
    ], // front (antennas)
    [
      [X0, -Y, Z],
      [X1, -Y, Z],
      [X1, Y, Z],
      [X0, Y, Z],
    ], // top
    [
      [X0, -Y, -Z],
      [X1, -Y, -Z],
      [X1, Y, -Z],
      [X0, Y, -Z],
    ], // bottom
    [
      [X0, -Y, -Z],
      [X1, -Y, -Z],
      [X1, -Y, Z],
      [X0, -Y, Z],
    ], // side
    [
      [X0, Y, -Z],
      [X1, Y, -Z],
      [X1, Y, Z],
      [X0, Y, Z],
    ], // side
    [
      [X1 - 0.015, -0.055, Z],
      [X1, -0.055, Z],
      [X1, 0.055, Z],
      [X1 - 0.015, 0.055, Z],
    ], // antenna strip, top view
  ]
  const fills = ['#6b6b6b', BLUE, INK, INK, '#2a2a2a', '#2a2a2a', BLUE] // back: mid-dark gray
  return faces
    .map((q, i) => {
      const w = q.map((v) => local(...v))
      const d = w.reduce((s2, v) => s2 + depth(...v), 0) / 4 + (i === 6 ? 0.2 : 0) // the strip: on top of its face
      return {
        d:
          'M' +
          w
            .map((v) =>
              P(...v)
                .map((x) => x.toFixed(1))
                .join(' '),
            )
            .join('L') +
          'Z',
        fill: fills[i],
        o: i === 6 ? 1 - turn.value : 1,
        z: d,
      } // the strip: top view only
    })
    .sort((a2, b2) => a2.z - b2.z)
})
const poly = (pts) =>
  'M' +
  pts
    .map(([x, y]) =>
      P(x, y, 0)
        .map((v) => v.toFixed(1))
        .join(' '),
    )
    .join('L') +
  'Z'
const rectM = (x, y, w, h) =>
  poly([
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ])
const ellM = (cx, cy, rx, ry) =>
  poly(
    Array.from({ length: 24 }, (_, i) => [
      cx + rx * Math.cos((i * Math.PI) / 12),
      cy + ry * Math.sin((i * Math.PI) / 12),
    ]),
  )
// bed and sleeper on the bed plane (z = 0), projected point by point (the 3D view has perspective)
const bed = computed(() => {
  void turn.value
  return {
    frame: rectM(0.1, -0.7, 2.0, 1.4),
    head: `M${P(0.1, -0.7, 0).join(' ')}L${P(0.1, 0.7, 0).join(' ')}`,
    pillows: [rectM(0.16, SY - 0.29, 0.26, 0.58), rectM(0.16, -SY - 0.29, 0.26, 0.58)],
    head2: ellM(0.33, SY, 0.1, 0.085),
    torso: rectM(0.44, SY - 0.19, 0.66, 0.38),
    // person 2 on the other side, mirrored: same distance from the radar, so the same range bin
    headB: ellM(0.33, -SY, 0.1, 0.085),
    torsoB: rectM(0.44, -SY - 0.19, 0.66, 0.38),
    chestB: P(CX, -SY, 0),
    blanket: rectM(0.52, -0.66, 1.55, 1.32),
    chest: P(CX, SY, 0),
    // the wall over the headboard, up to the radar: shows it hangs at the head of the bed (3D view only)
    wall:
      'M' +
      [
        [0.1, -0.7, 0],
        [0.1, 0.7, 0],
        [0.1, 0.7, H + 0.15],
        [0.1, -0.7, H + 0.15],
      ]
        .map(([x, y, z]) =>
          P(x, y, z)
            .map((v) => v.toFixed(1))
            .join(' '),
        )
        .join('L') +
      'Z',
    mount: [P(0.05, 0, H), P(0.1, 0, H)],
    chestR: Math.max(
      3,
      Math.hypot(...[0, 1].map((i) => P(CX, SY + 0.03, 0)[i] - P(CX, SY - 0.03, 0)[i])) / 2,
    ),
  }
})
const arc = (cx, cy, r, a0, a1) => {
  // svg arc path, degrees (0 = right, counter-clockwise up)
  const p = (a) => [cx + r * Math.cos((a * Math.PI) / 180), cy - r * Math.sin((a * Math.PI) / 180)]
  const [x0, y0] = p(a0),
    [x1, y1] = p(a1)
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 0 ${x1.toFixed(1)} ${y1.toFixed(1)}`
}
const FOV = 80

const pulse = computed(() => {
  const t = st.pulse.value
  if (t <= 0 || t >= 1) return null
  const r = hr(props.maxM * t) * S
  return { d: arc(RX, RY, r, -FOV, FOV), o: Math.min(1, (1 - t) * 3) }
})
// round trip (click 2): out (first half), echo back from the person (second half), stopwatch
const trip = computed(() => {
  const t = st.time.value
  const out = t > 0 && t < 0.5 ? { d: arc(RX, RY, R.value * (t / 0.5), -FOV, FOV), o: 1 } : null
  const back =
    t >= 0.5 && t < 1
      ? {
          d: arc(
            CH.value[0],
            CH.value[1],
            R.value * ((t - 0.5) / 0.5),
            180 + (Math.atan2(SY, CX) * 180) / Math.PI - FOV,
            180 + (Math.atan2(SY, CX) * 180) / Math.PI + FOV,
          ),
          o: 1,
        }
      : null
  // the clock runs with the wave: 0 as the pulse leaves the radar, the full round trip as the echo arrives
  const ns = ((2 * props.rangeM) / 0.299792458) * Math.min(1, Math.max(0, t)) // c = 0.2998 m/ns
  return { out, back, ns, formula: Math.max(0, (t - 0.95) / 0.05) }
})
// range bins (click 3)
// range bins: where each shell meets the sleeper's plane, projected in 3D so they turn with the view
const ringPts = (rm, rev) => {
  // horizontal radius (m) -> points across the arc
  const out = []
  for (let i = 0; i <= 40; i++) {
    const a = ((-FOV + (2 * FOV * i) / 40) * Math.PI) / 180
    out.push(P(rm * Math.cos(a), rm * Math.sin(a), 0))
  }
  return rev ? out.reverse() : out
}
const pathOf = (ps) => 'M' + ps.map((v) => v.map((x) => x.toFixed(1)).join(' ')).join('L')
const bins = computed(() => {
  void turn.value
  const out = []
  for (let m = props.binM; m <= props.maxM + 1e-9; m += props.binM)
    if (m > H) out.push(pathOf(ringPts(hr(m))))
  return out
})
const k = computed(() => Math.floor(props.rangeM / props.binM)) // the person's bin: [k, k+1) x binM
const binFill = computed(() => {
  void turn.value
  return (
    pathOf([
      ...ringPts(hr((k.value + 1) * props.binM)),
      ...ringPts(hr(k.value * props.binM), true),
    ]) + 'Z'
  )
})
// the shell (click 4): the bin's middle sphere, its patch growing sideways from the side-view arc as the view turns
const shell = computed(() => {
  const e = ease(st.shell.value)
  if (e <= 0) return null

  const r = props.rangeM,
    n = 7,
    m = 7,
    lines = [],
    quads = [],
    HALF = 70 // full size throughout; the view turns
  const pt = (az, el) => P(...dir(az, el, r))
  const rad = (d) => (d * Math.PI) / 180
  const SUB = 4 // points per cell edge, so edges curve
  const ang = (i, k) => -HALF + (2 * HALF * i) / k
  const edge = (fix, isAz) =>
    Array.from({ length: n * SUB + 1 }, (_, t) =>
      isAz ? pt(rad(fix), rad(ang(t, n * SUB))) : pt(rad(ang(t, n * SUB)), rad(fix)),
    )
  const path = (ps) => 'M' + ps.map((v) => v.map((x) => x.toFixed(1)).join(' ')).join('L')
  // depth cue: the far middle (straight ahead of the sensor) faint, the near rim strong, so it reads as a bowl
  // going into the page
  const near = (az, el) => 1 - Math.cos(rad(az)) * Math.cos(rad(el))
  for (let i = 0; i <= n; i++)
    for (let t = 0; t < n * SUB; t++) {
      const az = ang(i, n),
        e0 = ang(t, n * SUB),
        e1 = ang(t + 1, n * SUB)
      lines.push({
        d: path([pt(rad(az), rad(e0)), pt(rad(az), rad(e1))]),
        o: 0.15 + 0.85 * near(az, (e0 + e1) / 2),
      })
    }
  for (let j = 0; j <= m; j++)
    for (let t = 0; t < n * SUB; t++) {
      const el = ang(j, m),
        a0 = ang(t, n * SUB),
        a1 = ang(t + 1, n * SUB)
      lines.push({
        d: path([pt(rad(a0), rad(el)), pt(rad(a1), rad(el))]),
        o: 0.15 + 0.85 * near((a0 + a1) / 2, el),
      })
    }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a0 = ang(i, n),
        a1 = ang(i + 1, n),
        e0 = ang(j, m),
        e1 = ang(j + 1, m),
        ring = []
      for (let t = 0; t <= SUB; t++) ring.push(pt(rad(a0 + ((a1 - a0) * t) / SUB), rad(e0)))
      for (let t = 0; t <= SUB; t++) ring.push(pt(rad(a1), rad(e0 + ((e1 - e0) * t) / SUB)))
      for (let t = SUB; t >= 0; t--) ring.push(pt(rad(a0 + ((a1 - a0) * t) / SUB), rad(e1)))
      for (let t = SUB; t >= 0; t--) ring.push(pt(rad(a0), rad(e0 + ((e1 - e0) * t) / SUB)))
      quads.push({ d: path(ring) + 'Z', o: 0.02 + 0.1 * near((a0 + a1) / 2, (e0 + e1) / 2) })
    }
  const o = Math.max(Math.min(1, e * 1.5) * (1 - ease(st.profile.value)), ease(st.psf.value))
  return { quads, lines, o } // fades in while the view turns
})
// the rest of the scene recedes while one voxel is the subject (voxel and signal clicks), back for the blur
const dim = computed(() => 1 - 0.65 * ease(st.vox.value) * (1 - ease(st.psf.value)))

const voxel = computed(() => {
  const e = ease(st.vox.value)
  if (e <= 0) return null
  const r = props.rangeM,
    SUB = 6,
    rad = (d) => (d * Math.PI) / 180,
    ring = []
  const pt = (az, el) => P(...dir(rad(az), rad(el), r))
  const [a0, a1, e0, e1] = [10, 30, -10, 10]
  for (let t = 0; t <= SUB; t++) ring.push(pt(a0 + ((a1 - a0) * t) / SUB, e0))
  for (let t = 0; t <= SUB; t++) ring.push(pt(a1, e0 + ((e1 - e0) * t) / SUB))
  for (let t = SUB; t >= 0; t--) ring.push(pt(a0 + ((a1 - a0) * t) / SUB, e1))
  for (let t = SUB; t >= 0; t--) ring.push(pt(a0, e0 + ((e1 - e0) * t) / SUB))
  // the label points at the cell's leftmost edge, at mid height
  const lx = Math.min(...ring.map((v) => v[0])),
    ly = ring.reduce((a, v) => a + v[1], 0) / ring.length
  return {
    lx,
    ly,
    d: 'M' + ring.map((v) => v.map((x) => x.toFixed(1)).join(' ')).join('L') + 'Z',
    o: e,
    fill: 0.45 * (1 - ease(st.psf.value)),
  }
})
// the voxel's phasor as you breathe: phase = 4 pi d / lambda swings with the chest (slide-2 trace, looped);
// +-130 deg here (a few mm of chest motion at 4.8 mm wavelength). Runs while its stage shows.
const clock = ref(0)
let phRaf = 0
watch(
  () => !props.bare && st.phasor.value > 0,
  (on) => {
    // the signal panel and the blur's dials (none when bare)
    cancelAnimationFrame(phRaf)
    if (!on) return
    const t0 = performance.now()
    const step = (now) => {
      // redraw only when a new 32 fps data frame is due, not every screen refresh
      const c = Math.max(0, Math.floor(((now - t0) / 1000) * 32) / 32) // the first frame stamp can predate t0
      if (c !== clock.value) clock.value = c
      phRaf = requestAnimationFrame(step)
    }
    phRaf = requestAnimationFrame(step)
  },
  { immediate: true },
)
onBeforeUnmount(() => cancelAnimationFrame(phRaf))

const P0 = CD.people[0]

const TH = (() => {
  const out = []
  let prev = 0,
    off = 0
  P0.x.forEach((x, k) => {
    const a = Math.atan2(P0.y[k] - P0.cy, x - P0.cx)
    if (k) {
      if (a - prev > Math.PI) off -= 2 * Math.PI
      else if (a - prev < -Math.PI) off += 2 * Math.PI
    }
    prev = a
    out.push(a + off)
  })
  return out
})()
const dMin = Math.min(...TH),
  dMax = Math.max(...TH)

const PIp = CD.people[1]
const TH2 = (() => {
  const out = []
  let prev = 0,
    off = 0
  PIp.x.forEach((x, k) => {
    const a = Math.atan2(PIp.y[k] - PIp.cy, x - PIp.cx)
    if (k) {
      if (a - prev > Math.PI) off -= 2 * Math.PI
      else if (a - prev < -Math.PI) off += 2 * Math.PI
    }
    prev = a
    out.push(a + off)
  })
  const m = (Math.min(...out) + Math.max(...out)) / 2
  return out.map((v) => v - m)
})()
const phasor = computed(() => {
  const j = ease(st.p2.value),
    e = ease(st.phasor.value) // stays through the blur frames
  if (e <= 0) return null
  const n = CD.t.length,
    fps = (n - 1) / CD.t[n - 1],
    i = ((Math.floor(clock.value * fps) % n) + n) % n || 0
  const U = 48 / P0.r,
    PX = 700,
    PY = 215

  const [ar, ai] = PSF.beams_c[DL.beam_deg.indexOf(20)][DL.beam_deg.indexOf(0)]
  const [br_, bi] = PSF.beams_c2[DL.beam_deg.indexOf(20)][DL.beam_deg.indexOf(0)]
  const kr = (GAIN2 * (br_ * ar + bi * ai)) / (ar * ar + ai * ai),
    ki = (GAIN2 * (bi * ar - br_ * ai)) / (ar * ar + ai * ai)
  const leak = (k) => {
    const g = DL.th2[k] - (TH[k] - (dMin + dMax) / 2) + ROT2,
      vx = P0.x[k] - P0.cx,
      vy = P0.y[k] - P0.cy
    const cr = kr * Math.cos(g) - ki * Math.sin(g),
      ci = kr * Math.sin(g) + ki * Math.cos(g)
    return [j * (cr * vx - ci * vy), j * (cr * vy + ci * vx)]
  }
  const q0 = (k) => [PX + U * (P0.x[k] - P0.cx), PY - U * (P0.y[k] - P0.cy)]
  const q = (k) => {
    const [lx, ly] = leak(k)
    return [PX + U * (P0.x[k] - P0.cx + lx), PY - U * (P0.y[k] - P0.cy + ly)]
  }
  const trail = []
  for (let k = Math.max(0, i - Math.round(0.5 * fps)); k <= i; k++) trail.push(q(k)) // last 0.5 s
  const o = [PX - U * P0.cx, PY + U * P0.cy] // IQ origin
  const BX0 = PX - 150,
    BX1 = PX + 150,
    BY = 370,
    BH = 55,
    GY = BY + BH + 14
  const bx = (k) => BX0 + ((BX1 - BX0) * k) / (n - 1),
    by = (k) => BY + BH - (BH * (TH[k] - dMin)) / (dMax - dMin)
  const br = []
  for (let k = 0; k <= i; k += 2) br.push([bx(k), by(k)])

  const gy = (k) => GY + BH - (BH * (DL.corrupt[k] + (dMax - dMin) / 2)) / (dMax - dMin),
    gr = []
  for (let k = 0; k <= i; k += 2) gr.push([bx(k), gy(k)])
  const path = (ps) => 'M' + ps.map((v) => v.map((x) => x.toFixed(1)).join(' ')).join('L')
  const jc = [PX + U * DL.corrupt_center[0] * j, PY - U * DL.corrupt_center[1] * j] // the joint fit's center
  const jr = U * DL.corrupt_r
  return {
    jc,
    jr,
    ghost: br.length > 1 ? path(br.map(([x, y]) => [x, y + GY - BY])) : '',
    gr: gr.length > 1 ? path(gr) : '',
    gdot: [bx(i), gy(i)],
    e,
    j,
    mid: q0(i),
    PX,
    PY,
    R: 48,
    o,
    tip: q(i),
    trail: path(trail),
    br: br.length > 1 ? path(br) : '',
    bdot: [bx(i), by(i)],
    BX0,
    BX1,
    BY,
    BH,
  }
})

const ROT2 = (330 * Math.PI) / 180
const GAIN2 = 4.5
const DOT = { a: [blurA, 1], b: [blurB, 1], mix: ['#999', 1], bad: ['#999', 1] } // failing: the dial's background goes faint red
// voxel centers on the slide: fixed once the view has turned, so computed only when the view changes
const dialAt = computed(() =>
  DL.beam_deg.flatMap((az) =>
    DL.beam_deg.map((el) => P(...dir((az * Math.PI) / 180, (el * Math.PI) / 180, props.rangeM))),
  ),
)
const emit = defineEmits(['voxels'])
watch(dialAt, (v) => emit('voxels', v), { immediate: true })
const dials = computed(() => {
  const e = ease(st.psf.value),
    j = ease(st.p2.value)
  if (e <= 0) return null
  const S = j < 0.5 ? DL.one : DL.two,
    n = S.z.length,
    i = ((Math.floor(clock.value * DL.fps) % n) + n) % n || 0
  const L = S === DL.two ? 10 / GAIN2 : 10 // keep the stronger sums inside their dials
  return {
    e,
    out: dialAt.value.map(([cx, cy], k) => {
      const [zr, zi] = S.z[i][k],
        [fill, op] = S === DL.two ? DOT[S.cls[k]] : DOT.a
      const bad = S === DL.two && S.cls[k] === 'bad' // only once person 2 is there: alone, every voxel is just you
      return { cx, cy, x: cx + L * zr, y: cy - L * zi, fill, op, arm: INK, bg: '#fff', bgOp: 0.75 }
    }),
  }
})

const paint = (layers) => {
  // layers: [cells, color]; later layers multiply over earlier ones (cyan x yellow = green)
  const c = document.createElement('canvas')
  c.width = 1960
  c.height = 1104
  const g = c.getContext('2d')
  g.scale(2, 2)
  layers.forEach(([cells, color], i) => {
    g.globalCompositeOperation = i ? 'multiply' : 'source-over'
    g.fillStyle = color
    for (const q of cells) {
      g.globalAlpha = Math.min(1, q.a)
      g.fill(new Path2D(q.d))
    }
  })
  return c.toDataURL()
}
const blurFull = computed(() => {
  // cells at full strength; fades go on the image's opacity
  if (st.psf.value <= 0) return null
  const r = props.rangeM,
    D = 2.5,
    cells = [],
    cells2 = [],
    rad = (d) => (d * Math.PI) / 180
  const pt = (az, el) => P(...dir(rad(az), rad(el), r))
  const at = (az, el, img) => Math.sqrt(img[Math.round(az) - PSF.deg0][Math.round(el) - PSF.deg0])
  for (let az = -70; az < 70; az += D)
    for (let el = -70; el < 70; el += D) {
      const q = [pt(az, el), pt(az + D, el), pt(az + D, el + D), pt(az, el + D)]
      const d = 'M' + q.map((v) => v.map((x) => x.toFixed(1)).join(' ')).join('L') + 'Z'
      const a = at(az + D / 2, el + D / 2, PSF.img),
        a2 = at(az + D / 2, el + D / 2, PSF.img2)
      if (a >= 0.04) cells.push({ d, a })
      if (a2 >= 0.04) cells2.push({ d, a: a2 })
    }
  return {
    a: paint([[cells, blurA]]),
    ab: paint([
      [cells, blurA],
      [cells2, blurB],
    ]),
  } // you; you + person 2
})
// range profile (click 5): bars under the scene, one per bin, aligned with the arcs
const profile = computed(() => {
  const e = ease(st.profile.value),
    base = 512,
    n = Math.round(props.maxM / props.binM),
    out = []
  for (let i = 0; i < n; i++) {
    // one reflector's echo at our range resolution (c / 2B = 4.39 cm: 3.41 GHz sweep): |sinc|, main lobe ~2 bins
    const m = (i + 0.5) * props.binM,
      u = (m - props.rangeM) / props.resM
    const peak = Math.abs(u === 0 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u))
    const h =
      (3 + 4 * Math.abs(Math.sin(i * 12.9898) * 0.5 + Math.sin(i * 3.1) * 0.3) + 70 * peak) * e
    out.push({
      x: RX + i * props.binM * S + 0.6,
      w: props.binM * S - 1.2,
      y: base - h,
      h,
      on: i === k.value,
    })
  }
  return { bars: out, base, o: Math.min(1, e * 2) }
})
const ticks = computed(() =>
  [0, 0.5, 1, 1.5, 2, 2.5].filter((m) => m <= props.maxM).map((m) => ({ m, x: RX + m * S })),
)
const sideOnly = computed(() => 1 - turn.value) // bin arcs and the stopwatch belong to the top view
</script>

<template>
  <svg class="absolute left-0 top-0" :width="w" :height="h" :viewBox="box" :style="font">
    <clipPath id="scene"><rect x="0" y="110" width="980" height="340" /></clipPath>

    <text
      x="490"
      y="62"
      text-anchor="middle"
      style="font-size: 20px"
      :opacity="1 - ease(st.shell.value)"
    >
      <tspan font-weight="600" :fill="BLUE">RA</tspan>
      <tspan>{{ 'dio ' }}</tspan>
      <tspan font-weight="600" :fill="BLUE">D</tspan>
      <tspan>{{ 'etection ' }}</tspan>
      <tspan font-weight="600" :fill="BLUE">A</tspan>
      <tspan>{{ 'nd ' }}</tspan>
      <tspan font-weight="600" :fill="BLUE">R</tspan>
      <tspan>anging</tspan>
    </text>

    <g :opacity="(1 - 0.6 * ease(st.psf.value)) * dim">
      <path :d="bed.frame" fill="#f4f4f4" stroke="#bbb" stroke-width="1" />
      <path :d="bed.head" stroke="#999" stroke-width="3" :opacity="1 - turn" />
      <path
        v-for="(d, i) in bed.pillows"
        :key="i"
        :d="d"
        fill="#fff"
        stroke="#ccc"
        stroke-width="1"
      />
      <path :d="bed.head2" :fill="INK" />
      <path :d="bed.torso" :fill="INK" />
      <g :opacity="ease(st.p2.value)">
        <path :d="bed.headB" :fill="INK" />
        <path :d="bed.torsoB" :fill="INK" />
      </g>
      <path :d="bed.blanket" fill="#d6d6d6" fill-opacity="0.82" stroke="#c4c4c4" stroke-width="1" />
    </g>

    <g :opacity="ease(st.bins.value) * (1 - turn)" clip-path="url(#scene)">
      <path
        v-for="(d, i) in bins"
        :key="i"
        :d="d"
        fill="none"
        stroke="#aaa"
        stroke-width="0.6"
        stroke-opacity="0.6"
      />
      <path :d="binFill" :fill="BLUE" fill-opacity="0.35" />
    </g>

    <g v-if="blurFull">
      <image
        :href="blurFull.a"
        x="0"
        y="0"
        width="980"
        height="552"
        :opacity="ease(st.psf.value) * (1 - ease(st.p2.value))"
      />
      <image
        :href="blurFull.ab"
        x="0"
        y="0"
        width="980"
        height="552"
        :opacity="ease(st.psf.value) * ease(st.p2.value)"
      />
    </g>
    <g v-if="shell" :opacity="shell.o * dim">
      <path
        v-for="(q, i) in shell.quads"
        :key="'q' + i"
        :d="q.d"
        :fill="BLUE"
        :fill-opacity="q.o"
        stroke="none"
      />
      <path
        v-for="(l, i) in shell.lines"
        :key="'l' + i"
        :d="l.d"
        fill="none"
        :stroke="BLUE"
        stroke-width="0.9"
        :stroke-opacity="l.o"
        stroke-linecap="round"
      />
    </g>
    <circle
      :cx="bed.chestB[0]"
      :cy="bed.chestB[1]"
      :r="bed.chestR + 1"
      :fill="blurB"
      stroke="#333"
      stroke-width="1.5"
      :opacity="ease(st.p2.value)"
    />

    <circle
      :cx="bed.chest[0]"
      :cy="bed.chest[1]"
      :r="bed.chestR + 1"
      :fill="blurA"
      stroke="#333"
      stroke-width="1.5"
    />

    <g :opacity="Math.max(0, (st.time.value - 0.95) / 0.05) * sideOnly">
      <path
        :d="`M${radar[0]} ${radar[1]}L${bed.chest[0]} ${bed.chest[1]}`"
        :stroke="INK"
        stroke-width="1.5"
      />
      <circle
        v-for="(q, i) in [radar, bed.chest]"
        :key="i"
        :cx="q[0]"
        :cy="q[1]"
        r="2.5"
        :fill="INK"
      />
    </g>

    <path
      v-if="pulse"
      :d="pulse.d"
      fill="none"
      :stroke="INK"
      stroke-width="1.6"
      :opacity="pulse.o"
    />
    <path v-if="trip.out" :d="trip.out.d" fill="none" :stroke="INK" stroke-width="1.6" />
    <path
      v-if="trip.back"
      :d="trip.back.d"
      fill="none"
      :stroke="INK"
      stroke-width="1.2"
      stroke-dasharray="4 3"
    />

    <g :opacity="(st.time.value > 0 ? 1 : 0) * sideOnly" style="font-size: 16px">
      <text :x="RX + 2.75 * S" :y="RY + 6">Δt = {{ trip.ns.toFixed(1) }} ns</text>
      <text :x="RX + 2.75 * S" :y="RY + 30" :opacity="Math.max(0, (st.time.value - 0.95) / 0.05)">
        d = {{ rangeM.toFixed(2) }} m
      </text>
    </g>
    <path
      v-if="voxel"
      :d="voxel.d"
      :fill="blurA"
      :fill-opacity="voxel.fill"
      :stroke="INK"
      stroke-width="2"
      stroke-linejoin="round"
      :opacity="voxel.o"
    />

    <g v-if="voxel" :opacity="voxel.o * (1 - ease(st.phasor.value))" style="font-size: 15px">
      <path :d="`M${voxel.lx - 4} ${voxel.ly}H${voxel.lx - 30}`" :stroke="INK" stroke-width="1.2" />
      <text :x="voxel.lx - 35" :y="voxel.ly + 5" text-anchor="end" font-weight="600">voxel</text>
    </g>

    <g v-if="!bare && phasor" :opacity="phasor.e">
      <path
        :d="`M${phasor.PX - 95} ${phasor.o[1]}H${phasor.PX + 95}M${phasor.o[0]} ${phasor.PY + 95}V${phasor.PY - 95}`"
        stroke="#999"
        stroke-width="1"
      />
      <text
        :x="phasor.PX"
        :y="phasor.PY - 136"
        text-anchor="middle"
        font-weight="600"
        style="font-size: 15px"
      >
        Modulated signal
      </text>
      <text :x="phasor.PX + 99" :y="phasor.o[1] + 4">I</text>
      <text :x="phasor.o[0] + 4" :y="phasor.PY - 99">Q</text>
      <circle
        :cx="phasor.PX"
        :cy="phasor.PY"
        :r="48"
        fill="none"
        stroke="#ccc"
        stroke-width="1"
        :opacity="1 - phasor.j"
      />
      <circle
        v-if="phasor.j > 0"
        :cx="phasor.jc[0]"
        :cy="phasor.jc[1]"
        :r="phasor.jr"
        fill="none"
        stroke="#ccc"
        stroke-width="1"
        :opacity="phasor.j"
      />

      <path
        :d="phasor.trail"
        fill="none"
        :stroke="blurA"
        stroke-width="2"
        stroke-opacity="0.5"
        stroke-linecap="round"
      />
      <line
        :x1="phasor.PX"
        :y1="phasor.PY"
        :x2="phasor.mid[0]"
        :y2="phasor.mid[1]"
        :stroke="blurA"
        stroke-width="2.5"
        stroke-linecap="round"
      />
      <g v-if="phasor.j > 0" :opacity="phasor.j">
        <line
          :x1="phasor.jc[0]"
          :y1="phasor.jc[1]"
          :x2="phasor.tip[0]"
          :y2="phasor.tip[1]"
          stroke="#2ca02c"
          stroke-width="1.5"
          stroke-dasharray="4 3"
        />
        <circle :cx="phasor.jc[0]" :cy="phasor.jc[1]" r="2.5" fill="#2ca02c" />
      </g>
      <line
        v-if="phasor.j > 0"
        :x1="phasor.mid[0]"
        :y1="phasor.mid[1]"
        :x2="phasor.tip[0]"
        :y2="phasor.tip[1]"
        :stroke="blurB"
        stroke-width="3"
        stroke-linecap="round"
      />

      <circle :cx="phasor.PX" :cy="phasor.PY" r="2.5" :fill="INK" />

      <circle
        :cx="phasor.tip[0]"
        :cy="phasor.tip[1]"
        r="4"
        :fill="phasor.j > 0 ? '#2ca02c' : blurA"
        :stroke="INK"
        stroke-width="1"
      />
      <text
        :x="phasor.PX"
        :y="phasor.BY - 32"
        text-anchor="middle"
        font-weight="600"
        style="font-size: 15px"
      >
        Demodulated signal
      </text>
      <path
        v-if="phasor.br"
        :d="phasor.br"
        fill="none"
        :stroke="blurA"
        stroke-width="1.8"
        stroke-linejoin="round"
      />
      <circle
        :cx="phasor.bdot[0]"
        :cy="phasor.bdot[1]"
        r="3.5"
        :fill="blurA"
        :stroke="INK"
        stroke-width="1"
      />
      <g v-if="phasor.j > 0 && phasor.gr" :opacity="phasor.j">
        <path
          v-if="phasor.ghost"
          :d="phasor.ghost"
          fill="none"
          :stroke="blurA"
          stroke-width="1.5"
          stroke-opacity="0.35"
        />

        <path
          :d="phasor.gr"
          fill="none"
          stroke="#2ca02c"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
        <circle
          :cx="phasor.gdot[0]"
          :cy="phasor.gdot[1]"
          r="3.5"
          fill="#2ca02c"
          :stroke="INK"
          stroke-width="1"
        />
      </g>
    </g>

    <g v-if="!bare && dials" :opacity="dials.e">
      <g v-for="(d, k) in dials.out" :key="'dl' + k">
        <circle
          :cx="d.cx"
          :cy="d.cy"
          r="11"
          :fill="d.bg"
          :fill-opacity="d.bgOp"
          :stroke="INK"
          stroke-width="0.8"
        />
        <line
          :x1="d.cx"
          :y1="d.cy"
          :x2="d.x"
          :y2="d.y"
          :stroke="d.arm"
          :stroke-opacity="d.op"
          stroke-width="1.8"
          stroke-linecap="round"
        />
        <circle
          :cx="d.x"
          :cy="d.y"
          r="2.6"
          :fill="d.fill"
          :fill-opacity="d.op"
          :stroke="d.arm"
          :stroke-opacity="d.op"
          stroke-width="0.6"
        />
      </g>
    </g>

    <g :opacity="dim">
      <path
        v-for="(f, i) in radarBox"
        :key="'rb' + i"
        :d="f.d"
        :fill="f.fill"
        :opacity="f.o"
        :stroke="INK"
        stroke-width="0.8"
        stroke-linejoin="round"
      />
    </g>

    <g :opacity="profile.o * (1 - ease(st.psf.value))">
      <rect
        v-for="(b, i) in profile.bars"
        :key="i"
        :x="b.x"
        :y="b.y"
        :width="b.w"
        :height="b.h"
        :fill="b.on ? BLUE : '#bbb'"
      />
      <path :d="`M${RX} ${profile.base}H${RX + maxM * S}`" stroke="#888" stroke-width="1" />
      <text v-for="t in ticks" :key="t.m" :x="t.x" :y="profile.base + 16" text-anchor="middle">
        {{ t.m }}
      </text>
      <text :x="RX + maxM * S + 10" :y="profile.base + 4">m</text>
    </g>
  </svg>
</template>
