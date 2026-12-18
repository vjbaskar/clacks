import { describe, expect, it } from 'vitest'
import { orderBranches } from './github'

describe('orderBranches', () => {
  it('puts the default branch first and the open branch second', () => {
    expect(orderBranches(['feature', 'main', 'develop'], 'feature', 'main')).toEqual([
      'main',
      'feature',
      'develop',
    ])
  })

  it('keeps the open branch available when the list has not arrived', () => {
    expect(orderBranches([], 'main', 'main')).toEqual(['main'])
  })
})
