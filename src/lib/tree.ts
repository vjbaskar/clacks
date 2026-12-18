import type { DirNode, TreeEntry } from '../types'

export function buildTree(entries: TreeEntry[]): DirNode {
  const root: DirNode = { name: '', path: '', dirs: [], files: [] }
  const dirs = new Map<string, DirNode>([['', root]])

  for (const blob of entries.filter((entry) => entry.type === 'blob')) {
    const parts = blob.path.split('/')
    let parent = root
    let acc = ''
    for (let index = 0; index < parts.length - 1; index += 1) {
      acc = acc ? `${acc}/${parts[index]}` : parts[index]
      let dir = dirs.get(acc)
      if (!dir) {
        dir = { name: parts[index], path: acc, dirs: [], files: [] }
        dirs.set(acc, dir)
        parent.dirs.push(dir)
      }
      parent = dir
    }
    parent.files.push(blob)
  }

  const sortDir = (dir: DirNode) => {
    dir.dirs.sort((a, b) => a.name.localeCompare(b.name))
    dir.files.sort((a, b) => a.path.localeCompare(b.path))
    dir.dirs.forEach(sortDir)
  }
  sortDir(root)
  return root
}

export function ancestorDirs(path: string): string[] {
  const parts = path.split('/')
  const ancestors: string[] = []
  let acc = ''
  for (let index = 0; index < parts.length - 1; index += 1) {
    acc = acc ? `${acc}/${parts[index]}` : parts[index]
    ancestors.push(acc)
  }
  return ancestors
}
