import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { fileName } from '../lib/languages'
import { buildRepoMap, fileNodeId, notesOnSpan, type RepoEdge, type RepoMap as RepoGraph } from '../lib/repomap'
import { NOTE_COLOR_LABELS, type Annotation, type FileSymbols } from '../types'

type RepoMapProps = {
  index: Map<string, FileSymbols>
  files: Set<string>
  notes: Annotation[]
  indexing: boolean
  progress: { done: number; total: number } | null
  sourceCount: number
  onOpen: (path: string, line: number) => void
  onIndex: () => void
  readPaths: Set<string>
  onToggleRead: (path: string) => void
}

type Anchor = { kind: 'file' | 'function'; id: string }

type Wire = { key: string; d: string; hot: boolean }

export function RepoMap({ index, files, notes, indexing, progress, sourceCount, onOpen, onIndex, readPaths, onToggleRead }: RepoMapProps) {
  const map = useMemo(() => buildRepoMap(index, files), [index, files])
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const [wires, setWires] = useState<Wire[]>([])
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [popup, setPopup] = useState<{ top: number; left: number } | null>(null)
  const board = useRef<HTMLDivElement>(null)
  const functionCount = map.files.reduce((sum, file) => sum + file.functions.length, 0)
  const selected = useMemo(() => describeAnchor(map, notes, anchor), [map, notes, anchor])

  useEffect(() => {
    if (!anchor) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAnchor(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [anchor])

  useLayoutEffect(() => {
    const node = board.current
    if (!node) return
    const draw = () => {
      const next = measure(node, map.edges, anchor, map)
      setWires(next.wires)
      setSize(next.size)
      setPopup(anchor ? placePopup(node, anchor.id) : null)
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(node)
    return () => observer.disconnect()
  }, [map, anchor])

  const toggle = (next: Anchor) => {
    setAnchor((current) => (current?.id === next.id && current.kind === next.kind ? null : next))
  }

  return (
    <section className="flow repo-map">
      <header className="flow-head">
        <div>
          <p className="eyebrow">Whole repository</p>
          <h2>How files call each other</h2>
          <p>
            Each file lists the functions and classes it creates. A line is a call from one of those into a function in another file.
            Click a name to open its comments.
            {map.files.length > 0
              ? ` ${map.files.length} ${map.files.length === 1 ? 'file' : 'files'}, ${functionCount} ${functionCount === 1 ? 'definition' : 'definitions'}, ${map.edges.length} ${map.edges.length === 1 ? 'call' : 'calls'} across files.`
              : ''}
            {sourceCount > index.size ? ` ${index.size} of ${sourceCount} source files indexed.` : ''}
            {progress && progress.total > 0 ? ` Reading ${progress.done} / ${progress.total}.` : ''}
          </p>
        </div>
        <button className="primary" type="button" onClick={onIndex} disabled={indexing}>
          {indexing ? 'Indexing…' : 'Index repository'}
        </button>
      </header>
      {map.files.length === 0 && (
        <p className="pane-status">
          {indexing ? 'Reading source files…' : 'Index the repository to draw its files and the functions they reach.'}
        </p>
      )}
      <div
        className="map-board"
        ref={board}
        onMouseDown={(event) => {
          const target = event.target
          if (!(target instanceof Element)) return
          if (target.closest('.map-comments, [data-node]')) return
          setAnchor(null)
        }}
      >
        <svg className="map-wires" width={size.w} height={size.h} aria-hidden="true">
          <defs>
            <marker id="map-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M 0 0 L 8 4 L 0 8 z" />
            </marker>
          </defs>
          {wires.map((wire) => (
            <path key={wire.key} d={wire.d} className={wire.hot ? 'is-hot' : undefined} markerEnd="url(#map-arrow)" />
          ))}
        </svg>
        <div className="map-grid">
          {map.files.map((file) => {
            const fileId = fileNodeId(file.path)
            const fileNotes = notesOnSpan(notes, file.path, 1, 1_000_000)
            const fileOpen = anchor?.kind === 'file' && anchor.id === fileId
            const fileRead = readPaths.has(file.path)
            return (
              <article className={fileRead ? 'map-file is-read' : 'map-file'} key={file.path}>
                <div className="map-file-top">
                  <button
                    type="button"
                    className={fileOpen ? 'map-file-name is-selected' : 'map-file-name'}
                    data-node={fileId}
                    aria-expanded={fileOpen}
                    onClick={() => toggle({ kind: 'file', id: fileId })}
                  >
                    <em>file</em>
                    <strong>{fileName(file.path)}</strong>
                    <span>{file.path}{fileNotes.length > 0 ? ` · ${fileNotes.length} ${fileNotes.length === 1 ? 'comment' : 'comments'}` : ''}</span>
                  </button>
                  <button
                    type="button"
                    className={fileRead ? 'mark-read is-read' : 'mark-read'}
                    aria-pressed={fileRead}
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={() => onToggleRead(file.path)}
                  >
                    {fileRead ? 'Read' : 'Mark as read'}
                  </button>
                </div>
                <div className="map-fns">
                  {file.functions.map((fn) => {
                    const count = notesOnSpan(notes, file.path, fn.line, fn.endLine).length
                    const open = anchor?.kind === 'function' && anchor.id === fn.id
                    return (
                      <button
                        key={fn.id}
                        type="button"
                        className={open ? 'map-fn is-selected' : 'map-fn'}
                        data-node={fn.id}
                        aria-expanded={open}
                        onClick={() => toggle({ kind: 'function', id: fn.id })}
                      >
                        <em>{fn.kind}</em>
                        <strong>{fn.name}</strong>
                        <span>
                          line {fn.line}
                          {fn.calls.length > 0 ? ` · calls ${fn.calls.map((call) => call.name).slice(0, 3).join(', ')}` : ''}
                          {count > 0 ? ` · ${count} ${count === 1 ? 'comment' : 'comments'}` : ''}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </article>
            )
          })}
        </div>
        {selected && popup && (
          <aside className="map-comments" style={{ top: popup.top, left: popup.left }} role="dialog" aria-label={`Comments on ${selected.title}`}>
            <header>
              <div>
                <p className="eyebrow">{selected.kind === 'file' ? 'File' : selected.fnKind}</p>
                <h3>{selected.title}</h3>
                <p>{selected.subtitle}</p>
              </div>
              <button type="button" className="icon-button" aria-label="Close comments" onClick={() => setAnchor(null)}>×</button>
            </header>
            {selected.notes.length === 0 ? (
              <p className="quiet">{selected.empty}</p>
            ) : (
              <ul className="map-comment-list">
                {selected.notes.map((note) => (
                  <li key={note.id} className={`map-comment is-${note.color}`}>
                    <p className="map-comment-where">
                      {note.startLine === note.endLine ? `Line ${note.startLine}` : `Lines ${note.startLine}–${note.endLine}`}
                      {' · '}
                      {NOTE_COLOR_LABELS[note.color]}
                    </p>
                    {note.note.trim() && <p className="map-comment-text">{note.note}</p>}
                    {note.messages.filter((message) => message.content.trim()).map((message, index) => (
                      <p key={`${message.role}-${index}`} className={message.role === 'user' ? 'bubble me' : 'bubble ai'}>
                        {message.content}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="text-button" onClick={() => onOpen(selected.path, selected.line)}>
              Open in code
            </button>
          </aside>
        )}
      </div>
    </section>
  )
}

function describeAnchor(map: RepoGraph, notes: Annotation[], anchor: Anchor | null) {
  if (!anchor) return null
  if (anchor.kind === 'file') {
    const path = anchor.id.slice('file:'.length)
    const file = map.files.find((item) => item.path === path)
    if (!file) return null
    return {
      kind: 'file' as const,
      title: fileName(path),
      subtitle: path,
      path,
      line: file.functions[0]?.line ?? 1,
      notes: notesOnSpan(notes, path, 1, 1_000_000),
      empty: 'No comments on this file.',
      fnKind: 'file',
    }
  }
  for (const file of map.files) {
    const fn = file.functions.find((item) => item.id === anchor.id)
    if (!fn) continue
    return {
      kind: 'function' as const,
      title: fn.name,
      subtitle: `${file.path}:${fn.line}`,
      path: file.path,
      line: fn.line,
      notes: notesOnSpan(notes, file.path, fn.line, fn.endLine),
      empty: 'No comments on this function.',
      fnKind: fn.kind,
    }
  }
  return null
}

function measure(board: HTMLElement, edges: RepoEdge[], anchor: Anchor | null, map: RepoGraph): { wires: Wire[]; size: { w: number; h: number } } {
  const origin = board.getBoundingClientRect()
  const box = (id: string) => {
    const node = board.querySelector(`[data-node="${CSS.escape(id)}"]`)
    if (!(node instanceof HTMLElement)) return null
    const rect = node.getBoundingClientRect()
    const cardNode = node.closest('.map-file')
    const card = cardNode instanceof HTMLElement ? cardNode.getBoundingClientRect() : rect
    return {
      right: card.right - origin.left,
      left: card.left - origin.left,
      cy: rect.top - origin.top + rect.height / 2,
    }
  }
  const hotIds = hotSet(anchor, map)
  const wires = edges.flatMap((edge) => {
    const from = box(edge.from)
    const to = box(edge.to)
    if (!from || !to) return []
    const forward = to.left >= from.right
    const d = forward
      ? `M ${from.right} ${from.cy} C ${(from.right + to.left) / 2} ${from.cy}, ${(from.right + to.left) / 2} ${to.cy}, ${to.left} ${to.cy}`
      : `M ${from.right} ${from.cy} C ${from.right + 48} ${from.cy + 42}, ${to.left - 48} ${to.cy + 42}, ${to.left} ${to.cy}`
    return [{ key: `${edge.from}->${edge.to}`, d, hot: hotIds.has(edge.from) || hotIds.has(edge.to) }]
  })
  wires.sort((a, b) => Number(a.hot) - Number(b.hot))
  return { wires, size: { w: board.offsetWidth, h: board.offsetHeight } }
}

function hotSet(anchor: Anchor | null, map: RepoGraph): Set<string> {
  const ids = new Set<string>()
  if (!anchor) return ids
  if (anchor.kind === 'function') {
    ids.add(anchor.id)
    return ids
  }
  const path = anchor.id.slice('file:'.length)
  const file = map.files.find((item) => item.path === path)
  for (const fn of file?.functions ?? []) ids.add(fn.id)
  return ids
}

function placePopup(board: HTMLElement, id: string): { top: number; left: number } | null {
  const node = board.querySelector(`[data-node="${CSS.escape(id)}"]`)
  if (!(node instanceof HTMLElement)) return null
  const origin = board.getBoundingClientRect()
  const rect = node.getBoundingClientRect()
  const width = 300
  let left = rect.right - origin.left + 12
  if (left + width > board.clientWidth - 8) left = Math.max(8, rect.left - origin.left - width - 12)
  return { top: Math.max(8, rect.top - origin.top), left }
}
