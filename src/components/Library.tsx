import { useEffect, useState } from 'react'
import { formatEdited, listArchives, type ArchiveSummary } from '../lib/archive'

type LibraryProps = {
  onClose: () => void
  onOpen: (file: string) => Promise<void>
}

export function Library({ onClose, onOpen }: LibraryProps) {
  const [archives, setArchives] = useState<ArchiveSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [opening, setOpening] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    let cancelled = false
    listArchives()
      .then((found) => {
        if (!cancelled) setArchives(found)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not read saved notes.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="scrim" onMouseDown={onClose}>
      <div className="library" role="dialog" aria-labelledby="library-title" onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <div>
            <p className="eyebrow">Saved notes</p>
            <h2 id="library-title">Load existing</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close saved notes">×</button>
        </header>
        <p className="hint">
          Each repository is stored as <code>data/repositories/&lt;owner&gt;--&lt;name&gt;.yaml</code>.
          Commit that folder to GitHub, then open Load existing on another machine.
        </p>
        {loading && <p className="pane-status">Reading saved notes…</p>}
        {error && <p className="form-error">{error}</p>}
        {!loading && !error && archives.length === 0 && (
          <p className="pane-status">No saved notes yet. Comments and AI chats are written here as you work.</p>
        )}
        <div className="archive-list">
          {archives.map((archive) => (
            <button
              key={archive.file}
              type="button"
              className="archive-card"
              disabled={opening !== null}
              onClick={() => {
                setOpening(archive.file)
                void onOpen(archive.file).catch((err: unknown) => {
                  setOpening(null)
                  setError(err instanceof Error ? err.message : 'Could not open that repository.')
                })
              }}
            >
              <span className="archive-top">
                <strong>{archive.owner}/{archive.name}</strong>
                <time dateTime={archive.updated}>Edited {formatEdited(archive.updated)}</time>
              </span>
              <span className="archive-meta">
                {archive.branch || 'default branch'}
                {' · '}
                {archive.comments} {archive.comments === 1 ? 'comment' : 'comments'}
                {' · '}
                {archive.discussions} {archive.discussions === 1 ? 'AI thread' : 'AI threads'}
              </span>
              {archive.latest && <span className="archive-snippet">{archive.latest}</span>}
              <span className="archive-file">{opening === archive.file ? 'Opening…' : archive.file}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
