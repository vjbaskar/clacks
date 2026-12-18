import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  annotationsFromArchive,
  archiveFileName,
  fetchArchiveIfPresent,
  notesSignature,
  saveNoteArchive,
  substantiveNotes,
} from './lib/archive'
import { chooseInitialPath, fetchBranches, fetchFile, fetchRepo, fetchTree, orderBranches, parseRepoInput } from './lib/github'
import { isSkippedPath, isSourcePath } from './lib/languages'
import { extractSymbols } from './lib/symbols'
import { loadLastRepo, loadNotes, loadReadPaths, loadSettings, saveLastRepo, saveNotes, saveReadPaths, saveSettings } from './lib/storage'
import type { Annotation, FileSymbols, RepoMeta, Settings, TreeEntry, WorkspaceView } from './types'

const INDEX_LIMIT = 28

export function useWorkspace() {
  const [settings, setSettingsState] = useState<Settings>(() => loadSettings())
  const [draftUrl, setDraftUrl] = useState(() => loadLastRepo())
  const [repo, setRepo] = useState<RepoMeta | null>(null)
  const [entries, setEntries] = useState<TreeEntry[]>([])
  const [truncated, setTruncated] = useState(false)
  const [openPath, setOpenPath] = useState<string | null>(null)
  const [files, setFiles] = useState<Map<string, string>>(new Map())
  const [loadingRepo, setLoadingRepo] = useState(false)
  const [loadingFile, setLoadingFile] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<WorkspaceView>('code')
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [focus, setFocus] = useState<{ path: string; line: number; tick: number } | null>(null)
  const [indexing, setIndexing] = useState(false)
  const [indexProgress, setIndexProgress] = useState<{ done: number; total: number } | null>(null)
  const [archivePath, setArchivePath] = useState<string | null>(null)
  const [readPaths, setReadPaths] = useState<Set<string>>(new Set())
  const [branches, setBranches] = useState<string[]>([])
  const [switchingBranch, setSwitchingBranch] = useState(false)

  const filesRef = useRef(files)
  filesRef.current = files
  const annotationsRef = useRef(annotations)
  annotationsRef.current = annotations
  const readPathsRef = useRef(readPaths)
  readPathsRef.current = readPaths
  const repoRef = useRef(repo)
  repoRef.current = repo
  const notesRepo = useRef<string | null>(null)
  const symbolCache = useRef(new Map<string, { size: number; symbols: FileSymbols }>())
  const indexRun = useRef(0)
  const branchRun = useRef(0)
  const focusTick = useRef(0)
  const archiveSignature = useRef('')
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  useEffect(() => {
    const current = repoRef.current
    if (!current) return
    let cancel = false
    void fetchBranches(current.owner, current.name, settingsRef.current.githubToken)
      .then((names) => {
        if (cancel) return
        setBranches(orderBranches(names, current.branch, current.defaultBranch))
      })
      .catch(() => {
        if (!cancel) setBranches(orderBranches([], current.branch, current.defaultBranch))
      })
    return () => {
      cancel = true
    }
  }, [repo?.owner, repo?.name, settings.githubToken])

  const setSettings = useCallback((next: Settings) => {
    setSettingsState(next)
    saveSettings(next)
  }, [])

  const persistArchive = useCallback(async (meta: RepoMeta, notes: Annotation[], read: Iterable<string>) => {
    const marked = [...read]
    const signature = notesSignature(notes, marked)
    if ((!substantiveNotes(notes).length && marked.length === 0) || signature === archiveSignature.current) return
    archiveSignature.current = signature
    try {
      const file = await saveNoteArchive(meta, notes, marked)
      if (repoRef.current?.owner === meta.owner && repoRef.current?.name === meta.name) setArchivePath(file)
    } catch (err) {
      archiveSignature.current = ''
      setError(err instanceof Error ? err.message : 'Could not save notes to data/repositories.')
    }
  }, [])

  useEffect(() => {
    if (!repo || notesRepo.current !== `${repo.owner}/${repo.name}`) return
    const handle = window.setTimeout(() => {
      saveNotes(repo, annotations)
      saveReadPaths(repo, readPaths)
      void persistArchive(repo, annotations, readPaths)
    }, 500)
    return () => window.clearTimeout(handle)
  }, [annotations, readPaths, repo, persistArchive])

  const fileSet = useMemo(
    () => new Set(entries.filter((entry) => entry.type === 'blob').map((entry) => entry.path)),
    [entries],
  )

  const indexed = useMemo(() => {
    const out = new Map<string, FileSymbols>()
    for (const [path, source] of files) {
      if (!isSourcePath(path)) continue
      const cached = symbolCache.current.get(path)
      if (cached && cached.size === source.length) {
        out.set(path, cached.symbols)
        continue
      }
      try {
        const symbols = extractSymbols(path, source)
        symbolCache.current.set(path, { size: source.length, symbols })
        out.set(path, symbols)
      } catch {
        // One unreadable file should not blank the map.
      }
    }
    return out
  }, [files])

  const readSource = useCallback(async (path: string): Promise<string | null> => {
    const cached = filesRef.current.get(path)
    if (cached != null) return cached
    const currentRepo = repoRef.current
    if (!currentRepo) return null
    try {
      const text = await fetchFile(currentRepo.owner, currentRepo.name, currentRepo.branch, path, settingsRef.current.githubToken)
      if (repoRef.current?.branch !== currentRepo.branch || repoRef.current.owner !== currentRepo.owner) return null
      setFiles((current) => {
        if (current.has(path)) return current
        const next = new Map(current)
        next.set(path, text)
        return next
      })
      return text
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that file.')
      return null
    }
  }, [])

  const ensureFile = useCallback(async (path: string) => {
    if (filesRef.current.has(path)) return
    setLoadingFile(true)
    setError(null)
    try {
      await readSource(path)
    } finally {
      setLoadingFile(false)
    }
  }, [readSource])

  const selectFile = useCallback((path: string) => {
    setAnnotations((current) => current.filter((note) => note.note.trim() || note.messages.length > 0))
    setOpenPath(path)
    setFocus(null)
    void ensureFile(path)
  }, [ensureFile])

  const revealLine = useCallback((path: string, line: number) => {
    setAnnotations((current) => current.filter((note) => note.note.trim() || note.messages.length > 0))
    setView('code')
    setOpenPath(path)
    focusTick.current += 1
    setFocus({ path, line, tick: focusTick.current })
    void ensureFile(path)
  }, [ensureFile])

  const loadRepository = useCallback(async (input: string, imported?: Annotation[], importedRead?: string[]) => {
    const location = parseRepoInput(input)
    if (!location) {
      setError('Use a GitHub URL, or owner/name.')
      return
    }
    const previous = repoRef.current
    if (previous && notesRepo.current === `${previous.owner}/${previous.name}`) {
      saveNotes(previous, annotationsRef.current)
      void persistArchive(previous, annotationsRef.current, readPathsRef.current)
    }
    setLoadingRepo(true)
    setError(null)
    setBranches([])
    setIndexProgress(null)
    indexRun.current += 1
    try {
      const meta = await fetchRepo(location.owner, location.name, settings.githubToken)
      const branch = location.branch || meta.defaultBranch
      const tree = await fetchTree(location.owner, location.name, branch, settings.githubToken)
      const nextRepo = { ...meta, branch }
      const blobs = tree.entries.filter((entry) => entry.type === 'blob').map((entry) => entry.path)
      const initial = chooseInitialPath(blobs, location.path)
      notesRepo.current = `${nextRepo.owner}/${nextRepo.name}`
      symbolCache.current.clear()
      let nextNotes = imported ?? loadNotes(nextRepo)
      let nextRead = loadReadPaths(nextRepo)
      if (imported) {
        if (importedRead) nextRead = new Set(importedRead)
        archiveSignature.current = notesSignature(imported, nextRead)
        saveReadPaths(nextRepo, nextRead)
        setArchivePath(`data/repositories/${archiveFileName(nextRepo.owner, nextRepo.name)}`)
      } else {
        const saved = await fetchArchiveIfPresent(archiveFileName(nextRepo.owner, nextRepo.name))
        const savedNotes = saved ? annotationsFromArchive(saved) : []
        const storedMax = Math.max(0, ...nextNotes.map((note) => note.updatedAt))
        const savedMax = saved ? Date.parse(saved.updated) || 0 : 0
        if (saved && savedMax >= storedMax) {
          nextNotes = savedNotes
          nextRead = new Set(saved.read)
          saveReadPaths(nextRepo, nextRead)
          archiveSignature.current = notesSignature(savedNotes, nextRead)
          setArchivePath(`data/repositories/${archiveFileName(nextRepo.owner, nextRepo.name)}`)
        } else {
          archiveSignature.current = ''
          setArchivePath(null)
        }
      }
      setRepo(nextRepo)
      setReadPaths(nextRead)
      setEntries(tree.entries)
      setTruncated(tree.truncated)
      setFiles(new Map())
      setAnnotations(nextNotes)
      setView('code')
      setFocus(null)
      saveLastRepo(input.trim())
      setDraftUrl(input.trim())
      setOpenPath(initial)
      if (initial) {
        setLoadingFile(true)
        try {
          const text = await fetchFile(nextRepo.owner, nextRepo.name, branch, initial, settingsRef.current.githubToken)
          setFiles(new Map([[initial, text]]))
        } finally {
          setLoadingFile(false)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that repository.')
    } finally {
      setLoadingRepo(false)
    }
  }, [persistArchive, settings.githubToken])

  const switchBranch = useCallback(async (branch: string) => {
    const current = repoRef.current
    if (!current || !branch || branch === current.branch || switchingBranch) return
    const run = ++branchRun.current
    setSwitchingBranch(true)
    setError(null)
    indexRun.current += 1
    setIndexing(false)
    try {
      const tree = await fetchTree(current.owner, current.name, branch, settingsRef.current.githubToken)
      if (branchRun.current !== run) return
      const blobs = tree.entries.filter((entry) => entry.type === 'blob').map((entry) => entry.path)
      const nextPath = openPath && blobs.includes(openPath) ? openPath : chooseInitialPath(blobs)
      symbolCache.current.clear()
      setRepo({ ...current, branch })
      setEntries(tree.entries)
      setTruncated(tree.truncated)
      setFiles(new Map())
      setOpenPath(nextPath)
      setFocus(null)
      setIndexProgress(null)
      if (nextPath) {
        setLoadingFile(true)
        try {
          const text = await fetchFile(current.owner, current.name, branch, nextPath, settingsRef.current.githubToken)
          if (branchRun.current !== run) return
          setFiles(new Map([[nextPath, text]]))
        } finally {
          setLoadingFile(false)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that branch.')
    } finally {
      setSwitchingBranch(false)
    }
  }, [openPath, switchingBranch])

  const indexSources = useCallback(async (scope: 'near' | 'repo' = 'near') => {
    const currentRepo = repoRef.current
    if (!currentRepo || indexing) return
    const run = ++indexRun.current
    const dir = openPath ? openPath.split('/').slice(0, -1).join('/') : ''
    const limit = scope === 'repo' ? 80 : INDEX_LIMIT
    const ranked = entries
      .filter((entry) => (
        entry.type === 'blob' &&
        isSourcePath(entry.path) &&
        !isSkippedPath(entry.path) &&
        entry.size > 0 &&
        entry.size < 120_000 &&
        !filesRef.current.has(entry.path)
      ))
      .sort((a, b) => {
        if (scope === 'repo') return a.path < b.path ? -1 : a.path > b.path ? 1 : 0
        const aNear = dir && a.path.startsWith(`${dir}/`) ? 0 : 1
        const bNear = dir && b.path.startsWith(`${dir}/`) ? 0 : 1
        return aNear - bNear || a.size - b.size
      })
      .slice(0, limit)

    if (ranked.length === 0) {
      setIndexProgress({ done: filesRef.current.size, total: filesRef.current.size })
      return
    }

    setIndexing(true)
    setIndexProgress({ done: 0, total: ranked.length })
    let cursor = 0
    let done = 0
    const worker = async () => {
      while (cursor < ranked.length && indexRun.current === run) {
        const entry = ranked[cursor]
        cursor += 1
        try {
          const text = await fetchFile(currentRepo.owner, currentRepo.name, currentRepo.branch, entry.path, settingsRef.current.githubToken)
          if (indexRun.current !== run) return
          setFiles((current) => {
            if (current.has(entry.path)) return current
            const next = new Map(current)
            next.set(entry.path, text)
            return next
          })
        } catch {
          // Skip files that will not download and keep reading the rest.
        } finally {
          done += 1
          if (indexRun.current === run) setIndexProgress({ done, total: ranked.length })
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, ranked.length) }, () => worker()))
    if (indexRun.current === run) setIndexing(false)
  }, [entries, indexing, openPath])

  const addAnnotation = useCallback((path: string, start: number, end: number) => {
    let created: string = crypto.randomUUID()
    setAnnotations((current) => {
      const existing = current.find((note) => note.path === path && note.startLine === start && note.endLine === end)
      if (existing) {
        created = existing.id
        return current
      }
      const note: Annotation = {
        id: created,
        path,
        startLine: start,
        endLine: end,
        note: '',
        messages: [],
        panel: 'note',
        color: 'white',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      return [...current, note]
    })
    return created
  }, [])

  const updateAnnotation = useCallback((id: string, updater: (note: Annotation) => Annotation) => {
    setAnnotations((current) => current.map((note) => (note.id === id ? updater({ ...note, updatedAt: Date.now() }) : note)))
  }, [])

  const deleteAnnotation = useCallback((id: string) => {
    setAnnotations((current) => current.filter((note) => note.id !== id))
  }, [])

  const toggleRead = useCallback((path: string) => {
    const current = repoRef.current
    if (!current) return
    setReadPaths((previous) => {
      const next = new Set(previous)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      saveReadPaths(current, next)
      return next
    })
  }, [])

  const closeRepo = useCallback(() => {
    const previous = repoRef.current
    if (previous && notesRepo.current === `${previous.owner}/${previous.name}`) {
      saveNotes(previous, annotationsRef.current)
    }
    if (previous) void persistArchive(previous, annotationsRef.current, readPathsRef.current)
    notesRepo.current = null
    setArchivePath(null)
    indexRun.current += 1
    setRepo(null)
    setEntries([])
    setOpenPath(null)
    setFiles(new Map())
    setAnnotations([])
    setReadPaths(new Set())
    setBranches([])
    setSwitchingBranch(false)
    setError(null)
    setView('code')
    setFocus(null)
    setIndexing(false)
  }, [persistArchive])

  return {
    settings,
    setSettings,
    draftUrl,
    setDraftUrl,
    repo,
    entries,
    truncated,
    openPath,
    files,
    loadingRepo,
    loadingFile,
    error,
    view,
    setView,
    annotations,
    focus,
    indexing,
    indexProgress,
    fileSet,
    indexed,
    selectFile,
    revealLine,
    readSource,
    loadRepository,
    branches,
    switchingBranch,
    switchBranch,
    indexSources,
    addAnnotation,
    updateAnnotation,
    deleteAnnotation,
    readPaths,
    toggleRead,
    closeRepo,
    archivePath,
  }
}
