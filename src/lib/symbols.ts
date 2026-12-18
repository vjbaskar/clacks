import { parse } from '@babel/parser'
import type { FileSymbols, ImportBinding, SymbolDef } from '../types'
import { extensionOf } from './languages'

const PY_KEYWORDS = new Set([
  'if', 'elif', 'else', 'for', 'while', 'with', 'try', 'except', 'finally', 'def', 'class',
  'lambda', 'return', 'yield', 'raise', 'assert', 'pass', 'break', 'continue', 'import',
  'from', 'as', 'global', 'nonlocal', 'async', 'await', 'and', 'or', 'not', 'in', 'is', 'del',
])

const CALL_KEYWORDS = new Set([
  ...PY_KEYWORDS,
  'func', 'fn', 'pub', 'let', 'mut', 'match', 'loop', 'use', 'mod', 'impl', 'where', 'move',
  'unsafe', 'extern', 'struct', 'interface', 'type', 'var', 'const', 'package', 'namespace',
  'public', 'private', 'protected', 'static', 'void', 'int', 'long', 'bool', 'string', 'throw',
  'catch', 'switch', 'case', 'do', 'new', 'sizeof', 'typeof', 'instanceof', 'defer', 'go',
  'select', 'range', 'chan', 'map', 'else', 'break', 'continue', 'return', 'if', 'for', 'while',
])

export function extractSymbols(path: string, source: string): FileSymbols {
  const ext = extensionOf(path)
  if (['js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx'].includes(ext)) return extractJavaScript(path, source)
  if (ext === 'vue' || ext === 'svelte') {
    const script = source.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1]
    if (script?.trim()) return extractJavaScript(path, script)
  }
  if (ext === 'py') return extractPython(path, source)
  if (ext === 'go') return extractBrace(path, source, /\bfunc\s+(?:\([^)\n]*\)\s*)?([A-Za-z_]\w*)\s*\(/g, 'go')
  if (ext === 'rs') return extractBrace(path, source, /\bfn\s+([A-Za-z_]\w*)\s*(?:<[^>{\n]*>)?\s*\(/g, 'rust')
  if (ext === 'swift') return extractBrace(path, source, /\bfunc\s+([A-Za-z_]\w*)\s*\(/g, 'c')
  if (ext === 'kt' || ext === 'kts') return extractBrace(path, source, /\bfun\s+([A-Za-z_]\w*)\s*\(/g, 'c')
  if (ext === 'php') return extractBrace(path, source, /\bfunction\s+([A-Za-z_]\w*)\s*\(/g, 'c')
  if (['java', 'cs', 'scala'].includes(ext)) {
    return extractBrace(
      path,
      source,
      /(?:^|\n)\s*(?:(?:public|private|protected|static|final|synchronized|native|abstract|default|override)\s+)*[A-Za-z_][\w.<>,\[\]]*\s+([A-Za-z_]\w*)\s*\(/g,
      'c',
    )
  }
  if (ext === 'nf') return extractNextflow(path, source)
  if (['c', 'h', 'cc', 'cpp', 'cxx', 'hpp'].includes(ext)) {
    return extractBrace(
      path,
      source,
      /(?:^|\n)\s*(?:[\w*]+\s+)+([A-Za-z_]\w*)\s*\(/g,
      'c',
    )
  }
  return emptyFile(path)
}

function emptyFile(path: string): FileSymbols {
  return {
    path,
    imports: {},
    symbols: [{ name: 'module', line: 1, kind: 'module', calls: [] }],
  }
}

function extractJavaScript(path: string, source: string): FileSymbols {
  let ast: ReturnType<typeof parse>
  try {
    ast = parse(source, {
      sourceType: 'unambiguous',
      errorRecovery: true,
      plugins: [
        'jsx',
        'typescript',
        'decorators-legacy',
        'classProperties',
        'classPrivateProperties',
        'classPrivateMethods',
        'dynamicImport',
        'importMeta',
        'topLevelAwait',
        'optionalChaining',
        'nullishCoalescingOperator',
        'objectRestSpread',
      ],
    })
  } catch {
    return emptyFile(path)
  }

  const symbols: SymbolDef[] = [{ name: 'module', line: 1, kind: 'module', calls: [] }]
  const imports: Record<string, ImportBinding> = {}
  const moduleCalls = symbols[0].calls

  const visit = (node: any, sink: SymbolDef['calls'] | null, parent: any, exportAs?: 'default' | 'named') => {
    if (!node || typeof node !== 'object' || !node.type) return

    if (node.type === 'ImportDeclaration') {
      const sourceValue = String(node.source?.value ?? '')
      if (node.importKind === 'type') return
      for (const spec of node.specifiers ?? []) {
        if (spec.importKind === 'type') continue
        const local = spec.local?.name as string | undefined
        if (!local) continue
        if (spec.type === 'ImportDefaultSpecifier') imports[local] = { source: sourceValue, exportName: 'default' }
        else if (spec.type === 'ImportNamespaceSpecifier') imports[local] = { source: sourceValue, exportName: '*' }
        else if (spec.type === 'ImportSpecifier') {
          const exported = spec.imported?.name ?? spec.imported?.value ?? local
          imports[local] = { source: sourceValue, exportName: String(exported) }
        }
      }
      return
    }

    if (node.type === 'ExportNamedDeclaration') {
      if (node.declaration) visit(node.declaration, sink, node, 'named')
      return
    }
    if (node.type === 'ExportDefaultDeclaration') {
      if (node.declaration) visit(node.declaration, sink, node, 'default')
      return
    }

    if (node.type === 'ClassDeclaration' || node.type === 'ClassExpression') {
      const name = node.id?.name || (exportAs === 'default' ? 'default' : assignedName(parent))
      if (name) {
        symbols.push({
          name,
          line: node.loc?.start?.line ?? 1,
          kind: 'class',
          calls: [],
          exportedAs: exportAs === 'default' ? 'default' : exportAs === 'named' ? name : undefined,
        })
      }
      for (const child of childrenOf(node)) visit(child, sink, node)
      return
    }

    if (isFunction(node)) {
      let name = functionName(node, parent)
      if (!name && exportAs === 'default') name = 'default'
      if (name) {
        const symbol: SymbolDef = {
          name,
          line: node.loc?.start?.line ?? 1,
          kind: 'function',
          calls: [],
          exportedAs: exportAs === 'default' ? 'default' : exportAs === 'named' ? name : undefined,
        }
        symbols.push(symbol)
        for (const child of childrenOf(node)) visit(child, symbol.calls, node)
        return
      }
    }

    if (node.type === 'VariableDeclarator') recordRequire(node, imports)

    if (node.type === 'AssignmentExpression') {
      const exported = cjsExportKey(node.left)
      if (exported && node.right?.type === 'Identifier' && node.right.name) markExport(symbols, node.right.name, exported)
      if (exported === 'default' && node.right?.type === 'ObjectExpression') {
        for (const prop of node.right.properties ?? []) {
          if (prop?.type !== 'ObjectProperty') continue
          const key = prop.key?.name ?? prop.key?.value
          const local = prop.value?.type === 'Identifier' ? prop.value.name : key
          if (key && local) markExport(symbols, String(local), String(key))
        }
      }
      if (exported && isFunction(node.right)) {
        visit(node.right, sink, node, exported === 'default' ? 'default' : 'named')
        return
      }
    }

    if (node.type === 'CallExpression' || node.type === 'OptionalCallExpression' || node.type === 'NewExpression') {
      const called = calleeInfo(node.callee)
      if (called && sink) {
        sink.push({ name: called.name, line: node.loc?.start?.line ?? 1, member: called.member, receiver: called.receiver })
      }
    }

    if (node.type === 'JSXOpeningElement') {
      const name = jsxElementName(node.name)
      if (name && sink) sink.push({ name, line: node.loc?.start?.line ?? 1 })
    }

    for (const child of childrenOf(node)) visit(child, sink, node, exportAs)
  }

  visit(ast.program, moduleCalls, null)
  return { path, symbols, imports }
}

function isFunction(node: any): boolean {
  return [
    'FunctionDeclaration',
    'FunctionExpression',
    'ArrowFunctionExpression',
    'ClassMethod',
    'ClassPrivateMethod',
    'ObjectMethod',
    'TSDeclareFunction',
  ].includes(node.type)
}

function functionName(node: any, parent: any): string | null {
  if (node.id?.name) return node.id.name
  if (node.key && !node.computed) {
    if (node.key.type === 'Identifier' && node.key.name) return node.key.name
    if (node.key.type === 'StringLiteral' && typeof node.key.value === 'string') return node.key.value
    if (node.key.type === 'PrivateName' && node.key.id?.name) return node.key.id.name
  }
  return assignedName(parent)
}

function assignedName(parent: any): string | null {
  if (!parent) return null
  if (parent.type === 'VariableDeclarator' && parent.id?.type === 'Identifier') return parent.id.name
  if (parent.type === 'AssignmentExpression' && parent.left?.type === 'Identifier') return parent.left.name
  if (
    (parent.type === 'ObjectProperty' || parent.type === 'ClassProperty' || parent.type === 'ClassPrivateProperty') &&
    !parent.computed &&
    parent.key?.type === 'Identifier'
  ) {
    return parent.key.name
  }
  return null
}

function calleeInfo(callee: any): { name: string; member: boolean; receiver?: string } | null {
  if (!callee) return null
  if (callee.type === 'Identifier' && callee.name) return { name: callee.name, member: false }
  if ((callee.type === 'MemberExpression' || callee.type === 'OptionalMemberExpression') && !callee.computed) {
    if (callee.property?.type === 'Identifier') {
      return {
        name: callee.property.name,
        member: true,
        receiver: callee.object?.type === 'Identifier' ? callee.object.name : undefined,
      }
    }
  }
  return null
}

function recordRequire(node: any, imports: Record<string, ImportBinding>) {
  const init = node.init
  if (!init || init.type !== 'CallExpression') return
  if (init.callee?.type !== 'Identifier' || init.callee.name !== 'require') return
  const source = init.arguments?.[0]
  if (!source || (source.type !== 'StringLiteral' && source.type !== 'Literal') || typeof source.value !== 'string') return
  if (node.id?.type === 'Identifier' && node.id.name) {
    imports[node.id.name] = { source: source.value, exportName: 'default' }
  }
  if (node.id?.type === 'ObjectPattern') {
    for (const prop of node.id.properties ?? []) {
      if (prop?.type !== 'ObjectProperty') continue
      const exported = prop.key?.name ?? prop.key?.value
      const local = prop.value?.type === 'Identifier' ? prop.value.name : exported
      if (exported && local) imports[String(local)] = { source: source.value, exportName: String(exported) }
    }
  }
}

function cjsExportKey(left: any): string | null {
  if (left?.type !== 'MemberExpression' || left.computed) return null
  if (left.property?.name === 'exports' && left.object?.name === 'module') return 'default'
  if (left.object?.type === 'MemberExpression' && left.object.property?.name === 'exports' && left.object.object?.name === 'module' && left.property?.name) {
    return left.property.name
  }
  if (left.object?.name === 'exports' && left.property?.name) return left.property.name
  return null
}

function markExport(symbols: SymbolDef[], local: string, exportedAs: string) {
  const symbol = [...symbols].reverse().find((item) => item.kind !== 'module' && item.name === local)
  if (symbol) symbol.exportedAs = exportedAs
}

function jsxElementName(name: any): string | null {
  if (name?.type === 'JSXIdentifier' && typeof name.name === 'string' && /^[A-Z]/.test(name.name)) return name.name
  return null
}

const CHILD_KEYS = [
  'id', 'key', 'body', 'callee', 'property', 'object', 'arguments', 'params', 'declarations',
  'init', 'expression', 'source', 'specifiers', 'local', 'imported', 'exported', 'declaration',
  'superClass', 'left', 'right', 'consequent', 'alternate', 'test', 'cases', 'block', 'handler',
  'finalizer', 'argument', 'expressions', 'tag', 'elements', 'properties', 'decorators', 'quasi',
  'label', 'discriminant', 'openingElement', 'closingElement', 'children', 'attributes', 'value',
  'name', 'consequent', 'program',
]

function childrenOf(node: any): any[] {
  const out: any[] = []
  for (const key of CHILD_KEYS) {
    const value = node[key]
    if (!value || typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') continue
    if (Array.isArray(value)) {
      for (const item of value) if (item && typeof item === 'object' && item.type) out.push(item)
    } else if (typeof value === 'object' && value.type) out.push(value)
  }
  return out
}

function extractPython(path: string, source: string): FileSymbols {
  const masked = maskPython(source)
  const lines = masked.split('\n')
  const symbols: SymbolDef[] = [{ name: 'module', line: 1, kind: 'module', calls: [] }]
  const imports: Record<string, ImportBinding> = {}
  const stack: { indent: number; symbol: SymbolDef }[] = [{ indent: -1, symbol: symbols[0] }]

  lines.forEach((line, index) => {
    if (!line.trim()) return
    const indent = line.match(/^ */)?.[0].length ?? 0
    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) stack.pop()
    const trimmed = line.trimStart()
    const def = trimmed.match(/^(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(/)
    const cls = trimmed.match(/^class\s+([A-Za-z_]\w*)\b/)
    if (def || cls) {
      const symbol: SymbolDef = {
        name: (def ?? cls)![1],
        line: index + 1,
        kind: def ? 'function' : 'class',
        calls: [],
      }
      symbols.push(symbol)
      stack.push({ indent, symbol })
      return
    }

    const imported = trimmed.match(/^from\s+(\.*[\w.]*)\s+import\s+(.+)$/)
    if (imported) {
      for (const part of imported[2].split(',')) {
        const match = part.trim().match(/^([A-Za-z_]\w*)(?:\s+as\s+([A-Za-z_]\w*))?/)
        if (!match) continue
        imports[match[2] || match[1]] = { source: imported[1], exportName: match[1] }
      }
      return
    }

    const owner = stack[stack.length - 1].symbol
    const callRe = /(?:([A-Za-z_]\w*)\s*\.\s*)?([A-Za-z_]\w*)\s*\(/g
    let match: RegExpExecArray | null
    while ((match = callRe.exec(trimmed))) {
      if (PY_KEYWORDS.has(match[2])) continue
      owner.calls.push({
        name: match[2],
        line: index + 1,
        member: Boolean(match[1]),
        receiver: match[1],
      })
    }
  })

  return { path, symbols, imports }
}

type BraceKind = 'go' | 'rust' | 'c'

function extractBrace(path: string, source: string, defRegex: RegExp, kind: BraceKind): FileSymbols {
  const masked = maskCode(source, kind === 'rust')
  const starts = lineStarts(source)
  const symbols: SymbolDef[] = [{ name: 'module', line: 1, kind: 'module', calls: [] }]
  const ranges: { name: string; line: number; bodyStart: number; bodyEnd: number; sigParen: number; calls: SymbolDef['calls'] }[] = []

  defRegex.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = defRegex.exec(masked))) {
    const name = match[1]
    if (!name || CALL_KEYWORDS.has(name)) continue
    const parenAt = match.index + match[0].length - 1
    if (masked[parenAt] !== '(') continue
    const closeParen = scanPair(masked, parenAt, '(', ')')
    if (closeParen < 0) continue
    const braceAt = findBrace(masked, closeParen + 1)
    if (braceAt < 0) continue
    const bodyEnd = scanPair(masked, braceAt, '{', '}')
    ranges.push({
      name,
      line: lineAt(starts, match.index),
      bodyStart: braceAt + 1,
      bodyEnd: bodyEnd < 0 ? masked.length : bodyEnd,
      sigParen: parenAt,
      calls: [],
    })
    if (defRegex.lastIndex === match.index) defRegex.lastIndex += 1
  }

  for (const range of ranges) {
    symbols.push({ name: range.name, line: range.line, kind: 'function', calls: range.calls })
  }

  const callRe = /(?:([A-Za-z_]\w*)\s*\.\s*)?([A-Za-z_]\w*)\s*\(/g
  let call: RegExpExecArray | null
  while ((call = callRe.exec(masked))) {
    const name = call[2]
    if (!name || CALL_KEYWORDS.has(name)) continue
    const parenAt = call.index + call[0].length - 1
    if (ranges.some((range) => range.sigParen === parenAt)) continue
    const innermost = ranges
      .filter((range) => call!.index >= range.bodyStart && call!.index < range.bodyEnd)
      .sort((a, b) => a.bodyEnd - a.bodyStart - (b.bodyEnd - b.bodyStart))[0]
    const owner = innermost?.calls ?? symbols[0].calls
    owner.push({
      name,
      line: lineAt(starts, call.index),
      member: Boolean(call[1]),
      receiver: call[1],
    })
  }

  return { path, symbols, imports: {} }
}

function findBrace(source: string, from: number): number {
  const limit = Math.min(source.length, from + 400)
  for (let index = from; index < limit; index += 1) {
    const ch = source[index]
    if (ch === '{') return index
    if (ch === ';') return -1
  }
  return -1
}

function scanPair(source: string, openIndex: number, open: string, close: string): number {
  let depth = 0
  for (let index = openIndex; index < source.length; index += 1) {
    if (source[index] === open) depth += 1
    else if (source[index] === close) {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

function lineStarts(source: string): number[] {
  const starts = [0]
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === '\n') starts.push(index + 1)
  }
  return starts
}

function lineAt(starts: number[], index: number): number {
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = Math.ceil((lo + hi + 1) / 2)
    if (starts[mid] <= index) lo = mid
    else hi = mid - 1
  }
  return lo + 1
}

function maskPython(source: string): string {
  const chars = source.split('')
  let index = 0
  while (index < chars.length) {
    if (chars[index] === '"' && chars[index + 1] === '"' && chars[index + 2] === '"') {
      index = blankQuoted(chars, index, '"""')
      continue
    }
    if (chars[index] === "'" && chars[index + 1] === "'" && chars[index + 2] === "'") {
      index = blankQuoted(chars, index, "'''")
      continue
    }
    if (chars[index] === '"' || chars[index] === "'") {
      index = blankQuoted(chars, index, chars[index])
      continue
    }
    if (chars[index] === '#') {
      while (index < chars.length && chars[index] !== '\n') {
        chars[index] = ' '
        index += 1
      }
      continue
    }
    index += 1
  }
  return chars.join('')
}

function blankQuoted(chars: string[], start: number, quote: string): number {
  let index = start
  for (let step = 0; step < quote.length && index < chars.length; step += 1) {
    chars[index] = ' '
    index += 1
  }
  while (index < chars.length) {
    if (chars[index] === '\\') {
      if (chars[index] !== '\n') chars[index] = ' '
      index += 1
      if (index < chars.length && chars[index] !== '\n') chars[index] = ' '
      index += 1
      continue
    }
    if (chars[index] === '\n' && quote.length === 1) break
    if (chars.slice(index, index + quote.length).join('') === quote) {
      for (let step = 0; step < quote.length; step += 1) chars[index + step] = ' '
      return index + quote.length
    }
    if (chars[index] !== '\n') chars[index] = ' '
    index += 1
  }
  return index
}

function maskCode(source: string, rust: boolean): string {
  const chars = source.split('')
  let index = 0
  while (index < chars.length) {
    const next = chars[index + 1]
    if (chars[index] === '/' && next === '/') {
      while (index < chars.length && chars[index] !== '\n') {
        chars[index] = ' '
        index += 1
      }
      continue
    }
    if (chars[index] === '/' && next === '*') {
      chars[index] = ' '
      chars[index + 1] = ' '
      index += 2
      while (index < chars.length && !(chars[index] === '*' && chars[index + 1] === '/')) {
        if (chars[index] !== '\n') chars[index] = ' '
        index += 1
      }
      if (chars[index] === '*') chars[index] = ' '
      if (chars[index + 1] === '/') chars[index + 1] = ' '
      index += 2
      continue
    }
    if (rust && chars[index] === "'") {
      if (chars[index + 1] === '\\' && chars[index + 3] === "'") {
        chars[index] = chars[index + 1] = chars[index + 2] = chars[index + 3] = ' '
        index += 4
        continue
      }
      if (chars[index + 2] === "'") {
        chars[index] = chars[index + 1] = chars[index + 2] = ' '
        index += 3
        continue
      }
      index += 1
      continue
    }
    if (chars[index] === '"' || chars[index] === "'" || chars[index] === '`') {
      index = blankQuoted(chars, index, chars[index])
      continue
    }
    index += 1
  }
  return chars.join('')
}

const NEXTFLOW_SKIP = new Set([
  'if', 'else', 'elif', 'process', 'workflow', 'include', 'take', 'emit', 'main', 'script',
  'shell', 'exec', 'input', 'output', 'when', 'stub', 'true', 'false', 'null', 'return',
])

function extractNextflow(path: string, source: string): FileSymbols {
  const symbols: SymbolDef[] = [{ name: 'module', line: 1, kind: 'module', calls: [] }]
  const imports: Record<string, ImportBinding> = {}
  const includeRe = /include\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g
  for (const match of source.matchAll(includeRe)) {
    const spec = match[2]
    for (const part of match[1].split(/[;\n]/)) {
      const name = part.trim().match(/^([A-Za-z_]\w*)(?:\s+as\s+([A-Za-z_]\w*))?$/)
      if (!name) continue
      imports[name[2] ?? name[1]] = { source: spec, exportName: name[1] }
    }
  }
  const defRe = /\b(?:process|workflow)\s+([A-Za-z_]\w*)/g
  for (const match of source.matchAll(defRe)) {
    const line = source.slice(0, match.index ?? 0).split('\n').length
    symbols.push({ name: match[1], line, kind: 'function', calls: [] })
  }
  const blank = blankNextflow(source)
  const callRe = /\b([A-Za-z_]\w*)\s*\(/g
  for (const match of blank.matchAll(callRe)) {
    const name = match[1]
    if (NEXTFLOW_SKIP.has(name)) continue
    const line = blank.slice(0, match.index ?? 0).split('\n').length
    const owner = [...symbols].reverse().find((symbol) => symbol.line <= line) ?? symbols[0]
    if (owner.name === name && owner.line === line) continue
    owner.calls.push({ name, line })
  }
  return { path, symbols, imports }
}

function blankNextflow(source: string): string {
  let out = ''
  let index = 0
  while (index < source.length) {
    if (source.startsWith('"""', index) || source.startsWith("'''", index)) {
      const quote = source.slice(index, index + 3)
      out += '   '
      index += 3
      const end = source.indexOf(quote, index)
      const stop = end === -1 ? source.length : end
      out += source.slice(index, stop).replace(/[^\n]/g, ' ')
      index = stop
      if (end !== -1) {
        out += '   '
        index += 3
      }
      continue
    }
    const char = source[index]
    if (char === '"' || char === "'") {
      out += ' '
      index += 1
      while (index < source.length && source[index] !== char && source[index] !== '\n') {
        if (source[index] === '\\' && index + 1 < source.length) {
          out += '  '
          index += 2
          continue
        }
        out += ' '
        index += 1
      }
      if (source[index] === char) {
        out += ' '
        index += 1
      }
      continue
    }
    if (char === '/' && source[index + 1] === '/') {
      while (index < source.length && source[index] !== '\n') {
        out += ' '
        index += 1
      }
      continue
    }
    out += char
    index += 1
  }
  return out
}
