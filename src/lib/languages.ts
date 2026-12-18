const SOURCE = new Set([
  'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'py', 'go', 'rs', 'java', 'kt', 'kts',
  'swift', 'c', 'h', 'cc', 'cpp', 'cxx', 'hpp', 'cs', 'php', 'rb', 'vue', 'svelte',
  'scala', 'lua', 'nf',
])

const TEXT = new Set([
  ...SOURCE,
  'nf', 'md', 'mdx', 'json', 'yml', 'yaml', 'toml', 'css', 'scss', 'html', 'htm', 'xml',
  'svg', 'sql', 'sh', 'bash', 'zsh', 'txt', 'env', 'ini', 'cfg', 'gradle', 'graphql',
  'gql', 'prisma', 'lock', 'gitignore', 'dockerignore', 'editorconfig',
])

export function fileName(path: string): string {
  return path.split('/').pop() ?? path
}

export function extensionOf(path: string): string {
  const base = fileName(path)
  if (base.startsWith('.') && base.indexOf('.', 1) === -1) return base.slice(1).toLowerCase()
  const dot = base.lastIndexOf('.')
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : ''
}

export function isSourcePath(path: string): boolean {
  return SOURCE.has(extensionOf(path))
}

export function isTextPath(path: string): boolean {
  const base = fileName(path).toLowerCase()
  if (base === 'dockerfile' || base === 'makefile' || base === 'license' || base === 'readme') return true
  return TEXT.has(extensionOf(path)) || TEXT.has(base)
}

export function isSkippedPath(path: string): boolean {
  return (
    /(^|\/)(node_modules|dist|build|vendor|coverage|\.git|venv|\.venv|__pycache__)(\/|$)/.test(path) ||
    path.endsWith('.min.js') ||
    path.endsWith('.min.css') ||
    path.endsWith('.map')
  )
}

export function highlightLanguage(path: string): string | null {
  const ext = extensionOf(path)
  const base = fileName(path).toLowerCase()
  const map: Record<string, string> = {
    js: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    go: 'go',
    rs: 'rust',
    java: 'java',
    kt: 'kotlin',
    kts: 'kotlin',
    swift: 'swift',
    c: 'c',
    h: 'c',
    cc: 'cpp',
    cpp: 'cpp',
    cxx: 'cpp',
    hpp: 'cpp',
    cs: 'java',
    php: 'php',
    rb: 'ruby',
    vue: 'xml',
    svelte: 'xml',
    scala: 'java',
    lua: 'lua',
    md: 'markdown',
    mdx: 'markdown',
    json: 'json',
    yml: 'yaml',
    yaml: 'yaml',
    css: 'css',
    scss: 'css',
    html: 'xml',
    htm: 'xml',
    xml: 'xml',
    svg: 'xml',
    sql: 'sql',
    sh: 'bash',
    bash: 'bash',
    zsh: 'bash',
    graphql: 'javascript',
    gql: 'javascript',
  }
  if (base === 'dockerfile') return 'bash'
  if (ext === 'nf') return 'groovy'
  return map[ext] ?? null
}

export function languageLabel(path: string): string {
  if (extensionOf(path) === 'nf') return 'nextflow'
  return highlightLanguage(path) ?? (extensionOf(path) || 'text')
}
