import { describe, expect, it } from 'vitest'
import { buildRepoMap, notesOnSpan } from './repomap'
import { extractSymbols } from './symbols'
import type { Annotation } from '../types'

describe('buildRepoMap', () => {
  const main = extractSymbols(
    'src/a.js',
    [
      "import { parse } from './b'",
      'export function main() {',
      '  parse(raw)',
      '  local()',
      '}',
      'function local() { return 1 }',
    ].join('\n'),
  )
  const parse = extractSymbols(
    'src/b.js',
    'export function parse(raw) { return raw }\n',
  )
  const index = new Map([[main.path, main], [parse.path, parse]])
  const map = buildRepoMap(index, new Set([main.path, parse.path]))

  it('lists the functions each file creates and the calls into other files', () => {
    const caller = map.files.find((file) => file.path === 'src/a.js')
    const callee = map.files.find((file) => file.path === 'src/b.js')
    expect(caller?.functions.map((fn) => fn.name)).toEqual(['main', 'local'])
    expect(callee?.functions.map((fn) => fn.name)).toEqual(['parse'])
    expect(caller?.functions[0]?.calls.map((call) => call.name)).toEqual(['parse'])
    expect(caller?.functions[1]?.calls).toEqual([])
    expect(map.edges).toEqual([{ from: caller?.functions[0]?.id, to: callee?.functions[0]?.id }])
  })

  it('gives each function the lines up to the next definition', () => {
    const mainFn = map.files[0]?.functions[0]
    const localFn = map.files[0]?.functions[1]
    expect(mainFn?.line).toBe(2)
    expect(mainFn?.endLine).toBe(5)
    expect(localFn?.endLine).toBe(1_000_000)
  })
})

describe('notesOnSpan', () => {
  const notes: Annotation[] = [
    note('src/a.js', 2, 3, 'Starts the program'),
    note('src/a.js', 6, 6, 'Local helper'),
    note('src/b.js', 1, 1, 'Other file'),
    note('src/a.js', 4, 4, ''),
  ]

  it('keeps comments that overlap the function and drops empty ones', () => {
    expect(notesOnSpan(notes, 'src/a.js', 2, 5).map((item) => item.note)).toEqual(['Starts the program'])
    expect(notesOnSpan(notes, 'src/a.js', 1, 1_000_000).map((item) => item.note)).toEqual([
      'Starts the program',
      'Local helper',
    ])
  })
})

function note(path: string, start: number, end: number, text: string): Annotation {
  return {
    id: `${path}:${start}`,
    path,
    startLine: start,
    endLine: end,
    note: text,
    messages: [],
    panel: 'note',
    color: 'white',
    createdAt: 0,
    updatedAt: 0,
  }
}
