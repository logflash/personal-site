import { Fragment } from 'react'
import ui from '../content/ui/labels'
import { useRememberedState } from '../hooks/usePageMemory'
import { Copy } from './Copy'

const copy = ui.pacbot
// OpenCV DICT_4X4_250, ids 0–6 in the tracker tutorial. Each pattern has
// a one-cell black border. Marker 0 rides on the robot.
const tags = [0xb532, 0x0f9a, 0x332d, 0x9946, 0x549e, 0x79cd, 0x9e2e]
function Marker({ id, x, y }: { id: number; x: number; y: number }) {
  return (
    <g transform={`translate(${x},${y}) scale(${id === 0 ? 1 : 0.72}) translate(-12 -12)`}>
      <rect
        width="24"
        height="24"
        fill="black"
        stroke="white"
        strokeWidth="3"
        paintOrder="stroke"
      />
      {Array.from({ length: 16 }, (_, i) =>
        tags[id] & (1 << (15 - i)) ? (
          <rect
            key={i}
            x={4 + 4 * (i % 4)}
            y={4 + 4 * Math.floor(i / 4)}
            width="4"
            height="4"
            fill="white"
          />
        ) : null,
      )}
    </g>
  )
}

// Both cameras share a 28-column grid and markers 3 and 4 at the seam.
// Pacbot-2/cv_client/walls.py, rows 0–30. Bit 0 is the leftmost cell.
const walls = [
  0xfffffff, 0x8006001, 0xbdf6fbd, 0xbdf6fbd, 0xbdf6fbd, 0x8000001, 0xbdbfdbd, 0xbdbfdbd, 0x8186181,
  0xfdf6fbf, 0xfdf6fbf, 0xfd801bf, 0xfdbfdbf, 0xfdbfdbf, 0xfc3fc3f, 0xfdbfdbf, 0xfdbfdbf, 0xfd801bf,
  0xfdbfdbf, 0xfdbfdbf, 0x8006001, 0xbdf6fbd, 0xbdf6fbd, 0x8c00031, 0xedbfdb7, 0xedbfdb7, 0x8186181,
  0xbff6ffd, 0xbff6ffd, 0x8000001, 0xfffffff,
]
// Work in cells. Project each elevation back onto the floor before
// the CSS camera transform, with the origin at the center of the field.
const tilt = (49 * Math.PI) / 180
const turn = (35 * Math.PI) / 180
// Center the scene from the back of the ceiling rail to the nearest post.
const shift = 0.163
const zoom = 0.715
// Orthographic projection keeps all layers aligned even on engines that
// flatten 3D transforms on SVG. The floor is the z = 0 plane of project().
const camera = `translateY(${shift * 100}%) scale(${zoom}, ${zoom * Math.cos(tilt)}) rotate(${turn}rad)`
const height = 1
function elevation(z: number) {
  const offset = z * Math.tan(tilt)
  const dx = -offset * Math.sin(turn)
  const dy = -offset * Math.cos(turn)
  return { dx, dy, transform: `translate(${12 * dx} ${12 * dy})` }
}
const roof = elevation(height)
const thickness = 0.2
const topPoint = (x: number, y: number) => `${(x + roof.dx).toFixed(3)} ${(y + roof.dy).toFixed(3)}`

function wallFaces() {
  let cells = '',
    footprint = '',
    rim = ''
  // Group by the row nearest the camera. A nearer panel must hide the
  // end of any panel that meets it from behind.
  const rows = Array.from({ length: walls.length + 1 }, (_, depth) => ({
    depth,
    front: '',
    solid: '',
  }))
  const open = (r: number, c: number) =>
    r >= 0 && r < walls.length && c >= 0 && c < 28 && !(walls[r] & (1 << c))
  // A wall connects blocked cell centers on the perimeter of a lane.
  const horizontal = (r: number, c: number) =>
    c >= 0 &&
    c < 27 &&
    !open(r, c) &&
    !open(r, c + 1) &&
    [r - 1, r + 1].some((row) => open(row, c) || open(row, c + 1))
  const vertical = (r: number, c: number) =>
    r >= 0 &&
    r + 1 < walls.length &&
    !open(r, c) &&
    !open(r + 1, c) &&
    [c - 1, c + 1].some((col) => open(r, col) || open(r + 1, col))

  // Extrude each continuous run as one box, including its end caps.
  // The camera is beyond the near right corner of the field.
  function box(x: number, y: number, endX: number, endY: number, half = thickness / 2) {
    const row = rows[Math.floor(endY)]
    const left = x - half,
      right = endX + half
    const far = y - half,
      near = endY + half
    const base = `M${left} ${near}H${right}`
    const topLeft = topPoint(left, near),
      topRight = topPoint(right, near)
    const back = `${topPoint(right, far)} ${topPoint(left, far)}`
    // Paint the entire silhouette first so antialiasing between faces
    // never reveals the floor.
    row.solid += `${base}V${far}L${back} ${topLeft}Z`
    row.front += `${base}L${topRight} ${topLeft}Z`
    rim += `M${topLeft}L${topRight} ${back}Z`
    // Only the long panels bound corridors. Omit the square marker posts.
    if (x !== endX || y !== endY) footprint += `${base}V${far}H${left}Z`
  }

  for (const [r, mask] of walls.entries()) {
    for (let c = 0; c < 28; c++) {
      if (!(mask & (1 << c))) continue
      cells += `M${c} ${r}h1v1h-1Z`

      const x = c + 0.5,
        y = r + 0.5
      if (horizontal(r, c) && !horizontal(r, c - 1)) {
        let end = c + 1
        while (horizontal(r, end)) end++
        box(x, y, end + 0.5, y)
      }
      if (vertical(r, c) && !vertical(r - 1, c)) {
        let end = r + 1
        while (vertical(end, c)) end++
        box(x, y, x, end + 0.5)
      }
    }
  }
  // The fixed markers sit on raised corner posts.
  for (const x of [0, 28]) for (const y of [0, 16, walls.length]) box(x, y, x, y, 0.8)
  return { cells, footprint, rim, rows: rows.filter((row) => row.solid) }
}
const faces = wallFaces()

// Pacbot-2 877b088, GameEngine.RunLoop tick 770. Starting at (23,13),
// step every 12 ticks via (29,6) to (3,15), then report (5,18) at tick 768.
// The snapshot's last 31 uint32s are pellet rows, with column 0 in bit 0.
const pellets = [
  0x0, 0x7ff9ffe, 0x4209042, 0x4201042, 0x4201042, 0x7f8003e, 0x4240202, 0x4240202, 0x7e79e3e,
  0x200000, 0x200000, 0x200000, 0x200000, 0x200000, 0x200000, 0x200000, 0x200000, 0x200000,
  0x200000, 0x200000, 0x7ff9fbe, 0x4209002, 0x4209002, 0x73f818e, 0x1240008, 0x1240008, 0x7e78000,
  0x4008000, 0x4008000, 0x7ffe000, 0x0,
]
const pelletPath = pellets
  .map((mask, row) => {
    let path = ''
    for (let col = 0; col < 28; col++) {
      if (!(mask & (1 << col))) continue
      const r = (row === 3 || row === 23) && (col === 1 || col === 26) ? 3.5 : 2.2
      path += `M${30 + col * 12 - r} ${30 + row * 12}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`
    }
    return path
  })
  .join('')

const bot = elevation(height / 2)
const x = 24 + (18 + 0.5) * 12
const y = 24 + (5 + 0.5) * 12
const botX = x + 12 * bot.dx
const botY = y + 12 * bot.dy
const ghosts = [
  [5, 21, '#ee3434'],
  [4, 6, '#ff89be'],
  [29, 20, '#19cde4'],
  [25, 6, '#ff9329'],
] as const

const field = (
  <>
    <defs>
      <pattern id="pac-cell" width="12" height="12" patternUnits="userSpaceOnUse">
        <path d="M0 12V0H12" fill="none" stroke="currentColor" strokeOpacity=".4" />
      </pattern>
    </defs>
    <g className="pac-axes">
      <path d={faces.cells} transform="translate(24 24) scale(12)" fill="var(--pac-wall)" />
      <rect x="24" y="24" width="336" height="372" fill="url(#pac-cell)" stroke="currentColor" />
      <path d={faces.footprint} transform="translate(24 24) scale(12)" fill="var(--pac-panel)" />
      <path
        d={`M24 ${y}H${x}V24`}
        stroke="var(--fg)"
        strokeOpacity=".35"
        strokeWidth="1"
        fill="none"
      />
      <path d="M24 216H360" stroke="var(--fg)" strokeDasharray="5 4" strokeWidth="1.5" />
    </g>
    <g className="pac-tags">
      <rect
        x="24"
        y="24"
        width="336"
        height="372"
        fill="var(--pac-floor)"
        stroke="var(--pac-side)"
      />
    </g>
    <path className="pac-pellets" d={pelletPath} fill="white" stroke="#80532e" strokeWidth=".45" />
    {/* Ghost positions lie on the floor, behind any intervening walls. */}
    {ghosts.map(([row, col, color]) => (
      <circle
        key={color}
        className="pac-ghost"
        cx={24 + 12 * (col + 0.5)}
        cy={24 + 12 * (row + 0.5)}
        r="5.7"
        fill={color}
        stroke="#2a1d26"
        strokeWidth="1.3"
      />
    ))}

    <g className="pac-tags">
      <g transform="translate(24 24) scale(12)">
        {faces.rows.map((row) => (
          <Fragment key={row.depth}>
            <path d={row.solid} fill="var(--pac-side)" />
            <path d={row.front} fill="var(--pac-front)" />
          </Fragment>
        ))}
        <path d={faces.rim} fill="var(--pac-rim)" />
      </g>
      <g transform={roof.transform}>
        <Marker id={1} x={24} y={24} />
        <Marker id={2} x={360} y={24} />
        <Marker id={3} x={24} y={216} />
        <Marker id={4} x={360} y={216} />
        <Marker id={5} x={24} y={396} />
        <Marker id={6} x={360} y={396} />
        <path d="M36 216H348" stroke="#493423" strokeWidth="2" strokeDasharray="5 4" />
      </g>
      <path
        d={`M${x} ${y}L${botX} ${botY}`}
        stroke="#a97008"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <g transform={`translate(${botX} ${botY}) scale(.26)`}>
        <circle r="23" fill="#ffcf52" stroke="#a97008" />
        <Marker id={0} x={0} y={0} />
      </g>
    </g>
    <g className="pac-axes">
      <circle cx={x} cy={y} r="9" fill="#ffcf52" opacity=".35" />
      <rect
        x={x - 6}
        y={y - 6}
        width="12"
        height="12"
        fill="#ffcf52"
        stroke="#96610a"
        strokeWidth="1.5"
      />
    </g>
  </>
)

// The same corner of the tracker grid, enlarged to show the inferred steps.
export function PacbotPath() {
  return (
    <div className="pac-path">
      <svg viewBox="14 2 7 5" aria-hidden="true">
        <path d={faces.cells} fill="var(--pac-wall)" />
        <path
          d="M14 3h7M14 4h7M14 5h7M14 6h7M15 2v5M16 2v5M17 2v5M18 2v5M19 2v5M20 2v5"
          fill="none"
          stroke="var(--mut)"
          strokeWidth=".035"
          strokeOpacity=".4"
        />
        <path d={faces.footprint} fill="var(--pac-panel)" />
        <path
          d="M15.5 3.5V5.5H18.5"
          stroke="var(--fg)"
          strokeWidth=".085"
          strokeDasharray=".22 .12"
          fill="none"
        />
        <circle cx="15.5" cy="3.5" r=".28" fill="var(--bg)" stroke="var(--fg)" strokeWidth=".09" />
        <path d="M17.4 5.24L17.7 5.5L17.4 5.76" stroke="var(--fg)" strokeWidth=".09" fill="none" />
        <rect
          x="18.1"
          y="5.1"
          width=".8"
          height=".8"
          fill="#ffcf52"
          stroke="#96610a"
          strokeWidth=".09"
        />
      </svg>
      <p>
        <Copy text={copy.interpolation} />
      </p>
    </div>
  )
}

// Project the overhead rig and the four corners of the beam with the
// same camera as the CSS-transformed floor. Units are tracker cells.
function project(x: number, y: number, z: number) {
  const across = (x - 14) * Math.cos(turn) - (y - 15.5) * Math.sin(turn)
  const along = (x - 14) * Math.sin(turn) + (y - 15.5) * Math.cos(turn)
  const pixels = 12 * zoom
  return [
    192 + pixels * across,
    210 + shift * 420 + pixels * (along * Math.cos(tilt) - z * Math.sin(tilt)),
  ].map((v) => Number(v.toFixed(2)))
}

function housing(row: number, z: number, w: number, d: number, h: number, light: boolean) {
  const a = 14 - w / 2,
    b = 14 + w / 2,
    far = row - d / 2,
    near = row + d / 2
  const left = project(a, near, z + h),
    front = project(b, near, z + h),
    right = project(b, far, z + h)
  return (
    <g>
      <path
        d={`M${left}L${project(a, near, z)} ${project(b, near, z)} ${project(b, far, z)} ${right}Z`}
        fill={light ? '#847a6b' : '#252228'}
      />
      <path
        d={`M${left}L${project(a, near, z)} ${project(b, near, z)} ${front}Z`}
        fill={light ? '#c9bfad' : '#504c50'}
      />
      <path
        d={`M${left}L${front} ${right} ${project(a, far, z + h)}Z`}
        fill={light ? '#fff6df' : '#858184'}
        stroke="#514639"
        strokeWidth=".45"
      />
    </g>
  )
}

const lensHeight = 29
const seam = 16
const farCamera = project(14, seam / 2, lensHeight)
const nearCamera = project(14, (seam + 31) / 2, lensHeight)
const projector = project(14, 15.5, lensHeight)
const beam = (
  <svg className="pac-beam" viewBox="0 0 384 420" aria-hidden="true">
    <defs>
      <linearGradient id="pac-light" x2="0" y2="1">
        <stop stopColor="#ffcf5e" stopOpacity=".72" />
        <stop offset="1" stopColor="#ffcf5e" stopOpacity=".06" />
      </linearGradient>
    </defs>
    <path
      d={`M${projector}L${project(0, 31, 0)} ${project(28, 31, 0)} ${project(28, 0, 0)}Z`}
      fill="url(#pac-light)"
    />
    <path
      d={`M${projector}L${project(28, 31, 0)} ${project(28, 0, 0)}Z`}
      fill="#ffca56"
      opacity=".16"
    />
  </svg>
)

// Keep the sight lines in front of the floor, all the way to the markers.
function sightLines(lens: number[], from: number, to: number) {
  const rays = [from, to]
    .flatMap((row) => [0, 28].map((col) => `M${lens}L${project(col, row, height)}`))
    .join('')
  return <path d={rays} stroke="var(--fg)" strokeOpacity=".13" fill="none" />
}

const ceiling = (
  <svg className="pac-ceiling" viewBox="0 0 384 420" aria-hidden="true">
    {sightLines(farCamera, 0, seam)}
    {sightLines(nearCamera, seam, 31)}
    {[seam / 2, 15.5, (seam + 31) / 2].map((row) => {
      const light = row === 15.5
      const [cx, cy] = project(14, row, lensHeight)
      const r = light ? 9 : 6
      return (
        <g key={row}>
          <ellipse
            cx={cx}
            cy={cy}
            rx={r}
            ry={r * 0.55}
            fill={light ? 'var(--pac-lamp)' : '#7598ae'}
            stroke="#302c2c"
            strokeWidth="1.7"
          />
          {housing(row, lensHeight + 0.32, light ? 2 : 1.3, light ? 1.65 : 1.1, 0.7, false)}
          {housing(
            row,
            lensHeight + 1,
            light ? 4.3 : 2.5,
            light ? 3.2 : 2,
            light ? 1.6 : 1.4,
            light,
          )}
          {light &&
            [0, 1, 2, 3].map((i) => (
              <path
                key={i}
                d={`M${project(12.3 + i * 0.32, row + 1.1, lensHeight + 2.6)}L${project(12.3 + i * 0.32, row - 0.85, lensHeight + 2.6)}`}
                stroke="#897e6e"
                strokeWidth="1.15"
              />
            ))}
        </g>
      )
    })}
    {housing(15.5, lensHeight + 2.6, 0.52, 22, 0.55, false)}
  </svg>
)

export function PacbotDiagram() {
  const [grid, setGrid] = useRememberedState('pacbot:grid', false)
  const [projecting, setProjecting] = useRememberedState('pacbot:projector', true)
  return (
    <div className="tool-demo pac-diagram" data-grid={grid}>
      <div className="tool-switch">
        <button type="button" aria-pressed={!grid} onClick={() => setGrid(false)}>
          <Copy text={copy.camera} />
        </button>
        <button type="button" aria-pressed={grid} onClick={() => setGrid(true)}>
          <Copy text={copy.grid} />
        </button>
      </div>
      <div className="pac-fields" data-projecting={projecting}>
        {projecting && beam}
        <svg viewBox="0 0 384 420" aria-hidden="true" style={{ transform: grid ? 'none' : camera }}>
          {field}
        </svg>
        {ceiling}
        <div className="pac-coordinates" aria-hidden="true">
          {[0, 15, 30].map((row) => (
            <span key={row} style={{ top: `${(100 * (24 + 12 * (row + 0.5))) / 420}%` }}>
              {row}
            </span>
          ))}
        </div>
        <div className="pac-labels">
          <Copy text={copy.lower} />
          <label>
            <input
              type="checkbox"
              role="switch"
              checked={projecting}
              onChange={(event) => setProjecting(event.currentTarget.checked)}
            />
            <Copy text={copy.projector} />
          </label>
          <Copy text={copy.upper} />
        </div>
      </div>
      <div className="pac-scale">
        <Copy text={copy.scale} />
      </div>
      <div className="tool-notes" aria-live="polite">
        {[copy.observed, copy.corrected].map((text, i) => (
          <div key={i} style={{ visibility: i === Number(grid) ? 'visible' : 'hidden' }}>
            <Copy text={text} />
          </div>
        ))}
      </div>
    </div>
  )
}
