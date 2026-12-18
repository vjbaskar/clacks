import { edgesFor } from './resolve'
import type { Annotation, FileSymbols } from '../types'

export type RepoCall = {
  id: string
  name: string
  path: string
}

export type RepoFunction = {
  id: string
  name: string
  kind: 'function' | 'class'
  line: number
  endLine: number
  calls: RepoCall[]
}

export type RepoFile = {
  path: string
  functions: RepoFunction[]
}

export type RepoEdge = {
  from: string
  to: string
}

export type RepoMap = {
  files: RepoFile[]
  edges: RepoEdge[]
}

const OPEN_END = 1_000_000

export function nodeId(path: string, name: string, line: number): string {
  return `${path}:${line}:${name}`
}

export function fileNodeId(path: string): string {
  return `file:${path}`
}

export function buildRepoMap(index: Map<string, FileSymbols>, files: Set<string>): RepoMap {
  const drafts: RepoFile[] = []
  const known = new Set<string>()

  for (const path of [...index.keys()].sort()) {
    const file = index.get(path)
    if (!file) continue
    const defs = file.symbols
      .filter((symbol) => symbol.kind === 'function' || symbol.kind === 'class')
      .sort((a, b) => a.line - b.line || a.name.localeCompare(b.name))
    if (defs.length === 0) continue
    const functions: RepoFunction[] = []
    defs.forEach((symbol, position) => {
      const id = nodeId(path, symbol.name, symbol.line)
      if (known.has(id)) return
      const next = defs.slice(position + 1).find((item) => nodeId(path, item.name, item.line) !== id)
      const fn: RepoFunction = {
        id,
        name: symbol.name,
        kind: symbol.kind === 'class' ? 'class' : 'function',
        line: symbol.line,
        endLine: next ? Math.max(symbol.line, next.line - 1) : OPEN_END,
        calls: [],
      }
      known.add(id)
      functions.push(fn)
    })
    drafts.push({ path, functions })
  }

  const edges: RepoEdge[] = []
  const seen = new Set<string>()
  for (const fileNode of drafts) {
    const file = index.get(fileNode.path)
    if (!file) continue
    for (const fn of fileNode.functions) {
      const symbol = file.symbols.find((item) => item.line === fn.line && item.name === fn.name && item.kind === fn.kind)
      if (!symbol) continue
      for (const edge of edgesFor(symbol, file, index, files).internal) {
        const target = edge.target
        if (!target || target.path === fileNode.path) continue
        const id = nodeId(target.path, target.name, target.line)
        if (!known.has(id)) continue
        fn.calls.push({ id, name: target.name, path: target.path })
        const key = `${fn.id}->${id}`
        if (seen.has(key)) continue
        seen.add(key)
        edges.push({ from: fn.id, to: id })
      }
    }
  }

  return { files: drafts, edges }
}

export function notesOnSpan(notes: Annotation[], path: string, start: number, end: number): Annotation[] {
  return notes
    .filter((note) => (
      note.path === path &&
      note.startLine <= end &&
      note.endLine >= start &&
      (note.note.trim().length > 0 || note.messages.some((message) => message.content.trim().length > 0))
    ))
    .sort((a, b) => a.startLine - b.startLine || a.endLine - b.endLine)
}
