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

export type Annotation = {
  id: string
  path: string
  startLine: number
  endLine: number
  note: string
  messages: ChatMessage[]
  panel: 'note' | 'chat'
  createdAt: number
  updatedAt: number
}

export type Settings = {
  githubToken: string
  model: string
}

export type LineRange = {
  start: number
  end: number
}
