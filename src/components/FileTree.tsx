import { useEffect, useMemo, useState } from 'react'
import { fileName } from '../lib/languages'
import { ancestorDirs, buildTree } from '../lib/tree'
import type { DirNode, TreeEntry } from '../types'

type FileTreeProps = {
  entries: TreeEntry[]
  openPath: string | null
  notes: Map<string, number>
  readPaths: Set<string>
  truncated: boolean
  mobileOpen: boolean
  onOpen: (path: string) => void
  onToggleRead: (path: string) => void
}

export function FileTree({ entries, openPath, notes, readPaths, truncated, mobileOpen, onOpen, onToggleRead }: FileTreeProps) {
  const tree = useMemo(() => buildTree(entries), [entries])
  const [query, setQuery] = useState('')
  const [opened, setOpened] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!openPath) return
    setOpened((current) => {
      const next = new Set(current)
      for (const dir of ancestorDirs(openPath)) next.add(dir)
      return next
    })
  }, [openPath])

  const needle = query.trim().toLowerCase()

  return (
    <aside className={mobileOpen ? 'tree is-open' : 'tree'}>
      <label className="tree-search">
        <span className="sr">Filter files</span>
        <input
          value={query}
          placeholder="Filter files"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="tree-scroll">
        {needle
          ? entries
              .filter((entry) => entry.type === 'blob' && entry.path.toLowerCase().includes(needle))
              .slice(0, 80)
              .map((entry) => (
                <FileRow
                  key={entry.path}
                  file={entry}
                  depth={0}
                  openPath={openPath}
                  notes={notes}
                  read={readPaths.has(entry.path)}
                  showPath
                  onOpen={onOpen}
                  onToggleRead={onToggleRead}
                />
              ))
          : tree.dirs.map((dir) => (
              <Folder
                key={dir.path}
                dir={dir}
                depth={0}
                opened={opened}
                openPath={openPath}
                notes={notes}
                readPaths={readPaths}
                onToggleRead={onToggleRead}
                onToggle={(path) => {
                  setOpened((current) => {
                    const next = new Set(current)
                    if (next.has(path)) next.delete(path)
                    else next.add(path)
                    return next
                  })
                }}
                onOpen={onOpen}
              />
            ))}
        {!needle && tree.files.map((file) => (
          <FileRow
            key={file.path}
            file={file}
            depth={0}
            openPath={openPath}
            notes={notes}
            read={readPaths.has(file.path)}
            onOpen={onOpen}
            onToggleRead={onToggleRead}
          />
        ))}
        {truncated && <p className="tree-note">GitHub returned a partial tree for this repository.</p>}
      </div>
    </aside>
  )
}

function Folder({
  dir,
  depth,
  opened,
  openPath,
  notes,
  readPaths,
  onToggleRead,
  onToggle,
  onOpen,
}: {
  dir: DirNode
  depth: number
  opened: Set<string>
  openPath: string | null
  notes: Map<string, number>
  readPaths: Set<string>
  onToggleRead: (path: string) => void
  onToggle: (path: string) => void
  onOpen: (path: string) => void
}) {
  const isOpen = opened.has(dir.path)
  return (
    <div>
      <button
        type="button"
        className="tree-dir"
        style={{ paddingLeft: 12 + depth * 14 }}
        aria-expanded={isOpen}
        onClick={() => onToggle(dir.path)}
      >
        <span className={isOpen ? 'chevron is-open' : 'chevron'} />
        {dir.name}
      </button>
      {isOpen && (
        <>
          {dir.dirs.map((child) => (
            <Folder
              key={child.path}
              dir={child}
              depth={depth + 1}
              opened={opened}
              openPath={openPath}
              notes={notes}
              readPaths={readPaths}
              onToggleRead={onToggleRead}
              onToggle={onToggle}
              onOpen={onOpen}
            />
          ))}
          {dir.files.map((file) => (
            <FileRow
              key={file.path}
              file={file}
              depth={depth + 1}
              openPath={openPath}
              notes={notes}
              read={readPaths.has(file.path)}
              onOpen={onOpen}
              onToggleRead={onToggleRead}
            />
          ))}
        </>
      )}
    </div>
  )
}

function FileRow({
  file,
  depth,
  openPath,
  notes,
  read,
  showPath = false,
  onOpen,
  onToggleRead,
}: {
  file: TreeEntry
  depth: number
  openPath: string | null
  notes: Map<string, number>
  read: boolean
  showPath?: boolean
  onOpen: (path: string) => void
  onToggleRead: (path: string) => void
}) {
  return (
    <div className="tree-file-row" style={{ paddingLeft: 12 + depth * 14 }}>
      <button
        type="button"
        className={file.path === openPath ? 'tree-file is-open' : 'tree-file'}
        onClick={() => onOpen(file.path)}
      >
        <span>{showPath ? file.path : fileName(file.path)}</span>
        {notes.has(file.path) && <i>{notes.get(file.path)}</i>}
      </button>
      <button
        type="button"
        className={read ? 'mark-read is-read' : 'mark-read'}
        aria-pressed={read}
        title={read ? 'Marked as read. Click to clear it.' : 'Mark as read'}
        onClick={() => onToggleRead(file.path)}
      >
        {read ? 'Read' : 'Mark read'}
      </button>
    </div>
  )
}
