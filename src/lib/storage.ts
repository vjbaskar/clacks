import type { Annotation, RepoMeta, Settings } from '../types'

const SETTINGS_KEY = 'tramline-settings'
const LAST_KEY = 'tramline-last-repo'
const RAIL_WIDTH_KEY = 'tramline-rail-width'

export const RAIL_WIDTH_DEFAULT = 340
export const RAIL_WIDTH_MIN = 260
export const RAIL_WIDTH_MAX = 640
export const RAIL_WIDTH_STEP = 40

export function clampRailWidth(width: number): number {
  return Math.min(RAIL_WIDTH_MAX, Math.max(RAIL_WIDTH_MIN, Math.round(width)))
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
    return parsed.filter((item) => item && typeof item.id === 'string' && typeof item.path === 'string')
  } catch {
    return []
  }
}

export function saveNotes(repo: Pick<RepoMeta, 'owner' | 'name'>, notes: Annotation[]) {
  localStorage.setItem(notesKey(repo), JSON.stringify(notes))
}
