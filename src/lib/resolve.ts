import type { FileSymbols, ResolvedTarget, SymbolDef } from '../types'

const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.vue', '.svelte', '.nf']

export function resolveModule(fromFile: string, spec: string, files: Set<string>): string | null {
  if (!spec) return null
  if (spec.startsWith('.')) {
    if (spec.includes('/') || spec.startsWith('./') || spec.startsWith('../')) {
      return matchFile(joinSpec(fromFile, spec.split('/')), files)
    }
    return resolvePythonRelative(fromFile, spec, files)
  }
  const asPath = spec.replace(/\./g, '/')
  const base = fromFile.split('/').slice(0, -1)
  return matchFile([...base, asPath].filter(Boolean).join('/'), files) ?? matchFile(asPath, files)
}

function resolvePythonRelative(fromFile: string, spec: string, files: Set<string>): string | null {
  const dots = spec.match(/^\.+/)?.[0].length ?? 1
  const rest = spec.slice(dots)
  const base = fromFile.split('/').slice(0, -1)
  const stack = base.slice(0, Math.max(0, base.length - (dots - 1)))
  if (rest) stack.push(...rest.split('.').filter(Boolean))
  return matchFile(stack.join('/'), files)
}

function joinSpec(fromFile: string, parts: string[]): string {
  const stack = fromFile.split('/').slice(0, -1)
  for (const part of parts) {
    if (part === '.' || part === '') continue
    if (part === '..') stack.pop()
    else stack.push(part)
  }
  return stack.join('/')
}

function matchFile(joined: string, files: Set<string>): string | null {
  const candidates = [
    joined,
    ...EXTENSIONS.map((ext) => joined + ext),
    ...EXTENSIONS.map((ext) => `${joined}/index${ext}`),
    `${joined}/__init__.py`,
  ]
  return candidates.find((candidate) => files.has(candidate)) ?? null
}

export function resolveCall(
  call: { name: string; line: number; member?: boolean; receiver?: string },
  from: FileSymbols,
  index: Map<string, FileSymbols>,
  files: Set<string>,
): ResolvedTarget | null {
  if (call.member) {
    if (call.receiver === 'this' || call.receiver === 'self' || call.receiver === 'cls') {
      return localTarget(call.name, call.line, from)
    }
    if (!call.receiver) return null
    const binding = from.imports[call.receiver]
    if (!binding) return null
    return targetFromBinding(from.path, binding, call.name, index, files)
  }

  const binding = from.imports[call.name]
  if (binding) return targetFromBinding(from.path, binding, binding.exportName, index, files)
  return localTarget(call.name, call.line, from)
}

function targetFromBinding(
  fromPath: string,
  binding: { source: string; exportName: string },
  exportName: string,
  index: Map<string, FileSymbols>,
  files: Set<string>,
): ResolvedTarget | null {
  const targetPath = resolveModule(fromPath, binding.source, files)
  if (!targetPath) return null
  const targetFile = index.get(targetPath)
  const symbol = targetFile ? symbolForBinding(targetFile, exportName) : undefined
  if (exportName === '*' && !symbol) return null
  if (!symbol && exportName !== 'default' && exportName !== binding.exportName) return null
  return {
    path: targetPath,
    name: symbol?.name ?? (exportName === 'default' ? fileStem(targetPath) : exportName),
    line: symbol?.line ?? 1,
    indexed: Boolean(symbol),
  }
}

function localTarget(name: string, line: number, from: FileSymbols): ResolvedTarget | null {
  const local = nearest(
    from.symbols.filter((symbol) => symbol.kind !== 'module' && symbol.name === name),
    line,
  )
  if (!local) return null
  return { path: from.path, name: local.name, line: local.line, indexed: true }
}

function symbolForBinding(file: FileSymbols, exportName: string): SymbolDef | undefined {
  if (exportName === '*') return undefined
  if (exportName === 'default') {
    return (
      file.symbols.find((symbol) => symbol.exportedAs === 'default') ??
      file.symbols.find((symbol) => symbol.kind === 'function')
    )
  }
  return file.symbols.find((symbol) => symbol.kind !== 'module' && (symbol.name === exportName || symbol.exportedAs === exportName))
}

function nearest(symbols: SymbolDef[], line: number): SymbolDef | undefined {
  if (symbols.length === 0) return undefined
  return [...symbols].sort((a, b) => Math.abs(a.line - line) - Math.abs(b.line - line))[0]
}

function fileStem(path: string): string {
  const base = path.split('/').pop() ?? path
  return base.replace(/\.[^.]+$/, '')
}

export type FlowEdge = {
  callName: string
  callLine: number
  target: ResolvedTarget | null
}

export function edgesFor(
  symbol: SymbolDef,
  file: FileSymbols,
  index: Map<string, FileSymbols>,
  files: Set<string>,
): { internal: FlowEdge[]; external: string[] } {
  const internal: FlowEdge[] = []
  const external: string[] = []
  const seen = new Set<string>()
  for (const call of symbol.calls) {
    const target = resolveCall(call, file, index, files)
    if (target) {
      const key = `${target.path}:${target.name}`
      if (seen.has(key)) continue
      seen.add(key)
      internal.push({ callName: call.name, callLine: call.line, target })
    } else if (!seen.has(`ext:${call.name}`)) {
      seen.add(`ext:${call.name}`)
      external.push(call.name)
    }
  }
  return { internal, external }
}
