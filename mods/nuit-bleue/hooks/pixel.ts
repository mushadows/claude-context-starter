// Pixel helpers: every pixel run is a rectangle in a path, one path per color
// class, so a whole layer costs a few paths rather than thousands of rects.

/** Rectangles grouped by class; classes paint in the order they were first used. */
export class Ink {
  private readonly byClass = new Map<string, string>()

  r(cls: string, x: number, y: number, w = 1, h = 1): this {
    if (w > 0 && h > 0) {
      this.byClass.set(cls, `${this.byClass.get(cls) ?? ''}M${x} ${y}h${w}v${h}h${-w}z`)
    }

    return this
  }

  /** Reserves a class's place in the paint order before its first rect. */
  order(...classes: string[]): this {
    for (const cls of classes) {
      if (!this.byClass.has(cls)) {
        this.byClass.set(cls, '')
      }
    }

    return this
  }

  toString(): string {
    let out = ''

    for (const [cls, d] of this.byClass) {
      if (d !== '') {
        out += `<path class="${cls}" d="${d}"/>`
      }
    }

    return out
  }
}

/** Rows of characters to rects; `key` maps a character to its class, in paint order. */
export const sprite = (ink: Ink, rows: readonly string[], key: Readonly<Record<string, string>>, ox: number, oy: number): Ink => {
  ink.order(...Object.values(key))
  rows.forEach((row, y) => {
    let x = 0

    while (x < row.length) {
      const ch = row.charAt(x)
      let w = 1

      while (row.charAt(x + w) === ch) {
        w += 1
      }
      const cls = key[ch]

      if (cls !== undefined) {
        ink.r(cls, ox + x, oy + y, w, 1)
      }
      x += w
    }
  })

  return ink
}

/** A filled pixel disc of radius `r` centred on (cx, cy). */
export const disc = (ink: Ink, cls: string, cx: number, cy: number, r: number): Ink => {
  for (let dy = -r; dy <= r; dy += 1) {
    const hw = Math.round(Math.sqrt(r * r - dy * dy))
    ink.r(cls, cx - hw, cy + dy, hw * 2 + 1, 1)
  }

  return ink
}

/** A stepped line from (x0, y0) to (x1, y1), `t` pixels thick. */
export const line = (ink: Ink, cls: string, x0: number, y0: number, x1: number, y1: number, t = 1): Ink => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))

  for (let i = 0; i <= n; i += 1) {
    const x = Math.round(x0 + ((x1 - x0) * i) / Math.max(1, n))
    const y = Math.round(y0 + ((y1 - y0) * i) / Math.max(1, n))
    ink.r(cls, x, y, t, t)
  }

  return ink
}

/** A small seeded generator, so the art is the same on every draw. */
export const seeded = (seed: number): (() => number) => {
  let a = seed >>> 0

  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// A 3x5 pixel font of my own: digits, a few signs, A to Z.
const GLYPHS: Readonly<Record<string, string>> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
  E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
  I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100',
  Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111',
  '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
  '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010',
  '8': '111101111101111', '9': '111101111001110', '%': '101001010100101', '-': '000000111000000',
  '.': '000000000000010', '/': '001001010100100', ' ': '000000000000000',
}

/** Width in pixels of `s`, one blank column between glyphs. */
export const textWidth = (s: string): number => Math.max(0, s.length * 4 - 1)

/** Draws `s` in the pixel font, top-left at (x, y). */
export const text = (ink: Ink, cls: string, s: string, x: number, y: number): Ink => {
  ;[...s.toUpperCase()].forEach((ch, i) => {
    const glyph = GLYPHS[ch] ?? GLYPHS['-'] ?? ''

    for (let p = 0; p < glyph.length; p += 1) {
      if (glyph.charAt(p) === '1') {
        ink.r(cls, x + i * 4 + (p % 3), y + Math.floor(p / 3))
      }
    }
  })

  return ink
}
