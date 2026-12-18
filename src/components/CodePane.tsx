import { useEffect, useMemo, useRef, type RefObject } from 'react'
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
  activeRange: LineRange | null
  focus: { path: string; line: number; tick: number } | null
  extraBottom: number
  scrollerRef: RefObject<HTMLDivElement | null>
  onScroll: () => void
  onSelect: (range: LineRange) => void
  onHoverLine: (line: number | null) => void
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
  onHoverLine,
}: CodePaneProps) {
  const scroller = scrollerRef
  const anchor = useRef<number | null>(null)
  const dragging = useRef(false)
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
      dragging.current = false
    }
    window.addEventListener('mouseup', end)
    return () => window.removeEventListener('mouseup', end)
  }, [])

  useEffect(() => {
    const node = scroller.current
    if (!node) return
    if (focus?.path === path) {
      node.querySelector(`[data-line="${focus.line}"]`)?.scrollIntoView({ block: 'center' })
      return
    }
    node.scrollTop = 0
  }, [focus, path, lines.length, scroller])

  const begin = (line: number, shift: boolean) => {
    dragging.current = true
    if (shift && anchor.current != null) {
      onSelect(span(anchor.current, line))
      return
    }
    anchor.current = line
    onSelect({ start: line, end: line })
  }

  return (
    <section className="code-column">
      <div className="filehead">
        <p className="crumbs">{path.split('/').map((part, index, all) => (
          <span key={`${part}-${index}`}>{part}{index < all.length - 1 ? ' / ' : ''}</span>
        ))}</p>
        <p className="filemeta">{languageLabel(path)} · {fileName(path)}</p>
      </div>
      <div
        className="code-scroll"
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
              const flashed = focus?.path === path && focus.line === line
              return (
                <div
                  key={line}
                  data-line={line}
                  className={[
                    'code-row',
                    selected ? 'is-selected' : '',
                    active ? 'is-active' : '',
                    flashed ? 'is-flash' : '',
                  ].filter(Boolean).join(' ')}
                  style={{ height: LINE_H }}
                  onMouseEnter={() => {
                    onHoverLine(line)
                    if (dragging.current && anchor.current != null) onSelect(span(anchor.current, line))
                  }}
                >
                  <button
                    type="button"
                    className="ln"
                    onMouseDown={(event) => {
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
