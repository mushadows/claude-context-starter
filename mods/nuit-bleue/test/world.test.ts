import { expect, test } from 'claude-code/testing'

import { describeNight, litOf, renderNight } from '../hooks/scene'
import type { Act } from '../hooks/world'
import {
  AGENT_IDLE_MS,
  GATE_X,
  MAX_AGENTS,
  SKILL_LINGER_MS,
  SLEEP_MS,
  agentLeft,
  agentTool,
  agentToolDone,
  homeX,
  kindOf,
  spawned,
  STATION,
  actOf,
  compactEnded,
  compactStarted,
  depths,
  goTo,
  initial,
  isLaunch,
  modelLabel,
  pipelineDone,
  pipelineSet,
  pipelineStart,
  setCtx,
  skillKind,
  skillStarted,
  tick,
  toolFinished,
  toolStarted,
  turnEnded,
  turnStarted,
  xAt,
} from '../hooks/world'

test('tools send Claude to their stations, bookkeeping tools do not', async () => {
  expect(actOf('Read')).toBe('read')
  expect(actOf('Edit')).toBe('write')
  expect(actOf('Grep')).toBe('search')
  expect(actOf('Bash')).toBe('bash')
  expect(actOf('WebFetch')).toBe('web')
  expect(actOf('mcp__claude-in-chrome__navigate')).toBe('web')
  expect(actOf('mcp__33f776ca__get_values')).toBe('mcp')
  expect(actOf('mcp__ccd_turn__update_plan')).toBeNull()
  expect(actOf('ToolSearch')).toBeNull()
})

test('a walk takes time, passes through the middle and ends on the next tick', async () => {
  const w = goTo(initial(0), 'web', 1000)
  expect(w.isWalking).toBe(true)
  expect(w.x).toBe(STATION.web)
  const half = (w.departAt + w.arriveAt) / 2
  expect(Math.abs(xAt(w, half) - (STATION.rest + STATION.web) / 2)).toBeLessThan(2)
  expect(tick(w, w.arriveAt - 1).isWalking).toBe(true)
  expect(tick(w, w.arriveAt).isWalking).toBe(false)
})

test('a new tool mid-walk turns Claude around from where it stands', async () => {
  const w = goTo(initial(0), 'web', 0)
  const mid = (w.departAt + w.arriveAt) / 2
  const back = goTo(w, 'read', mid)
  expect(back.fromX).toBe(xAt(w, mid))
  expect(back.x).toBe(STATION.read)
})

test('a turn: think, work, then back to the armchair, asleep after a while', async () => {
  let w = turnStarted(initial(0), 0)
  expect(w.act).toBe('think')
  w = toolStarted(w, 't1', 'Bash', 'git commit -m x', 100)
  expect(w.act).toBe('bash')
  expect(w.starAt).toBe(100)
  w = toolFinished(w, 't1', 200)
  expect(w.tools).toEqual([])
  w = turnEnded(w, 300)
  expect(w.act).toBe('rest')
  w = tick(w, w.arriveAt)
  expect(tick(w, 300 + SLEEP_MS - 1).act).toBe('rest')
  expect(tick(w, 300 + SLEEP_MS).act).toBe('sleep')
})

test('context: clamped, the moon fills with it, a compaction counts and empties it', async () => {
  expect(setCtx(initial(0), 140).ctx).toBe(100)
  expect(setCtx(initial(0), undefined).ctx).toBeNull()
  expect(litOf(null)).toBeLessThan(litOf(50))
  expect(litOf(100)).toBe(1)
  const done = compactEnded(compactStarted(setCtx(initial(0), 92), 0))
  expect(done.compacts).toBe(1)
  expect(done.ctx).toBe(15)
  expect(done.isCompacting).toBe(false)
})

test('helpers: launches and model labels', async () => {
  expect(isLaunch('git push origin main')).toBe(true)
  expect(isLaunch('git status')).toBe(false)
  expect(modelLabel('claude-opus-5-5')).toBe('OPUS')
  expect(modelLabel('weird')).toBe('')
})

test('every pose draws, under the size the desktop app keeps', async () => {
  const acts: Act[] = ['rest', 'sleep', 'read', 'write', 'think', 'search', 'bash', 'mcp', 'web']
  const base = { ...setCtx(initial(0), 95), model: 'claude-opus-5-5', isCompacting: true, starAt: 9000 }

  for (const act of acts) {
    const w = tick(goTo(base, act, 0), 60_000)
    const svg = renderNight(w, 10_000)
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('meet')
    expect(svg.length).toBeLessThan(80_000)
  }
  const walking = goTo(base, 'web', 9000)
  expect(renderNight(walking, 9500)).toContain('@keyframes wk')
})

test('agent types get their own look', async () => {
  expect(kindOf('Explore')).toBe('explore')
  expect(kindOf('explorer')).toBe('explore')
  expect(kindOf('worker')).toBe('worker')
  expect(kindOf('audit-securite')).toBe('audit')
  expect(kindOf('Plan')).toBe('plan')
  expect(kindOf('web-fetch')).toBe('web')
  expect(kindOf('claude-code-guide')).toBe('guide')
  expect(kindOf('fork')).toBe('fork')
  expect(kindOf('general-purpose')).toBe('generic')
})

test('an agent walks in, works, goes back to its spot, then leaves', async () => {
  let w = spawned(initial(0), 'a1', 'Explore', 0)
  const [a] = w.agents
  expect(a?.fromX).toBe(GATE_X)
  expect(a?.x).toBe(homeX(0))
  w = tick(w, a?.arriveAt ?? 0)
  w = agentTool(w, 'a1', 't1', 'Grep', 10_000)
  expect(w.agents[0]?.act).toBe('search')
  w = agentToolDone(tick(w, 20_000), 'a1', 't1', 20_000)
  w = tick(w, 20_000 + AGENT_IDLE_MS)
  expect(w.agents[0]?.act).toBe('idle')
  w = agentLeft(w, 'a1', 60_000)
  expect(w.agents[0]?.isLeaving).toBe(true)
  w = tick(w, (w.agents[0]?.arriveAt ?? 0) + 1)
  expect(w.agents).toEqual([])
})

test('agents take free slots, unknown agents and extras are ignored', async () => {
  let w = initial(0)

  for (let i = 0; i < MAX_AGENTS + 2; i += 1) {
    w = spawned(w, `a${i}`, 'worker', 0)
  }
  expect(w.agents.length).toBe(MAX_AGENTS)
  expect(new Set(w.agents.map(a => a.slot)).size).toBe(MAX_AGENTS)
  expect(agentTool(w, 'nobody', 't', 'Bash', 0)).toBe(w)
})

test('a full crew still draws under the size limit', async () => {
  let w = { ...setCtx(initial(0), 80), model: 'claude-opus-5-5' }
  const types = ['Explore', 'worker', 'audit-securite', 'Plan', 'web-fetch', 'claude-code-guide']
  types.forEach((t, i) => {
    w = spawned(w, `a${i}`, t, 0)
  })
  w = tick(w, 60_000)
  w = agentTool(w, 'a1', 't', 'Bash', 60_000)
  expect(renderNight(w, 61_000).length).toBeLessThan(90_000) // the app keeps 131072
  expect(renderNight(tick(w, 120_000), 120_000).length).toBeLessThan(90_000) // the app keeps 131072
})

test('no color class doubles as an animation class', async () => {
  const svg = renderNight(setCtx(initial(0), 62), 1000)
  const fills = new Set([...svg.matchAll(/\.([\w-]+)\{fill:/g)].map(m => m[1]))
  const moving = [...svg.matchAll(/\.([\w-]+)\{animation:/g)].map(m => m[1])
  expect(moving.filter(cls => fills.has(cls))).toEqual([])
})

test('skills: each family, the label, and the animation lingers a little after the turn', async () => {
  expect(skillKind('orchestre')).toBe('orchestre')
  expect(skillKind('refresh')).toBe('refresh')
  expect(skillKind('today')).toBe('today')
  expect(skillKind('bilan')).toBe('bilan')
  expect(skillKind('deploy')).toBe('deploy')
  expect(skillKind('infra-status')).toBe('infra')
  expect(skillKind('media-check')).toBe('infra')
  expect(skillKind('pentest-self')).toBe('security')
  expect(skillKind('finance')).toBe('finance')
  expect(skillKind('prof')).toBe('prof')
  expect(skillKind('check')).toBe('security')
  expect(skillKind('context-check')).toBe('security')
  expect(skillKind('ctx')).toBe('bilan')
  expect(skillKind('context-hmg-upgrade')).toBe('bilan')
  expect(skillKind('productivity:start')).toBe('other')

  let w = skillStarted(turnStarted(initial(0), 0), 'deploy', 0)
  expect(renderNight(w, 1000)).toContain('@keyframes rk')
  w = turnEnded(w, 5000)
  expect(tick(w, 5000 + SKILL_LINGER_MS - 1).skill).toBe('deploy')
  expect(tick(w, 5000 + SKILL_LINGER_MS).skill).toBeNull()
})

test('every skill animation draws, a full crew and all, under the size limit', async () => {
  let base = { ...setCtx(initial(0), 80), model: 'claude-opus-5-5' }
  ;['Explore', 'worker', 'audit-securite', 'Plan', 'web-fetch', 'claude-code-guide'].forEach((t, i) => {
    base = spawned(base, `a${i}`, t, 0)
  })

  for (const skill of ['orchestre', 'refresh', 'today', 'bilan', 'deploy', 'infra-status', 'security-audit', 'finance', 'prof', 'other']) {
    const svg = renderNight(skillStarted(base, skill, 0), 3000)
    expect(svg).toContain('@keyframes kc')
    expect(svg.length).toBeLessThan(100_000)
  }
})

test('the /orchestre pipeline: graph checked, tasks run then done, a star each', async () => {
  let w = pipelineSet(initial(0), [
    { id: 'a', deps: [] },
    { id: 'b', deps: ['a'] },
    { id: 'c', deps: ['a', 'b', 'nope'] },
    { bad: true },
    { id: 'd', deps: ['d'] },
  ])
  expect(w.pipeline.map(t => t.id)).toEqual(['a', 'b', 'c', 'd'])
  expect(pipelineSet(w, 'garbage')).toBe(w)
  const depth = depths(w.pipeline)
  expect([depth.get('a'), depth.get('b'), depth.get('c'), depth.get('d')]).toEqual([0, 1, 2, 0])
  w = pipelineDone(pipelineStart(w, 'a'), 'a')
  w = pipelineStart(w, 'b')
  expect(w.pipeline.map(t => t.state)).toEqual(['done', 'run', 'todo', 'todo'])
  expect(pipelineStart(w, 'a').pipeline[0]?.state).toBe('done')
  expect(pipelineStart(w, 'zzz')).toBe(w)
  // A new graph keeps what was done.
  expect(pipelineSet(w, [{ id: 'a', deps: [] }, { id: 'e', deps: ['a'] }]).pipeline.map(t => t.state)).toEqual(['done', 'todo'])
  const svg = renderNight(skillStarted(w, 'orchestre', 0), 1000)
  expect(svg).not.toContain('@keyframes rk')
  expect(describeNight(w)).toContain('pipeline 1 sur 4')
  expect(pipelineSet(w, []).pipeline).toEqual([])
})
