import type { Task } from '../types'

// Chemins Linux (/home/x) et Windows (C:\Users\x, C:/Users/x) ramenés à une forme comparable.
const DRIVE = /^[a-zA-Z]:/

export function isWindowsPath(path: string): boolean {
  return DRIVE.test(path)
}

export function normalize(path: string): string {
  const unified = path.replace(/\\/g, '/')
  const drive = isWindowsPath(unified) ? unified.slice(0, 2).toLowerCase() : ''
  const parts: string[] = []

  for (const part of unified.slice(drive.length).split('/')) {
    if (part === '' || part === '.') {
      continue
    }

    if (part === '..') {
      parts.pop()
    } else {
      parts.push(part)
    }
  }

  const joined = `${drive}/${parts.join('/')}`

  // NTFS ignore la casse : comparer en minuscules évite un faux « hors périmètre ».
  return drive === '' ? joined : joined.toLowerCase()
}

export function absolute(cwd: string, path: string): string {
  // Git Bash : `/c/Users/x` = `c:/Users/x`, mais seulement si le cwd est Windows (sous Linux `/c/...` est réel).
  const gitBash = isWindowsPath(cwd) ? /^\/([a-zA-Z])(\/.*)?$/.exec(path) : null
  const resolved = gitBash === null ? path : `${gitBash[1]}:${gitBash[2] ?? '/'}`
  const isAbsolute = /^([a-zA-Z]:)?[\\/]/.test(resolved)

  return normalize(isAbsolute ? resolved : `${cwd}/${resolved}`)
}

export function isInside(cwd: string, path: string): boolean {
  const root = normalize(cwd)
  const target = absolute(cwd, path)

  return target === root || target.startsWith(root.endsWith('/') ? root : `${root}/`)
}

// Chemin physique (symlinks résolus) = chemin lexical rebasé sur la racine physique du cwd ; null = résolution impossible → refus.
export function isSamePlace(cwd: string, target: string, physicalRoot: string | null, physical: string | null): boolean {
  if (physicalRoot === null || physical === null) {
    return false
  }

  const root = normalize(cwd)

  return physical === normalize(`${physicalRoot}${absolute(cwd, target).slice(root.length)}`)
}

export function isInScope(cwd: string, files: string[], path: string): boolean {
  const target = absolute(cwd, path)

  return files.some(file => absolute(cwd, file) === target)
}

// Lecture seule pour les agents d'audit : une seule commande, sans enchaînement ni redirection.
const READ_ONLY_COMMAND =
  /^(git( -C [^\s;&|<>`$()\\]+)? (diff|status|log|show|ls-files|grep|blame)|grep|ls|find|cat|head|tail|wc|file|stat|diff)( [^;&|<>`$()\\\n]*)?$/
// Options qui écrivent ou lancent une commande. git accepte les options longues abrégées (`--open-files`)
// et les options courtes groupées (`-iO`) : on contrôle chaque jeton, pas une orthographe exacte.
const DANGEROUS_LONG = ['--output', '--ext-diff', '--textconv', '--pre', '--open-files-in-pager']
const DANGEROUS_FIND = new Set(['-exec', '-execdir', '-ok', '-okdir', '-delete', '-fprint', '-fprint0', '-fprintf', '-fls'])

function hasUnsafeOption(command: string): boolean {
  const isFile = /^file\s/.test(command)

  for (const token of command.split(/\s+/)) {
    // Le shell recolle `-ex'ec'` en `-exec` : tous les guillemets sont retirés avant comparaison.
    // Un motif cité contenant une option (`grep "x -exec y"`) est refusé à tort : refus voulu, côté sûr.
    const name = token.replace(/['"]/g, '').split('=')[0] ?? ''

    if (name.startsWith('--') && name.length > 2 && DANGEROUS_LONG.some(option => option.startsWith(name))) {
      return true
    }

    // -O (git grep --open-files-in-pager), seul ou dans un groupe d'options courtes.
    // `file -C` (--compile) écrit un fichier magic.mgc ; `git -C <dir>` reste autorisé (isFile ne vise que `file`).
    if (isFile && (/^-[A-Za-z]*C/.test(name) || (name.startsWith('--') && '--compile'.startsWith(name) && name.length > 2))) {
      return true
    }

    if (DANGEROUS_FIND.has(name) || /^-[A-Za-z0-9]*O/.test(name)) {
      return true
    }
  }

  return false
}

// Le shell développe accolades et jokers APRÈS ce contrôle : `{-ex,x}ec` devient `-exec`, `*` peut devenir
// un fichier piégé nommé `-exec`. Refusés hors guillemets ; pour lister des fichiers, l'agent a l'outil Glob.
function hasExpansion(command: string): boolean {
  return /[{}*?[\]]/.test(command.replace(/'[^']*'|"[^"]*"/g, ''))
}

export function isReadOnlyCommand(command: string): boolean {
  const trimmed = command.trim()

  return READ_ONLY_COMMAND.test(trimmed) && !hasExpansion(trimmed) && !hasUnsafeOption(trimmed)
}

export function parseTask(item: unknown): Task | null {
  const raw = item as Record<string, unknown> | null
  const isList = (value: unknown): value is string[] => Array.isArray(value) && value.every(v => typeof v === 'string')

  if (raw === null || typeof raw !== 'object' || typeof raw.id !== 'string' || typeof raw.name !== 'string' || !isList(raw.deps)) {
    return null
  }

  if (raw.files !== undefined && !isList(raw.files)) {
    return null
  }

  return { id: raw.id, name: raw.name, deps: raw.deps, files: (raw.files as string[] | undefined) ?? [], isDone: false }
}

export function pendingDeps(task: Task, graph: Task[]): string[] {
  return task.deps.filter(dep => graph.some(item => item.id === dep && !item.isDone))
}

export function graphDenial(next: Task[], current: Task[], bound: Record<string, string>, cwd: string): string | null {
  const ids = new Set(next.map(task => task.id))

  if (ids.size !== next.length) {
    return 'identifiants de tâche en double'
  }

  for (const task of next) {
    const unknown = task.deps.find(dep => !ids.has(dep))

    if (unknown !== undefined) {
      return `tâche ${task.id} : dépendance inconnue ${unknown}`
    }

    const outside = task.files.find(file => !isInside(cwd, file))

    if (outside !== undefined) {
      return `tâche ${task.id} : chemin hors du projet ${outside}`
    }
  }

  for (const id of new Set(Object.values(bound))) {
    const before = current.find(task => task.id === id)
    const after = next.find(task => task.id === id)
    const isSame = (a: string[], b: string[]) => a.length === b.length && a.every(file => b.includes(file))

    if (before !== undefined && !before.isDone && after !== undefined && !isSame(before.files, after.files)) {
      return `tâche ${id} en cours : ses fichiers sont figés`
    }
  }

  return null
}
