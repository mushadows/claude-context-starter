import { expect, test } from 'claude-code/testing'

import { absolute, isInScope, isInside, isReadOnlyCommand, isSamePlace } from '../hooks/paths'

const GRAPH = 'mcp__orchestre-guard__pipeline_graph'
const START = 'mcp__orchestre-guard__pipeline_start'
const DONE = 'mcp__orchestre-guard__pipeline_done'

// Ce que la session fournirait sous le mod : cwd, liste d'agents, outils natifs qui réussissent.
// Un refus à tool.call revient en `deny`, un refus à tool.run (outils pipeline_*) en erreur de l'outil.
function refusal(r: { deny?: string; isError?: boolean; text?: string }): string | undefined {
  return r.deny ?? (r.isError ? r.text : undefined)
}

function engine(on: any): void {
  on('session.cwd', () => ({ value: '/home/u/projet' }))
  on('agent.list', () => ({ value: [] }))
  on('process.run', (_$: any, e: any) => ({ value: { exitCode: 0, stdout: `${[...(e.argv ?? e.command ?? e.args ?? [])].pop()}\n` } }))
  on('classic.SubagentStart', () => ({}))
  for (const tool of ['Bash', 'Write']) {
    on('tool.call', { tool }, () => ({ result: 'ok' }))
  }
}

test('chemins Linux et Windows', async () => {
  expect(absolute('/home/u/p', 'src/a.ts')).toBe('/home/u/p/src/a.ts')
  expect(absolute('C:\\Users\\U\\p', 'src\\A.ts')).toBe('c:/users/u/p/src/a.ts')
  expect(isInScope('C:\\Users\\U\\p', ['src/a.ts'], 'c:/users/u/p/SRC/a.ts')).toBe(true)
  expect(isInside('/home/u/p', '../q/x.ts')).toBe(false)
  expect(isInside('C:\\p', 'D:\\p\\x.ts')).toBe(false)
  expect(absolute('C:\\Users\\U\\p', '/c/Users/U/p/a.ts')).toBe('c:/users/u/p/a.ts')
  expect(isInside('C:\\Users\\U\\p', '/c/Users/U/p/a.ts')).toBe(true)
  expect(isInside('C:\\Users\\U\\p', '/d/x.ts')).toBe(false)
  expect(absolute('/home/u/p', '/c/x.ts')).toBe('/c/x.ts')
})

test('garde symlink : chemin physique = lexical, sinon refus', async () => {
  expect(isSamePlace('/home/u/p', 'a.ts', '/home/u/p', '/home/u/p/a.ts')).toBe(true)
  expect(isSamePlace('/home/u/p', 'a.ts', '/mnt/p', '/mnt/p/a.ts')).toBe(true)
  expect(isSamePlace('/home/u/p', 'lien/a.ts', '/home/u/p', '/etc/a.ts')).toBe(false)
  expect(isSamePlace('/home/u/p', 'a.ts', '/home/u/p', null)).toBe(false)
  expect(isSamePlace('/home/u/p', 'a.ts', null, '/home/u/p/a.ts')).toBe(false)
})

test('Bash lecture seule : git grep -O et redirections refusés', async () => {
  expect(isReadOnlyCommand('git -C /repo diff --stat')).toBe(true)
  expect(isReadOnlyCommand('git grep -Ovim foo')).toBe(false)
  expect(isReadOnlyCommand('git grep --open-files-in-pager=sh foo')).toBe(false)
  expect(isReadOnlyCommand('cat a > b')).toBe(false)
  expect(isReadOnlyCommand('file -C -m x')).toBe(false)
  expect(isReadOnlyCommand('file -bC x')).toBe(false)
  expect(isReadOnlyCommand('file --compile x')).toBe(false)
  expect(isReadOnlyCommand('file -b x')).toBe(true)
  expect(isReadOnlyCommand('find . -delete')).toBe(false)
  expect(isReadOnlyCommand('git grep -iOvim foo')).toBe(false)
  expect(isReadOnlyCommand('git grep --open-files=sh foo')).toBe(false)
  expect(isReadOnlyCommand('git diff --out=x')).toBe(false)
  expect(isReadOnlyCommand('git grep "--open-files-in-pager=sh" foo')).toBe(false)
  expect(isReadOnlyCommand("find . -ex'ec' cat {} +")).toBe(false)
  expect(isReadOnlyCommand("git grep --open'-files'=sh foo")).toBe(false)
  expect(isReadOnlyCommand('git grep -i"O"vim foo')).toBe(false)
  expect(isReadOnlyCommand('find . {-ex,-x}ec cat {} +')).toBe(false)
  expect(isReadOnlyCommand('find . -name x *')).toBe(false)
  expect(isReadOnlyCommand('grep -rn "foo*[0-9]" src')).toBe(true)
  expect(isReadOnlyCommand('git log --pretty=oneline -n 5')).toBe(true)
  expect(isReadOnlyCommand('git grep -i2Ovim foo')).toBe(false)
  expect(isReadOnlyCommand('rg --hostname-bin=sh foo')).toBe(false)
})

test('un worker n’écrit que dans les fichiers de sa tâche, dépendances respectées', async ($, on) => {
  engine(on)
  await $.classic.SubagentStart({ agent_id: 'w1', agent_type: 'worker' })

  const graph = await $.tool.call({
    tool: GRAPH,
    tasks: [
      { id: 'back', name: 'back: api', deps: [], files: ['api/a.ts'] },
      { id: 'front', name: 'front: ui', deps: ['back'], files: ['ui/b.ts'] },
    ],
  })
  expect(refusal(graph)).toBeUndefined()

  const early = await $.tool.call({ tool: 'Write', file_path: 'api/a.ts', content: 'x', agentId: 'w1' })
  expect(refusal(early)).toContain('pipeline_start')

  const blocked = await $.tool.call({ tool: START, id: 'front', agentId: 'w1' })
  expect(refusal(blocked)).toContain('en attente de : back')

  const started = await $.tool.call({ tool: START, id: 'back', agentId: 'w1' })
  expect(refusal(started)).toBeUndefined()

  const outside = await $.tool.call({ tool: 'Write', file_path: 'ui/b.ts', content: 'x', agentId: 'w1' })
  expect(refusal(outside)).toContain('hors périmètre')

  const bash = await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'w1' })
  expect(refusal(bash)).toContain('Bash interdit')

  const done = await $.tool.call({ tool: DONE, id: 'back', agentId: 'w1' })
  expect(refusal(done)).toBeUndefined()
})

test('les autres agents et la session principale ne sont pas contrôlés', async ($, on) => {
  engine(on)
  await $.classic.SubagentStart({ agent_id: 'g1', agent_type: 'general-purpose' })
  await $.tool.call({ tool: GRAPH, tasks: [{ id: 't', name: 't', deps: [], files: ['a.ts'] }] })

  const other = await $.tool.call({ tool: 'Bash', command: 'echo ok > x', agentId: 'g1' })
  expect(refusal(other)).toBeUndefined()

  const unknownFork = await $.tool.call({ tool: 'Bash', command: 'echo ok', agentId: 'fork-sans-type' })
  expect(refusal(unknownFork)).toBeUndefined()

  const main = await $.tool.call({ tool: 'Write', file_path: 'z.ts', content: 'x' })
  expect(refusal(main)).toBeUndefined()

  const fromAgent = await $.tool.call({ tool: GRAPH, tasks: [], agentId: 'g1' })
  expect(refusal(fromAgent)).toContain("réservé à l'orchestrateur")
})

test('la bande dessine le graphe dès qu’il y a des tâches', async ($, on) => {
  engine(on)
  await $.tool.call({
    tool: GRAPH,
    tasks: [
      { id: 'store', name: 'store: mémoire', deps: [], files: ['a.ts'] },
      { id: 'auth', name: 'auth: jeton', deps: [], files: ['b.ts'] },
      { id: 'server', name: 'server: api', deps: ['store', 'auth'], files: ['c.ts'] },
    ],
  })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'orchestre-guard',
      surface,
      component: 'AbovePrompt',
      props: {
        hasSurvey: false,
        isCollapsed: false,
        isWorking: false,
        maxRows: 20,
        bodyColumns: 120,
        scroll: { offset: 0, bodyRows: 20 },
        view: {},
      },
    })
    expect(await ui.find({ type: 'Text', text: /server: api/ })).toBeDefined()
    await ui.unmount()
  }
})
