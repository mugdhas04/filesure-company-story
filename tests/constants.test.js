
import { describe, it, expect } from 'vitest'

import {
  FILING_TYPES,
  SUPPORTED_FILING_TYPES,
  CURRENCY_FACTORS,
  FINANCIAL_YEAR_START_MONTH,
  ANOMALY_THRESHOLDS,
  ISSUE_SEVERITY,
  ISSUE_STATUS,
  ISSUE_CODES,
} from '../src/config/constants.js'

describe('Filing type configuration', () => {
  it('recognises accounts filings', () => {
    expect(FILING_TYPES.ACCOUNTS).toBe('Accounts')
  })

  it('recognises all eight configured filing types', () => {
    expect(SUPPORTED_FILING_TYPES).toHaveLength(8)
  })

  it('contains every configured filing type', () => {
    expect(SUPPORTED_FILING_TYPES).toEqual(
      Object.values(FILING_TYPES)
    )
  })

  it('contains no duplicate filing types', () => {
    expect(new Set(SUPPORTED_FILING_TYPES).size).toBe(
      SUPPORTED_FILING_TYPES.length
    )
  })

  it('does not recognise unsupported filing types', () => {
    expect(SUPPORTED_FILING_TYPES).not.toContain(
      'Unknown filing'
    )
  })
})

describe('Currency conversion configuration', () => {
  it('uses the correct rupee conversion factor', () => {
    expect(CURRENCY_FACTORS.rupees).toBe(1)
  })

  it('uses the correct lakh conversion factor', () => {
    expect(CURRENCY_FACTORS.lakhs).toBe(100_000)
  })

  it('uses the correct crore conversion factor', () => {
    expect(CURRENCY_FACTORS.crores).toBe(10_000_000)
  })

  it('does not define unsupported currency units', () => {
    expect(Object.hasOwn(CURRENCY_FACTORS, 'millions')).toBe(false)
    expect(Object.hasOwn(CURRENCY_FACTORS, 'thousands')).toBe(false)
  })
})

describe('Financial configuration', () => {
  it('defines April as the financial year start month', () => {
    expect(FINANCIAL_YEAR_START_MONTH).toBe(4)
  })

  it('defines the agreed revenue decline threshold', () => {
    expect(
      ANOMALY_THRESHOLDS.REVENUE_DECLINE_PERCENT
    ).toBe(90)
  })

  it('defines the agreed revenue increase threshold', () => {
    expect(
      ANOMALY_THRESHOLDS.REVENUE_INCREASE_PERCENT
    ).toBe(900)
  })
})

describe('Issue configuration', () => {
  it('defines consistent severity levels', () => {
    expect(Object.values(ISSUE_SEVERITY)).toEqual([
      'info',
      'warning',
      'error',
    ])
  })

  it('defines an unresolved issue status', () => {
    expect(ISSUE_STATUS.UNRESOLVED).toBe('unresolved')
  })

  it('contains unique issue codes', () => {
    const codes = Object.values(ISSUE_CODES)

    expect(new Set(codes).size).toBe(codes.length)
  })
})

describe('Configuration immutability', () => {
  it.each([
    FILING_TYPES,
    SUPPORTED_FILING_TYPES,
    CURRENCY_FACTORS,
    ANOMALY_THRESHOLDS,
    ISSUE_SEVERITY,
    ISSUE_STATUS,
    ISSUE_CODES,
  ])('freezes shared configuration', (configuration) => {
    expect(Object.isFrozen(configuration)).toBe(true)
  })

  it('prevents accidental currency factor modification', () => {
    expect(() => {
      CURRENCY_FACTORS.lakhs = 1
    }).toThrow(TypeError)

    expect(CURRENCY_FACTORS.lakhs).toBe(100_000)
  })
})
