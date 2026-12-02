// What happens in the scene, as plain data: where Claude is going, what it does,
// how full the context is. Pure functions, so they test without the engine.

import type { Act, Agent, AgentKind, Mover, PipeTask, SkillKind, World } from '../types'

export type { Act, Agent, AgentKind, Mover, PipeTask, SkillKind, World }

/** Where Claude stands for each act, in art pixels along the ground line. */
export const STATION: Readonly<Record<Act, number>> = {
  rest: 18,
  sleep: 18,
  read: 38,
  write: 51,
  think: 51,
  search: 90,
  bash: 336,
  mcp: 350,
  web: 364,
}

/** Walking speed, art pixels a second. */
export const SPEED = 38
/** Idle this long after a turn and Claude nods off in the armchair. */
export const SLEEP_MS = 3 * 60_000

export const initial = (now: number): World => ({
  act: 'rest',
  x: STATION.rest,
  fromX: STATION.rest,
  departAt: now,
  arriveAt: now,
  isWalking: false,
  tools: [],
  isTurn: false,
  lastAt: now,
  ctx: null,
  model: '',
  isCompacting: false,
  compacts: 0,
  starAt: 0,
  agents: [],
  skill: null,
  skillAt: 0,
  pipeline: [],
})

/** A walker's x at `now`, partway along a walk. */
export const xAt = (m: Mover, now: number): number => {
  if (now >= m.arriveAt || m.arriveAt <= m.departAt) {
    return m.x
  }
  const t = (now - m.departAt) / (m.arriveAt - m.departAt)

  return Math.round(m.fromX + (m.x - m.fromX) * Math.max(0, t))
}

/** Starts a walk to `to` from wherever the walker stands now. */
const walk = <M extends Mover>(m: M, to: number, now: number, speed: number): M => {
  const from = xAt(m, now)

  if (to === from) {
    return { ...m, x: to, fromX: to, departAt: now, arriveAt: now, isWalking: false }
  }

  return { ...m, x: to, fromX: from, departAt: now, arriveAt: now + Math.round((Math.abs(to - from) / speed) * 1000), isWalking: true }
}

/** Sends Claude to the station of `act`, from wherever it stands now. */
export const goTo = (w: World, act: Act, now: number): World =>
  w.act === act && w.x === STATION[act] ? w : { ...walk(w, STATION[act], now, SPEED), act }

// Bookkeeping tools of the app and the session: Claude does not get up for them.
const IGNORED = /^(ToolSearch|advisor|mcp__ccd_|mcp__orchestre-guard__|mcp__plugin-authoring__)/

/** The act a tool sends Claude to, or null for one it ignores. */
export const actOf = (tool: string): Act | null => {
  if (IGNORED.test(tool)) {
    return null
  }
  if (/^(Read|NotebookRead)$/.test(tool)) {
    return 'read'
  }
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) {
    return 'write'
  }
  if (/^(Grep|Glob|LS|LSP)$/.test(tool)) {
    return 'search'
  }
  if (/^(Bash|PowerShell|Monitor|BashOutput|KillShell|TaskStop)$/.test(tool)) {
    return 'bash'
  }
  if (/^(WebSearch|WebFetch)$|^mcp__(Claude_Browser|claude-in-chrome|plugin_playwright)/.test(tool)) {
    return 'web'
  }
  if (tool.startsWith('mcp__')) {
    return 'mcp'
  }

  return 'think'
}

/** A Bash command that commits or pushes sets off a shooting star. */
export const isLaunch = (command: string | undefined): boolean => /\bgit\s+(commit|push)\b/.test(command ?? '')

export const toolStarted = (w: World, id: string, tool: string, command: string | undefined, now: number): World => {
  const act = actOf(tool)
  const moved = act === null ? w : goTo(w, act, now)

  return {
    ...moved,
    tools: [...moved.tools.filter(one => one !== id), id],
    lastAt: now,
    starAt: isLaunch(command) ? now : moved.starAt,
  }
}

export const toolFinished = (w: World, id: string, now: number): World =>
  w.tools.includes(id) ? { ...w, tools: w.tools.filter(one => one !== id), lastAt: now } : w

export const turnStarted = (w: World, now: number): World => {
  const started = { ...w, isTurn: true, lastAt: now }

  return w.act === 'rest' || w.act === 'sleep' ? goTo(started, 'think', now) : started
}

export const turnEnded = (w: World, now: number): World => goTo({ ...w, isTurn: false, tools: [], lastAt: now }, 'rest', now)

export const compactStarted = (w: World, now: number): World => ({ ...w, isCompacting: true, lastAt: now })

export const compactEnded = (w: World): World =>
  w.isCompacting ? { ...w, isCompacting: false, compacts: w.compacts + 1, ctx: w.ctx === null ? null : Math.min(w.ctx, 15) } : w

export const setCtx = (w: World, ctx: number | undefined): World => {
  const v = ctx === undefined ? null : Math.max(0, Math.min(100, Math.round(ctx)))

  return v === w.ctx ? w : { ...w, ctx: v }
}

export const setModel = (w: World, model: string): World => (model === w.model ? w : { ...w, model })

// ── Subagents ────────────────────────────────────────────────────────────────

/** At most this many agents on the scene; more stay off it. */
export const MAX_AGENTS = 6
export const AGENT_SPEED = 46
/** Past the right edge of the widest window the scene fills (art.ts X1), where agents come in and go. */
export const GATE_X = 536
/** An agent between tools this long walks back to its spot. */
export const AGENT_IDLE_MS = 20_000
/** An agent heard nothing from this long is shown out. */
export const AGENT_LOST_MS = 15 * 60_000

const SLOT_OFFSET = [14, -14, 24, -24, 32, -32]

/** Its spot on the boardwalk, between jobs. */
export const homeX = (slot: number): number => 146 + slot * 28

const targetX = (a: Agent, act: Act | 'idle'): number =>
  act === 'idle' ? homeX(a.slot) : Math.max(8, Math.min(380, STATION[act] + (SLOT_OFFSET[a.slot] ?? 0)))

/** The look an agent type gets. */
export const kindOf = (subagentType: string): AgentKind => {
  const t = subagentType.toLowerCase()

  if (t === 'fork') {
    return 'fork'
  }
  if (/explor/.test(t)) {
    return 'explore'
  }
  if (/worker|builder|implement/.test(t)) {
    return 'worker'
  }
  if (/audit|secur|review|pentest/.test(t)) {
    return 'audit'
  }
  if (/^plan|architect/.test(t)) {
    return 'plan'
  }
  if (/web|fetch|research|search/.test(t)) {
    return 'web'
  }
  if (/guide|docs|claude-code/.test(t)) {
    return 'guide'
  }

  return 'generic'
}

const withAgent = (w: World, id: string, fn: (a: Agent) => Agent): World => {
  const i = w.agents.findIndex(a => a.id === id)
  const a = w.agents[i]

  return a === undefined ? w : { ...w, agents: w.agents.map((one, j) => (j === i ? fn(a) : one)) }
}

/** A new agent walks in from the right to its spot. */
export const spawned = (w: World, id: string, subagentType: string, now: number): World => {
  if (w.agents.length >= MAX_AGENTS || w.agents.some(a => a.id === id)) {
    return w
  }
  const used = new Set(w.agents.map(a => a.slot))
  const slot = [0, 1, 2, 3, 4, 5].find(s => !used.has(s)) ?? 0
  const base: Agent = {
    id,
    kind: kindOf(subagentType),
    slot,
    act: 'idle',
    tools: [],
    lastAt: now,
    isLeaving: false,
    x: GATE_X,
    fromX: GATE_X,
    departAt: now,
    arriveAt: now,
    isWalking: false,
  }

  return { ...w, agents: [...w.agents, walk(base, homeX(slot), now, AGENT_SPEED)] }
}

export const agentTool = (w: World, id: string, toolId: string, tool: string, now: number): World =>
  withAgent(w, id, a => {
    if (a.isLeaving) {
      return a
    }
    const act = actOf(tool)
    const moved = act === null || (a.act === act && !a.isWalking) ? a : { ...walk(a, targetX(a, act), now, AGENT_SPEED), act }

    return { ...moved, tools: [...moved.tools.filter(t => t !== toolId), toolId], lastAt: now }
  })

export const agentToolDone = (w: World, id: string, toolId: string, now: number): World =>
  withAgent(w, id, a => (a.tools.includes(toolId) ? { ...a, tools: a.tools.filter(t => t !== toolId), lastAt: now } : a))

/** Its report is in: the agent walks off the scene. */
export const agentLeft = (w: World, id: string, now: number): World =>
  withAgent(w, id, a => (a.isLeaving ? a : { ...walk(a, GATE_X, now, AGENT_SPEED), act: 'idle', tools: [], isLeaving: true }))

const tickAgent = (a: Agent, now: number): Agent => {
  let next = a

  if (next.isWalking && now >= next.arriveAt) {
    next = { ...next, isWalking: false, fromX: next.x }
  }
  if (!next.isLeaving && !next.isWalking && next.act !== 'idle' && next.tools.length === 0 && now - next.lastAt >= AGENT_IDLE_MS) {
    next = { ...walk(next, homeX(next.slot), now, AGENT_SPEED), act: 'idle' }
  }
  if (!next.isLeaving && now - next.lastAt >= AGENT_LOST_MS) {
    next = { ...walk(next, GATE_X, now, AGENT_SPEED), act: 'idle', isLeaving: true }
  }

  return next
}

/** Once a second: ends walks that have arrived, lets an idle Claude fall asleep, sees agents out. */
export const tick = (w: World, now: number): World => {
  let next = w

  if (next.isWalking && now >= next.arriveAt) {
    next = { ...next, isWalking: false, fromX: next.x }
  }
  if (!next.isTurn && next.act === 'rest' && !next.isWalking && now - next.lastAt >= SLEEP_MS) {
    next = { ...next, act: 'sleep' }
  }
  if (next.skill !== null && !next.isTurn && now - next.lastAt >= SKILL_LINGER_MS) {
    next = { ...next, skill: null }
  }
  if (next.agents.length > 0) {
    const agents = next.agents.map(a => tickAgent(a, now)).filter(a => !(a.isLeaving && !a.isWalking))
    const isSame = agents.length === next.agents.length && agents.every((a, i) => a === next.agents[i])

    if (!isSame) {
      next = { ...next, agents }
    }
  }

  return next
}

// ── Skills ───────────────────────────────────────────────────────────────────

/** A skill's animation lingers this long after the turn that ran it. */
export const SKILL_LINGER_MS = 15_000

/** The animation a skill gets, from its name (`plugin:name` reads as `name`). */
export const skillKind = (skill: string): SkillKind => {
  const s = (skill.split(':').pop() ?? skill).toLowerCase()
  const kinds: readonly (readonly [SkillKind, RegExp])[] = [
    ['orchestre', /orchestr|pipeline/],
    ['refresh', /refresh|sync|update/],
    ['today', /today|etat|morning|task/],
    ['bilan', /bilan|memory|consolidate|recap|^ctx$|hmg/],
    ['deploy', /deploy|ship|release/],
    ['infra', /infra|media|maintenance|status/],
    ['security', /secur|pentest|audit|review|check/],
    ['finance', /financ|achat|budget/],
    ['prof', /prof|docs|learn|explain/],
  ]

  return kinds.find(([, re]) => re.test(s))?.[0] ?? 'other'
}

export const skillStarted = (w: World, skill: string, now: number): World => ({ ...w, skill, skillAt: now, lastAt: now })

// ── The /orchestre pipeline ──────────────────────────────────────────────────

/** At most this many tasks become stars; a bigger graph shows its first ones. */
export const MAX_TASKS = 14

/**
 * pipeline_graph's input, checked: it comes from a tool call, so anything not a
 * list of { id, deps } is dropped. Tasks done before keep their state.
 */
export const pipelineSet = (w: World, raw: unknown): World => {
  if (!Array.isArray(raw)) {
    return w
  }
  const before = new Map(w.pipeline.map(t => [t.id, t.state]))
  const tasks: PipeTask[] = raw
    .filter((t): t is { id: string; deps?: unknown } => typeof t === 'object' && t !== null && typeof (t as { id?: unknown }).id === 'string')
    .slice(0, MAX_TASKS)
    .map(t => ({
      id: t.id,
      deps: Array.isArray(t.deps) ? t.deps.filter((d): d is string => typeof d === 'string') : [],
      state: before.get(t.id) ?? 'todo',
    }))

  return { ...w, pipeline: tasks }
}

const setTask = (w: World, id: unknown, state: PipeTask['state']): World =>
  typeof id === 'string' && w.pipeline.some(t => t.id === id)
    ? { ...w, pipeline: w.pipeline.map(t => (t.id === id && t.state !== 'done' ? { ...t, state } : t)) }
    : w

export const pipelineStart = (w: World, id: unknown): World => setTask(w, id, 'run')
export const pipelineDone = (w: World, id: unknown): World => setTask(w, id, 'done')

/** Each task's depth: its longest chain of dependencies, cycles cut. */
export const depths = (tasks: readonly PipeTask[]): Map<string, number> => {
  const byId = new Map(tasks.map(t => [t.id, t]))
  const memo = new Map<string, number>()
  const depth = (id: string, seen: ReadonlySet<string>): number => {
    const known = memo.get(id)

    if (known !== undefined) {
      return known
    }
    const deps = (byId.get(id)?.deps ?? []).filter(d => d !== id && byId.has(d) && !seen.has(d))
    const d = deps.length === 0 ? 0 : 1 + Math.max(...deps.map(dep => depth(dep, new Set([...seen, id]))))
    memo.set(id, d)

    return d
  }
  tasks.forEach(t => depth(t.id, new Set()))

  return memo
}

/** "claude-opus-5-5" → "OPUS". */
export const modelLabel = (model: string): string => (/(opus|sonnet|haiku|fable)/i.exec(model)?.[1] ?? '').toUpperCase()
