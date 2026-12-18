import { edgesFor } from '../lib/resolve'
import { fileName } from '../lib/languages'
import type { FileSymbols } from '../types'

type FlowViewProps = {
  path: string | null
  file: FileSymbols | null
  index: Map<string, FileSymbols>
  files: Set<string>
  indexing: boolean
  progress: { done: number; total: number } | null
  indexedCount: number
  onOpen: (path: string, line: number) => void
  onIndex: () => void
  onWholeRepo: () => void
  readPaths: Set<string>
  onToggleRead: (path: string) => void
}

export function FlowView({ path, file, index, files, indexing, progress, indexedCount, onOpen, onIndex, onWholeRepo, readPaths, onToggleRead }: FlowViewProps) {
  const rows = (file?.symbols ?? []).filter((symbol) => symbol.kind !== 'module' || symbol.calls.length > 0)
  const resolved = file
    ? rows.map((symbol) => ({ symbol, ...edgesFor(symbol, file, index, files) }))
    : []
  const internalCount = resolved.reduce((sum, row) => sum + row.internal.length, 0)
  const fileRead = path != null && readPaths.has(path)

  return (
    <section className={fileRead ? 'flow is-read' : 'flow'}>
      <header className="flow-head">
        <div>
          <p className="eyebrow">Call map</p>
          <h2>{path ? `How ${fileName(path)} reaches other functions` : 'Flowchart'}</h2>
          <p>
            {file
              ? `${internalCount} in-repo ${internalCount === 1 ? 'call' : 'calls'} from this file. ${indexedCount} source ${indexedCount === 1 ? 'file' : 'files'} indexed.`
              : 'Open a source file to see the functions it reaches.'}
            {progress && progress.total > 0 ? ` Reading ${progress.done} / ${progress.total}.` : ''}
          </p>
        </div>
        <div className="flow-actions">
          {path && (
            <button
              type="button"
              className={fileRead ? 'mark-read is-read' : 'mark-read'}
              aria-pressed={fileRead}
              onClick={() => onToggleRead(path)}
            >
              {fileRead ? 'Read' : 'Mark as read'}
            </button>
          )}
          <button type="button" className="map-link" onClick={onWholeRepo}>
            Whole repository
          </button>
          <button className="primary" type="button" onClick={onIndex} disabled={indexing}>
            {indexing ? 'Indexing…' : 'Index repository'}
          </button>
        </div>
      </header>
      {!file && <p className="pane-status">Choose a JavaScript, TypeScript, Python, Go, Rust, or Java file.</p>}
      {file && rows.length === 0 && (
        <p className="pane-status">No functions found in this file. The map covers functions, methods, and classes.</p>
      )}
      <div className="bands">
        {resolved.map(({ symbol, internal, external }) => (
          <section className="band" key={`${symbol.name}-${symbol.line}`}>
            <button type="button" className={fileRead ? 'station is-read' : 'station'} onClick={() => path && onOpen(path, symbol.line)}>
              <em>{symbol.kind === 'module' ? 'top of file' : symbol.kind}</em>
              <strong>{symbol.kind === 'module' ? 'module scope' : symbol.name}</strong>
              <span>line {symbol.line}</span>
            </button>
            <div className="arm" aria-hidden="true" />
            <div className="stops">
              {internal.length === 0 && <p className="quiet">No calls into other functions in this repository.</p>}
              {internal.map((edge) => {
                const target = edge.target
                if (!target) return null
                const self = target.path === path && target.name === symbol.name
                const foreign = target.path !== path
                const targetRead = readPaths.has(target.path)
                return (
                  <button
                    key={`${target.path}:${target.name}:${edge.callLine}`}
                    type="button"
                    className={['stop', foreign ? 'is-foreign' : '', targetRead ? 'is-read' : ''].filter(Boolean).join(' ')}
                    onClick={() => onOpen(target.path, target.line)}
                  >
                    <strong>{self ? `${target.name} · calls itself` : target.name}</strong>
                    <span>{target.path}:{target.line}{target.indexed ? '' : ' · not indexed'}</span>
                  </button>
                )
              })}
              {external.length > 0 && (
                <p className="outside">Also calls {external.slice(0, 8).join(', ')}{external.length > 8 ? '…' : ''}</p>
              )}
            </div>
          </section>
        ))}
      </div>
    </section>
  )
}
