
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

import { normalizeDataset } from '../src/lib/normalization.js'
import { resolveRecords } from '../src/lib/recordResolution.js'

import {
  detectAnomalies,
  detectMissingFinancialYears,
  detectFinancialAnomalies,
  detectLoanAnomalies,
} from '../src/lib/anomalyDetection.js'

import {
  ISSUE_CODES,
} from '../src/config/constants.js'

function account(year, revenue, overrides = {}) {
  const endYear = Number(year.slice(0, 4)) + 1

  return {
    id: `ACCOUNT-${year}`,
    form: 'Accounts',
    filed: `${endYear}-10-30`,
    financial_year: year,
    unit: 'lakhs',
    revenue,
    profit: 10,
    ...overrides,
  }
}

function loan(id, form, filed, overrides = {}) {
  return {
    id,
    form,
    filed,
    financial_year: null,
    lender: 'Example Bank',
    amount_inr: 1000000,
    ...overrides,
  }
}

function resolve(filings) {
  return resolveRecords(
    normalizeDataset({
      company: 'Example Company',
      filings,
    }).records
  )
}

describe('Missing financial years', () => {
  it('handles empty datasets', () => {
    const result = detectAnomalies(resolve([]))

    expect(result.issues).toEqual([])
    expect(result.statistics.totalAnomalyCount).toBe(0)
  })

  it('does not invent missing years for a single account', () => {
    const result = detectMissingFinancialYears(
      resolve([account('2023-24', 100)])
    )

    expect(result.missingFinancialYears).toEqual([])
  })

  it('detects one missing financial year', () => {
    const result = detectMissingFinancialYears(
      resolve([
        account('2020-21', 100),
        account('2022-23', 200),
      ])
    )

    expect(result.missingFinancialYears)
      .toEqual(['2021-22'])
  })

  it('detects multiple missing financial years', () => {
    const result = detectMissingFinancialYears(
      resolve([
        account('2018-19', 100),
        account('2022-23', 200),
      ])
    )

    expect(result.missingFinancialYears).toEqual([
      '2019-20',
      '2020-21',
      '2021-22',
    ])
  })

  it('handles financial years across a century boundary', () => {
    const result = detectMissingFinancialYears(
      resolve([
        account('1998-99', 100),
        account('2000-01', 200),
      ])
    )

    expect(result.missingFinancialYears)
      .toEqual(['1999-00'])
  })

  it('does not classify unresolved accounts as missing', () => {
    const result = detectMissingFinancialYears(
      resolve([
        account('2020-21', 100),
        account('2021-22', 150),
        account('2021-22', 180, {
          id: 'CONFLICTING-ACCOUNT',
        }),
        account('2022-23', 200),
      ])
    )

    expect(result.missingFinancialYears).toEqual([])
  })
})

describe('Financial anomaly detection', () => {
  function detect(filings, thresholds) {
    return detectFinancialAnomalies(
      resolve(filings).effectiveAccounts,
      thresholds
    )
  }

  it('does not flag ordinary growth', () => {
    const result = detect([
      account('2021-22', 100),
      account('2022-23', 150),
    ])

    expect(result.issues).toEqual([])
  })

  it('detects an extreme decline', () => {
    const result = detect([
      account('2021-22', 100),
      account('2022-23', 5),
    ])

    expect(result.suspiciousFinancialYears)
      .toEqual(['2022-23'])

    expect(result.issues[0].evidence.changePercent)
      .toBe(-95)
  })

  it('detects an extreme increase', () => {
    const result = detect([
      account('2021-22', 10),
      account('2022-23', 150),
    ])

    expect(result.issues[0].evidence.pattern)
      .toBe('increase')
  })

  it('consolidates a decline and rebound', () => {
    const result = detect([
      account('2021-22', 500),
      account('2022-23', 5),
      account('2023-24', 600),
    ])

    expect(result.issues).toHaveLength(1)

    expect(result.suspiciousFinancialYears)
      .toEqual(['2022-23'])

    expect(result.issues[0].evidence.pattern)
      .toBe('decline_and_rebound')
  })

  it('does not calculate growth across a missing year', () => {
    const result = detect([
      account('2020-21', 100),
      account('2022-23', 5000),
    ])

    expect(result.issues).toEqual([])
  })

  it('does not divide by zero', () => {
    const result = detect([
      account('2021-22', 0),
      account('2022-23', 1000),
    ])

    expect(result.issues).toEqual([])
  })

  it('detects a decline to zero revenue', () => {
    const result = detect([
      account('2021-22', 100),
      account('2022-23', 0),
    ])

    expect(result.issues[0].evidence.changePercent)
      .toBe(-100)
  })

  it('does not compare unavailable revenue', () => {
    const result = detect([
      account('2021-22', null),
      account('2022-23', 1000),
    ])

    expect(result.issues).toEqual([])
  })

  it('does not use negative revenue as a growth baseline', () => {
    const result = detect([
      account('2021-22', -100),
      account('2022-23', 1000),
    ])

    expect(result.issues).toEqual([])
  })

  it('accepts negative profit without a revenue anomaly', () => {
    const result = detect([
      account('2021-22', 100, { profit: -10 }),
      account('2022-23', 120, { profit: -20 }),
    ])

    expect(result.issues).toEqual([])
  })

  it('supports configurable thresholds', () => {
    const result = detect(
      [
        account('2021-22', 100),
        account('2022-23', 40),
      ],
      {
        REVENUE_DECLINE_PERCENT: 50,
        REVENUE_INCREASE_PERCENT: 900,
      }
    )

    expect(result.issues).toHaveLength(1)
  })

  it('detects changes at the threshold boundary', () => {
    const result = detect([
      account('2021-22', 100),
      account('2022-23', 10),
    ])

    expect(result.issues).toHaveLength(1)
  })

  it('is independent of input ordering', () => {
    const result = detect([
      account('2023-24', 600),
      account('2021-22', 500),
      account('2022-23', 5),
    ])

    expect(result.suspiciousFinancialYears)
      .toEqual(['2022-23'])
  })
})

describe('Loan chronology detection', () => {
  function detect(filings) {
    return detectLoanAnomalies(
      resolve(filings).effectiveRecords
    )
  }

  it('flags repayment preceding registration', () => {
    const result = detect([
      loan('L001', 'Loan registered', '2024-06-01'),
      loan('L002', 'Loan repaid', '2023-06-01'),
    ])

    expect(result.issues).toHaveLength(1)

    expect(result.issues[0].code).toBe(
      ISSUE_CODES.LOAN_CHRONOLOGY_INCONSISTENCY
    )

    expect(
      result.issues[0].evidence.confirmedLoanIdentity
    ).toBe(false)
  })

  it('does not flag normal chronology', () => {
    const result = detect([
      loan('L001', 'Loan registered', '2023-06-01'),
      loan('L002', 'Loan repaid', '2024-06-01'),
    ])

    expect(result.issues).toEqual([])
  })

  it('does not match different lenders', () => {
    const result = detect([
      loan('L001', 'Loan registered', '2024-06-01'),
      loan('L002', 'Loan repaid', '2023-06-01', {
        lender: 'Different Bank',
      }),
    ])

    expect(result.issues).toEqual([])
  })

  it('does not match different amounts', () => {
    const result = detect([
      loan('L001', 'Loan registered', '2024-06-01'),
      loan('L002', 'Loan repaid', '2023-06-01', {
        amount_inr: 2000000,
      }),
    ])

    expect(result.issues).toEqual([])
  })

  it('does not infer chronology from invalid dates', () => {
    const result = detect([
      loan('L001', 'Loan registered', 'invalid'),
      loan('L002', 'Loan repaid', '2023-06-01'),
    ])

    expect(result.issues).toEqual([])
  })

  it('does not assume matches for ambiguous loan groups', () => {
    const result = detect([
      loan('L001', 'Loan registered', '2024-06-01'),
      loan('L002', 'Loan registered', '2025-06-01'),
      loan('L003', 'Loan repaid', '2023-06-01'),
    ])

    expect(result.issues).toEqual([])
  })

  it('does not flag same-day filings', () => {
    const result = detect([
      loan('L001', 'Loan registered', '2024-06-01'),
      loan('L002', 'Loan repaid', '2024-06-01'),
    ])

    expect(result.issues).toEqual([])
  })
})

describe('Original dataset regression', () => {
  const dataset = JSON.parse(
    readFileSync(
      new URL(
        '../public/data/filings.json',
        import.meta.url
      ),
      'utf8'
    )
  )

  const resolved = resolveRecords(
    normalizeDataset(dataset).records
  )

  const result = detectAnomalies(resolved)

  it('detects all three primary anomaly categories', () => {
    expect(result.statistics).toEqual({
      missingYearCount: 1,
      financialAnomalyCount: 1,
      loanAnomalyCount: 1,
      totalAnomalyCount: 3,
    })
  })

  it('detects missing FY 2020-21', () => {
    expect(result.missingFinancialYears)
      .toEqual(['2020-21'])
  })

  it('identifies FY 2023-24 as suspicious', () => {
    expect(result.suspiciousFinancialYears)
      .toEqual(['2023-24'])
  })

  it('calculates the correct decline and rebound', () => {
    const issue = result.issues.find(
      (item) =>
        item.code === ISSUE_CODES.SUSPICIOUS_FINANCIAL_VALUES
    )

    expect(issue.evidence.declinePercent)
      .toBeCloseTo(-98.60, 2)

    expect(issue.evidence.reboundPercent)
      .toBeCloseTo(
        ((1124.6 - 8.91) / 8.91) * 100,
        8
      )
  })

  it('preserves suspicious reported financial values', () => {
    const record = resolved.effectiveAccounts.find(
      (item) => item.filingId === 'S1239'
    )

    expect(record.revenueInr).toBe(891000)
    expect(record.profitInr).toBe(77000)
    expect(record.sourceUnit).toBe('lakhs')
  })

  it('retains both loan filing references', () => {
    const issue = result.issues.find(
      (item) =>
        item.code === ISSUE_CODES.LOAN_CHRONOLOGY_INCONSISTENCY
    )

    expect(issue.evidence.filingIds).toEqual(
      expect.arrayContaining(['S1102', 'S1190'])
    )

    expect(issue.evidence.confirmedLoanIdentity)
      .toBe(false)
  })

  it('does not mutate resolved records', () => {
    const original = structuredClone(resolved)

    detectAnomalies(resolved)

    expect(resolved).toEqual(original)
  })
})
