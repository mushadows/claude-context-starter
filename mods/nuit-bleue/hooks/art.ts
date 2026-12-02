// The still scenery of "Nuit bleue", drawn once at load: a dithered night sky,
// mountains, a pine forest, a lake, a cut-away cabin on the left and a rocky
// ledge on the right with a server shed, a radio mast and a telescope.

import { Ink, disc, line, seeded, sprite } from './pixel'

export const W = 384
export const H = 216
/** Rows above the art that the desktop title bar covers. */
export const TB = 12
/** Where feet rest: the cabin floor, the boardwalk and the ledge. */
export const GY = 178
export const MOON = { x: 300, y: 42, r: 12 } as const
/** The scene shows whole in any window: past the frame the land and sky go on, for wide and tall ones. */
export const PAD_X = 140
export const PAD_Y = 60
export const X0 = -PAD_X
export const X1 = W + PAD_X
export const Y0 = -TB - PAD_Y
export const Y1 = H + PAD_Y

export const PAL: Readonly<Record<string, string>> = {
  s0: '#050918', s1: '#08102a', s2: '#0c1738', s3: '#112048', s4: '#172a5a', s5: '#1f366b',
  st: '#eef2ff', sb: '#b4c3f2', sd: '#6f83bd',
  m0: '#f3f5ff', m1: '#c3cdee', m2: '#16245a', mh: '#1b2c66', mw: '#ffe3b0', mw1: '#e9c08a',
  f1: '#14235a', f1r: '#2b4186', f2: '#0e1a46', f2r: '#22356f', f3: '#091231', f3r: '#1a2b60', f4: '#060c25',
  l0: '#0a1636', l1: '#13265c', l2: '#1d3475', rf: '#d6e0ff', rfd: '#7489cf',
  w0: '#110e25', w1: '#272049', w2: '#372d63', w3: '#6377c2',
  r0: '#19143a', r1: '#241d4b', r2: '#5568b4',
  i0: '#1f1630', i1: '#2e2039', i2: '#3e2b45', i3: '#6b4a4c', i4: '#93684f',
  y0: '#ffe4a3', y1: '#f6ad5f', y2: '#b8683c', gl: '#ffc46e',
  c0: '#8af2ff', c1: '#2e90b8', c2: '#0e2c48', cr0: '#7d7998', cr1: '#55516f',
  k0: '#ea8460', k1: '#b85b40', k2: '#ffb898', ke: '#1b0f2a', kn: '#2c3f86', kp: '#eef2ff',
  ch0: '#5a2b4e', ch1: '#7d4068', ch2: '#3a1a35',
  b1: '#5f7fe0', b2: '#b8587e', b3: '#5fae8c', b4: '#d9a24f', b5: '#8a6fd1',
  rk0: '#0c1435', rk1: '#16214e', rk2: '#2c4088', ms: '#1f4652', ms1: '#3a7a6e', pbo: '#090d24', pb0: '#1a2244', pb1: '#283258', pb2: '#4b5d99', pb3: '#8fa2dd',
  sh: '#050916', gn: '#7dffb0', rd: '#ff5a6a', mt: '#3a4c8a', gw: '#1c295a',
  br0: '#c99a52', br1: '#7f5a30', br2: '#f2d08a',
  ff: '#d8ff8a', cl0: '#13214f', cl1: '#22357a', cl2: '#3a54a8', smk: '#56649a', bd: '#0d1630',
  // Subagents: a body, its shade and a hat per kind.
  ax0: '#5fd6cf', ax1: '#35938f', hx: '#1f5a66',
  aw0: '#f2b45a', aw1: '#b97f30', hw: '#ffd84a',
  aa0: '#ff7d86', aa1: '#c24a58', ha: '#a9b8e0',
  ap0: '#b49dff', ap1: '#7a61c8', hp: '#3a2f8f',
  ab0: '#7fe0a8', ab1: '#46a676', hb: '#6b4a2f',
  ag0: '#e2e8ff', ag1: '#9aa7d6', hg: '#1c1f3a',
  af0: '#f7a385', af1: '#c46a4f', hf: '#2c3f86',
  an0: '#93a3cc', an1: '#5d6b97', hn: '#2a355f',
  pq: '#efd9a6', pq1: '#b8955e',
}

export const CSS_COLORS = Object.entries(PAL)
  .map(([cls, color]) => `.${cls}{fill:${color}}`)
  .join('')

// ── Sky ──────────────────────────────────────────────────────────────────────

const BANDS: readonly (readonly [number, string])[] = [
  [Y0, 's0'],
  [18, 's1'],
  [44, 's2'],
  [72, 's3'],
  [100, 's4'],
  [124, 's5'],
]

const SKY_COLORS = ['s1', 's2', 's3', 's4', 's5', 's0', 'mh']

/** Two dither patterns per sky color: one dot in four, and a checkerboard. */
const PATTERNS = SKY_COLORS.map(
  cls =>
    `<pattern id="q1-${cls}" width="2" height="2" patternUnits="userSpaceOnUse"><path class="${cls}" d="M0 0h1v1h-1z"/></pattern>` +
    `<pattern id="q2-${cls}" width="2" height="2" patternUnits="userSpaceOnUse"><path class="${cls}" d="M0 0h1v1h-1zM1 1h1v1h-1z"/></pattern>`,
).join('')

const sky = (): string => {
  const ink = new Ink()
  BANDS.forEach(([top, cls], i) => {
    const bottom = BANDS[i + 1]?.[0] ?? 170
    ink.r(cls, X0, top, X1 - X0, bottom - top)
  })
  let dither = ''

  // Each boundary fades over six rows: a quarter, a half, then three quarters.
  BANDS.slice(1).forEach(([y, lower], i) => {
    const upper = BANDS[i]?.[1] ?? 's0'
    dither += `<rect x="${X0}" y="${y - 4}" width="${X1 - X0}" height="2" fill="url(#q1-${lower})"/>`
    dither += `<rect x="${X0}" y="${y - 2}" width="${X1 - X0}" height="2" fill="url(#q2-${lower})"/>`
    dither += `<rect x="${X0}" y="${y}" width="${X1 - X0}" height="2" fill="url(#q1-${upper})"/>`
  })

  return ink.toString() + dither
}

const stars = (): string => {
  const rnd = seeded(7)
  const still = new Ink().order('sd', 'sb', 'st')
  const twinkling = [new Ink(), new Ink(), new Ink(), new Ink()]

  for (let i = 0; i < 120; i += 1) {
    const x = Math.floor(rnd() * W)
    const y = Math.floor(rnd() * 132) - TB
    const near = Math.hypot(x - MOON.x, y - MOON.y) < MOON.r + 10
    const roll = rnd()

    if (near || (y > 96 && x < 120)) {
      continue
    }
    const cls = roll < 0.66 ? 'sd' : roll < 0.93 ? 'sb' : 'st'
    const ink = rnd() < 0.3 ? twinkling[i % 4] ?? still : still
    ink.r(cls, x, y)
  }
  // The sky past the frame, from its own seed so the stars in the frame stay put.
  const far = seeded(9)

  for (let i = 0; i < 120; i += 1) {
    const x = X0 + Math.floor(far() * (X1 - X0))
    const y = Y0 + Math.floor(far() * (120 - Y0))
    const roll = far()

    if (x >= 0 && x < W && y >= -TB) {
      continue
    }
    still.r(roll < 0.7 ? 'sd' : roll < 0.95 ? 'sb' : 'st', x, y)
  }
  // A few bright four-point stars.
  for (const [x, y] of [
    [44, 8],
    [178, 20],
    [238, -4],
    [352, 74],
    [128, 52],
    [-96, 30],
    [-40, -40],
    [430, 12],
    [470, 88],
    [200, -56],
  ] as const) {
    const ink = twinkling[(x + y) % 4] ?? still
    ink.r('st', x, y).r('sb', x - 1, y).r('sb', x + 1, y).r('sb', x, y - 1).r('sb', x, y + 1)
  }

  return still.toString() + twinkling.map((ink, i) => `<g class="tw${i + 1}">${ink.toString()}</g>`).join('')
}

// ── Land ─────────────────────────────────────────────────────────────────────

/** A ridge line in 2-pixel columns, the faces turned to the moon rim-lit. */
const ridge = (top: (x: number) => number, body: string, rim: string, bottom: number): string => {
  const ink = new Ink()
  // The body as one stepped outline: a column a rect would cost five times the characters.
  let d = `M${X0} ${bottom}`

  for (let x = X0; x < X1; x += 2) {
    const y = Math.round(top(x))
    const nextY = Math.round(top(x + 2))
    d += `V${y}h2`

    if (nextY >= y) {
      ink.r(rim, x, y, 2, 1)
    }
  }

  return `<path class="${body}" d="${d}V${bottom}z"/>${ink.toString()}`
}

const PINE_S = [
  '...a...',
  '...ab..',
  '..aab..',
  '...ab..',
  '..aaab.',
  '.aaaab.',
  '...ab..',
  '..aaab.',
  '.aaaaab',
  'aaaaaab',
  '...a...',
]
const PINE_L = [
  '....a....',
  '....ab...',
  '...aab...',
  '....ab...',
  '...aaab..',
  '..aaaab..',
  '....ab...',
  '...aaab..',
  '..aaaaab.',
  '.aaaaaab.',
  '...aaab..',
  '..aaaaab.',
  '.aaaaaaab',
  'aaaaaaaab',
  '....a....',
]

export const DEFS = `<defs>${PATTERNS}<g id="pn-s">${sprite(new Ink(), PINE_S, { a: 'f3', b: 'f3r' }, 0, 0).toString()}</g><g id="pn-l">${sprite(new Ink(), PINE_L, { a: 'f3', b: 'f3r' }, 0, 0).toString()}</g></defs>`

const forest = (): string => {
  const rnd = seeded(11)
  const floor = new Ink()
  let trees = ''

  for (let x = 100; x < 330; x += 2) {
    const y = 158 + Math.round(2 * Math.sin(x / 9) + rnd())
    floor.r('f3', x, y, 2, 166 - y)
  }
  for (let i = 0; i < 34; i += 1) {
    const x = 98 + Math.floor(rnd() * 232)
    const isLarge = rnd() < 0.45
    const base = 160 + Math.floor(rnd() * 5)
    trees += isLarge ? `<use href="#pn-l" x="${x}" y="${base - 15}"/>` : `<use href="#pn-s" x="${x}" y="${base - 11}"/>`
  }
  // The far shore past the frame, from its own seed.
  const more = seeded(13)

  for (let x = X0; x < X1; x += 2) {
    if (x >= 100 && x < 330) {
      continue
    }
    const y = 158 + Math.round(2 * Math.sin(x / 9) + more())
    floor.r('f3', x, y, 2, 166 - y)
  }
  for (let i = 0; i < 30; i += 1) {
    const x = more() < 0.5 ? X0 + Math.floor(more() * (96 - X0)) : 384 + Math.floor(more() * (X1 - 384))
    const isLarge = more() < 0.45
    const base = 160 + Math.floor(more() * 5)
    trees += isLarge ? `<use href="#pn-l" x="${x}" y="${base - 15}"/>` : `<use href="#pn-s" x="${x}" y="${base - 11}"/>`
  }
  // Tall pines behind the cabin and the ledge.
  for (const [x, y] of [
    [96, 112],
    [104, 118],
    [-2, 116],
    [368, 136],
    [378, 140],
  ] as const) {
    trees += `<use href="#pn-l" x="${x}" y="${y}"/>`
  }

  return trees + floor.toString()
}

const lake = (): string => {
  const rnd = seeded(23)
  const ink = new Ink().order('l0', 'l1', 'l2')
  ink.r('l0', X0, 164, X1 - X0, Y1 - 164)
  ink.r('l2', 100, 165, 230, 1)

  for (let i = 0; i < 70; i += 1) {
    const x = Math.floor(rnd() * W)
    const y = 167 + Math.floor(rnd() * 48)
    ink.r(rnd() < 0.8 ? 'l1' : 'l2', x, y, 2 + Math.floor(rnd() * 6), 1)
  }
  const far = seeded(29)

  for (let i = 0; i < 90; i += 1) {
    const x = X0 + Math.floor(far() * (X1 - X0))
    const y = 167 + Math.floor(far() * (Y1 - 167))
    const w = 2 + Math.floor(far() * 6)

    if (y >= H || x < -8 || x >= W) {
      ink.r(far() < 0.8 ? 'l1' : 'l2', x, y, w, 1)
    }
  }
  // The moon on the water: two shimmering frames of short strokes, sparser with depth.
  const a = new Ink().order('rfd', 'rf')
  const b = new Ink().order('rfd', 'rf')

  for (let y = 167; y < Y1; y += 3) {
    const spread = 3 + Math.floor((y - 167) / 6)

    for (const ink of [a, b]) {
      const w = 1 + Math.floor(rnd() * 4)
      const x = MOON.x + Math.round((rnd() - 0.5) * spread * 2) - Math.floor(w / 2)
      ink.r(rnd() < 0.3 && y < 190 ? 'rf' : 'rfd', x, y + (ink === a ? 0 : 1), w, 1)
    }
  }

  return `${ink.toString()}<g class="rfa">${a.toString()}</g><g class="rfb">${b.toString()}</g>`
}

const boardwalk = (): string => {
  const ink = new Ink().order('w1', 'w2', 'w0', 'l1')

  ink.r('w2', 112, GY, 212, 1).r('w1', 112, GY + 1, 212, 2).r('w0', 112, GY + 3, 212, 1)
  for (let x = 116; x < 322; x += 7) {
    ink.r('w0', x, GY + 1, 1, 2)
  }
  for (let x = 124; x < 322; x += 22) {
    ink.r('w1', x, GY + 4, 2, 7).r('w0', x + 1, GY + 4, 1, 7).r('l1', x - 1, GY + 12, 4, 1).r('l1', x, GY + 14, 2, 1)
  }

  return ink.toString()
}

// ── Rocks ────────────────────────────────────────────────────────────────────

/** Where the lake meets the rocks, level with the ripples at the boardwalk's posts. */
const WATERLINE = GY + 14

/** A boulder: centre, half-width, half-height. */
type Boulder = readonly [number, number, number, number]

// Few boulder shapes, each drawn once in <defs> and placed with <use>: half the characters.
const RX = [3, 4, 5, 6, 8, 10] as const
const RY = [2, 3, 4, 6] as const
const nearest = (v: number, steps: readonly number[]): number =>
  steps.reduce((best, s) => (Math.abs(s - v) < Math.abs(best - v) ? s : best), steps[0] ?? v)

/**
 * A heap of boulders from x0 to x1 under a floor at `top`, back row then front
 * row so the front covers the back, overlapping: mostly round stones, now and
 * then a flat slab or a big one, smaller and lower toward the ends so the heap
 * slopes into the lake.
 */
const heap = (seed: number, x0: number, x1: number, top: number, big: number): Boulder[] => {
  const rnd = seeded(seed)
  const out: Boulder[] = []

  for (const [dy, start] of [
    [4, 1],
    [9, -5],
  ] as const) {
    for (let x = x0 + start; x < x1; ) {
      const taper = Math.min(x - x0, x1 - x) < 14 ? 2 : 0
      const kind = rnd()
      const isSlab = kind < 0.18
      const isBig = kind > 0.86 && taper === 0
      const rx = nearest(Math.max(3, (isSlab ? 10 : isBig ? big : 4 + Math.floor(rnd() * 3)) - taper), RX)
      const ry = nearest(Math.max(2, (isSlab ? 2 : isBig ? 6 : 3 + Math.floor(rnd() * 2)) - (taper > 0 ? 1 : 0)), RY)
      out.push([x + rx, top + dy + Math.floor(rnd() * 3) - 1 + taper - (isBig ? 2 : 0), rx, ry])
      x += 2 * rx - 3 + Math.floor(rnd() * 2)
    }
  }

  return out
}

const half = (dy: number, r: number, rr: number): number => Math.round(r * Math.sqrt(Math.max(0, 1 - (dy / rr) ** 2)))

/** One boulder shape, centred on 0,0, lit by the moon from the upper right: outline, shadow lower left, rim and glint. */
const boulderDef = (rx: number, ry: number): string => {
  const ink = new Ink().order('pbo', 'pb1', 'pb0', 'pb2', 'pb3')

  for (let y = -ry - 1; y <= ry + 1; y += 1) {
    const outline = half(y, rx + 1, ry + 1)

    if (outline > 0) {
      ink.r('pbo', -outline, y, 2 * outline + 1, 1)
    }
    const hw = half(y, rx, ry)

    if (hw === 0 || Math.abs(y) > ry) {
      continue
    }
    const dy = y / ry
    const width = 2 * hw + 1
    const shade = Math.max(1, Math.round(hw * (0.5 + Math.max(0, dy) * 0.9)))
    ink.r('pb1', -hw, y, width, 1).r('pb0', -hw, y, Math.min(width, shade), 1)

    if (dy < 0.3) {
      const lit = dy <= -0.5 ? Math.max(2, Math.round(width * 0.5)) : 1
      ink.r('pb2', hw + 1 - lit, y, lit, 1)
    }
  }
  ink.r('pb3', Math.max(1, Math.round(rx * 0.35)), -ry + 1, 2, 1)

  return `<g id="b${rx}-${ry}">${ink.toString()}</g>`
}

/**
 * A heap drawn: a dark mass of rock behind, so the gaps between boulders read as
 * crevices, the boulders over it, a little moss on a few crowns, and the water
 * over all that sinks below the surface, edged with foam.
 */
// The shapes the piles use, laid out once in <defs> after the land.
const shapes = new Set<string>()

const pile = (boulders: readonly Boulder[], seed: number): string => {
  const rnd = seeded(seed)
  const mass = new Ink()
  const moss = new Ink().order('ms', 'ms1')
  let uses = ''
  let minX = Infinity
  let maxX = -Infinity
  let bottom = WATERLINE

  // The mass: on each row, from the leftmost boulder to the rightmost.
  for (let y = Math.min(...boulders.map(([, cy, , ry]) => cy - ry)); y < WATERLINE; y += 1) {
    const spans = boulders.map(([cx, cy, rx, ry]) => [cx, half(y - cy, rx, ry), Math.abs(y - cy) <= ry] as const).filter(([, hw, isIn]) => isIn && hw > 0)

    if (spans.length > 0) {
      const left = Math.min(...spans.map(([cx, hw]) => cx - hw))
      const right = Math.max(...spans.map(([cx, hw]) => cx + hw))
      mass.r('pb0', left, y, right - left + 1, 1)
      minX = Math.min(minX, left)
      maxX = Math.max(maxX, right + 1)
    }
  }
  for (const [cx, cy, rx, ry] of boulders) {
    shapes.add(`${rx}-${ry}`)
    uses += `<use href="#b${rx}-${ry}" x="${cx}" y="${cy}"/>`
    bottom = Math.max(bottom, cy + ry + 2)

    if (cy - ry < WATERLINE - 1 && rnd() < 0.22) {
      // A thin patch of moss, rarely a sprig.
      const w = Math.max(2, Math.round(rx * 0.7))
      moss.r('ms', cx - Math.floor(w / 2) + 1, cy - ry, w, 1)

      if (rnd() < 0.4) {
        moss.r('ms1', cx + 1, cy - ry - 1, 1, 1)
      }
    }
  }
  // Under the surface the rock is lost in the dark water; a broken line of foam where they meet.
  const water = new Ink().order('l0', 'pb0', 'l2', 'rfd')
  water.r('pb0', minX + 1, WATERLINE, maxX - minX - 2, 2).r('l0', minX - 2, WATERLINE + 2, maxX - minX + 4, bottom - WATERLINE)

  for (let x = minX - 2; x < maxX + 2; x += 1) {
    if (rnd() < 0.55) {
      water.r('l2', x, WATERLINE, 1, 1)
    }
  }
  water.r('rfd', Math.min(maxX, W) - 6, WATERLINE, 3, 1).r('rfd', Math.min(maxX, W) - 15, WATERLINE + 1, 2, 1)

  return `${mass.toString()}${uses}${moss.toString()}${water.toString()}`
}

/** A small tuft of grass, three blades, its foot at x, y. */
const tuft = (ink: Ink, x: number, y: number): Ink => ink.r('ms', x - 1, y, 5, 1).r('ms1', x, y - 2, 1, 2).r('ms1', x + 1, y - 3, 1, 3).r('ms', x + 2, y - 2, 1, 2)

/** The islet the cabin stands on: a big stone heaped on the left, half in the water, and a pebble or two in front. */
const islet = (): string =>
  pile([[-15, GY + 8, 10, 6], ...heap(37, -22, 134, GY + 3, 8), [125, GY + 13, 4, 2], [8, GY + 13, 3, 2]], 31) +
  tuft(tuft(new Ink().order('ms', 'ms1'), -18, GY + 2), 127, GY + 9).toString()

// ── The cabin ────────────────────────────────────────────────────────────────

const books = (ink: Ink, rnd: () => number, x0: number, x1: number, floorY: number): void => {
  const colors = ['b1', 'b2', 'b3', 'b4', 'b5']
  let x = x0

  while (x < x1) {
    const w = rnd() < 0.7 ? 1 : 2
    const h = 5 + Math.floor(rnd() * 4)

    if (rnd() < 0.12) {
      x += 2
      continue
    }
    ink.r(colors[Math.floor(rnd() * colors.length)] ?? 'b1', x, floorY - h, Math.min(w, x1 - x), h)
    x += w
  }
}

const cabin = (): string => {
  const rnd = seeded(31)
  const back = new Ink().order('i1', 'i0')

  // Back wall: warm boards in the lamplight.
  back.r('i1', 6, 127, 104, GY - 127)
  for (let y = 132; y < GY; y += 6) {
    back.r('i0', 6, y, 104, 1)
  }
  for (const x of [24, 52, 81]) {
    back.r('i0', x, 127, 1, GY - 127)
  }
  // The lamp's warm pool, two soft rings.
  const glow =
    `<g class="gw1">${disc(new Ink(), 'gl', 77, 158, 30).toString()}</g>` +
    `<g class="gw2">${disc(new Ink(), 'gl', 77, 158, 15).toString()}${disc(new Ink(), 'gl', 91, 154, 9).toString()}</g>`

  const things = new Ink().order('i0', 'i2', 'i3', 'i4', 'w0', 'w2', 's3', 'sb', 'bd', 'cr1', 'cr0', 'c2', 'y2', 'y1', 'y0')

  // Window over the drawers, the night outside.
  things.r('w2', 84, 133, 14, 14).r('s3', 85, 134, 12, 12).r('w2', 90, 134, 1, 12).r('w2', 85, 139, 12, 1).r('sb', 87, 136).r('sb', 94, 142).r('i3', 83, 147, 16, 1)
  // The board on the wall, where the context and the model are chalked up.
  things.r('i3', 54, 129, 28, 21).r('bd', 55, 130, 26, 19)
  // Bookshelf.
  things.r('i0', 29, 134, 17, GY - 134).r('i3', 28, 133, 19, 2).r('i3', 28, 134, 1, GY - 134).r('i3', 46, 134, 1, GY - 134)
  for (const y of [145, 156, 167]) {
    things.r('i3', 29, y, 17, 1).r('i4', 29, y, 17, 1)
  }
  const shelf = new Ink()
  books(shelf, rnd, 29, 46, 145)
  books(shelf, rnd, 29, 46, 156)
  books(shelf, rnd, 29, 46, 167)
  books(shelf, rnd, 29, 46, GY)
  // Desk, keyboard and screen.
  things.r('i4', 54, 165, 28, 1).r('i3', 54, 166, 28, 1).r('i3', 55, 167, 2, 11).r('i3', 79, 167, 2, 11).r('i3', 70, 167, 9, 4).r('y1', 74, 168)
  things.r('cr0', 62, 151, 13, 13).r('cr1', 74, 151, 1, 13).r('cr1', 62, 163, 13, 1).r('cr1', 66, 164, 6, 1).r('c2', 64, 153, 9, 8)
  things.r('cr0', 56, 164, 7, 1)
  // Desk lamp.
  things.r('w0', 77, 164, 4, 1).r('w0', 79, 159, 1, 5).r('y2', 75, 155, 6, 1).r('y1', 74, 156, 7, 2).r('y0', 76, 158, 3, 1)
  // Drawers with a lantern on top.
  things.r('i3', 85, 160, 13, GY - 160).r('i4', 85, 160, 13, 1).r('i2', 85, 166, 13, 1).r('i2', 85, 172, 13, 1)
  things.r('y1', 91, 163).r('y1', 91, 169).r('y1', 91, 175)
  things.r('w0', 89, 152, 5, 1).r('w0', 89, 153, 1, 6).r('w0', 93, 153, 1, 6).r('y0', 90, 153, 3, 6).r('w0', 89, 159, 5, 1).r('w0', 91, 150, 1, 2)

  // Armchair, with a mug on the arm.
  const chair = sprite(
    new Ink(),
    [
      '...cccccccccccccccc...',
      '..chhhhhhhhhhhhhhhcc..',
      '..chcccccccccccccccc..',
      '..chcccccccccccccccc..',
      '..chcccccccccccccccc..',
      '..chcccccccccccccccc..',
      '..chcccccccccccccccc..',
      'hhhhhcccccccccccchhhhh',
      'ccccchhhhhhhhhhhhccccc',
      'cccccccccccccccccccccc',
      'cccccccccccccccccccccc',
      'cccccccccccccccccccccc',
      'cccccccccccccccccccccc',
      'dddddddddddddddddddddd',
      'dddddddddddddddddddddd',
      '.w..................w.',
      '.w..................w.',
    ],
    { c: 'ch0', h: 'ch1', d: 'ch2', w: 'w0' },
    7,
    161,
  )
  chair.r('kp', 26, 165, 2, 2).r('kp', 28, 165).r('cr1', 26, 167, 2, 1)

  // Frame: posts, the beam and the floor's edge, a stone footing.
  const frame = new Ink().order('w1', 'w0', 'w3', 'w2', 'rk1', 'rk0', 'f4')
  frame.r('w2', 0, GY, 116, 1).r('w1', 0, GY + 1, 116, 2)
  frame.r('w1', 2, 122, 5, GY - 122).r('w0', 6, 127, 1, GY - 127)
  frame.r('w1', 108, 122, 6, GY - 122).r('w0', 108, 127, 1, GY - 127).r('w3', 113, 122, 1, GY - 122)
  frame.r('w1', 0, 121, 116, 6).r('w0', 0, 126, 116, 1).r('w3', 0, 121, 116, 1)

  // Roof, rim-lit on the side that faces the moon, and the chimney.
  const roof = new Ink().order('r0', 'r1', 'r2', 'w0', 'rk1', 'rk0', 'rk2')
  for (let y = 92; y < 121; y += 1) {
    const hw = (y - 92) * 2 + 2
    const left = Math.max(-4, 58 - hw)
    const right = Math.min(120, 58 + hw)
    roof.r(y % 3 === 0 ? 'r1' : 'r0', left, y, right - left, 1).r('r2', right - 2, y, 2, 1)
  }
  roof.r('w0', -4, 120, 124, 1)
  roof.r('rk1', 84, 96, 8, 11).r('rk0', 85, 99, 2, 1).r('rk0', 89, 102, 2, 1).r('rk0', 86, 105, 2, 1).r('rk2', 91, 96, 1, 11).r('w0', 83, 94, 10, 2)

  // String lights under the eave, four groups that twinkle out of step.
  const wire = new Ink()
  const bulbs = [new Ink(), new Ink(), new Ink(), new Ink()]

  for (let x = 4; x < 112; x += 1) {
    const sag = Math.round(2 * Math.abs(Math.sin((Math.PI * (x - 4)) / 36)))
    wire.r('w0', x, 127 + sag)

    if (x % 6 === 1) {
      bulbs[(x / 6) % 4 | 0]?.r(x % 12 === 1 ? 'y0' : 'y1', x, 128 + sag, 1, 2)
    }
  }

  return [
    islet(),
    back.toString(),
    glow,
    things.toString(),
    shelf.toString(),
    chair.toString(),
    frame.toString(),
    roof.toString(),
    wire.toString(),
    bulbs.map((ink, i) => `<g class="lt${i + 1}">${ink.toString()}</g>`).join(''),
  ].join('')
}

// ── The ledge ────────────────────────────────────────────────────────────────

const ledge = (): string => {
  const rnd = seeded(43)
  // A heap of boulders under a flat top the shed, the mast and the scope stand on,
  // bigger past the frame where only wide windows see them.
  const rocks = pile([...heap(41, 310, 386, GY + 3, 9), ...heap(43, 380, X1 + 6, GY + 3, 11)], 47)
  const top = new Ink().order('rk1', 'rk2', 'ms', 'ms1')
  top.r('rk1', 317, GY + 1, X1 - 317, 2).r('rk2', 319, GY, X1 - 319, 1).r('rk1', 316, GY + 2, 2, 1)

  // Moss in a few thin patches, two tufts of grass.
  for (let x = 326; x < X1; x += 18 + Math.floor(rnd() * 22)) {
    top.r('ms', x, GY, 2 + Math.floor(rnd() * 4), 1)
  }
  tuft(tuft(top, 319, GY), 428, GY)

  // Pines along the rock past the frame, where agents come in.
  const pines = [[398, 's'], [414, 'l'], [441, 's'], [466, 'l'], [489, 's'], [508, 'l']]
    .map(([x, size]) => (size === 'l' ? `<use href="#pn-l" x="${x}" y="${GY - 15}"/>` : `<use href="#pn-s" x="${x}" y="${GY - 11}"/>`))
    .join('')

  const shed = new Ink().order('w1', 'w0', 'w3', 'r0', 'r2', 'sh', 'cr1', 'y0', 'y1')
  shed.r('w1', 324, 156, 23, GY - 156)
  for (let x = 327; x < 346; x += 4) {
    shed.r('w0', x, 157, 1, GY - 157)
  }
  shed.r('w3', 346, 156, 1, GY - 156)
  shed.r('r0', 321, 152, 29, 4).r('r2', 321, 152, 29, 1).r('r2', 349, 152, 1, 4).r('w0', 321, 156, 29, 1)
  shed.r('sh', 329, 161, 12, GY - 161).r('w0', 328, 160, 14, 1)
  // The rack inside the door.
  shed.r('cr1', 331, 163, 8, 1).r('cr1', 331, 168, 8, 1).r('cr1', 331, 173, 8, 1)
  // A little lamp over the door.
  shed.r('y1', 334, 158, 2, 1).r('y0', 334, 159, 2, 1)

  const mast = new Ink().order('gw', 'mt', 'w0')
  line(mast, 'gw', 356, 101, 349, GY - 1)
  line(mast, 'gw', 356, 101, 366, GY - 1)
  mast.r('mt', 354, 99, 1, GY - 99).r('mt', 357, 99, 1, GY - 99)
  for (let y = 101; y < GY; y += 4) {
    mast.r('mt', 355, y, 1, 1).r('mt', 356, y + 2, 1, 1)
  }
  mast.r('w0', 353, 98, 6, 1)

  const scope = new Ink().order('w0', 'br1', 'br0', 'br2', 'c0')
  line(scope, 'w0', 373, 165, 368, GY - 1)
  line(scope, 'w0', 373, 165, 378, GY - 1)
  scope.r('w0', 373, 165, 1, GY - 165)
  // The tube, three pixels thick, lit along its top, aimed at the stars.
  line(scope, 'w0', 368, 165, 381, 152, 3)
  line(scope, 'br1', 369, 165, 381, 153, 2)
  line(scope, 'br0', 369, 164, 381, 152, 1)
  line(scope, 'br2', 371, 162, 379, 154, 1)
  scope.r('w0', 381, 150, 3, 4).r('br1', 382, 151, 2, 2).r('c0', 383, 151).r('w0', 366, 165, 3, 2).r('w0', 371, 164, 4, 2)

  return rocks + top.toString() + pines + shed.toString() + mast.toString() + scope.toString()
}

// ── Clouds and fireflies, which drift ────────────────────────────────────────

const CLOUD = [
  '........bbbbb...........',
  '.....bbbaaaaabb.........',
  '...bbaaaaaaaaaab..bbb...',
  '..baaaaaaaaaaaaabbaaab..',
  '.baaaaaaaaaaaaaaaaaaaab.',
  'caaaaaaaaaaaaaaaaaaaaaac',
  '.cccccccccccccccccccccc.',
]

export const cloud = (x: number, y: number): string => sprite(new Ink(), CLOUD, { a: 'cl1', b: 'cl2', c: 'cl0' }, x, y).toString()

const drifting = (): string =>
  `<g class="cd1">${cloud(150, 18)}</g><g class="cd2">${cloud(30, 64)}${cloud(48, 60)}</g>` +
  [
    [150, 150],
    [196, 140],
    [242, 156],
    [276, 146],
    [128, 132],
  ]
    .map(([x, y], i) => `<g class="ff${(i % 3) + 1}"><path class="ff" d="M${x} ${y}h1v1h-1z"/></g>`)
    .join('')

// ── Assembled, in depth order ────────────────────────────────────────────────

const farTop = (x: number): number => 112 - 9 * Math.sin(x / 41 + 0.6) - 5 * Math.sin(x / 17 + 1.3) - 3 * Math.abs(Math.sin(x / 7.1))
const nearTop = (x: number): number => 140 - 5 * Math.sin(x / 27 + 2.1) - 3 * Math.sin(x / 11.3)

/** Everything behind the moon. */
export const SKY = sky() + stars()

/** Everything in front of the moon but behind Claude. */
export const LAND = [
  drifting(),
  ridge(farTop, 'f1', 'f1r', 170),
  ridge(nearTop, 'f2', 'f2r', 170),
  forest(),
  lake(),
  boardwalk(),
  cabin(),
  ledge(),
].join('')

/** The boulder shapes the piles placed, defined once. */
export const ROCK_DEFS = `<defs>${[...shapes].map(s => boulderDef(...(s.split('-').map(Number) as [number, number]))).join('')}</defs>`
