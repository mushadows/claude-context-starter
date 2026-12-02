// One small animation per family of skills, drawn over the scene while a skill
// runs: light, a few hundred characters each, and in phase with the clock so a
// redraw does not restart them.

import { GY } from './art'
import { Ink, line } from './pixel'
import type { PipeTask, SkillKind } from './world'
import { depths } from './world'

const KEYFRAMES = [
  // Shown for most of the loop, out of step by the element's delay.
  '@keyframes kc{0%,14%{opacity:0}15%,88%{opacity:1}89%,100%{opacity:0}}',
  // A light that passes round a ring.
  '@keyframes rc{0%,15%{opacity:1}16%,100%{opacity:0}}',
  // A shooting star now and then.
  '@keyframes sl{0%{transform:translate(0,0);opacity:1}25%{transform:translate(-80px,26px);opacity:0}100%{transform:translate(-80px,26px);opacity:0}}',
  // Up, off the top, then back on the pad.
  '@keyframes rk{0%,20%{transform:translateY(0)}75%{transform:translateY(-200px)}76%,100%{transform:translateY(0)}}',
  '@keyframes cn{0%{transform:translate(0,0);opacity:0}12%{opacity:1}100%{transform:translate(3px,-22px);opacity:0}}',
  '@keyframes bm{0%,100%{transform:rotate(-18deg)}50%{transform:rotate(26deg)}}',
  '@keyframes fl{0%,100%{transform:translate(0,0)}25%{transform:translate(9px,-5px)}50%{transform:translate(2px,-10px)}75%{transform:translate(-7px,-4px)}}',
].join('')

/** An animation that keeps its phase across redraws: `delay` shifts this element in its loop. */
const run = (kf: string, ms: number, timing: string, since: number, delay = 0): string =>
  `animation:${kf} ${ms}ms ${timing} -${(since + delay) % ms}ms infinite`

const g = (style: string, body: string): string => `<g style="${style}">${body}</g>`

/** /orchestre: a constellation drawn star by star, then let go. */
const constellation = (since: number): string => {
  const stars = [
    [12, 14],
    [36, 30],
    [62, 16],
    [92, 36],
    [74, 58],
    [40, 54],
  ] as const
  const edges = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 1],
  ] as const
  let out = ''

  edges.forEach(([a, b], i) => {
    const [x0, y0] = stars[a]
    const [x1, y1] = stars[b]
    out += g(run('kc', 7000, 'steps(1,end)', since, 7000 - i * 600), line(new Ink(), 'sd', x0, y0, x1, y1).toString())
  })
  stars.forEach(([x, y], i) => {
    const ink = new Ink().order('sb', 'st').r('st', x, y).r('sb', x - 1, y).r('sb', x + 1, y).r('sb', x, y - 1).r('sb', x, y + 1)
    out += g(run('kc', 7000, 'steps(1,end)', since, 7300 - i * 600), ink.toString())
  })

  return out
}

/** /refresh: a faint circular arrow above the roof, a bright firefly running round it with a short trail. */
const ring = (since: number): string => {
  const [cx, cy, r, n] = [58, 70, 11, 16]
  const track = new Ink()
  let out = ''

  for (let i = 0; i < n - 2; i += 1) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2
    const [x, y] = [Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a))]
    track.r('sd', x, y)
    out += g(run('rc', 1800, 'steps(1,end)', since, 1800 - i * (1800 / n)), new Ink().r('ff', x, y).toString())
  }
  // The arrowhead where the circle stops short.
  const tip = new Ink().r('ff', cx - 3, cy - r - 2).r('ff', cx - 2, cy - r - 1).r('ff', cx - 3, cy - r).r('ff', cx - 2, cy - r + 1).r('ff', cx - 3, cy - r + 2)

  return track.toString() + out + tip.toString()
}

/** /today: a note pinned by the window, its lines ticked off one by one. */
const note = (since: number): string => {
  const paper = new Ink().order('mw', 'sd', 'rd').r('mw', 100, 131, 7, 11).r('rd', 103, 130, 1, 1)
  let out = paper.toString()

  for (let i = 0; i < 3; i += 1) {
    out += new Ink().r('sd', 103, 133 + i * 3, 3, 1).toString()
    out += g(run('kc', 6000, 'steps(1,end)', since, 6000 - i * 1200), new Ink().r('gn', 101, 133 + i * 3, 1, 1).toString())
  }

  return out
}

/** /bilan: an open notebook glowing on the desk, and a shooting star now and then. */
const notebook = (since: number): string => {
  const book = new Ink().order('b5', 'w0', 'y0').r('b5', 76, 163, 3, 2).r('b5', 80, 163, 3, 2).r('w0', 79, 163, 1, 2).r('y0', 77, 162, 5, 1)
  const star = new Ink().order('sd', 'sb', 'st').r('st', 250, 12, 2, 1).r('sb', 252, 11, 4, 1).r('sd', 256, 10, 6, 1)

  return (
    book.toString() +
    g(`${run('tw', 2400, 'steps(1,end)', since)}`, new Ink().r('gl', 75, 160, 9, 1).toString()) +
    g(run('sl', 5000, 'steps(20,end)', since), star.toString()) +
    g(run('sl', 5000, 'steps(20,end)', since, 2300), star.toString().replace(/M(\d+) (\d+)/g, (_: string, x: string, y: string) => `M${Number(x) - 70} ${Number(y) + 16}`))
  )
}

/** /deploy: a little rocket takes off from a pad at the end of the boardwalk, again and again. */
const rocket = (since: number): string => {
  const x = 302
  const pad = new Ink().order('w0', 'mt').r('w0', x - 3, GY - 1, 9, 1).r('mt', x - 2, GY - 3, 1, 2).r('mt', x + 4, GY - 3, 1, 2)
  const body = new Ink()
    .order('sb', 'rd', 'c0', 'y0', 'y1')
    .r('rd', x + 1, GY - 12, 1, 1)
    .r('sb', x, GY - 11, 3, 6)
    .r('c0', x + 1, GY - 9, 1, 1)
    .r('rd', x - 1, GY - 6, 1, 2)
    .r('rd', x + 3, GY - 6, 1, 2)
  const flame = new Ink().order('y0', 'y1').r('y0', x, GY - 5, 3, 1).r('y1', x + 1, GY - 4, 1, 2)

  return pad.toString() + g(run('rk', 6000, 'cubic-bezier(.5,0,1,.5)', since), body.toString() + g(run('fa', 200, 'steps(1,end)', since), flame.toString()))
}

/** /infra-status, /media-check: the rack runs a chase of lights, the mast beacon flashes green. */
const servers = (since: number): string => {
  let out = ''

  for (let i = 0; i < 9; i += 1) {
    out += g(run('rc', 900, 'steps(1,end)', since, 900 - i * 100), new Ink().r(i % 3 === 2 ? 'y0' : 'gn', 333 + (i % 3) * 2, 165 + Math.floor(i / 3) * 5).toString())
  }

  return out + g(run('fa', 600, 'steps(1,end)', since), new Ink().r('gn', 355, 95, 2, 2).toString())
}

/** /security-audit, /pentest-self: a searchlight from the mast sweeps the lake. */
const searchlight = (since: number): string =>
  `<g style="transform-origin:356px 97px;${run('bm', 7000, 'ease-in-out', since)}"><path class="mw" style="fill-opacity:.1" d="M356 97L268 180L300 184z"/></g>` +
  new Ink().r('mw', 355, 96, 2, 2).toString()

/** /finance: coins rise from the desk, glinting. */
const coins = (since: number): string =>
  [0, 1, 2]
    .map(i => g(run('cn', 2700, 'steps(9,end)', since, 2700 - i * 900), new Ink().order('y0', 'y1').r('y0', 77 + i * 2, 158, 2, 2).r('y1', 78 + i * 2, 159, 1, 1).toString()))
    .join('') +
  // The little stack they come from, on the desk by the lamp.
  new Ink().order('y1', 'y0').r('y1', 77, 163, 4, 1).r('y0', 77, 162, 4, 1).r('y1', 78, 161, 3, 1).toString()

/** /prof: an easel on the boardwalk, chalk lines appearing on its board. */
const chalkboard = (since: number): string => {
  const easel = new Ink().order('w1', 'pb0', 'w0').r('w1', 122, 163, 1, 15).r('w1', 140, 163, 1, 15).r('pb0', 120, 160, 23, 12).r('w0', 120, 172, 23, 1)
  let out = easel.toString()

  for (let i = 0; i < 3; i += 1) {
    out += g(run('kc', 6000, 'steps(1,end)', since, 6000 - i * 1500), new Ink().r('sb', 123, 162 + i * 3, 8 + ((i * 7) % 9), 1).toString())
  }

  return out
}

const FIREFLY_COLORS = ['gn', 'y0', 'kp', 'c0', 'ff', 'rd'] as const

/** Any other skill: a firefly of its own color circling above Claude. */
const firefly = (skill: string, since: number, x: number): string => {
  const color = FIREFLY_COLORS[[...skill].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 997, 7) % FIREFLY_COLORS.length] ?? 'ff'

  return g(run('fl', 4000, 'steps(16,end)', since), new Ink().r(color, x + 6, GY - 20, 2, 2).r(color, x + 5, GY - 19, 1, 1).toString())
}

/**
 * The /orchestre pipeline as a constellation: one star a task, laid out left to
 * right by depth, a line from each dependency. A task to do is a faint dot, one
 * running twinkles, one done shines; a line between two done tasks lights up.
 */
export const pipelineScene = (tasks: readonly PipeTask[], now: number): string => {
  if (tasks.length === 0) {
    return ''
  }
  const depth = depths(tasks)
  const cols = Math.max(...tasks.map(t => depth.get(t.id) ?? 0)) + 1
  const pos = new Map<string, readonly [number, number]>()

  for (let c = 0; c < cols; c += 1) {
    const column = tasks.filter(t => (depth.get(t.id) ?? 0) === c)
    // Over the cabin, off to the left: the conversation sits over the middle of the window.
    const x = cols === 1 ? 58 : Math.round(8 + (c * 102) / (cols - 1))
    column.forEach((t, i) => {
      // A little jitter so the column reads as stars, not a grid.
      const jitter = ((t.id.length * 7 + i * 5) % 7) - 3
      pos.set(t.id, [x + jitter, Math.round(4 + ((i + 0.5) * 64) / column.length)])
    })
  }
  const state = new Map(tasks.map(t => [t.id, t.state]))
  const dim = new Ink()
  const lit = new Ink()

  for (const t of tasks) {
    const to = pos.get(t.id)

    for (const d of t.deps) {
      const from = pos.get(d)

      if (from !== undefined && to !== undefined) {
        line(state.get(d) === 'done' && t.state === 'done' ? lit : dim, state.get(d) === 'done' && t.state === 'done' ? 'sb' : 'sd', from[0], from[1], to[0], to[1])
      }
    }
  }
  let out = `<g style="opacity:.55">${dim.toString()}</g>${lit.toString()}`

  tasks.forEach((t, i) => {
    const [x, y] = pos.get(t.id) ?? [0, 0]

    if (t.state === 'todo') {
      out += new Ink().r('sd', x, y, 2, 2).toString()

      return
    }
    const star = new Ink().order('sb', 'st').r('st', x, y, 2, 2).r('sb', x - 1, y, 1, 2).r('sb', x + 2, y, 1, 2).r('sb', x, y - 1, 2, 1).r('sb', x, y + 2, 2, 1)
    out += t.state === 'run' ? g(run('tw', 900, 'steps(1,end)', now, i * 170), star.toString()) : star.toString()
  })

  return out
}

/** The animation of `skill`, started at `skillAt`; empty when none runs. */
export const skillScene = (skill: string | null, kind: SkillKind, skillAt: number, now: number, claudeX: number): string => {
  if (skill === null) {
    return ''
  }
  const since = Math.max(0, now - skillAt)
  const draw: Readonly<Record<SkillKind, () => string>> = {
    orchestre: () => constellation(since),
    refresh: () => ring(since),
    today: () => note(since),
    bilan: () => notebook(since),
    deploy: () => rocket(since),
    infra: () => servers(since),
    security: () => searchlight(since),
    finance: () => coins(since),
    prof: () => chalkboard(since),
    other: () => firefly(skill, since, claudeX),
  }

  return `<style>${KEYFRAMES}</style>${draw[kind]()}`
}
