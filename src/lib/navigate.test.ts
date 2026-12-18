import { describe, expect, it } from 'vitest'
import { followName } from './navigate'
import { extractSymbols } from './symbols'

describe('followName', () => {
  const main = extractSymbols(
    'workflow.nf',
    `
      include { FASTQC } from './modules/fastqc.nf'
      workflow {
        FASTQC(reads)
      }
    `,
  )
  const fastqc = extractSymbols(
    'modules/fastqc.nf',
    `
      process FASTQC {
        script:
        """
        fastqc()
        """
      }
    `,
  )
  const index = new Map([[main.path, main], [fastqc.path, fastqc]])
  const files = new Set([main.path, fastqc.path])

  it('follows a call down to the file that defines it', () => {
    const step = followName({
      path: main.path,
      line: 4,
      name: 'FASTQC',
      file: main,
      index,
      files,
      stack: [],
    })
    expect(step?.place).toEqual({ path: fastqc.path, line: 2, name: 'FASTQC' })
    expect(step?.back).toBe(false)
    expect(step?.stack).toEqual([{ path: main.path, line: 4, name: 'FASTQC' }])
  })

  it('ctrl-clicks the definition to go back, then can leave again', () => {
    const down = followName({
      path: main.path,
      line: 4,
      name: 'FASTQC',
      file: main,
      index,
      files,
      stack: [],
    })
    const up = followName({
      path: fastqc.path,
      line: 2,
      name: 'FASTQC',
      file: fastqc,
      index,
      files,
      stack: down?.stack ?? [],
    })
    expect(up?.back).toBe(true)
    expect(up?.place).toEqual({ path: main.path, line: 4, name: 'FASTQC' })
    expect(up?.stack).toEqual([])
  })

  it('walks up to a caller when there is no history', () => {
    const step = followName({
      path: fastqc.path,
      line: 2,
      name: 'FASTQC',
      file: fastqc,
      index,
      files,
      stack: [],
    })
    expect(step?.place.path).toBe(main.path)
    expect(step?.place.line).toBe(4)
  })
})
