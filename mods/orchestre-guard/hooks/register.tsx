import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Agent, Task } from '../types'
import { registerBoard } from './board'
import { graphDenial, isInScope, isReadOnlyCommand, isSamePlace, isWindowsPath, parseTask, pendingDeps } from './paths'

const agents = atom({ plugin: 'orchestre-guard', key: 'agents' } as const, [] as Agent[])
const tasks = atom({ plugin: 'orchestre-guard', key: 'tasks' } as const, [] as Task[])
const bindings = atom({ plugin: 'orchestre-guard', key: 'bindings' } as const, {} as Record<string, string>)

// Adapté du mod agents-board de conspicio-ok/claude-dotfiles, avec l'accord de l'auteur. Différences : seuls les types listés ici sont contrôlés
// (forks, agents moteur et autres sous-agents passent librement), chemins Windows gérés.

const SCOPED_WRITERS = new Set(['worker'])
const READ_ONLY_AGENTS = new Set(['audit-securite'])

const GRAPH_TOOL = 'mcp__orchestre-guard__pipeline_graph'
const START_TOOL = 'mcp__orchestre-guard__pipeline_start'
const DONE_TOOL = 'mcp__orchestre-guard__pipeline_done'

async function typeOf($: EngineInterface, agentId: string): Promise<string | undefined> {
  const known = (await read($, agents)).find(agent => agent.id === agentId)

  return known?.type ?? (await $.agent.list()).find(agent => agent.id === agentId)?.type
}

// Chemin physique : GNU realpath -m suit les liens (même pendants) et résout `..` physiquement ; toute erreur → null (refus).
async function placed($: EngineInterface, path: string): Promise<string | null> {
  const { exitCode, stdout } = await $.process.run(['realpath', '-m', '--', path]).catch(() => ({ exitCode: 1, stdout: '' }))

  return exitCode === 0 && stdout !== '' ? stdout.replace(/\n$/, '') : null
}

async function writeDenial($: EngineInterface, agentId: string, filePath: string): Promise<string | null> {
  const type = await typeOf($, agentId)

  // shortcut: type inconnu = écriture libre (fail-open) — les forks moteur (mémoire, compaction) n'ont pas de type et doivent écrire ; un worker est enregistré par SubagentStart avant son premier appel. Limite : un agent jamais enregistré échappe au verrou ; durcir si le moteur expose un type pour ces forks.
  if (type === undefined || !SCOPED_WRITERS.has(type)) {
    return null
  }

  const [graph, bound, cwd] = await Promise.all([read($, tasks), read($, bindings), $.session.cwd()])
  const task = graph.find(item => item.id === bound[agentId])

  if (task === undefined) {
    return `${type} : appelle pipeline_start avec l'identifiant de ta tâche avant d'écrire`
  }

  if (task.isDone) {
    return `${type} : tâche ${task.id} déjà marquée faite, écriture refusée`
  }

  if (isInScope(cwd, task.files, filePath)) {
    // shortcut: chemins Windows non résolus physiquement (liens NTFS ignorés), à durcir si des jonctions servent de périmètre
    if (isWindowsPath(cwd)) {
      return null
    }

    const [root, physical] = await Promise.all([placed($, cwd), placed($, filePath.startsWith('/') ? filePath : `${cwd}/${filePath}`)])

    return isSamePlace(cwd, filePath, root, physical) ? null : `lien symbolique ou chemin non résoluble : écriture refusée sur ${filePath}`
  }

  return `hors périmètre : ${filePath}. Fichiers de la tâche ${task.id} : ${task.files.join(', ') || 'aucun'}`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const taskSchema = {
      type: 'object',
      required: ['id', 'name', 'deps'],
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        deps: { type: 'array', items: { type: 'string' } },
        files: { type: 'array', items: { type: 'string' } },
      },
    }

    await $.tool.register({
      name: 'pipeline_graph',
      description:
        "Orchestrateur seulement (/orchestre). Remplace tout le graphe de tâches : id, name, deps (ids des tâches dont elle dépend), files (fichiers que la tâche peut écrire). Liste vide = graphe vidé, à faire en fin d'orchestration.",
      isDeferred: false,
      inputSchema: { type: 'object', required: ['tasks'], properties: { tasks: { type: 'array', items: taskSchema } } },
    })

    await $.tool.register({
      name: 'pipeline_start',
      description: "Sous-agents seulement : annonce la tâche du graphe sur laquelle tu travailles, par son id. Obligatoire avant d'écrire.",
      isDeferred: false,
      inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
    })

    await $.tool.register({
      name: 'pipeline_done',
      description: 'Marque une tâche du graphe comme faite, par son id.',
      isDeferred: false,
      inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
    })

    return next(e)
  })

  on('tool.run', { tool: GRAPH_TOOL }, async ($, e) => {
    const input = e as Record<string, unknown>

    if (input.agentId !== undefined) {
      return { deny: "pipeline_graph : réservé à l'orchestrateur" }
    }

    const raw = Array.isArray(input.tasks) ? input.tasks : null
    const parsed = raw?.map(parseTask) ?? null

    if (parsed === null || parsed.some(task => task === null)) {
      return { deny: 'pipeline_graph : tasks doit être une liste de { id, name, deps, files? }' }
    }

    const graph = parsed as Task[]
    const [current, bound, cwd] = await Promise.all([read($, tasks), read($, bindings), $.session.cwd()])
    const denial = graphDenial(graph, current, bound, cwd)

    if (denial !== null) {
      return { deny: `pipeline_graph : ${denial}` }
    }

    const doneIds = new Set(current.filter(task => task.isDone).map(task => task.id))
    const kept = new Set(graph.map(task => task.id))
    await update($, tasks, () => graph.map(task => ({ ...task, isDone: doneIds.has(task.id) })))
    await update($, bindings, list => Object.fromEntries(Object.entries(list).filter(([, id]) => kept.has(id))))

    return { result: `graphe : ${graph.length} tâche(s)` }
  })

  on('tool.run', { tool: START_TOOL }, async ($, e) => {
    const { id, agentId } = e as { id?: unknown; agentId?: string }

    if (agentId === undefined) {
      return { deny: 'pipeline_start : réservé aux sous-agents' }
    }

    const [graph, bound, known] = await Promise.all([read($, tasks), read($, bindings), read($, agents)])
    const task = graph.find(item => item.id === id)

    if (task === undefined) {
      return { deny: `pipeline_start : tâche inconnue ${String(id)}` }
    }

    if (task.isDone) {
      return { deny: `pipeline_start : tâche ${task.id} déjà faite` }
    }

    const pending = pendingDeps(task, graph)

    if (pending.length > 0) {
      return { deny: `pipeline_start : tâche ${task.id} en attente de : ${pending.join(', ')}` }
    }

    const current = bound[agentId]

    if (current !== undefined && current !== task.id && graph.some(item => item.id === current && !item.isDone)) {
      return { deny: `pipeline_start : déjà rattaché à la tâche ${current}` }
    }

    const isTaken = Object.entries(bound).some(
      ([other, taskId]) => taskId === task.id && other !== agentId && known.some(a => a.id === other && a.status === 'running'),
    )

    if (isTaken) {
      return { deny: `pipeline_start : tâche ${task.id} déjà prise par un autre agent` }
    }

    await update($, bindings, list => ({ ...list, [agentId]: task.id }))

    return { result: `démarrée : ${task.id}` }
  })

  on('tool.run', { tool: DONE_TOOL }, async ($, e) => {
    const { id, agentId } = e as { id?: unknown; agentId?: string }
    const [graph, bound] = await Promise.all([read($, tasks), read($, bindings)])
    const task = graph.find(item => item.id === id)

    if (task === undefined) {
      return { deny: `pipeline_done : tâche inconnue ${String(id)}` }
    }

    if (agentId !== undefined && bound[agentId] !== task.id) {
      return { deny: `pipeline_done : tâche ${task.id} non rattachée à toi` }
    }

    if (agentId !== undefined && Object.entries(bound).some(([other, taskId]) => taskId === task.id && other !== agentId)) {
      return { deny: `pipeline_done : tâche ${task.id} rattachée à un autre agent` }
    }

    const pending = pendingDeps(task, graph)

    if (pending.length > 0) {
      return { deny: `pipeline_done : tâche ${task.id} en attente de : ${pending.join(', ')}` }
    }

    await update($, tasks, list => list.map(item => (item.id === task.id ? { ...item, isDone: true } : item)))

    return { result: `faite : ${task.id}` }
  })

  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    if (e.agentId === undefined) {
      return next(e)
    }

    const type = await typeOf($, e.agentId)

    if (type !== undefined && READ_ONLY_AGENTS.has(type) && !isReadOnlyCommand(e.command)) {
      return { deny: `${type} : Bash limité à une commande de lecture (git diff/status/log/show/ls-files/grep/blame, grep, ls, find, cat, head, tail, wc, file, stat, diff), sans enchaînement ni redirection` }
    }

    if (type !== undefined && SCOPED_WRITERS.has(type)) {
      return { deny: `${type} : Bash interdit (le verrou de périmètre ne contrôle que Edit/Write)` }
    }

    return next(e)
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'orchestre-guard : contrôle Bash en échec' }))

  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const denial = e.agentId === undefined ? null : await writeDenial($, e.agentId, e.file_path)

    return denial === null ? next(e) : { deny: denial }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'orchestre-guard : contrôle Edit en échec' }))

  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const denial = e.agentId === undefined ? null : await writeDenial($, e.agentId, e.file_path)

    return denial === null ? next(e) : { deny: denial }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'orchestre-guard : contrôle Write en échec' }))

  on('tool.call', { tool: 'NotebookEdit' }, async ($, e, next) => {
    const denial = e.agentId === undefined ? null : await writeDenial($, e.agentId, e.notebook_path)

    return denial === null ? next(e) : { deny: denial }
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'orchestre-guard : contrôle NotebookEdit en échec' }))

  on('prompt.submit', async ($, e, next) => {
    await update($, agents, list => list.filter(agent => agent.status === 'running'))

    return next(e)
  })

  on('classic.SubagentStart', async ($, e, next) => {
    await update($, agents, list => [...list, { id: e.agent_id, type: e.agent_type, status: 'running' as const }])

    return next(e)
  })

  on('classic.SubagentStop', async ($, e, next) => {
    await update($, agents, list => list.map(agent => (agent.id === e.agent_id ? { ...agent, status: 'done' } : agent)))

    return next(e)
  })

  registerBoard(on)
}
