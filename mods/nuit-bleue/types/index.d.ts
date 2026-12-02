/** What Claude is doing, and so where it stands. */
export type Act = 'rest' | 'sleep' | 'read' | 'write' | 'think' | 'search' | 'bash' | 'mcp' | 'web'

/** The skill families the scene tells apart, each with its own animation. */
export type SkillKind = 'orchestre' | 'refresh' | 'today' | 'bilan' | 'deploy' | 'infra' | 'security' | 'finance' | 'prof' | 'other'

/** A task of the /orchestre pipeline, as orchestre-guard's tools set it: a star in the sky. */
export type PipeTask = { id: string; deps: string[]; state: 'todo' | 'run' | 'done' }

/** Someone who walks: where they are headed, and where and when the walk started. */
export type Mover = {
  x: number
  fromX: number
  departAt: number
  arriveAt: number
  isWalking: boolean
}

/** The kinds of subagent the scene tells apart, each with its own look. */
export type AgentKind = 'explore' | 'worker' | 'audit' | 'plan' | 'web' | 'guide' | 'fork' | 'generic'

/** A subagent on the scene: it walks in, works at the stations its tools need, then leaves. */
export type Agent = Mover & {
  id: string
  kind: AgentKind
  /** Its place among the agents on the scene, 0 to 5, so they stand apart. */
  slot: number
  /** A station, or 'idle' at its spot on the boardwalk. */
  act: Act | 'idle'
  tools: string[]
  lastAt: number
  isLeaving: boolean
}

/** Everything the scene draws from, written by events and the tick. */
export type World = Mover & {
  act: Act
  /** Claude's own tool calls still running. */
  tools: string[]
  isTurn: boolean
  lastAt: number
  /** Context fill, 0 to 100; null before the first answer. */
  ctx: number | null
  model: string
  isCompacting: boolean
  compacts: number
  /** When the last shooting star (a commit or a push) set off. */
  starAt: number
  agents: Agent[]
  /** The skill running, as typed or called (`deploy`), and since when; null when none. */
  skill: string | null
  skillAt: number
  /** The /orchestre task graph, empty when no pipeline runs. */
  pipeline: PipeTask[]
}

declare module 'claude-code' {
  interface PluginState {
    'nuit-bleue': { world: Shaped<World> }
  }
}
