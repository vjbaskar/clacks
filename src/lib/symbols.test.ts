import { describe, expect, it } from 'vitest'
import { placeCards } from './layout'
import { splitHtmlLines } from './highlight'
import { edgesFor, resolveCall, resolveModule } from './resolve'
import { extractSymbols } from './symbols'

describe('extractSymbols', () => {
  it('keeps nested javascript calls with the function that makes them', () => {
    const file = extractSymbols(
      'src/index.js',
      `
        import { parse } from './parse'
        export function main() {
          const data = parse(raw)
          return clean(data)
        }
        function clean(value) {
          return value.trim()
        }
        function outer() {
          function inner() { helper() }
          inner()
        }
      `,
    )
    const main = file.symbols.find((symbol) => symbol.name === 'main')
    const clean = file.symbols.find((symbol) => symbol.name === 'clean')
    const outer = file.symbols.find((symbol) => symbol.name === 'outer')
    const inner = file.symbols.find((symbol) => symbol.name === 'inner')
    expect(main?.calls.map((call) => call.name)).toEqual(['parse', 'clean'])
    expect(clean?.calls.map((call) => call.name)).toEqual(['trim'])
    expect(outer?.calls.map((call) => call.name)).toEqual(['inner'])
    expect(inner?.calls.map((call) => call.name)).toEqual(['helper'])
    expect(file.imports.parse).toEqual({ source: './parse', exportName: 'parse' })
    expect(main?.exportedAs).toBe('main')
  })

  it('ignores calls hidden inside strings', () => {
    const file = extractSymbols(
      'src/a.js',
      `
        function read() {
          const sample = "parse()"
          return load()
        }
      `,
    )
    expect(file.symbols.find((symbol) => symbol.name === 'read')?.calls.map((call) => call.name)).toEqual(['load'])
  })

  it('assigns python calls by indentation and records relative imports', () => {
    const file = extractSymbols(
      'pkg/app.py',
      `
from .io import read_file
def load():
    data = read_file()
    def nested():
        helper()
    return parse(data)

def read_file():
    return open("x")
      `,
    )
    const load = file.symbols.find((symbol) => symbol.name === 'load')
    const nested = file.symbols.find((symbol) => symbol.name === 'nested')
    const reader = file.symbols.find((symbol) => symbol.name === 'read_file')
    expect(load?.calls.map((call) => call.name)).toEqual(['read_file', 'parse'])
    expect(nested?.calls.map((call) => call.name)).toEqual(['helper'])
    expect(reader?.calls.map((call) => call.name)).toEqual(['open'])
    expect(file.imports.read_file).toEqual({ source: '.io', exportName: 'read_file' })
  })

  it('does not treat a python string as code', () => {
    const file = extractSymbols(
      'pkg/app.py',
      `
def load():
    text = """
    def fake():
        nope()
    """
    return real()
      `,
    )
    expect(file.symbols.map((symbol) => symbol.name)).toEqual(['module', 'load'])
    expect(file.symbols.find((symbol) => symbol.name === 'load')?.calls.map((call) => call.name)).toEqual(['real'])
  })

  it('links go functions to calls inside their bodies', () => {
    const file = extractSymbols(
      'main.go',
      `
package main

func main() {
    start()
}

func (s *Server) start() {
    fmt.Println("hi")
}
      `,
    )
    expect(file.symbols.find((symbol) => symbol.name === 'main')?.calls.map((call) => call.name)).toEqual(['start'])
    expect(file.symbols.find((symbol) => symbol.name === 'start')?.calls.map((call) => call.name)).toEqual(['Println'])
  })
})

describe('resolve', () => {
  it('follows a relative import onto the defining file', () => {
    const files = new Set(['src/index.js', 'src/parse.js'])
    expect(resolveModule('src/index.js', './parse', files)).toBe('src/parse.js')
    const index = new Map([
      ['src/parse.js', extractSymbols('src/parse.js', 'export function parse(value) { return value }')],
      [
        'src/index.js',
        extractSymbols('src/index.js', 'import { parse } from "./parse"\nexport function main() { return parse(1) }'),
      ],
    ])
    const caller = index.get('src/index.js')!
    const main = caller.symbols.find((symbol) => symbol.name === 'main')!
    const edges = edgesFor(main, caller, index, files)
    expect(edges.internal.map((edge) => edge.target && `${edge.target.path}:${edge.target.name}`)).toEqual([
      'src/parse.js:parse',
    ])
    expect(resolveCall(main.calls[0], caller, index, files)?.line).toBe(1)
  })

  it('follows require bindings and does not chase parameter names across the repo', () => {
    const files = new Set(['cli.js', 'lib/spawn.js', 'tests/output.js'])
    const index = new Map([
      [
        'lib/spawn.js',
        extractSymbols(
          'lib/spawn.js',
          'function quote() { return 1 }\nfunction spawnCommand() { return 2 }\nmodule.exports = spawnCommand\n',
        ),
      ],
      ['tests/output.js', extractSymbols('tests/output.js', 'function output() { return 1 }\n')],
      [
        'cli.js',
        extractSymbols(
          'cli.js',
          `
            const spawnCommand = require('./lib/spawn')
            function printHelp(output = console.log) { output('hi') }
            function run() { printHelp(); spawnCommand() }
          `,
        ),
      ],
    ])
    const cli = index.get('cli.js')!
    const run = cli.symbols.find((symbol) => symbol.name === 'run')!
    const help = cli.symbols.find((symbol) => symbol.name === 'printHelp')!
    expect(edgesFor(run, cli, index, files).internal.map((edge) => edge.target?.name).sort()).toEqual([
      'printHelp',
      'spawnCommand',
    ])
    expect(edgesFor(help, cli, index, files).internal).toEqual([])
    expect(index.get('lib/spawn.js')?.symbols.find((symbol) => symbol.name === 'spawnCommand')?.exportedAs).toBe('default')
  })

  it('stacks comment cards so they do not overlap', () => {
    const placed = placeCards(
      [
        { id: 'a', startLine: 1, height: 100 },
        { id: 'b', startLine: 2, height: 80 },
      ],
      16,
      24,
      12,
    )
    expect(placed[0].top).toBe(16)
    expect(placed[1].top).toBe(128)
    expect(placed[1].top).toBeGreaterThanOrEqual(placed[0].top + 100)
  })

  it('splits highlighted html without dropping wrapped spans', () => {
    expect(splitHtmlLines('foo\n<span class="k">bar</span>')).toEqual(['foo', '<span class="k">bar</span>'])
    expect(splitHtmlLines('<span class="k">one\ntwo</span>')).toEqual([
      '<span class="k">one</span>',
      '<span class="k">two</span>',
    ])
  })
})
