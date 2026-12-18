import { describe, expect, it } from 'vitest'
import { clampRailWidth, railWidthLimit } from './storage'

describe('railWidthLimit', () => {
  it('lets the notes column grow past 640px on a normal window', () => {
    expect(railWidthLimit(1440)).toBeGreaterThan(640)
    expect(railWidthLimit(1920)).toBe(1380)
    expect(clampRailWidth(2000, railWidthLimit(1600))).toBe(1060)
  })
})