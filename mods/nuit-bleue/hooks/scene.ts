// The live layer of "Nuit bleue": the moon as the context gauge, the board,
// Claude at its station or on its way, and what each station does while used.

import { pipelineScene, skillScene } from './skills'
import { CSS_COLORS, DEFS, GY, H, LAND, MOON, PAL, ROCK_DEFS, SKY, TB, W, cloud } from './art'
import { Ink, disc, sprite, text } from './pixel'
import type { Act, Agent, AgentKind, Mover, World } from './world'
import { STATION, modelLabel, skillKind, xAt } from './world'

// ── Claude ───────────────────────────────────────────────────────────────────

/** Claude facing right: a coral sprite with a night cap. Legs are added per pose. */
const BODY = [
  '......ooo...',
  '....oonnno..',
  '..oonnnnnno.',
  '.opnnnnnnnno',
  '.oowwwwwwwwo',
  '.okhkkkkkkko',
  '.okkkkkekeko',
  '.okkkkkkkkko',
  '.okkkkkkkkso',
  '..okkkkksso.',
  '...oooooooo.',
]
const SLEEPY = BODY.map((row, i) => (i === 6 ? '.okkkkksksko' : row))
const KEY = { k: 'k0', h: 'k2', s: 'k1', e: 'ke', n: 'kn', p: 'kp', w: 'kp', l: 'k1', o: 'ke', a: 'k0', b: 'b1', c: 'kp', y: 'y0', d: 'w0' }

const LEGS = {
  stand: ['....l...l...', '....o...o...'],
  walkA: ['...l....l...', '..o......o..'],
  walkB: ['....l..l....', '.....oo.....'],
}
/** Rows from the top of the cap to the soles. */
const TALL = BODY.length + 2

const flip = (rows: readonly string[]): string[] => rows.map(row => [...row].reverse().join(''))

/**
 * Draws rows at (x, y), the body's left edge, mirrored when facing left: what is
 * held past the body's `width` then hangs off its left side instead.
 */
const mirrored = (rows: readonly string[], key: Readonly<Record<string, string>>, width: number, x: number, y: number, isLeft: boolean): string => {
  const wide = Math.max(width, ...rows.map(row => row.length))
  const even = rows.map(row => row.padEnd(wide, '.'))

  return sprite(new Ink(), isLeft ? flip(even) : even, key, isLeft ? x - (wide - width) : x, y).toString()
}

const draw = (rows: readonly string[], x: number, y: number, isLeft: boolean): string => mirrored(rows, KEY, 12, x, y, isLeft)

// Extra columns to the right of the body for what is held, per pose.
const pad = (rows: readonly string[], extra: Readonly<Record<number, string>>): string[] =>
  rows.map((row, i) => row + (extra[i] ?? ''))

const standing = (body: readonly string[]): string[] => [...body, ...LEGS.stand]

// ── Loops that keep their phase across redraws ───────────────────────────────

type Loop = readonly [cls: string, keyframes: string, ms: number, timing: string]

const LOOPS: readonly Loop[] = [
  ['tw1', 'tw', 3300, 'steps(1,end)'],
  ['tw2', 'tw', 4900, 'steps(1,end)'],
  ['tw3', 'tw', 6100, 'steps(1,end)'],
  ['tw4', 'tw', 7700, 'steps(1,end)'],
  ['lt1', 'tw', 2600, 'steps(1,end)'],
  ['lt2', 'tw', 3500, 'steps(1,end)'],
  ['lt3', 'tw', 4300, 'steps(1,end)'],
  ['lt4', 'tw', 5200, 'steps(1,end)'],
  ['rfa', 'sw', 1800, 'steps(1,end)'],
  ['rfb', 'sx', 1800, 'steps(1,end)'],
  ['cd1', 'd1', 180000, 'steps(90,end)'],
  ['cd2', 'd2', 240000, 'steps(120,end)'],
  ['ff1', 'f1', 9000, 'steps(18,end)'],
  ['ff2', 'f2', 11000, 'steps(22,end)'],
  ['ff3', 'f3', 13000, 'steps(26,end)'],
  ['sm1', 'sm', 4200, 'steps(12,end)'],
  ['sm2', 'sm', 4200, 'steps(12,end)'],
  ['sm3', 'sm', 4200, 'steps(12,end)'],
  ['fa', 'fa', 700, 'steps(1,end)'],
  ['fb', 'fb', 700, 'steps(1,end)'],
  ['sa', 'fa', 1400, 'steps(1,end)'],
  ['sb2', 'fb', 1400, 'steps(1,end)'],
  ['bob', 'bo', 2400, 'steps(1,end)'],
  ['scr', 'sc', 2400, 'steps(6,end)'],
  ['ld1', 'tw', 900, 'steps(1,end)'],
  ['ld2', 'tw', 1300, 'steps(1,end)'],
  ['ld3', 'tw', 1700, 'steps(1,end)'],
  ['mst', 'bl', 2400, 'steps(1,end)'],
  ['msf', 'bl', 700, 'steps(1,end)'],
  ['ar1', 'ar', 1500, 'steps(1,end)'],
  ['ar2', 'ar', 1500, 'steps(1,end)'],
  ['ar3', 'ar', 1500, 'steps(1,end)'],
  ['zz1', 'zz', 3600, 'steps(12,end)'],
  ['zz2', 'zz', 3600, 'steps(12,end)'],
  ['st1', 'sm', 3000, 'steps(10,end)'],
  ['dt1', 'dt', 1800, 'steps(1,end)'],
  ['dt2', 'dt', 1800, 'steps(1,end)'],
  ['dt3', 'dt', 1800, 'steps(1,end)'],
  ['gl1', 'gf', 5000, 'steps(1,end)'],
  ['pt', 'pt', 8000, 'steps(16,end)'],
]

// Offsets inside a loop, so the members of a group run out of step.
const OFFSET: Readonly<Record<string, number>> = { sm2: 1400, sm3: 2800, ar2: 500, ar3: 1000, zz2: 1800, dt2: 600, dt3: 1200 }

const KEYFRAMES = [
  '@keyframes tw{0%,100%{opacity:1}50%{opacity:.3}}',
  '@keyframes sw{0%,49%{opacity:1}50%,100%{opacity:0}}',
  '@keyframes sx{0%,49%{opacity:0}50%,100%{opacity:1}}',
  '@keyframes fa{0%,49%{opacity:1}50%,100%{opacity:0}}',
  '@keyframes fb{0%,49%{opacity:0}50%,100%{opacity:1}}',
  '@keyframes d1{0%{transform:translateX(0)}50%{transform:translateX(90px)}100%{transform:translateX(0)}}',
  '@keyframes d2{0%{transform:translateX(0)}50%{transform:translateX(-120px)}100%{transform:translateX(0)}}',
  '@keyframes f1{0%,100%{transform:translate(0,0)}25%{transform:translate(4px,-3px)}50%{transform:translate(9px,1px)}75%{transform:translate(4px,4px)}}',
  '@keyframes f2{0%,100%{transform:translate(0,0)}33%{transform:translate(-6px,-4px)}66%{transform:translate(-2px,3px)}}',
  '@keyframes f3{0%,100%{transform:translate(0,0)}50%{transform:translate(7px,-5px)}}',
  '@keyframes sm{0%{transform:translate(0,0);opacity:.75}100%{transform:translate(7px,-20px);opacity:0}}',
  '@keyframes bo{0%,49%{transform:translateY(0)}50%,100%{transform:translateY(1px)}}',
  '@keyframes sc{0%{transform:translateY(0)}100%{transform:translateY(-6px)}}',
  '@keyframes bl{0%,55%{opacity:1}56%,100%{opacity:.15}}',
  '@keyframes ar{0%,32%{opacity:1}33%,100%{opacity:0}}',
  '@keyframes zz{0%{transform:translate(0,0);opacity:0}15%{opacity:1}100%{transform:translate(8px,-16px);opacity:0}}',
  '@keyframes dt{0%,32%{opacity:.25}33%,66%{opacity:1}67%,100%{opacity:.25}}',
  '@keyframes ss{0%{transform:translate(0,0);opacity:1}100%{transform:translate(-90px,30px);opacity:0}}',
  '@keyframes pt{0%,100%{transform:translateX(0)}50%{transform:translateX(-10px)}}',
  '@keyframes gf{0%,90%{opacity:1}91%,94%{opacity:.8}95%,100%{opacity:1}}',
].join('')

const STATIC_CSS = `${CSS_COLORS}${KEYFRAMES}.gw1{fill-opacity:.06}.gw2{fill-opacity:.08}.gw1,.gw2{animation:gf 5s steps(1,end) infinite}.cs{fill-opacity:.08}`

const loopCss = (now: number): string =>
  LOOPS.map(([cls, kf, ms, timing]) => `.${cls}{animation:${kf} ${ms}ms ${timing} -${(now + (OFFSET[cls] ?? 0)) % ms}ms infinite}`).join('')

// ── The moon: the context gauge ──────────────────────────────────────────────

/** Lit share of the disc: a thin crescent when the context is empty, full at 100 %. */
export const litOf = (ctx: number | null): number => 0.12 + 0.88 * Math.min(1, Math.max(0, (ctx ?? 0) / 100))

const moon = (ctx: number | null, isCompacting: boolean): string => {
  const { x: cx, y: cy, r } = MOON
  const isWarm = (ctx ?? 0) >= 70
  const lit = isWarm ? 'mw' : 'm0'
  const crater = isWarm ? 'mw1' : 'm1'
  const f = litOf(ctx)
  // A dithered halo: a checkered outer ring, then a solid inner one under the disc.
  const halo = `<g fill="url(#q2-mh)">${disc(new Ink(), 'hl', cx, cy, r + 5).toString().replace(' class="hl"', '')}</g>${disc(new Ink(), 'mh', cx, cy, r + 2).toString()}`
  const disk = new Ink().order('m2', lit, crater)

  for (let dy = -r; dy <= r; dy += 1) {
    const hw = Math.round(Math.sqrt(r * r - dy * dy))
    // The terminator: lit from the right, its edge an ellipse that sweeps left as f grows.
    const edge = Math.round(hw * (1 - 2 * f))
    disk.r('m2', cx - hw, cy + dy, hw * 2 + 1, 1)
    disk.r(lit, cx + edge, cy + dy, hw - edge + 1, 1)
  }
  // Craters, kept on the lit side.
  for (const [dx, dy, w] of [
    [3, -5, 3],
    [-2, 2, 2],
    [5, 3, 2],
    [-6, -3, 2],
    [1, 7, 3],
  ] as const) {
    const hw = Math.round(Math.sqrt(r * r - dy * dy))

    if (dx >= Math.round(hw * (1 - 2 * f))) {
      disk.r(crater, cx + dx, cy + dy, w, 1)
    }
  }
  const veil = isCompacting ? `<g style="animation:fb 1200ms steps(3,end) both">${cloud(cx - 14, cy - 4)}${cloud(cx - 4, cy + 2)}</g>` : ''

  return halo + disk.toString() + veil
}

// ── The board on the cabin wall ──────────────────────────────────────────────

const board = (w: World): string => {
  const ink = new Ink().order('sd', 'kp', 'y0', 'rd', 'c0', 'sb')
  const ctx = w.ctx
  const color = ctx === null ? 'sd' : ctx >= 90 ? 'rd' : ctx >= 70 ? 'y0' : 'kp'
  text(ink, color, ctx === null ? '--%' : `${ctx}%`, 57, 132)
  // The skill running, in place of the model while it does.
  // The pipeline's progress, else the skill running, else the model.
  const done = w.pipeline.filter(t => t.state === 'done').length
  const skill = w.skill === null ? '' : (w.skill.split(':').pop() ?? '').replace(/[^a-z0-9]/gi, '').slice(0, 6)
  const label = w.pipeline.length > 0 ? `${done}/${w.pipeline.length}` : skill
  text(ink, label === '' ? 'sb' : 'y0', label || modelLabel(w.model).slice(0, 6) || 'CLAUDE', 57, 139)
  // The gauge under the numbers.
  ink.r('sd', 57, 146, 22, 1)
  ink.r(color === 'kp' ? 'c0' : color, 57, 146, Math.round((22 * (ctx ?? 0)) / 100), 1)

  return ink.toString()
}

// ── Stations at work ─────────────────────────────────────────────────────────

const stations = (active: ReadonlySet<Act>): string => {
  let out = ''
  const on = (act: Act): boolean => active.has(act)

  if (on('write') || on('think')) {
    const screen = new Ink().r('c1', 64, 153, 9, 8)
    const lines = new Ink()

    for (let i = 0; i < 6; i += 1) {
      lines.r('c0', 65, 154 + i * 2, 2 + ((i * 5) % 6), 1)
    }
    out += screen.toString() + `<g class="cs">${disc(new Ink(), 'c0', 68, 157, 12).toString()}</g>`
    // The text scrolls up inside the screen, a second copy following the first.
    const below = lines.toString().replace(/M(\d+) (\d+)/g, (_: string, x: string, y: string) => `M${x} ${Number(y) + 6}`)
    out += on('write') ? `<clipPath id="cp-scr"><rect x="64" y="153" width="9" height="8"/></clipPath><g clip-path="url(#cp-scr)"><g class="scr">${lines.toString()}${below}</g></g>` : ''
  }
  if (on('search')) {
    out += new Ink().r('i4', 82, 166, 4, 5).r('i2', 82, 170, 4, 1).toString()
  }
  // The rack: always ticking, lit up while Claude runs commands.
  const leds = [new Ink(), new Ink(), new Ink()]
  for (let i = 0; i < 9; i += 1) {
    leds[i % 3]?.r(i % 4 === 0 ? 'rd' : 'gn', 332 + (i % 3) * 2, 165 + Math.floor(i / 3) * 5)
  }
  out += leds.map((ink, i) => `<g class="ld${i + 1}">${ink.toString()}</g>`).join('')

  if (on('bash')) {
    out += new Ink().r('c0', 337, 164, 3, 3).r('c1', 337, 167, 3, 1).toString()
    out += `<g class="cs">${new Ink().r('c0', 326, GY - 1, 20, 2).r('c0', 329, 161, 12, 17).toString()}</g>`
  }
  // The mast light, quick while an MCP tool runs, with radio waves.
  out += `<g class="${on('mcp') ? 'msf' : 'mst'}">${new Ink().r('rd', 355, 96, 2, 2).toString()}</g>`
  if (on('mcp')) {
    ;[4, 7, 10].forEach((r, i) => {
      const ink = new Ink()

      for (let dy = -r; dy <= r; dy += 1) {
        const dx = Math.round(Math.sqrt(r * r - dy * dy))

        if (Math.abs(dy) <= r * 0.6) {
          ink.r('c0', 355 - dx, 97 + dy).r('c0', 356 + dx, 97 + dy)
        }
      }
      out += `<g class="ar${i + 1}">${ink.toString()}</g>`
    })
  }
  if (on('web')) {
    out += `<g class="tw1">${new Ink().r('st', 386, 146).r('sb', 385, 146).r('sb', 387, 146).r('sb', 386, 145).r('sb', 386, 147).toString()}</g>`
  }

  return out
}

// ── Walking ──────────────────────────────────────────────────────────────────

const isOnTheWay = (m: Mover, now: number): boolean => m.isWalking && now < m.arriveAt

/** A walker drawn at its destination, slid there from where it set out, legs in two frames. */
const walking = (m: Mover, now: number, tag: string, frameA: string, frameB: string): string => {
  const dur = Math.max(1, m.arriveAt - m.departAt)
  const steps = Math.max(1, Math.abs(m.x - m.fromX))
  const name = `wk${tag}${m.departAt % 1_000_000}`
  const css = `@keyframes ${name}{from{transform:translateX(${m.fromX - m.x}px)}to{transform:translateX(0)}}`

  return `<style>${css}</style><g style="animation:${name} ${dur}ms steps(${steps},end) ${m.departAt - now}ms both"><g class="fa">${frameA}</g><g class="fb">${frameB}</g></g>`
}

// ── Subagents: smaller, each kind with its colors, hat and gear ──────────────

const AGENT_BODY = ['.oooooooo.', 'okkkkkkkko', 'okkkkekeko', 'okkkkkkkko', 'okkkkkkkso', '.okkkkkso.', '..oooooo..']
const AGENT_LEGS = {
  stand: ['...l..l...', '...o..o...'],
  walkA: ['..l...l...', '.o.....o..'],
  walkB: ['...l.l....', '....oo....'],
}
const HAT: Readonly<Record<AgentKind, readonly string[]>> = {
  generic: ['.....oo...', '...oonnoo.', '.pnnnnnnno'],
  fork: ['.....oo...', '...oonnoo.', '.pnnnnnnno'],
  explore: ['...oooo...', '..onnnnoo.', '.onnnnnnyo'],
  worker: ['...oooo...', '..onnnnno.', 'onnnnnnnno'],
  audit: ['..oooooo..', '.onnvnnnno', '.onnnnnnno'],
  plan: ['....oo....', '...onno...', '..onnynno.'],
  web: ['..oooooo..', '.onnnnnnno', '.onggonggo'],
  guide: ['oooooooooo', '.onnnnnnno', '.onnnnnnyo'],
}
const CODE: Readonly<Record<AgentKind, string>> = {
  explore: 'x', worker: 'w', audit: 'a', plan: 'p', web: 'b', guide: 'g', fork: 'f', generic: 'n',
}
/** Rows from the top of the hat to the soles. */
const AGENT_TALL = 3 + AGENT_BODY.length + 2

const agentKey = (kind: AgentKind): Readonly<Record<string, string>> => {
  const c = CODE[kind]

  return {
    k: `a${c}0`, s: `a${c}1`, l: `a${c}1`, a: `a${c}0`, n: `h${c}`, e: 'ke', o: 'ke', p: 'kp', y: 'y0', v: 'kp', g: 'c0',
    d: 'w0', x: 'i3', X: 'i4', z: 'kp', Z: 'b1', q: 'pq', Q: 'pq1', b: 'br0', B: 'br2', u: 'b1', c: 'kp',
  }
}

const drawAgent = (kind: AgentKind, legs: readonly string[], extra: Readonly<Record<number, string>>, x: number, y: number, isLeft: boolean): string => {
  return mirrored(pad([...HAT[kind], ...AGENT_BODY, ...legs], extra), agentKey(kind), 10, x, y, isLeft)
}

/** The gear each kind carries while it waits at its spot, in two frames. */
const IDLE_GEAR: Readonly<Record<AgentKind, readonly [Readonly<Record<number, string>>, Readonly<Record<number, string>>]>> = {
  explore: [{ 5: '.d', 6: 'ay', 7: '.y' }, { 5: 'd.', 6: 'ay', 7: 'y.' }],
  worker: [{ 4: 'xx', 5: 'xX', 6: 'ax' }, { 5: 'xx', 6: 'xX', 7: 'ax' }],
  audit: [{ 4: 'zZ', 5: 'zZ', 6: 'zZ', 7: 'z.' }, { 4: 'zZ', 5: 'zZ', 6: 'zZ', 7: 'z.' }],
  plan: [{ 6: 'qQq', 7: 'aQq' }, { 6: 'qqQ', 7: 'aqQ' }],
  web: [{ 3: '..B', 4: '.b.', 5: 'a..' }, { 3: '..B', 4: '.b.', 5: 'a..' }],
  guide: [{ 6: 'ucu', 7: 'ucu', 8: 'uuu' }, { 6: 'uc.', 7: 'ucc', 8: 'uuu' }],
  fork: [{}, {}],
  generic: [{}, {}],
}

/** The gear for a job at a station, in two frames. */
const JOB_GEAR: Readonly<Partial<Record<Act, readonly [Readonly<Record<number, string>>, Readonly<Record<number, string>>]>>> = {
  write: [{ 6: 'a' }, { 7: 'a' }],
  bash: [{ 6: 'a' }, { 7: 'a' }],
  read: [{ 6: 'ucu', 7: 'ucu', 8: 'uuu' }, { 6: 'uc.', 7: 'ucc', 8: 'uuu' }],
  search: [{ 5: '.d', 6: 'ay', 7: '.y' }, { 5: 'd.', 6: 'ay', 7: 'y.' }],
  web: [{ 3: '..B', 4: '.b.', 5: 'a..' }, { 3: '..B', 4: '.b.', 5: 'a..' }],
  mcp: [{ 4: 'a' }, { 5: 'a' }],
}

const agent = (a: Agent, now: number): string => {
  const top = GY - AGENT_TALL
  const left = a.x - 5

  if (isOnTheWay(a, now)) {
    const isLeft = a.x < a.fromX

    return walking(
      a,
      now,
      a.id.replace(/[^a-z0-9]/gi, '').slice(-6),
      drawAgent(a.kind, AGENT_LEGS.walkA, {}, left, top, isLeft),
      drawAgent(a.kind, AGENT_LEGS.walkB, {}, left, top - 1, isLeft),
    )
  }
  const isLeft = a.act !== 'idle' && a.x > STATION[a.act]
  const gear = a.act === 'idle' ? IDLE_GEAR[a.kind] : JOB_GEAR[a.act] ?? IDLE_GEAR[a.kind]
  const [one, two] = gear
  const pose =
    `<g class="sa">${drawAgent(a.kind, AGENT_LEGS.stand, one, left, top, isLeft)}</g>` +
    `<g class="sb2">${drawAgent(a.kind, AGENT_LEGS.stand, two, left, top, isLeft)}</g>`
  const dots =
    a.act === 'think'
      ? [0, 1, 2].map(i => `<g class="dt${i + 1}">${new Ink().r('kp', a.x + 2 + i * 2, top - 2).toString()}</g>`).join('')
      : ''

  // The audit agent walks its rounds; the others breathe.
  if (a.act === 'idle' && a.kind === 'audit') {
    return `<g class="pt">${pose}</g>`
  }

  return `<g class="bob">${pose}</g>${dots}`
}

// ── Claude, standing, sitting or walking ─────────────────────────────────────

const claude = (w: World, now: number): string => {
  const isLeft = w.isWalking ? w.x < w.fromX : w.act === 'read' || w.act === 'search' || w.act === 'bash'
  const top = GY - TALL
  const left = w.x - 6

  if (isOnTheWay(w, now)) {
    return walking(w, now, 'c', draw([...BODY, ...LEGS.walkA], left, top, isLeft), draw([...BODY, ...LEGS.walkB], left, top - 1, isLeft))
  }
  switch (w.act) {
    case 'rest':
    case 'sleep': {
      // Sunk into the armchair, the cushion hiding the legs.
      const body = draw(w.act === 'sleep' ? SLEEPY : BODY, left, 170 - BODY.length + 1, false)
      const front = new Ink().r('ch1', 12, 170, 13, 1).r('ch0', 12, 171, 13, 3)
      let extra = ''

      if (w.act === 'sleep') {
        const z = (cls: string, x: number, y: number) => `<g class="${cls}">${text(new Ink(), 'sb', 'Z', x, y).toString()}</g>`
        extra = z('zz1', 25, 152) + z('zz2', 29, 149)
      } else {
        extra = `<g class="st1">${new Ink().r('smk', 27, 162).r('smk', 26, 160).toString()}</g>`
      }

      return `<g class="bob">${body}</g>${front.toString()}${extra}`
    }
    case 'read': {
      const open = pad(standing(BODY), { 6: 'bcb', 7: 'bcb', 8: 'bbb' })
      const turning = pad(standing(BODY), { 6: 'bc.', 7: 'bcc', 8: 'bbb' })

      return `<g class="sa">${draw(open, left, top, true)}</g><g class="sb2">${draw(turning, left, top, true)}</g>`
    }
    case 'write':
      return (
        `<g class="fa">${draw(pad(standing(BODY), { 7: 'a' }), left, top, false)}</g>` +
        `<g class="fb">${draw(pad(standing(BODY), { 8: 'a' }), left, top, false)}</g>`
      )
    case 'think': {
      const dots = [0, 1, 2].map(i => `<g class="dt${i + 1}">${new Ink().r('kp', w.x + 3 + i * 2, top - 2).toString()}</g>`).join('')

      return `<g class="bob">${draw(standing(BODY), left, top, false)}</g>${dots}`
    }
    case 'search':
      return (
        `<g class="sa">${draw(pad(standing(BODY), { 6: '.d', 7: 'a.', 8: '.y', 9: '.y' }), left, top, true)}</g>` +
        `<g class="sb2">${draw(pad(standing(BODY), { 6: 'd', 7: 'a', 8: 'y', 9: 'y' }), left, top, true)}</g>`
      )
    case 'bash':
      return (
        `<g class="fa">${draw(pad(standing(BODY), { 7: 'a' }), left, top, true)}</g>` +
        `<g class="fb">${draw(pad(standing(BODY), { 8: 'a' }), left, top, true)}</g>`
      )
    case 'mcp':
      return `<g class="bob">${draw(pad(standing(BODY), { 6: 'a' }), left, top, false)}</g>`
    case 'web':
      return draw(pad(standing(BODY), { 6: 'a' }), left, top, false)
  }
}

/** The whole scene for `now`. */
export const renderNight = (w: World, now: number): string => {
  const active = new Set<Act>()

  if (!isOnTheWay(w, now)) {
    active.add(w.act)
  }
  for (const a of w.agents) {
    if (a.act !== 'idle' && !isOnTheWay(a, now)) {
      active.add(a.act)
    }
  }
  const star =
    w.starAt > 0 && now - w.starAt < 2400
      ? `<g style="animation:ss 1600ms steps(16,end) ${w.starAt - now}ms both">${new Ink().r('st', 190, 10, 2, 1).r('sb', 192, 9, 4, 1).r('sd', 196, 8, 7, 1).toString()}</g>`
      : ''
  const smoke = [1, 2, 3].map(i => `<g class="sm${i}">${new Ink().r('smk', 86, 90, 3, 2).r('smk', 87, 89).toString()}</g>`).join('')

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${-TB} ${W} ${H + TB}" preserveAspectRatio="xMidYMid meet" overflow="visible" style="background:${PAL.s0}" shape-rendering="crispEdges">`,
    `<style>${STATIC_CSS}${loopCss(now)}</style>`,
    DEFS,
    SKY,
    star,
    moon(w.ctx, w.isCompacting),
    LAND,
    ROCK_DEFS,
    smoke,
    board(w),
    stations(active),
    // The real pipeline's sky takes the place of /orchestre's own constellation.
    w.pipeline.length > 0 ? pipelineScene(w.pipeline, now) : '',
    w.pipeline.length > 0 && skillKind(w.skill ?? '') === 'orchestre' ? '' : skillScene(w.skill, skillKind(w.skill ?? ''), w.skillAt, now, w.x),
    w.agents.map(a => agent(a, now)).join(''),
    claude(w, now),
    '</svg>',
  ].join('')
}

/** A sentence for screen readers. */
export const describeNight = (w: World): string => {
  const doing: Readonly<Record<Act, string>> = {
    rest: 'se repose dans le fauteuil',
    sleep: 'dort dans le fauteuil',
    read: 'lit à la bibliothèque',
    write: 'écrit au bureau',
    think: 'réfléchit au bureau',
    search: 'fouille les tiroirs à la lanterne',
    bash: 'travaille à la cabane serveur',
    mcp: "règle l'antenne radio",
    web: 'observe au télescope',
  }
  const ctx = w.ctx === null ? '' : `, contexte à ${w.ctx} %`
  const skill = w.skill === null ? '' : `, skill /${w.skill}`
  const pipe = w.pipeline.length === 0 ? '' : `, pipeline ${w.pipeline.filter(t => t.state === 'done').length} sur ${w.pipeline.length} tâches faites`

  return `Nuit bleue : Claude ${w.isWalking ? 'marche le long du ponton' : doing[w.act]}${ctx}${skill}${pipe}.`
}

export { STATION, xAt }
