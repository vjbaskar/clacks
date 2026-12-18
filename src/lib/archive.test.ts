import { describe, expect, it } from 'vitest'
import { annotationsFromArchive, archiveFileName, archiveToYaml, parseArchive, toArchive } from './archive'
import type { Annotation } from '../types'

const note: Annotation = {
  id: 'note-1',
  path: 'README.md',
  startLine: 11,
  endLine: 14,
  note: 'Usage starts here:\ninstall, then load.',
  messages: [
    { role: 'user', content: 'How does this passage work?' },
    { role: 'assistant', content: 'It shows the install command: npm install dotenv' },
  ],
  panel: 'note',
  color: 'yellow',
  createdAt: Date.parse('2026-12-18T10:30:00.000Z'),
  updatedAt: Date.parse('2026-12-18T10:46:00.000Z'),
}

describe('note archives', () => {
  it('names a file from the owner and repository', () => {
    expect(archiveFileName('motdotla', 'dotenv')).toBe('motdotla--dotenv.yaml')
    expect(archiveFileName('acme corp', 'app/api')).toBe('acme_corp--app_api.yaml')
  })

  it('round-trips comments and AI discussions through YAML', () => {
    const yaml = archiveToYaml(toArchive({ owner: 'motdotla', name: 'dotenv', branch: 'master' }, [note], '2026-12-18T10:46:00.000Z'))
    const restored = annotationsFromArchive(parseArchive(yaml))
    expect(yaml).toContain('repository: motdotla/dotenv')
    expect(yaml).toContain('How does this passage work?')
    expect(yaml).toContain('color: yellow')
    expect(restored).toEqual([note])
    expect(parseArchive(yaml).read).toEqual([])
  })

  it('keeps files marked read in the archive', () => {
    const yaml = archiveToYaml(toArchive(
      { owner: 'motdotla', name: 'dotenv', branch: 'master' },
      [note],
      '2026-12-18T10:46:00.000Z',
      ['src/b.ts', 'README.md', 'README.md'],
    ))
    const archive = parseArchive(yaml)
    expect(yaml).toContain('read:')
    expect(archive.read).toEqual(['README.md', 'src/b.ts'])
    const bare = yaml.replace(/\nread:\n  - README\.md\n  - src\/b\.ts/, '')
    expect(parseArchive(bare).read).toEqual([])
  })

  it('keeps older notes white when they have no color', () => {
    const yaml = archiveToYaml(toArchive({ owner: 'motdotla', name: 'dotenv', branch: 'master' }, [note]))
    const bare = yaml.replace('\n    color: yellow', '')
    const restored = annotationsFromArchive(parseArchive(bare))
    expect(restored[0]?.color).toBe('white')
  })
})
