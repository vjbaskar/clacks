import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { LINE_H, RAIL_PAD, placeCards } from '../lib/layout'
import { RAIL_WIDTH_MIN, RAIL_WIDTH_STEP } from '../lib/storage'
import { streamChat } from '../lib/ollama'
import { passageContext } from '../lib/prompt'
import { NOTE_COLOR_LABELS, NOTE_COLORS, type Annotation, type LineRange } from '../types'

const CARD_GAP = 14

type TramRailProps = {
  path: string
  source: string | undefined
  lineCount: number
  notes: Annotation[]
  hoverLine: number | null
  selection: LineRange | null
  activeId: string | null
  model: string
  onCreate: (start: number, end: number) => string
  onUpdate: (id: string, updater: (note: Annotation) => Annotation) => void
  onDelete: (id: string) => void
  onFocus: (id: string) => void
  onHeight: (height: number) => void
  scrollRef: RefObject<HTMLDivElement | null>
  onScroll: () => void
  width: number
  maxWidth: number
  onWidth: (width: number) => void
}

export function TramRail({
  path,
  source,
  lineCount,
  notes,
  hoverLine,
  selection,
  activeId,
  model,
  onCreate,
  onUpdate,
  onDelete,
  onFocus,
  onHeight,
  scrollRef,
  onScroll,
  width,
  maxWidth,
  onWidth,
}: TramRailProps) {
  const [heights, setHeights] = useState<Record<string, number>>({})
  const codeHeight = RAIL_PAD + lineCount * LINE_H + 40

  const placed = useMemo(() => {
    const seeds = notes.map((note) => ({
      id: note.id,
      startLine: note.startLine,
      height: heights[note.id] ?? 168,
    }))
    return placeCards(seeds, RAIL_PAD, LINE_H, CARD_GAP)
  }, [notes, heights])

  const contentHeight = Math.max(
    codeHeight,
    ...placed.map((card) => card.top + (heights[card.id] ?? 168) + 32),
  )

  useEffect(() => {
    onHeight(contentHeight)
  }, [contentHeight, onHeight])

  const byId = new Map(placed.map((card) => [card.id, card]))
  const addLine = selection?.start ?? hoverLine

  return (
    <aside className="rail" aria-label="Notes on this file">
      <button
        type="button"
        className="rail-resize"
        aria-label="Drag to resize the notes column"
        onPointerDown={(event) => {
          event.preventDefault()
          const handle = event.currentTarget
          const startX = event.clientX
          const startWidth = width
          handle.setPointerCapture(event.pointerId)
          const move = (ev: PointerEvent) => onWidth(startWidth + (startX - ev.clientX))
          const stop = () => {
            handle.removeEventListener('pointermove', move)
            handle.removeEventListener('pointerup', stop)
            handle.removeEventListener('pointercancel', stop)
          }
          handle.addEventListener('pointermove', move)
          handle.addEventListener('pointerup', stop)
          handle.addEventListener('pointercancel', stop)
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') onWidth(width + 16)
          if (event.key === 'ArrowRight') onWidth(width - 16)
        }}
      />
      <div className="filehead">
        <p className="crumbs">Clacks</p>
        <div className="rail-width">
          <button
            type="button"
            aria-label="Decrease notes width"
            title="Decrease width"
            disabled={width <= RAIL_WIDTH_MIN}
            onClick={() => onWidth(width - RAIL_WIDTH_STEP)}
          >
            −
          </button>
          <button
            type="button"
            aria-label="Increase notes width"
            title={width >= maxWidth ? 'This is as wide as the window allows' : 'Increase width'}
            disabled={width >= maxWidth}
            onClick={() => onWidth(width + RAIL_WIDTH_STEP)}
          >
            +
          </button>
        </div>
      </div>
      <div className="rail-scroll" ref={scrollRef} onScroll={onScroll}>
        <div className="rail-inner" style={{ height: contentHeight }}>
          <svg className="tram-svg" width="100%" height={contentHeight} aria-hidden="true">
            <line className="tram-track" x1="16" y1="0" x2="16" y2={contentHeight} />
            {notes.map((note) => {
              const card = byId.get(note.id)
              if (!card) return null
              const y1 = RAIL_PAD + (note.startLine - 1) * LINE_H + LINE_H / 2
              const y2 = card.top + 22
              return (
                <g key={note.id}>
                  <circle className="tram-stop" cx="16" cy={y1} r="3.5" />
                  <path className="tram-link" d={`M 16 ${y1} C 32 ${y1}, 28 ${y2}, 44 ${y2}`} />
                </g>
              )
            })}
          </svg>
          {addLine != null && (
            <button
              type="button"
              className="tram-add"
              style={{ top: RAIL_PAD + (addLine - 1) * LINE_H }}
              onClick={() => {
                const range = selection && addLine >= selection.start && addLine <= selection.end
                  ? selection
                  : { start: addLine, end: addLine }
                const id = onCreate(range.start, range.end)
                onFocus(id)
              }}
            >
              +
              <span className="sr">Add a note on line {addLine}</span>
            </button>
          )}
          {notes.length === 0 && (
            <p className="rail-hint">
              Select line numbers to leave a message on the clacks: a comment, or a chat with AI about that passage.
            </p>
          )}
          {notes.map((note) => {
            const card = byId.get(note.id)
            if (!card) return null
            return (
              <NoteCard
                key={note.id}
                note={note}
                top={card.top}
                active={note.id === activeId}
                source={source}
                path={path}
                model={model}
                onMeasure={(height) => {
                  setHeights((current) => {
                    const previous = current[note.id]
                    if (previous != null && Math.abs(previous - height) < 2) return current
                    return { ...current, [note.id]: height }
                  })
                }}
                onUpdate={onUpdate}
                onDelete={onDelete}
                onFocus={onFocus}
              />
            )
          })}
        </div>
      </div>
    </aside>
  )
}

function NoteCard({
  note,
  top,
  active,
  source,
  path,
  model,
  onMeasure,
  onUpdate,
  onDelete,
  onFocus,
}: {
  note: Annotation
  top: number
  active: boolean
  source: string | undefined
  path: string
  model: string
  onMeasure: (height: number) => void
  onUpdate: TramRailProps['onUpdate']
  onDelete: (id: string) => void
  onFocus: (id: string) => void
}) {
  const ref = useRef<HTMLElement>(null)
  const [confirming, setConfirming] = useState(false)
  const [minimized, setMinimized] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new ResizeObserver(() => onMeasure(node.offsetHeight))
    observer.observe(node)
    onMeasure(node.offsetHeight)
    return () => observer.disconnect()
  }, [onMeasure, note.id])

  return (
    <article
      id={`note-${note.id}`}
      ref={ref}
      className={['note-card', `is-${note.color}`, active ? 'is-active' : '', minimized ? 'is-min' : ''].filter(Boolean).join(' ')}
      style={{ top }}
      onMouseDown={() => onFocus(note.id)}
    >
      <header>
        <span>{note.startLine === note.endLine ? `Line ${note.startLine}` : `Lines ${note.startLine}–${note.endLine}`}</span>
        <div className="note-actions">
          <button
            type="button"
            className="icon-button"
            aria-label={minimized ? 'Expand comment' : 'Minimise comment'}
            aria-expanded={!minimized}
            title={minimized ? 'Expand' : 'Minimise'}
            onClick={() => setMinimized((current) => !current)}
          >
            {minimized ? '+' : '−'}
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => {
              if (!confirming && (note.note.trim() || note.messages.length > 0)) {
                setConfirming(true)
                return
              }
              onDelete(note.id)
            }}
          >
            {confirming ? 'Delete' : '×'}
          </button>
        </div>
      </header>
      {!minimized && (
        <>
          <div className="mode-switch" role="group" aria-label="Note or AI chat">
            <button
              type="button"
              aria-pressed={note.panel === 'note'}
              onClick={() => onUpdate(note.id, (current) => ({ ...current, panel: 'note' }))}
            >
              Comment
            </button>
            <button
              type="button"
              aria-pressed={note.panel === 'chat'}
              onClick={() => onUpdate(note.id, (current) => ({ ...current, panel: 'chat' }))}
            >
              Ask AI
            </button>
          </div>
          {note.panel === 'note' ? (
            <>
              <div className="note-colors" role="group" aria-label="Comment meaning">
                {NOTE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`swatch is-${color}`}
                    aria-label={NOTE_COLOR_LABELS[color]}
                    aria-pressed={note.color === color}
                    title={NOTE_COLOR_LABELS[color]}
                    onClick={() => onUpdate(note.id, (current) => ({ ...current, color }))}
                  />
                ))}
                <span className="note-meaning">{NOTE_COLOR_LABELS[note.color]}</span>
              </div>
              <textarea
                value={note.note}
                placeholder="How this passage works…"
                aria-label="Comment on how this code works"
                onChange={(event) => {
                  const value = event.target.value
                  onUpdate(note.id, (current) => ({ ...current, note: value }))
                }}
              />
            </>
          ) : (
            <AiChat note={note} source={source} path={path} model={model} onUpdate={onUpdate} />
          )}
        </>
      )}
    </article>
  )
}

function AiChat({
  note,
  source,
  path,
  model,
  onUpdate,
}: {
  note: Annotation
  source: string | undefined
  path: string
  model: string
  onUpdate: TramRailProps['onUpdate']
}) {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  const bottom = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest' })
  }, [note.messages, busy])

  useEffect(() => () => abort.current?.abort(), [])

  const ask = async (text: string) => {
    const question = text.trim()
    if (!question || busy) return
    if (!source) {
      setFailure('The file is still loading.')
      return
    }
    setDraft('')
    setFailure(null)
    setBusy(true)
    const history = [...note.messages, { role: 'user' as const, content: question }]
    onUpdate(note.id, (current) => ({ ...current, panel: 'chat', messages: history }))
    const controller = new AbortController()
    abort.current = controller
    let acc = ''
    let frame = 0
    const flush = () => {
      frame = 0
      const content = acc
      onUpdate(note.id, (current) => ({
        ...current,
        panel: 'chat',
        messages: [...history, { role: 'assistant', content }],
      }))
    }
    try {
      await streamChat({
        model,
        signal: controller.signal,
        messages: [
          { role: 'system', content: passageContext(source, note.startLine, note.endLine, path) },
          ...history,
        ],
        onToken: (token) => {
          acc += token
          if (!frame) frame = requestAnimationFrame(flush)
        },
      })
      if (frame) cancelAnimationFrame(frame)
      if (acc) flush()
      if (!acc.trim()) {
        onUpdate(note.id, (current) => ({
          ...current,
          messages: [...history, { role: 'assistant', content: 'The model returned an empty reply.' }],
        }))
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setFailure(err instanceof Error ? err.message : 'The local model did not answer.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ai-chat">
      <div className="ai-log">
        {note.messages.length === 0 && (
          <button type="button" className="suggest" disabled={busy} onClick={() => void ask('How does this passage work?')}>
            How does this passage work?
          </button>
        )}
        {note.messages.map((message, index) => (
          <p key={`${message.role}-${index}`} className={message.role === 'user' ? 'bubble me' : 'bubble ai'}>
            {message.content}
          </p>
        ))}
        {busy && note.messages.at(-1)?.role !== 'assistant' && <p className="bubble pending">Reading this passage…</p>}
        <div ref={bottom} />
      </div>
      {failure && <p className="form-error">{failure}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void ask(draft)
        }}
      >
        <input
          value={draft}
          placeholder="Ask about these lines"
          aria-label="Ask AI about the selected lines"
          disabled={busy}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" disabled={busy || !draft.trim()}>Send</button>
      </form>
    </div>
  )
}
