
import { describe, it, expect } from 'vitest'

describe('Environment setup', () => {
  it('executes a basic JavaScript assertion', () => {
    expect(2 + 2).toBe(4)
  })

  it('supports lakh to INR conversion arithmetic', () => {
    expect(96.4 * 100000).toBe(9640000)
  })
})
