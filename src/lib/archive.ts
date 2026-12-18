import { parse, stringify } from 'yaml'
import { asNoteColor, type Annotation, type ChatMessage, type NoteColor, type RepoMeta } from '../types'

export type ArchiveNote = {
  id: string
  path: string
  startLine: number
  endLine: number
  created: string
  updated: string
  comment: string
  color: NoteColor
  discussion: ChatMessage[]
}

export type NoteArchive = {
  repository: string
  owner: string
  name: string
  branch: string
  url: string
  updated: string
  read: string[]
  notes: ArchiveNote[]
}

export type ArchiveSummary = {
  file: string
  repository: string
  owner: string
  name: string
  branch: string
  updated: string
  comments: number
  discussions: number
  latest: string
}

export function archiveFileName(owner: string, name: string): string {
  const clean = (value: string) => value.trim().replace(/[^A-Za-z0-9._-]/g, '_')
  return `${clean(owner)}--${clean(name)}.yaml`
}

export function substantiveNotes(notes: Annotation[]): Annotation[] {
  return notes.filter((note) => note.note.trim() || note.messages.length > 0)
}

export function readList(paths: Iterable<string> | null | undefined): string[] {
  if (!paths) return []
  return [...new Set([...paths].filter((path) => path.trim()))].sort((a, b) => a.localeCompare(b))
}

export function notesSignature(notes: Annotation[], read: Iterable<string> = []): string {
  return JSON.stringify({
    notes: substantiveNotes(notes).map((note) => ({
      id: note.id,
      path: note.path,
      startLine: note.startLine,
      endLine: note.endLine,
      note: note.note,
      messages: note.messages,
      panel: note.panel,
      color: note.color,
      updatedAt: note.updatedAt,
    })),
    read: readList(read),
  })
}

export function toArchive(
  repo: Pick<RepoMeta, 'owner' | 'name' | 'branch'>,
  notes: Annotation[],
  updated = new Date().toISOString(),
  read: Iterable<string> = [],
): NoteArchive {
  return {
    repository: `${repo.owner}/${repo.name}`,
    owner: repo.owner,
    name: repo.name,
    branch: repo.branch,
    url: `https://github.com/${repo.owner}/${repo.name}`,
    updated,
    read: readList(read),
    notes: substantiveNotes(notes).map((note) => ({
      id: note.id,
      path: note.path,
      startLine: note.startLine,
      endLine: note.endLine,
      created: new Date(note.createdAt).toISOString(),
      updated: new Date(note.updatedAt).toISOString(),
      comment: note.note,
      color: note.color,
      discussion: note.messages,
    })),
  }
}

export function archiveToYaml(archive: NoteArchive): string {
  return stringify(archive, { lineWidth: 0 })
}

export function parseArchive(text: string): NoteArchive {
  const doc = parse(text) as Partial<NoteArchive> | null
  if (!doc || typeof doc.repository !== 'string' || typeof doc.owner !== 'string' || typeof doc.name !== 'string') {
    throw new Error('This file is not a Clacks notes archive.')
  }
  return {
    repository: doc.repository,
    owner: doc.owner,
    name: doc.name,
    branch: typeof doc.branch === 'string' ? doc.branch : '',
    url: typeof doc.url === 'string' ? doc.url : `https://github.com/${doc.owner}/${doc.name}`,
    updated: asIso(doc.updated),
    read: readList(Array.isArray(doc.read) ? doc.read.filter((path): path is string => typeof path === 'string') : []),
    notes: Array.isArray(doc.notes) ? doc.notes.flatMap(normalizeNote) : [],
  }
}

export function annotationsFromArchive(archive: NoteArchive): Annotation[] {
  return archive.notes.map((note) => ({
    id: note.id,
    path: note.path,
    startLine: note.startLine,
    endLine: note.endLine,
    note: note.comment,
    messages: note.discussion,
    panel: note.discussion.length > 0 && !note.comment.trim() ? 'chat' as const : 'note' as const,
    color: note.color,
    createdAt: Date.parse(note.created) || Date.now(),
    updatedAt: Date.parse(note.updated) || Date.now(),
  }))
}

export function summarizeArchive(file: string, archive: NoteArchive): ArchiveSummary {
  const latest = [...archive.notes].sort((a, b) => b.updated.localeCompare(a.updated))[0]
  const snippet = latest?.comment.trim() || latest?.discussion.find((message) => message.content.trim())?.content || ''
  return {
    file,
    repository: archive.repository,
    owner: archive.owner,
    name: archive.name,
    branch: archive.branch,
    updated: archive.updated,
    comments: archive.notes.filter((note) => note.comment.trim()).length,
    discussions: archive.notes.filter((note) => note.discussion.length > 0).length,
    latest: snippet.replace(/\s+/g, ' ').slice(0, 140),
  }
}

export function formatEdited(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown date'
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export async function listArchives(): Promise<ArchiveSummary[]> {
  const response = await fetch('/api/notes')
  if (!response.ok) throw new Error('Could not read saved notes.')
  const data = await response.json() as { archives: ArchiveSummary[] }
  return data.archives ?? []
}

export async function fetchArchive(file: string): Promise<NoteArchive> {
  const response = await fetch(`/api/notes/${encodeURIComponent(file)}`)
  if (!response.ok) throw new Error('Could not open that notes file.')
  return parseArchive(await response.text())
}

export async function fetchArchiveIfPresent(file: string): Promise<NoteArchive | null> {
  const response = await fetch(`/api/notes/${encodeURIComponent(file)}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Could not open that notes file.')
  return parseArchive(await response.text())
}

export async function saveNoteArchive(
  repo: Pick<RepoMeta, 'owner' | 'name' | 'branch'>,
  notes: Annotation[],
  read: Iterable<string> = [],
): Promise<string> {
  const file = archiveFileName(repo.owner, repo.name)
  const response = await fetch(`/api/notes/${encodeURIComponent(file)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/yaml' },
    body: archiveToYaml(toArchive(repo, notes, new Date().toISOString(), read)),
  })
  if (!response.ok) throw new Error(await response.text() || 'Could not save notes to data/repositories.')
  return `data/repositories/${file}`
}

function asIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'string' && value) return value
  return new Date(0).toISOString()
}

function normalizeNote(value: unknown): ArchiveNote[] {
  if (!value || typeof value !== 'object') return []
  const note = value as Partial<ArchiveNote>
  if (typeof note.path !== 'string' || typeof note.startLine !== 'number') return []
  const discussion = Array.isArray(note.discussion)
    ? note.discussion.flatMap((message) => {
      if (!message || typeof message !== 'object') return []
      const entry = message as Partial<ChatMessage>
      if ((entry.role !== 'user' && entry.role !== 'assistant') || typeof entry.content !== 'string') return []
      return [{ role: entry.role, content: entry.content }]
    })
    : []
  return [{
    id: typeof note.id === 'string' && note.id ? note.id : crypto.randomUUID(),
    path: note.path,
    startLine: note.startLine,
    endLine: typeof note.endLine === 'number' ? note.endLine : note.startLine,
    created: asIso(note.created),
    updated: asIso(note.updated),
    comment: typeof note.comment === 'string' ? note.comment : '',
    color: asNoteColor(note.color),
    discussion,
  }]
}
