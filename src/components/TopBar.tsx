import type { RepoMeta } from '../types'

type TopBarProps = {
  repo: RepoMeta
  view: 'code' | 'flow'
  fileCount: number
  noteCount: number
  treeOpen: boolean
  onView: (view: 'code' | 'flow') => void
  onTree: () => void
  archivePath: string | null
  onLibrary: () => void
  onSettings: () => void
  onClose: () => void
}

export function TopBar({ repo, view, fileCount, noteCount, treeOpen, archivePath, onView, onTree, onLibrary, onSettings, onClose }: TopBarProps) {
  return (
    <header className="topbar">
      <button className="brand" type="button" onClick={onClose}>
        <img src="/clack.png" alt="" />
        Clacks
      </button>
      <button className="files-toggle" type="button" aria-expanded={treeOpen} onClick={onTree}>
        Files
      </button>
      <div className="repo-id">
        <span>{repo.owner}</span>
        <span className="slash">/</span>
        <strong>{repo.name}</strong>
        <em>{repo.branch}</em>
      </div>
      <p className="repo-stats">
        {fileCount} {fileCount === 1 ? 'file' : 'files'}
        {noteCount > 0 ? ` · ${noteCount} ${noteCount === 1 ? 'note' : 'notes'}` : ''}
        {archivePath ? <span className="saved" title={archivePath}>Saved</span> : ''}
      </p>
      <div className="view-switch" role="tablist" aria-label="Repository view">
        <button type="button" role="tab" aria-selected={view === 'code'} onClick={() => onView('code')}>
          Code
        </button>
        <button type="button" role="tab" aria-selected={view === 'flow'} onClick={() => onView('flow')}>
          Flowchart
        </button>
      </div>
      <button className="text-button" type="button" onClick={onLibrary}>Load existing</button>
      <button className="text-button" type="button" onClick={onSettings}>Settings</button>
    </header>
  )
}
