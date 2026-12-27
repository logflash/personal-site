import assert from 'node:assert/strict'

// Pin names at the terminals in the schematic. Shared supply, ground and
// off-sheet labels join distant wires. Only dots join crossing traces.
const terminals = {
  'PV+': [82, -30],
  'shunt+': [175, -30],
  'shunt-': [226, -30],
  'IN+1': [150, 2],
  'IN-1': [250, 2],
  'INA.SCL': [120, 19],
  'INA.SDA': [120, 45],
  'INA.VS': [150, 61],
  'INA.GND': [250, 61],
  T19: [786, 370],
  T18: [786, 410],
  T3: [951, 370],
  '3V3': [951, 410],
  'T.GND': [868, 446],
  D: [405, 70],
  S: [521, 70],
  G: [463, 124],
  R1a: [463, 222],
  R1b: [463, 273],
  'C1+': [374, 383],
  'C1-': [374, 398],
  D1a: [533, 461],
  D1k: [554, 461],
  D2k: [633, 113],
  D2a: [633, 134],
  L1a: [677, 70],
  L1b: [748, 70],
  'C2+': [837, 107],
  'C2-': [837, 121],
  R2a: [1025, 97],
  R2b: [1025, 148],
  VB: [357, 284],
  HO: [357, 319],
  VS: [357, 426],
  VCC: [357, 461],
  SD: [143, 461],
  COM: [250, 569],
  VSS: [214, 569],
  '12V': [508, 372],
}

function netlist() {
  const sets = new Map()
  const group = (key) => {
    if (!sets.has(key)) sets.set(key, new Set([key]))
    return sets.get(key)
  }
  return {
    join(a, b) {
      const net = new Set([...group(a), ...group(b)])
      for (const pin of net) sets.set(pin, net)
    },
    result() {
      return [...new Set(sets.values())]
        .map((net) =>
          [...net]
            .filter((key) => !key.startsWith('#'))
            .sort()
            .join(' '),
        )
        .filter(Boolean)
        .sort()
    },
  }
}

export async function checkSolarWiring(page) {
  const paths = await page.locator('.solar-sheet > svg').evaluate((svg, pins) => {
    const contacts = Object.entries(pins)
    for (const dot of svg.querySelectorAll('.solar-junctions circle')) {
      contacts.push(['#' + contacts.length, [dot.cx.baseVal.value, dot.cy.baseVal.value]])
    }
    const nets = []
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.lineCap = 'round'
    for (const path of svg.querySelectorAll('.solar-wires path')) {
      for (const subpath of path.getAttribute('d').split('M').slice(1)) {
        const wire = new Path2D('M' + subpath)
        nets.push(
          contacts.filter(([, point]) => ctx.isPointInStroke(wire, ...point)).map(([pin]) => pin),
        )
      }
    }
    return nets
  }, terminals)
  const diagram = netlist()
  for (const pins of paths) for (const pin of pins) diagram.join(pins[0], pin)
  for (const [source, dest] of [
    ['T3', 'HIN'],
    ['T19', 'INA.SCL'],
    ['T18', 'INA.SDA'],
    ['3V3', 'INA.VS'],
    ['3V3', 'VDD'],
    ['T.GND', 'INA.GND'],
    ['T.GND', 'C2-'],
    ['T.GND', 'COM'],
  ])
    diagram.join(source, dest)
  const board = netlist()
  const occupied = new Set()
  function hole([x, y]) {
    const coord = x + ',' + y
    assert.ok(!occupied.has(coord), 'two leads in ' + coord)
    occupied.add(coord)
    assert.ok(
      x >= 104 && x <= 568 && (x - 104) % 16 === 0 && (y - 8) % 16 === 0,
      'off grid ' + coord,
    )
    if ([184, 200, 440, 456].includes(y)) return '#rail' + y
    assert.ok((y >= 232 && y <= 296) || (y >= 344 && y <= 408), 'no hole at ' + coord)
    return (y < 320 ? '#upper' : '#lower') + x
  }
  const parts = await page.locator('.solar-board').evaluate((svg) => {
    const point = (p) => [Math.round(p.x), Math.round(p.y)]
    const ends = (p) => [
      point(p.getPointAtLength(0)),
      point(p.getPointAtLength(p.getTotalLength())),
    ]
    return {
      wires: [...svg.querySelectorAll('.board-wire')].map(ends),
      parts: [...svg.querySelectorAll('[data-component]')].map((el) => {
        const band = svg.querySelector('[data-band="' + el.dataset.component + '"]')
        return [
          el.dataset.component,
          ends(el),
          band && point(band.getPointAtLength(band.getTotalLength() / 2)),
        ]
      }),
      fet: [...svg.querySelectorAll('.board-lead')].map((path) => ends(path)[1]),
      teensy: [...svg.querySelectorAll('.board-control g > circle')].map((pin) => [
        pin.cx.baseVal.value,
        pin.cy.baseVal.value,
      ]),
      dip: [...svg.querySelectorAll('.board-dip')].map((pin) => [
        pin.x.baseVal.value + 3,
        pin.y.baseVal.value + 3,
        pin.y.baseVal.value + pin.height.baseVal.value - 3,
      ]),
    }
  })
  // Terminal order comes from the physical packages, independently of the schematic.
  const connector = new Map([
    ['543,45', 'IN+1'],
    ['573,45', 'IN-1'],
    ['543,8', 'PV+'],
    ['665,168', 'D'],
    ['407,143', 'INA.GND'],
    ['460,143', 'INA.VS'],
    ['513,143', 'INA.SCL'],
    ['566,143', 'INA.SDA'],
  ])
  const socket = (point) => connector.get(point.join(',')) ?? hole(point)
  for (const [a, b] of parts.wires) board.join(socket(a), socket(b))
  board.join('IN+1', 'shunt+')
  board.join('IN-1', 'shunt-')
  board.join('12V', '#rail440')
  assert.equal(parts.teensy.length, 28)
  const teensy = { 1: 'T.GND', 2: '3V3', 8: 'T19', 9: 'T18', 14: 'T.GND', 18: 'T3' }
  parts.teensy.forEach((p, i) => {
    const h = hole(p)
    if (teensy[i]) board.join(h, teensy[i])
  })
  const dip = {
    2: 'COM',
    3: 'VCC',
    5: 'VS',
    6: 'VB',
    7: 'HO',
    9: 'VDD',
    10: 'HIN',
    11: 'SD',
    13: 'VSS',
  }
  parts.dip.forEach(([x, top, bottom], i) => {
    for (const [y, pin] of [
      [bottom, i + 1],
      [top, 14 - i],
    ]) {
      const h = hole([x, y])
      if (dip[pin]) board.join(h, dip[pin])
    }
  })
  parts.fet.forEach((p, i) => board.join(hole(p), ['G', 'D', 'S'][i]))
  for (const [name, pair, band] of parts.parts) {
    if (name.startsWith('D') || name.startsWith('C')) {
      assert.ok(band, name + ' must have a polarity band')
      const distance = ([x, y]) => Math.hypot(band[0] - x, band[1] - y)
      pair.sort((a, b) => distance(a) - distance(b))
    }
    const suffixes = { D: ['k', 'a'], C: ['-', '+'] }[name[0]] ?? ['a', 'b']
    pair.forEach((p, i) => board.join(hole(p), name + suffixes[i]))
  }
  assert.equal(diagram.result().length, 13)
  assert.deepEqual(board.result(), diagram.result(), 'breadboard nets must match the schematic')
}
