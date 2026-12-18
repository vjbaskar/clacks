import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { CodePane } from './components/CodePane'
import { FileTree } from './components/FileTree'
import { annotationsFromArchive, fetchArchive } from './lib/archive'
import { FlowView } from './components/FlowView'
import { Library } from './components/Library'
import { SettingsDialog } from './components/SettingsDialog'
import { TopBar } from './components/TopBar'
import { TramRail } from './components/TramRail'
import { Welcome } from './components/Welcome'
import { LINE_H, RAIL_PAD } from './lib/layout'
import { isSkippedPath, isSourcePath, isTextPath } from './lib/languages'
import { followName, type Place } from './lib/navigate'
import { clampRailWidth, loadRailWidth, saveRailWidth } from './lib/storage'
import { extractSymbols } from './lib/symbols'
import type { LineRange } from './types'
import { useWorkspace } from './useWorkspace'

export function App() {
  const workspace = useWorkspace()
  const [selection, setSelection] = useState<LineRange | null>(null)
  const [hoverLine, setHoverLine] = useState<number | null>(null)
  const [activeNote, setActiveNote] = useState<string | null>(null)
  const [treeOpen, setTreeOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [railHeight, setRailHeight] = useState(0)
  const [railWidth, setRailWidthState] = useState(loadRailWidth)
  const [trail, setTrail] = useState<Place[]>([])
  const [jumpNote, setJumpNote] = useState<string | null>(null)
  const codeScroll = useRef<HTMLDivElement>(null)
  const railScroll = useRef<HTMLDivElement>(null)
  const lock = useRef(false)
  const autoIndex = useRef<string | null>(null)

  const {
    repo,
    openPath,
    files,
    entries,
    view,
    setView,
    annotations,
    focus,
    indexed,
    fileSet,
    selectFile,
    revealLine,
    indexSources,
  } = workspace

  useEffect(() => {
    autoIndex.current = null
    setTrail([])
    setJumpNote(null)
  }, [repo?.owner, repo?.name, repo?.branch])

  useEffect(() => {
    if (!jumpNote) return
    const timer = window.setTimeout(() => setJumpNote(null), 2400)
    return () => window.clearTimeout(timer)
  }, [jumpNote])

  useEffect(() => {
    setSelection(null)
    setHoverLine(null)
    setActiveNote(null)
    setRailHeight(0)
  }, [openPath])

  const source = openPath ? files.get(openPath) : undefined
  const lineCount = useMemo(() => {
    if (!source || !openPath || !isTextPath(openPath)) return 0
    if (source.includes('\u0000') || source.length > 400_000) return 0
    return Math.min(6000, source.replace(/\n$/, '').split('\n').length)
  }, [source, openPath])

  const codeHeight = RAIL_PAD + lineCount * LINE_H + 40
  const extraBottom = Math.max(0, railHeight - codeHeight)
  const fileNotes = annotations.filter((note) => note.path === openPath)
  const activeRange = fileNotes.find((note) => note.id === activeNote) ?? null

  const noteCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const note of annotations) {
      if (!note.note.trim() && note.messages.length === 0) continue
      counts.set(note.path, (counts.get(note.path) ?? 0) + 1)
    }
    return counts
  }, [annotations])

  const onRailHeight = useCallback((height: number) => {
    setRailHeight((current) => (current === height ? current : height))
  }, [])

  const setRailWidth = useCallback((width: number) => {
    const next = clampRailWidth(width)
    setRailWidthState(next)
    saveRailWidth(next)
  }, [])

  useEffect(() => {
    if (view !== 'flow' || !repo) return
    const key = `${repo.owner}/${repo.name}`
    if (autoIndex.current === key) return
    autoIndex.current = key
    void indexSources()
  }, [view, repo, indexSources])

  const syncScroll = (from: HTMLDivElement | null, to: HTMLDivElement | null) => {
    if (!from || !to || lock.current) return
    lock.current = true
    to.scrollTop = from.scrollTop
    lock.current = false
  }

  const openFlow = () => {
    if (openPath && !isSourcePath(openPath)) {
      const candidate = entries.find((entry) => (
        entry.type === 'blob' && isSourcePath(entry.path) && !isSkippedPath(entry.path)
      ))
      if (candidate) selectFile(candidate.path)
    }
    setView('flow')
  }

  const follow = async (line: number, name: string) => {
    if (!openPath) return
    let file = indexed.get(openPath) ?? null
    if (!file && isSourcePath(openPath)) {
      const text = await workspace.readSource(openPath)
      if (text) file = extractSymbols(openPath, text)
    }
    const step = followName({
      path: openPath,
      line,
      name,
      file,
      index: indexed,
      files: fileSet,
      stack: trail,
    })
    if (!step) {
      setJumpNote(file ? `No mapped definition for ${name}.` : 'This file has no call map.')
      return
    }
    let place = step.place
    if (!step.precise) {
      const text = await workspace.readSource(place.path)
      if (text) {
        const defined = extractSymbols(place.path, text).symbols.find((symbol) => symbol.kind !== 'module' && symbol.name === place.name)
        if (defined) place = { ...place, line: defined.line }
      }
    }
    setTrail(step.stack)
    setView('code')
    revealLine(place.path, place.line)
    setJumpNote(step.back ? `Back to ${place.name}` : place.path === openPath ? place.name : `${place.name} in ${place.path}`)
  }

  const openSaved = async (file: string) => {
    const archive = await fetchArchive(file)
    await workspace.loadRepository(archive.url, annotationsFromArchive(archive))
    setLibraryOpen(false)
  }

  const library = libraryOpen
    ? <Library onClose={() => setLibraryOpen(false)} onOpen={openSaved} />
    : null

  if (!repo) {
    return (
      <>
        <Welcome
          value={workspace.draftUrl}
          loading={workspace.loadingRepo}
          error={workspace.error}
          onChange={workspace.setDraftUrl}
          onSubmit={workspace.loadRepository}
          onLibrary={() => setLibraryOpen(true)}
          onSettings={() => setSettingsOpen(true)}
        />
        {library}
        {settingsOpen && (
          <SettingsDialog
            settings={workspace.settings}
            onSave={workspace.setSettings}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </>
    )
  }

  const fileCount = entries.filter((entry) => entry.type === 'blob').length
  const symbols = openPath ? indexed.get(openPath) ?? null : null

  return (
    <div className="workspace">
      <TopBar
        repo={repo}
        view={view}
        fileCount={fileCount}
        noteCount={annotations.filter((note) => note.note.trim() || note.messages.length > 0).length}
        treeOpen={treeOpen}
        archivePath={workspace.archivePath}
        onView={(next) => {
          if (next === 'flow') openFlow()
          else setView('code')
        }}
        onTree={() => setTreeOpen((open) => !open)}
        onLibrary={() => setLibraryOpen(true)}
        onSettings={() => setSettingsOpen(true)}
        onClose={workspace.closeRepo}
      />
      <div className="workspace-body">
        <FileTree
          entries={entries}
          openPath={openPath}
          notes={noteCounts}
          truncated={workspace.truncated}
          mobileOpen={treeOpen}
          onOpen={(path) => {
            selectFile(path)
            setTreeOpen(false)
          }}
        />
        {view === 'flow' ? (
          <FlowView
            path={openPath}
            file={symbols}
            index={indexed}
            files={fileSet}
            indexing={workspace.indexing}
            progress={workspace.indexProgress}
            indexedCount={indexed.size}
            onOpen={revealLine}
            onIndex={() => void indexSources()}
          />
        ) : (
          <div className="stage" style={{ '--rail-width': `${railWidth}px` } as CSSProperties}>
            {openPath ? (
              <CodePane
                path={openPath}
                source={source}
                loading={workspace.loadingFile}
                selection={selection}
                activeRange={activeRange ? { start: activeRange.startLine, end: activeRange.endLine } : null}
                focus={focus}
                extraBottom={extraBottom}
                scrollerRef={codeScroll}
                onScroll={() => syncScroll(codeScroll.current, railScroll.current)}
                onSelect={setSelection}
                onHoverLine={setHoverLine}
                onFollow={(line, name) => void follow(line, name)}
              />
            ) : (
              <p className="pane-status">This repository has no files.</p>
            )}
            {openPath && (
              <TramRail
                path={openPath}
                source={source}
                lineCount={lineCount}
                notes={fileNotes}
                hoverLine={hoverLine}
                selection={selection}
                activeId={activeNote}
                model={workspace.settings.model}
                scrollRef={railScroll}
                onScroll={() => syncScroll(railScroll.current, codeScroll.current)}
                onCreate={(start, end) => {
                  const id = workspace.addAnnotation(openPath, start, end)
                  setActiveNote(id)
                  return id
                }}
                onUpdate={workspace.updateAnnotation}
                onDelete={(id) => {
                  workspace.deleteAnnotation(id)
                  setActiveNote((current) => (current === id ? null : current))
                }}
                onFocus={setActiveNote}
                onHeight={onRailHeight}
                width={railWidth}
                onWidth={setRailWidth}
              />
            )}
          </div>
        )}
      </div>
      {jumpNote && <p className="toast">{jumpNote}</p>}
      {workspace.error && <p className="toast">{workspace.error}</p>}
      {settingsOpen && (
        <SettingsDialog
          settings={workspace.settings}
          onSave={workspace.setSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {library}
    </div>
  )
}
