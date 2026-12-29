import { useHydrated } from '@tanstack/react-router'
import { useLayoutEffect, useState } from 'react'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useRememberedState } from '../hooks/usePageMemory'
import { formatNumber, useLocale, useTranslate } from '../lib/i18n'
import { Copy } from './Copy'

const c = ui.interp
// TagAggDann/lekiwi_combined, episode 0. Right/forward displacement (cm)
// and clockwise yaw (degrees), integrated from observation.state at 30 Hz.
// Sample every five frames from frame 90, the start of this excerpt.
const samples = [
  [0, 0, 0],
  [1.53, 2.91, 1.43],
  [2.12, 5.8, 5.16],
  [4.78, 8.24, 5.47],
  [6.95, 10.93, 6.09],
  [7.52, 14.93, 6.54],
  [8.45, 18.8, 6.15],
  [11.28, 21.26, 5.98],
  [14.25, 23.64, 5.59],
  [16.74, 26.43, 5.12],
  [18.78, 29.53, 4.77],
  [21.71, 31.97, 4.53],
  [24.64, 34.46, 4.32],
  [27.46, 36.98, 4],
  [28.36, 40.5, 5.23],
  [28.72, 43.62, 9.49],
  [29.44, 47.1, 11.95],
  [30.28, 51.25, 11.86],
  [31.15, 55.37, 11.86],
  [33.69, 58.05, 11.72],
  [36.08, 60.9, 11.37],
  [36.9, 65.03, 11.35],
  [38.56, 68.51, 11.11],
  [40.88, 71.42, 10.82],
  [41.73, 75.53, 10.9],
  [44.23, 78.28, 10.62],
  [46.07, 81.57, 10.41],
  [46.83, 85.72, 10.41],
]
const first = 90
const last = first + 5 * (samples.length - 1)
const fps = 30
// Nonzero action intervals in the same episode. Right and clockwise
// correspond to negative y and angular velocity in the robot frame.
const right = [
  [93, 102],
  [113, 127],
  [131, 150],
  [175, 182],
  [192, 197],
  [205, 211],
]
const clockwise = [
  [87, 93],
  [102, 105],
  [153, 162],
]
function sample(frame: number) {
  const t = (frame - first) / 5
  const i = Math.min(Math.floor(t), samples.length - 2)
  const [dx, dy, yaw] = samples[i].map((a, j) => a + (samples[i + 1][j] - a) * (t - i))
  return { dx, dy, yaw }
}

type Observation = ReturnType<typeof sample>

type Point = [number, number, number]
type Plane = [number, number]
type Project = (point: Point) => Plane
type Paint = [string, string, string]

const radians = Math.PI / 180
const floor: Plane[] = [
  [-44, -26],
  [106, -26],
  [106, 146],
  [-44, 146],
]
const green: Paint = ['#82c5a4', '#428766', '#266248']
const metal: Paint = ['#949fae', '#505d72', '#303b4c']
const black: Paint = ['#414856', '#222733', '#10151e']

// Measure the robot diameter across the outer faces of the omniwheels.
const baseRadius = 12.5
const rollerRadius = 1
const rowOffset = 1.12
export const blockWidth = (robotDiameter: number) => 1.2 * robotDiameter
const diameter = 2 * (baseRadius + rowOffset + rollerRadius)

// Fit a single pinhole camera and goal position to the front-camera silhouettes and
// wheel odometry. Positions in cm, positive x to the right and y forward.
const focal = 323.45
export const cameraHalfFov = Math.atan(320 / focal)
const cameraHeight = 8.63
const mount = 11
const goal = rectangle(0, 4.5, blockWidth(diameter), 9).map(([x, y]): Plane => {
  const a = 7.04 * radians
  return [50.49 + x * Math.cos(a) + y * Math.sin(a), 118.51 - x * Math.sin(a) + y * Math.cos(a)]
})

function rectangle(x: number, y: number, w: number, d: number): Plane[] {
  return [
    [x - w / 2, y - d / 2],
    [x + w / 2, y - d / 2],
    [x + w / 2, y + d / 2],
    [x - w / 2, y + d / 2],
  ]
}
function projectedPath(project: Project, points: Point[]) {
  return (
    'M' +
    points
      .map((point) =>
        project(point)
          .map((n) => Number(n.toFixed(2)))
          .join(','),
      )
      .join('L')
  )
}
function level(points: Plane[], z = 0): Point[] {
  return points.map(([x, y]) => [x, y, z])
}

// A convex solid has no overlapping visible faces after back-face culling.
// Use the same test in perspective and orthographic views.
function prism(project: Project, base: Plane[], z: number, h: number, paint: Paint) {
  const low = level(base, z),
    high = level(base, z + h)
  const faces = [
    high,
    ...base.map((_, i) => {
      const j = (i + 1) % base.length
      return [low[i], low[j], high[j], high[i]]
    }),
  ]
  return faces.map((points, i) => {
    const [[a, b], [c, d], [e, f]] = points.map(project)
    if ((c - a) * (f - b) - (d - b) * (e - a) >= 0) return null
    const fill = paint[i === 0 ? 0 : i % 2 ? 1 : 2]
    return (
      <path
        key={i}
        d={projectedPath(project, points) + 'Z'}
        fill={fill}
        stroke={fill}
        strokeWidth=".55"
        strokeLinejoin="round"
      />
    )
  })
}

function overhead([x, y, z]: Point): Plane {
  const u = x - 31,
    v = y - 60
  return [
    200 + 2.05 * (0.91 * u + 0.415 * v),
    152 + 2.05 * (0.48 * (0.415 * u - 0.91 * v) - 0.877 * z),
  ]
}
const room = (
  <>
    <path d={projectedPath(overhead, level(floor)) + 'Z'} fill="var(--floor)" />
    <g stroke="var(--mut)" strokeWidth=".65" opacity=".25">
      {[-14, 16, 46, 76].map((x) => (
        <path
          key={x}
          d={projectedPath(overhead, [
            [x, -26, 0],
            [x, 146, 0],
          ])}
        />
      ))}
      {[4, 34, 64, 94, 124].map((y) => (
        <path
          key={y}
          d={projectedPath(overhead, [
            [-44, y, 0],
            [106, y, 0],
          ])}
        />
      ))}
    </g>
    {prism(overhead, rectangle(-45, 60, 2, 172), 0, 19, [
      'var(--line)',
      'var(--ceiling)',
      'var(--ceiling)',
    ])}
    {prism(overhead, rectangle(31, 147, 150, 2), 0, 19, [
      'var(--line)',
      'var(--wall)',
      'var(--wall)',
    ])}
    <g stroke="var(--mut)" strokeWidth=".7" opacity=".34">
      {[-14, 16, 46, 76].map((x) => (
        <path
          key={x}
          d={projectedPath(overhead, [
            [x, 146, 0],
            [x, 146, 19],
          ])}
        />
      ))}
      {[4, 34, 64, 94, 124].map((y) => (
        <path
          key={y}
          d={projectedPath(overhead, [
            [-44, y, 0],
            [-44, y, 19],
          ])}
        />
      ))}
    </g>
  </>
)

// LeKiwi: three radial axles, 12.5 cm from the center, 5 cm wheel radius.
// Integrate body-frame travel once so playback, seek, and restore agree.
const wheelRadius = 5
const rollerCount = 16
const pitch = (2 * Math.PI) / rollerCount
function wheelMotion(theta: number) {
  const states = [{ angle: 0, rollers: Array<number>(rollerCount).fill(0) }]
  for (let frame = first + 1; frame <= last; frame++) {
    const a = sample(frame - 1),
      b = sample(frame)
    const heading = theta + ((a.yaw + b.yaw) * radians) / 2
    const dx = b.dx - a.dx,
      dy = b.dy - a.dy
    const travel =
      dx * Math.cos(heading) - dy * Math.sin(heading) + baseRadius * (b.yaw - a.yaw) * radians
    const sideways = dx * Math.sin(heading) + dy * Math.cos(heading)
    const previous = states[frame - first - 1]
    const angle = previous.angle - travel / wheelRadius
    const rollers = previous.rollers.slice()
    // Only the roller touching the ground absorbs transverse motion.
    const contact = Math.round((-Math.PI / 2 - (previous.angle + angle) / 2) / pitch)
    rollers[((contact % rollerCount) + rollerCount) % rollerCount] -= sideways / rollerRadius
    states.push({ angle, rollers })
  }
  return { theta, states }
}
const wheels = [-Math.PI / 3, Math.PI / 3, Math.PI].map(wheelMotion)

function wheel(p: Project, index: number, frame: number) {
  const { theta, states } = wheels[index]
  const { angle, rollers } = states[frame - first]
  const s = Math.sin(theta),
    c = Math.cos(theta)
  // Local coordinates: along the rolling plane, along the axle, vertical.
  const at = (u: number, v: number, z: number): Point => [u * c + v * s, v * c - u * s, z]
  const point = (a: number, r: number, offset = 0) =>
    at(Math.cos(a) * r, baseRadius + offset, wheelRadius + Math.sin(a) * r)
  const [ox, oy] = p(at(0, 0, 0))
  const [ax, ay] = p(at(0, 1, 0))
  const face = ay > oy ? 1 : -1
  const ring = (z: number) =>
    Array.from({ length: rollerCount }, (_, i) => point(i * pitch, 3.25, z))
  const hub = face * 1.35
  const [cx, cy] = p(point(0, 0, hub))
  // The projected tangent and axle span the tread surface. Their signed
  // area gives the depth of the radial normal, even with the wheel edge-on.
  const depthOf = ([u, v]: Plane) => ((u - ox) * (ay - oy) - (v - oy) * (ax - ox)) / 2.05 ** 2
  const radius = wheelRadius - rollerRadius
  const tread = rollers
    .map((spin, i) => {
      const side = i % 2 === 0 ? 1 : -1
      const a = angle + i * pitch
      // A roller spins about a tangent to the rim. Its projected silhouette
      // stays centered on the axle regardless of the transverse spin angle.
      const [x, y] = p(point(a, radius, side * rowOffset))
      const tangent = at(-Math.sin(a), 0, Math.cos(a))
      const [u, v] = p(tangent)
      const depth = depthOf([u, v])
      return { spin, i, side, x, y, u, v, depth }
    })
    .sort((a, b) => a.depth - b.depth)
  // Join the two hub faces along the visible half of the cylinder.
  const front = Math.atan2(depthOf(p(at(-1, 0, 0))), depthOf(p(at(0, 0, 1))))
  const arc = (offset: number) =>
    Array.from({ length: rollerCount / 2 + 1 }, (_, i) =>
      point(front - Math.PI / 2 + i * pitch, 3.25, offset),
    )
  const surface = [...arc(-hub), ...arc(hub).reverse()]
  const row = (foreground: boolean) =>
    tread.map(({ spin, i, side, x, y, u, v, depth }) => {
      const facing = (side * (ay - oy)) / (0.48 * 2.05)
      if (depth + (facing * rowOffset) / radius > 0 !== foreground) return null
      const light = Math.min(1, Math.max(0, facing * 2, depth * 2))
      const tilt = (Math.atan2(v - oy, u - ox) / radians).toFixed(2)
      const axialScale = Math.hypot(u - ox, v - oy) / 2.05
      const width = 2.05 * Math.hypot(rollerRadius, 1.19 * axialScale)
      return (
        <g key={i} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${tilt})`}>
          <ellipse
            rx={width.toFixed(2)}
            ry="2.05"
            fill="#202734"
            stroke="#0e1219"
            strokeWidth=".6"
          />
          <ellipse
            rx={(width * 0.79).toFixed(2)}
            ry="1.32"
            fill="#8593a2"
            opacity={(light * (0.28 + 0.09 * Math.cos(spin))).toFixed(2)}
          />
        </g>
      )
    })
  return (
    <g className="ip-wheel" strokeLinecap="round">
      <path d={projectedPath(p, ring(-hub)) + 'Z'} fill="#151b27" stroke="#252f3b" />
      {row(false)}
      <path d={projectedPath(p, surface) + 'Z'} fill="#151b27" stroke="#151b27" />
      <path
        d={projectedPath(p, ring(hub)) + 'Z'}
        fill="#253348"
        stroke="#a5b1bd"
        strokeWidth=".9"
      />
      {[0, 1, 2, 3].map((i) => {
        const a = angle + (i * Math.PI) / 2
        return (
          <path
            key={i}
            d={projectedPath(p, [point(a, 0, hub), point(a, 3, hub)])}
            stroke={i === 0 ? '#ffd16c' : '#9ba9b7'}
            strokeWidth={i === 0 ? 2.5 : 1.5}
          />
        )
      })}
      <circle cx={cx} cy={cy} r="1.6" fill="#dce2e8" />
      {row(true)}
    </g>
  )
}
const chassis: Plane[] = [
  [-7, -10],
  [7, -10],
  [12, -3],
  [5, 11],
  [-5, 11],
  [-12, -3],
]
function robot(p: Project, frame: number) {
  return (
    <>
      <path
        d={projectedPath(p, level(chassis)) + 'Z'}
        fill="#151923"
        stroke="#151923"
        opacity=".15"
        strokeWidth="10"
        strokeLinejoin="round"
      />
      {wheel(p, 0, frame)}
      {prism(p, chassis, 2, 3, black)}
      {prism(p, chassis, 5, 1, metal)}
      {prism(p, rectangle(0, 0, 15, 11), 6, 3, black)}
      {prism(p, rectangle(0, 9, 4, 3), 6, 3, metal)}
      {prism(p, rectangle(0, mount - 1, 10, 3), cameraHeight - 1.6, 3.2, black)}
      {prism(p, rectangle(-1, 0, 13, 8), 9, 1, ['#387862', '#275849', '#133f35'])}
      {prism(p, rectangle(-2, 0, 4, 4), 10, 1, black)}
      {prism(p, rectangle(4, -1, 3, 5), 10, 2, metal)}
      <path
        d={projectedPath(p, [
          [-6, 2, 10],
          [-6, 2, 16],
          [1, 5, 17],
          [1, 9, 10],
        ])}
        stroke="#30343d"
        strokeLinejoin="round"
        fill="none"
        strokeWidth="1.8"
      />
      {wheel(p, 1, frame)}
      {wheel(p, 2, frame)}
    </>
  )
}

function views({ dx, dy, yaw }: Observation) {
  const s = Math.sin(yaw * radians),
    c = Math.cos(yaw * radians)
  const body: Project = ([x, y, z]) => overhead([dx + c * x + s * y, dy + c * y - s * x, z])
  const camera: Project = ([x, y, z]) => {
    const right = (x - dx) * c - (y - dy) * s
    const forward = (y - dy) * c + (x - dx) * s - mount
    const scale = focal / Math.max(1, forward)
    return [320 + right * scale, 303.66 + (cameraHeight - z) * scale]
  }
  return { body, camera }
}

function Arrows({ values, paths }: { values: number[]; paths: Plane[][] }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      {paths.map((points, i) => {
        if (!values[i]) return null
        const [x, y] = points[points.length - 1],
          [u, v] = points[points.length - 2]
        const angle = Math.atan2(y - v, x - u)
        const head = [angle - 0.6, angle + 0.6].map((a) => [
          x - 8 * Math.cos(a),
          y - 8 * Math.sin(a),
        ])
        const d = 'M' + points.join('L') + 'M' + head[0] + 'L' + [x, y] + 'L' + head[1]
        return (
          <g key={i}>
            <path d={d} stroke="var(--bg)" strokeWidth="6" />
            <path d={d} stroke={['var(--ink)', 'var(--warm)', 'var(--turn)'][i]} strokeWidth="3" />
          </g>
        )
      })}
    </g>
  )
}

function arc(x: number, y: number, r: number): Plane[] {
  return Array.from({ length: 16 }, (_, i) => [
    x + r * Math.sin(i * 0.09),
    y - r * Math.cos(i * 0.09),
  ])
}
function ceilingPath(camera: Project) {
  // Keep the projected ceiling height at the center of the frame, but
  // match the fence's screen slope so the two edges stay parallel.
  const [[x1, y1], [x2, y2]] = level([floor[3], floor[2]], 27).map(camera)
  const [[a, b], [c, d]] = level(
    [
      [-700, 500],
      [700, 500],
    ],
    240,
  ).map(camera)
  const center = b + ((320 - a) * (d - b)) / (c - a)
  const rise = (320 * (y2 - y1)) / (x2 - x1)
  return `M0 0H640V${(center + rise).toFixed(2)}L0 ${(center - rise).toFixed(2)}Z`
}
function ceilingDisc(radius: number): Point[] {
  return Array.from({ length: 48 }, (_, i) => {
    const a = (i * Math.PI) / 24
    return [105 + radius * Math.cos(a), 315 + radius * Math.sin(a), 240]
  })
}
const fixture = ceilingDisc(39)
const lamp = ceilingDisc(21)

function Camera({ camera, values }: { camera: Project; values: number[] }) {
  const wall = (a: Plane, b: Plane, fill: string) => (
    <path d={projectedPath(camera, [...level([a, b]), ...level([b, a], 27)]) + 'Z'} fill={fill} />
  )
  return (
    <svg className="ip-camera" viewBox="0 0 640 480" aria-hidden="true">
      <rect width="640" height="480" fill="var(--floor)" />
      <path d="M0 0H640V302H0Z" fill="var(--window)" />
      <path d={ceilingPath(camera)} fill="var(--ceiling)" />
      <path d={projectedPath(camera, fixture) + 'Z'} fill="var(--wall)" />
      <path d={projectedPath(camera, lamp) + 'Z'} fill="light-dark(white,#cdd5e1)" />
      {wall(floor[0], floor[3], 'var(--ceiling)')}
      {wall(floor[3], floor[2], 'var(--wall)')}
      {wall(floor[2], floor[1], 'var(--ceiling)')}
      <g stroke="var(--mut)" opacity=".25" strokeWidth="2">
        {[-44, -14, 16, 46, 76, 106].map((x) => (
          <path
            key={x}
            d={projectedPath(camera, [
              [x, 146, 27],
              [x, 146, 0],
              [x, 0, 0],
            ])}
            fill="none"
          />
        ))}
        {[64, 94, 124].map((y) => (
          <path
            key={y}
            d={projectedPath(camera, [
              [-44, y, 27],
              [-44, y, 0],
            ])}
          />
        ))}
      </g>
      {prism(camera, goal, 0, 22.3, green)}
      <g transform="translate(320 438) scale(2)">
        <Arrows
          values={values}
          paths={[
            [
              [0, 0],
              [0, -33],
            ],
            [
              [0, 0],
              [35, 0],
            ],
            arc(0, 0, 23).slice(3),
          ]}
        />
      </g>
    </svg>
  )
}

function Arena({ body, values, frame }: { body: Project; values: number[]; frame: number }) {
  const span = 220 * Math.tan(cameraHalfFov)
  return (
    <svg className="ip-arena" viewBox="0 0 400 280" aria-hidden="true">
      {room}
      <clipPath id="lekiwi-floor">
        <path d={projectedPath(overhead, level(floor)) + 'Z'} />
      </clipPath>
      <path
        d={
          projectedPath(body, [
            [0, mount, 0],
            [-span, 220 + mount, 0],
            [span, 220 + mount, 0],
          ]) + 'Z'
        }
        clipPath="url(#lekiwi-floor)"
        fill="var(--wash)"
      />
      <path
        d={projectedPath(overhead, level(goal)) + 'Z'}
        stroke="#192522"
        strokeWidth="7"
        opacity=".15"
      />
      {prism(overhead, goal, 0, 22.3, green)}
      {robot(body, frame)}
      <Arrows
        values={values}
        paths={[
          [body([-15, 9, 13]), body([-15, 36, 13])],
          [body([17, 0, 9]), body([35, 0, 9])],
          arc(0, 0, 26).map(([x, y]) => body([x, -y, 12])),
        ]}
      />
    </svg>
  )
}

export function Demonstration() {
  const ready = useHydrated()
  const gt = useTranslate()
  const locale = useLocale()
  const [frame, setFrame] = useRememberedState('interp:frame', first)
  const [start, setStart] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (start === null) return
    let id: number
    const tick = (now: number) => {
      const next = Math.min(last, Math.max(first, Math.floor(((now - start) * fps) / 1000)))
      if (next !== frame) setFrame(next)
      if (next === last) setStart(null)
      else if (next === frame) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [start, frame, setFrame])
  const { body, camera } = views(sample(frame))
  const active = ([from, to]: number[]) => frame >= from && frame < to
  const time = formatNumber(locale, frame / fps, 2)
  const values = [
    frame < 221 ? 0.3 : 0,
    right.some(active) ? 0.3 : 0,
    clockwise.some(active) ? 45 : 0,
  ]
  return (
    <div className="tool-demo ip-demo">
      <div className="ip-views">
        <div>
          <Copy text={c.arena} />
          <Arena frame={frame} body={body} values={values} />
        </div>
        <div>
          <Copy text={c.cam} />
          <Camera camera={camera} values={values} />
        </div>
      </div>
      <div className="ip-record">
        <Copy text={c.record} />
      </div>
      <div className="ip-commands" role="group" aria-label={gt(c.record)}>
        {[c.forward, c.rightward, c.clockwise].map((label, i) => (
          <div key={i} data-active={!!values[i]}>
            <Copy text={label} />
            <b>
              {formatNumber(locale, values[i], i === 2 ? 0 : 1)}{' '}
              {i === 2 ? invariant.angularSpeed : invariant.speedUnit}
            </b>
          </div>
        ))}
      </div>
      <div className="ip-controls">
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            const from = frame === last ? first : frame
            if (start === null) setFrame(from)
            setStart(start === null ? performance.now() - (1000 * from) / fps : null)
          }}
        >
          <Copy text={start === null ? ui.pqueue.play : ui.pqueue.pause} />
        </button>
        <input
          type="range"
          min={first}
          max={last}
          disabled={!ready}
          aria-label={gt(c.time)}
          aria-valuetext={time + ' ' + invariant.seconds}
          value={frame}
          onChange={(e) => {
            setStart(null)
            setFrame(e.currentTarget.valueAsNumber)
          }}
        />
        <span>
          {time} {invariant.seconds}
        </span>
      </div>
    </div>
  )
}
