import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { parse } from 'yaml'

const DIRECTORY = path.resolve(process.cwd(), 'data/repositories')
const FILE_NAME = /^[A-Za-z0-9._-]+--[A-Za-z0-9._-]+\.yaml$/

type ArchiveNote = {
  path?: string
  comment?: string
  updated?: string | Date
  discussion?: { content?: string }[]
}

type ArchiveDoc = {
  repository?: string
  owner?: string
  name?: string
  branch?: string
  updated?: string | Date
  notes?: ArchiveNote[]
}

export function notesArchivePlugin(): Plugin {
  const handle = async (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => {
    const url = req.url || ''
    if (!url.startsWith('/api/notes')) {
      next()
      return
    }
    try {
      await mkdir(DIRECTORY, { recursive: true })
      const name = decodeURIComponent(url.split('?')[0].replace(/^\/api\/notes\/?/, ''))
      if ((req.method === 'GET' || req.method === 'HEAD') && !name) {
        const archives = await listArchives()
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ archives }))
        return
      }
      if (!FILE_NAME.test(name)) {
        res.statusCode = 400
        res.end('Invalid archive name')
        return
      }
      const fullPath = path.join(DIRECTORY, name)
      if (req.method === 'GET' || req.method === 'HEAD') {
        try {
          const text = await readFile(fullPath, 'utf8')
          res.statusCode = 200
          res.setHeader('Content-Type', 'text/yaml; charset=utf-8')
          res.end(text)
        } catch (error) {
          if (isMissing(error)) {
            res.statusCode = 404
            res.end('Notes file not found')
            return
          }
          throw error
        }
        return
      }
      if (req.method === 'PUT') {
        const body = await readBody(req)
        readArchive(body)
        await writeFile(fullPath, body.endsWith('\n') ? body : `${body}\n`)
        res.statusCode = 204
        res.end()
        return
      }
      res.statusCode = 405
      res.end()
    } catch (error) {
      res.statusCode = 500
      res.end(error instanceof Error ? error.message : 'Could not update notes')
    }
  }

  return {
    name: 'clack-notes-archive',
    configureServer(server) {
      server.middlewares.use(handle)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handle)
    },
  }
}

async function listArchives() {
  const names = (await readdir(DIRECTORY)).filter((file) => FILE_NAME.test(file))
  const archives = await Promise.all(names.map(async (file) => {
    const fullPath = path.join(DIRECTORY, file)
    const [text, info] = await Promise.all([readFile(fullPath, 'utf8'), stat(fullPath)])
    return summarize(file, readArchive(text), info.mtime)
  }))
  return archives.sort((a, b) => b.updated.localeCompare(a.updated))
}

function readArchive(text: string): ArchiveDoc {
  const doc = parse(text) as ArchiveDoc | null
  if (!doc || typeof doc.repository !== 'string' || typeof doc.owner !== 'string' || typeof doc.name !== 'string') {
    throw new Error('This file is not a Clacks notes archive.')
  }
  return doc
}

function summarize(file: string, doc: ArchiveDoc, mtime: Date) {
  const notes = Array.isArray(doc.notes) ? doc.notes : []
  const latest = [...notes].sort((a, b) => iso(b.updated).localeCompare(iso(a.updated)))[0]
  const snippet = latest?.comment?.trim() || latest?.discussion?.find((message) => message.content?.trim())?.content || ''
  const updated = doc.updated ? iso(doc.updated) : mtime.toISOString()
  return {
    file,
    repository: doc.repository,
    owner: doc.owner,
    name: doc.name,
    branch: typeof doc.branch === 'string' ? doc.branch : '',
    updated: updated.startsWith('1970') ? mtime.toISOString() : updated,
    comments: notes.filter((note) => note.comment?.trim()).length,
    discussions: notes.filter((note) => (note.discussion?.length ?? 0) > 0).length,
    latest: snippet.replace(/\s+/g, ' ').slice(0, 140),
  }
}

function iso(value: string | Date | undefined): string {
  if (value instanceof Date) return value.toISOString()
  return typeof value === 'string' ? value : ''
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

function isMissing(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
}
