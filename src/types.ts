export type RepoMeta = {
  owner: string
  name: string
  branch: string
  description: string
  stars: number
  defaultBranch: string
}

export type TreeEntry = {
  path: string
  type: 'blob' | 'tree'
  size: number
}

export type DirNode = {
  name: string
  path: string
  dirs: DirNode[]
  files: TreeEntry[]
}

export type ImportBinding = {
  source: string
  exportName: string
}

export type CallSite = {
  name: string
  line: number
  member?: boolean
  receiver?: string
}

export type SymbolDef = {
  name: string
  line: number
  kind: 'function' | 'class' | 'module'
  calls: CallSite[]
  exportedAs?: string
}

export type FileSymbols = {
  path: string
  symbols: SymbolDef[]
  imports: Record<string, ImportBinding>
}

export type ResolvedTarget = {
  path: string
  name: string
  line: number
  indexed: boolean
}

export type ChatMessage = {
  role: 'user' | 'assistant'
  content: string
}

export const NOTE_COLORS = ['white', 'yellow', 'green', 'red', 'blue'] as const

export type NoteColor = (typeof NOTE_COLORS)[number]

export const NOTE_COLOR_LABELS: Record<NoteColor, string> = {
  white: 'General',
  yellow: 'Interesting ideas',
  green: 'Very nice implementation',
  red: 'Red flag',
  blue: 'Code flow',
}

export function asNoteColor(value: unknown): NoteColor {
  return typeof value === 'string' && (NOTE_COLORS as readonly string[]).includes(value) ? value as NoteColor : 'white'
}

export type Annotation = {
  id: string
  path: string
  startLine: number
  endLine: number
  note: string
  messages: ChatMessage[]
  panel: 'note' | 'chat'
  color: NoteColor
  createdAt: number
  updatedAt: number
}

export type Settings = {
  githubToken: string
  model: string
}

export type WorkspaceView = 'code' | 'flow' | 'map'

export type LineRange = {
  start: number
  end: number
}
