import type { RepoMeta, WorkspaceView } from '../types'

type TopBarProps = {
  repo: RepoMeta
  view: WorkspaceView
  fileCount: number
  noteCount: number
  treeOpen: boolean
  onView: (view: WorkspaceView) => void
  onTree: () => void
  archivePath: string | null
  branches: string[]
  branchBusy: boolean
  onBranch: (branch: string) => void
  onLibrary: () => void
  onSettings: () => void
  onClose: () => void
}

export function TopBar({ repo, view, fileCount, noteCount, treeOpen, archivePath, branches, branchBusy, onBranch, onView, onTree, onLibrary, onSettings, onClose }: TopBarProps) {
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
        <label className="branch-picker">
          <span className="sr">Branch</span>
          <select
            aria-label="Branch"
            value={repo.branch}
            disabled={branchBusy}
            onChange={(event) => onBranch(event.target.value)}
          >
            {(branches.length > 0 ? branches : [repo.branch]).map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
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
        <button type="button" role="tab" aria-selected={view === 'map'} onClick={() => onView('map')}>
          Repo map
        </button>
      </div>
      <button className="text-button" type="button" onClick={onLibrary}>Load existing</button>
      <button className="text-button" type="button" onClick={onSettings}>Settings</button>
    </header>
  )
}
