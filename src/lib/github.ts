import type { RepoMeta, TreeEntry } from '../types'

export class GitHubError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'GitHubError'
    this.status = status
  }
}

export type RepoLocation = {
  owner: string
  name: string
  branch?: string
  path?: string
}

export function parseRepoInput(input: string): RepoLocation | null {
  const trimmed = input.trim().replace(/\.git$/, '').replace(/\/+$/, '')
  if (!trimmed) return null
  const url = trimmed.match(
    /github\.com\/([^/\s]+)\/([^/\s]+)(?:\/(?:tree|blob)\/([^/\s]+)(?:\/(.*))?)?$/i,
  )
  if (url) {
    return {
      owner: url[1],
      name: url[2],
      branch: url[3] ? decodeURIComponent(url[3]) : undefined,
      path: url[4] ? decodeURIComponent(url[4]) : undefined,
    }
  }
  const short = trimmed.match(/^([^/\s]+)\/([^/\s]+)$/)
  if (short) return { owner: short[1], name: short[2] }
  return null
}

async function githubJson<T>(path: string, token: string): Promise<T> {
  const headers: Record<string, string> = {}
  if (token.trim()) headers['X-GitHub-Token'] = token.trim()
  const response = await fetch(`/gh${path}`, { headers })
  if (!response.ok) throw new GitHubError(response.status, await readGitHubError(response))
  return response.json() as Promise<T>
}

async function readGitHubError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { message?: string }
    if (response.status === 403 || response.status === 429) {
      return data.message || 'GitHub rate limit reached. Paste a token in Settings.'
    }
    if (response.status === 401) {
      return 'That GitHub token was rejected. Paste a new one in Settings.'
    }
    if (response.status === 404) {
      return 'Repository or branch not found. If it is private, paste a token in Settings.'
    }
    return data.message || `GitHub request failed (${response.status}).`
  } catch {
    return `GitHub request failed (${response.status}).`
  }
}

export async function fetchRepo(owner: string, name: string, token: string): Promise<RepoMeta> {
  const data = await githubJson<{
    default_branch: string
    description: string | null
    stargazers_count: number
  }>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`, token)
  return {
    owner,
    name,
    branch: data.default_branch,
    defaultBranch: data.default_branch,
    description: data.description ?? '',
    stars: data.stargazers_count ?? 0,
  }
}

export async function fetchTree(
  owner: string,
  name: string,
  branch: string,
  token: string,
): Promise<{ entries: TreeEntry[]; truncated: boolean }> {
  const data = await githubJson<{
    truncated?: boolean
    tree: { path: string; type: string; size?: number }[]
  }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    token,
  )
  const entries = (data.tree ?? [])
    .filter((item) => item.type === 'blob' || item.type === 'tree')
    .map((item) => ({
      path: item.path,
      type: item.type as 'blob' | 'tree',
      size: item.size ?? 0,
    }))
  return { entries, truncated: Boolean(data.truncated) }
}

export async function fetchFile(
  owner: string,
  name: string,
  branch: string,
  path: string,
  token = '',
): Promise<string> {
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  const trimmed = token.trim()
  if (trimmed) {
    const api = await fetch(
      `/gh/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/contents/${encoded}?ref=${encodeURIComponent(branch)}`,
      { headers: { Accept: 'application/vnd.github.raw', 'X-GitHub-Token': trimmed } },
    )
    if (!api.ok) throw new GitHubError(api.status, await readGitHubError(api))
    return api.text()
  }
  const response = await fetch(
    `/raw/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/${encodeURIComponent(branch)}/${encoded}`,
  )
  if (!response.ok) throw new GitHubError(response.status, `Could not read ${path}.`)
  return response.text()
}

export function orderBranches(names: string[], current: string, defaultBranch: string): string[] {
  const known = new Set(names.filter((name) => name))
  if (current) known.add(current)
  const sorted = [...known].sort((a, b) => a.localeCompare(b))
  const lead = [defaultBranch, current].filter((name, index, all) => name && known.has(name) && all.indexOf(name) === index)
  return [...lead, ...sorted.filter((name) => !lead.includes(name))]
}

export async function fetchBranches(owner: string, name: string, token: string): Promise<string[]> {
  const names: string[] = []
  for (let page = 1; page <= 5; page += 1) {
    const data = await githubJson<{ name?: string }[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/branches?per_page=100&page=${page}`,
      token,
    )
    for (const item of data) {
      if (item.name) names.push(item.name)
    }
    if (data.length < 100) break
  }
  return names
}

export function chooseInitialPath(paths: string[], hinted?: string): string | null {
  if (hinted && paths.includes(hinted)) return hinted
  const readme = paths.find((path) => /(^|\/)readme(\.[^/]+)?$/i.test(path) && !path.includes('/'))
  if (readme) return readme
  const source = paths.find((path) => /\.(py|go|rs|java|ts|tsx|js|jsx)$/.test(path))
  return source ?? paths[0] ?? null
}
