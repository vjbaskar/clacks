import { resolveCall } from './resolve'
import type { CallSite, FileSymbols } from '../types'

export type Place = {
  path: string
  line: number
  name: string
}

export type FollowStep = {
  place: Place
  stack: Place[]
  back: boolean
  precise: boolean
}

export function followName(input: {
  path: string
  line: number
  name: string
  file: FileSymbols | null
  index: Map<string, FileSymbols>
  files: Set<string>
  stack: Place[]
}): FollowStep | null {
  const { path, line, name, file, index, files, stack } = input
  if (!file || !name) return null
  const here: Place = { path, line, name }
  const definedHere = file.symbols.some((symbol) => symbol.kind !== 'module' && symbol.name === name && symbol.line === line)
  const call = callOnLine(file, line, name)
  if (call && !definedHere) {
    const target = resolveCall(call, file, index, files)
    if (target && (target.path !== path || target.line !== line)) {
      return {
        place: { path: target.path, line: target.line, name: target.name },
        stack: [...stack, here],
        back: false,
        precise: target.indexed,
      }
    }
  }
  if (definedHere && stack.length > 0) {
    return { place: stack[stack.length - 1], stack: stack.slice(0, -1), back: true, precise: true }
  }
  if (definedHere) {
    const caller = callersOf(path, name, line, index, files)[0]
    if (!caller) return null
    return { place: caller, stack: [...stack, here], back: true, precise: true }
  }
  const mentioned = resolveCall({ name, line }, file, index, files)
  if (mentioned && (mentioned.path !== path || mentioned.line !== line)) {
    return {
      place: { path: mentioned.path, line: mentioned.line, name: mentioned.name },
      stack: [...stack, here],
      back: false,
      precise: mentioned.indexed,
    }
  }
  return null
}

function callOnLine(file: FileSymbols, line: number, name: string): CallSite | null {
  for (const symbol of file.symbols) {
    const call = symbol.calls.find((item) => item.line === line && item.name === name)
    if (call) return call
  }
  return null
}

function callersOf(
  path: string,
  name: string,
  line: number,
  index: Map<string, FileSymbols>,
  files: Set<string>,
): Place[] {
  const places: Place[] = []
  for (const file of index.values()) {
    for (const symbol of file.symbols) {
      for (const call of symbol.calls) {
        const target = resolveCall(call, file, index, files)
        if (!target || target.path !== path || target.name !== name) continue
        if (file.path === path && call.line === line) continue
        places.push({
          path: file.path,
          line: call.line,
          name: symbol.kind === 'module' ? name : symbol.name,
        })
      }
    }
  }
  return places
}
