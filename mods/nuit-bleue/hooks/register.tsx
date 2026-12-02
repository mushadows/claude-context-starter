// Nuit bleue: a pixel-art night behind the chat. Claude works in a cabin by a
// lake, walks to the station of each tool it runs, and the moon fills with the
// context window.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { describeNight, renderNight } from './scene'
import type { World } from './world'
import {
  agentLeft,
  agentTool,
  agentToolDone,
  compactEnded,
  compactStarted,
  initial,
  pipelineDone,
  pipelineSet,
  pipelineStart,
  setCtx,
  setModel,
  skillStarted,
  spawned,
  tick,
  toolFinished,
  toolStarted,
  turnEnded,
  turnStarted,
} from './world'

const SCENE = 'nuit-bleue'

// Change the shape tag when World's fields change: it declines what an earlier version stored.
const worldAtom = atom({ plugin: 'nuit-bleue', key: 'world' } as const, initial(0), { shape: 'world-4' })

// The app's own colors, in the same night blues, so the chat sits in the scene.
const { theme } = makeColors({
  label: 'Nuit bleue',
  only: 'dark',
  roles: { accent: '#7aa2ff', danger: '#ff6b7d', success: '#7fe0a8', warning: '#ffc46e', pro: '#b39cff' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0a1230',
        'surface-1': '#0e1838',
        'surface-2': '#132045',
        'surface-3': '#132045',
        'text-primary': '#e8eeff',
        'text-secondary': '#b8c4ea',
        'text-muted': '#8c9bcc',
      },
    },
    git: { added: '#7fe0a8', removed: '#ff6b7d', modified: '#ffc46e', merged: '#b39cff' },
  },
})

const LOOK: ThemeSetArgs = {
  colors: theme,
  backdrop: { scene: SCENE, glass: { blur: 2, tint: '#0a1230', opacity: 0.5 } },
}

// One change at a time: events and the tick never race on the state.
let queue: Promise<void> = Promise.resolve()

const change = ($: EngineInterface, fn: (w: World, now: number) => World): Promise<void> => {
  const run = queue
    .then(async () => {
      const now = await $.clock.now()
      const w = await read($, worldAtom)
      const next = fn(w, now)

      if (next !== w) {
        await update($, worldAtom, () => next)
      }
    })
    .catch((error: unknown) => {
      $.ui.log(`nuit-bleue: ${error instanceof Error ? error.message : String(error)}`)
    })
  queue = run

  return run
}

// The app's context meter measures against the compaction window, which can be
// smaller than the model's: re-read it twice a minute, as working it out estimates.
let compactWindow: { tokens: number; readAt: number } | undefined
let ctxReadAt = 0

const readCtx = async ($: EngineInterface, now: number): Promise<number | undefined> => {
  const { context } = await $.session.usage()

  if (context.tokens === undefined) {
    return undefined
  }
  if (compactWindow === undefined || now - compactWindow.readAt >= 30_000) {
    let tokens = context.window

    try {
      tokens = (await $.session.usage({ breakdown: 'summary' })).context.breakdown?.rawMaxTokens ?? context.window
    } catch {
      // no breakdown here: measure against the model's window
    }
    compactWindow = { tokens, readAt: now }
  }

  return compactWindow.tokens > 0 ? (context.tokens / compactWindow.tokens) * 100 : context.percent
}

let isTicking = false

/** Once a second: arrivals and sleep; the context every 3 s in a turn, every 15 s otherwise. */
const everySecond = ($: EngineInterface): void => {
  if (isTicking) {
    return
  }
  isTicking = true
  void (async () => {
    try {
      const now = await $.clock.now()
      const w = await read($, worldAtom)

      if (now - ctxReadAt >= (w.isTurn ? 3000 : 15_000)) {
        ctxReadAt = now
        const ctx = await readCtx($, now)
        await change($, (current, at) => tick(setCtx(current, ctx), at))
      } else {
        await change($, (current, at) => tick(current, at))
      }
    } finally {
      isTicking = false
    }
  })()
}

// Nothing after next may throw there: the catch would run the tool a second time.
const afterPipelineCall = ($: EngineInterface, result: unknown, apply: (w: World) => World): void => {
  try {
    const isRefused = typeof result === 'object' && result !== null && ('deny' in result || ('isError' in result && result.isError === true))

    if (!isRefused) {
      void change($, apply)
    }
  } catch {
    // the scene misses one step of the pipeline; the tool's own answer stands
  }
}
const inputOf = (e: unknown): { tasks?: unknown; id?: unknown } => e as { tasks?: unknown; id?: unknown }

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.theme.set(LOOK)
    const model = await $.session.model()
    await change($, (w, now) => setModel(w.lastAt === 0 ? initial(now) : w, model))
    $.clock.every(1000, () => everySecond($))

    return next(e)
  }).catch(($, e, next) => next(e))

  // orchestre-guard's pipeline tools, read once each call has gone through: the sky follows the task graph.

  on('tool.call', { tool: 'mcp__orchestre-guard__pipeline_graph' }, async ($, e, next) => {
    const result = await next(e)
    afterPipelineCall($, result, w => pipelineSet(w, inputOf(e).tasks))

    return result
  }).catch(($, e, next) => next(e))

  on('tool.call', { tool: 'mcp__orchestre-guard__pipeline_start' }, async ($, e, next) => {
    const result = await next(e)
    afterPipelineCall($, result, w => pipelineStart(w, inputOf(e).id))

    return result
  }).catch(($, e, next) => next(e))

  on('tool.call', { tool: 'mcp__orchestre-guard__pipeline_done' }, async ($, e, next) => {
    const result = await next(e)
    afterPipelineCall($, result, w => pipelineDone(w, inputOf(e).id))

    return result
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    const id = e.tool_use_id
    const who = e.agentId

    // A subagent's call moves that subagent, if it is on the scene.
    if (who !== undefined) {
      void change($, (w, now) => agentTool(w, who, id, e.tool, now))

      try {
        return await next(e)
      } finally {
        void change($, (w, now) => agentToolDone(w, who, id, now))
      }
    }
    const command = e.tool === 'Bash' ? e.command : undefined
    void change($, (w, now) => toolStarted(w, id, e.tool, command, now))

    try {
      return await next(e)
    } finally {
      void change($, (w, now) => toolFinished(w, id, now))
    }
  }).catch(($, e, next) => next(e))

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    const id = 'agentId' in started ? started.agentId : undefined

    if (id !== undefined) {
      void change($, (w, now) => spawned(w, id, e.subagentType, now))
    }

    return started
  }).catch(($, e, next) => next(e))

  on('agent.report', async ($, e, next) => {
    const report = await next(e)
    void change($, (w, now) => agentLeft(w, e.agentId, now))

    return report
  }).catch(($, e, next) => next(e))

  // A skill, typed or called, lights its own animation until a little after the turn.
  on('skill.prompt', ($, e, next) => {
    const skill = e.skill
    void change($, (w, now) => skillStarted(w, skill, now))

    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      const model = await $.session.model()
      void change($, (w, now) => setModel(turnStarted(w, now), model))
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', ($, e, next) => {
    const who = e.agentId

    // A subagent's turn.complete is its answer: it also sees out the workflow agents agent.report skips.
    void change($, (w, now) => (who === undefined ? turnEnded(w, now) : agentLeft(w, who, now)))

    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.compact', async ($, e, next) => {
    if (e.agentId !== undefined || e.trigger === 'precompute') {
      return next(e)
    }
    void change($, (w, now) => compactStarted(w, now))

    try {
      return await next(e)
    } finally {
      void change($, w => compactEnded(w))
    }
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    const isOurs = e.props.plugin === $.plugin.name && e.props.scene === SCENE

    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || !isOurs) {
      return next(e)
    }
    const { Svg } = $.ui.resolve(e)
    const w = await read($, worldAtom)
    const now = await $.clock.now()

    return <Svg source={renderNight(w, now)} alt={describeNight(w)} isInteractive />
  }).catch(($, e, next) => next(e))
}
