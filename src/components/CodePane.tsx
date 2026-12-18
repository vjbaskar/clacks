import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type RefObject } from 'react'
import { highlightLines } from '../lib/highlight'
import { fileName, highlightLanguage, isTextPath, languageLabel } from '../lib/languages'
import { LINE_H } from '../lib/layout'
import type { LineRange } from '../types'

const MAX_LINES = 6000

type CodePaneProps = {
  path: string
  source: string | undefined
  loading: boolean
  selection: LineRange | null
  activeRange: (LineRange & { color: string }) | null
  focus: { path: string; line: number; tick: number } | null
  extraBottom: number
  scrollerRef: RefObject<HTMLDivElement | null>
  onScroll: () => void
  onSelect: (range: LineRange) => void
  onCommit: (range: LineRange) => void
  onHoverLine: (line: number | null) => void
  onFollow: (line: number, name: string) => void
}

export function CodePane({
  path,
  source,
  loading,
  selection,
  activeRange,
  focus,
  extraBottom,
  scrollerRef,
  onScroll,
  onSelect,
  onCommit,
  onHoverLine,
  onFollow,
}: CodePaneProps) {
  const scroller = scrollerRef
  const anchor = useRef<number | null>(null)
  const dragging = useRef(false)
  const rangeRef = useRef<LineRange | null>(null)
  const [armed, setArmed] = useState(false)
  const language = highlightLanguage(path)
  const binary = Boolean(source?.includes('\u0000'))
  const huge = Boolean(source && source.length > 400_000)
  const previewable = Boolean(source) && isTextPath(path) && !binary && !huge

  const lines = useMemo(() => {
    if (!source || !previewable) return []
    return highlightLines(source, language).slice(0, MAX_LINES)
  }, [source, previewable, language])

  const truncated = Boolean(source && previewable && source.replace(/\n$/, '').split('\n').length > MAX_LINES)

  useEffect(() => {
    const end = () => {
      const range = rangeRef.current
      const wasDragging = dragging.current
      dragging.current = false
      if (wasDragging && range && range.start !== range.end) onCommit(range)
    }
    const arm = (event: KeyboardEvent) => setArmed(event.ctrlKey || event.metaKey)
    const disarm = (event: KeyboardEvent) => setArmed(event.ctrlKey || event.metaKey)
    const blur = () => setArmed(false)
    window.addEventListener('mouseup', end)
    window.addEventListener('keydown', arm)
    window.addEventListener('keyup', disarm)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('mouseup', end)
      window.removeEventListener('keydown', arm)
      window.removeEventListener('keyup', disarm)
      window.removeEventListener('blur', blur)
    }
  }, [onCommit])

  useEffect(() => {
    const node = scroller.current
    if (!node) return
    if (focus?.path === path) {
      node.querySelector(`[data-line="${focus.line}"]`)?.scrollIntoView({ block: 'center' })
      return
    }
    node.scrollTop = 0
  }, [focus, path, lines.length, scroller])

  const followClick = (event: ReactMouseEvent, line: number) => {
    if (!event.ctrlKey && !event.metaKey) return
    if ((event.target as HTMLElement).closest('.ln')) return
    event.preventDefault()
    const name = identifierAtPoint(event.clientX, event.clientY)
    if (name) onFollow(line, name)
  }

  const begin = (line: number, shift: boolean) => {
    dragging.current = true
    const range = shift && anchor.current != null ? span(anchor.current, line) : { start: line, end: line }
    if (!(shift && anchor.current != null)) anchor.current = line
    rangeRef.current = range
    onSelect(range)
  }

  return (
    <section className="code-column">
      <div className="filehead">
        <p className="crumbs">{path.split('/').map((part, index, all) => (
          <span key={`${part}-${index}`}>{part}{index < all.length - 1 ? ' / ' : ''}</span>
        ))}</p>
        <p className="filemeta">{languageLabel(path)} · {fileName(path)} · Ctrl-click or ⌘-click follows a name</p>
      </div>
      <div
        className={armed ? 'code-scroll is-armed' : 'code-scroll'}
        ref={scroller}
        onScroll={onScroll}
        onMouseLeave={() => onHoverLine(null)}
      >
        {loading && !source && <p className="pane-status">Fetching {fileName(path)}…</p>}
        {!loading && !source && <p className="pane-status">This file is not loaded yet.</p>}
        {source && !isTextPath(path) && !binary && <p className="pane-status">No preview for this file.</p>}
        {binary && <p className="pane-status">Binary file. The clacks is for text.</p>}
        {huge && <p className="pane-status">This file is too large to lay out as lines.</p>}
        {lines.length > 0 && (
          <div className="code-inner" style={{ paddingBottom: extraBottom }}>
            {lines.map((html, index) => {
              const line = index + 1
              const selected = selection != null && line >= selection.start && line <= selection.end
              const active = activeRange != null && line >= activeRange.start && line <= activeRange.end
              const commentColor = active ? activeRange.color : ''
              const flashed = focus?.path === path && focus.line === line
              return (
                <div
                  key={line}
                  data-line={line}
                  className={[
                    'code-row',
                    selected ? 'is-selected' : '',
                    active ? `is-active is-${commentColor}` : '',
                    flashed ? 'is-flash' : '',
                  ].filter(Boolean).join(' ')}
                  style={{ height: LINE_H }}
                  onMouseEnter={() => {
                    onHoverLine(line)
                    if (dragging.current && anchor.current != null) {
                      const range = span(anchor.current, line)
                      rangeRef.current = range
                      onSelect(range)
                    }
                  }}
                  onMouseDown={(event) => followClick(event, line)}
                  onContextMenu={(event) => {
                    if (!event.ctrlKey) return
                    event.preventDefault()
                  }}
                >
                  <button
                    type="button"
                    className="ln"
                    onMouseDown={(event) => {
                      if (event.ctrlKey || event.metaKey) return
                      event.preventDefault()
                      begin(line, event.shiftKey)
                    }}
                  >
                    {line}
                  </button>
                  <code dangerouslySetInnerHTML={{ __html: html || ' ' }} />
                </div>
              )
            })}
            {truncated && <p className="pane-status">Showing the first {MAX_LINES} lines.</p>}
          </div>
        )}
      </div>
    </section>
  )
}

function span(a: number, b: number): LineRange {
  return { start: Math.min(a, b), end: Math.max(a, b) }
}

function identifierAtPoint(x: number, y: number): string | null {
  const positioned = document.caretPositionFromPoint?.(x, y)
  const range = positioned ? null : document.caretRangeFromPoint?.(x, y)
  const node = positioned?.offsetNode ?? range?.startContainer
  let offset = positioned?.offset ?? range?.startOffset ?? 0
  if (!node || node.nodeType !== Node.TEXT_NODE) return null
  const text = node.textContent ?? ''
  if (offset > 0 && offset === text.length) offset -= 1
  if (!/[A-Za-z0-9_]/.test(text[offset] ?? '') && offset > 0 && /[A-Za-z0-9_]/.test(text[offset - 1] ?? '')) offset -= 1
  if (!/[A-Za-z0-9_]/.test(text[offset] ?? '')) return null
  let start = offset
  let end = offset + 1
  while (start > 0 && /[A-Za-z0-9_]/.test(text[start - 1])) start -= 1
  while (end < text.length && /[A-Za-z0-9_]/.test(text[end])) end += 1
  const word = text.slice(start, end)
  return /^[A-Za-z_]/.test(word) ? word : null
}
