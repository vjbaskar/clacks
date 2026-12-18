import { asNoteColor, type Annotation, type RepoMeta, type Settings } from '../types'

const SETTINGS_KEY = 'tramline-settings'
const LAST_KEY = 'tramline-last-repo'
const RAIL_WIDTH_KEY = 'tramline-rail-width'

export const RAIL_WIDTH_DEFAULT = 340
export const RAIL_WIDTH_MIN = 260
export const RAIL_WIDTH_MAX = 2400
export const RAIL_WIDTH_STEP = 80

export function railWidthLimit(viewportWidth: number): number {
  const tree = viewportWidth > 960 ? 260 : 0
  const room = viewportWidth - tree - 280
  return Math.min(RAIL_WIDTH_MAX, Math.max(RAIL_WIDTH_MIN, room))
}

export function clampRailWidth(width: number, limit = RAIL_WIDTH_MAX): number {
  return Math.min(limit, Math.max(RAIL_WIDTH_MIN, Math.round(width)))
}

export function loadRailWidth(): number {
  const stored = localStorage.getItem(RAIL_WIDTH_KEY)
  if (!stored) return RAIL_WIDTH_DEFAULT
  const raw = Number(stored)
  return Number.isFinite(raw) ? clampRailWidth(raw) : RAIL_WIDTH_DEFAULT
}

export function saveRailWidth(width: number) {
  localStorage.setItem(RAIL_WIDTH_KEY, String(clampRailWidth(width)))
}

function readKey(repo: Pick<RepoMeta, 'owner' | 'name'>) {
  return `tramline-read:${repo.owner}/${repo.name}`
}

export function loadReadPaths(repo: Pick<RepoMeta, 'owner' | 'name'>): Set<string> {
  try {
    const raw = localStorage.getItem(readKey(repo))
    if (!raw) return new Set()
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length > 0))
  } catch {
    return new Set()
  }
}

export function saveReadPaths(repo: Pick<RepoMeta, 'owner' | 'name'>, paths: Set<string>) {
  localStorage.setItem(readKey(repo), JSON.stringify([...paths].sort()))
}

const DEFAULT_SETTINGS: Settings = {
  githubToken: '',
  model: 'qwen2.5:7b',
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<Settings>
    return {
      githubToken: typeof parsed.githubToken === 'string' ? parsed.githubToken : '',
      model: typeof parsed.model === 'string' && parsed.model ? parsed.model : DEFAULT_SETTINGS.model,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: Settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

export function loadLastRepo(): string {
  return localStorage.getItem(LAST_KEY) ?? ''
}

export function saveLastRepo(input: string) {
  localStorage.setItem(LAST_KEY, input)
}

function notesKey(repo: Pick<RepoMeta, 'owner' | 'name'>) {
  return `tramline-notes:${repo.owner}/${repo.name}`
}

export function loadNotes(repo: Pick<RepoMeta, 'owner' | 'name'>): Annotation[] {
  try {
    const raw = localStorage.getItem(notesKey(repo))
    if (!raw) return []
    const parsed = JSON.parse(raw) as Annotation[]
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.path === 'string')
      .map((item) => ({ ...item, color: asNoteColor(item.color) }))
  } catch {
    return []
  }
}

export function saveNotes(repo: Pick<RepoMeta, 'owner' | 'name'>, notes: Annotation[]) {
  localStorage.setItem(notesKey(repo), JSON.stringify(notes))
}
