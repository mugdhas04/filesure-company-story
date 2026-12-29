
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

import {
  processFilings,
} from '../src/lib/processFilings.js'

import {
  ISSUE_CODES,
} from '../src/config/constants.js'

import {
  formatCurrency,
  formatPercent,
  formatDate,
} from '../src/utils/formatters.js'

const dataset = JSON.parse(
  readFileSync(
    new URL(
      '../public/data/filings.json',
      import.meta.url
    ),
    'utf8'
  )
)

describe('Complete processing pipeline', () => {
  const result = processFilings(dataset)

  it('successfully processes the original dataset', () => {
    expect(result.status).toBe('ready')
    expect(result.isFatal).toBe(false)
  })

  it('preserves the company identity', () => {
    expect(result.company.name).toBe(dataset.company)
  })

  it('preserves all original records', () => {
    expect(result.rawFilings).toEqual(dataset.filings)
    expect(result.filings).toHaveLength(19)
  })

  it('produces the expected resolution statistics', () => {
    expect(result.statistics).toMatchObject({
      rawRecordCount: 19,
      uniqueRecordCount: 18,
      effectiveRecordCount: 17,
      effectiveAccountsCount: 8,
      duplicateCount: 1,
      supersededCount: 1,
    })
  })

  it('produces the correct financial KPIs', () => {
    expect(result.summary).toMatchObject({
      latestReportedYear: '2024-25',
      latestRevenueInr: 112460000,
      latestProfitInr: 10230000,
      latestGrowthIsSuspicious: true,
    })
  })

  it('produces nine annual financial entries', () => {
    expect(result.financialYears).toHaveLength(9)
  })

  it('preserves missing financial values', () => {
    const year = result.financialYears.find(
      (item) => item.financialYear === '2020-21'
    )

    expect(year.status).toBe('missing')
    expect(year.revenueInr).toBeNull()
    expect(year.profitInr).toBeNull()
  })

  it('preserves suspicious reported values', () => {
    const year = result.financialYears.find(
      (item) => item.financialYear === '2023-24'
    )

    expect(year.revenueInr).toBe(891000)
    expect(year.isSuspicious).toBe(true)
  })

  it('includes all three anomaly categories', () => {
    expect(result.statistics.anomalies)
      .toMatchObject({
        missingYearCount: 1,
        financialAnomalyCount: 1,
        loanAnomalyCount: 1,
        totalAnomalyCount: 3,
      })
  })

  it('includes resolution findings', () => {
    const codes = result.issues.map(
      (issue) => issue.code
    )

    expect(codes).toContain(
      ISSUE_CODES.DUPLICATE_FILING
    )

    expect(codes).toContain(
      ISSUE_CODES.REVISED_ACCOUNTS
    )
  })

  it('creates a chronological annual timeline', () => {
    expect(
      result.timeline.map(
        (year) => year.financialYear
      )
    ).toEqual([
      '2016-17',
      '2017-18',
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2022-23',
      '2023-24',
      '2024-25',
    ])
  })

  it('includes corporate events in the missing accounts year', () => {
    const year = result.timeline.find(
      (item) => item.financialYear === '2020-21'
    )

    expect(year.financial.status).toBe('missing')

    expect(
      year.corporateEvents.map(
        (event) => event.filingId
      )
    ).toEqual(
      expect.arrayContaining(['S1130', 'S1131'])
    )
  })

  it('generates evidence-based business insights', () => {
    expect(
      result.insights.map(
        (insight) => insight.id
      )
    ).toEqual(
      expect.arrayContaining([
        'historical-growth',
        'first-profit',
        'highest-revenue',
        'growth-warning',
        'missing-accounts',
      ])
    )
  })

  it('retains traceable insight sources', () => {
    const insight = result.insights.find(
      (item) => item.id === 'highest-revenue'
    )

    expect(insight.sources).toContainEqual(
      expect.objectContaining({
        filingId: 'S1266',
      })
    )
  })

  it('attaches chronology warnings to loan filings', () => {
    const loan = result.filings.find(
      (record) => record.filingId === 'S1190'
    )

    expect(loan.issues).toContainEqual(
      expect.objectContaining({
        code:
          ISSUE_CODES.LOAN_CHRONOLOGY_INCONSISTENCY,
      })
    )
  })

  it('does not mutate the original dataset', () => {
    const original = structuredClone(dataset)

    processFilings(dataset)

    expect(dataset).toEqual(original)
  })

  it('produces deterministic output', () => {
    expect(processFilings(dataset))
      .toEqual(processFilings(dataset))
  })
})

describe('Pipeline edge cases', () => {
  it.each([null, [], 'invalid', 42])(
    'rejects invalid root %j',
    (input) => {
      expect(processFilings(input).isFatal)
        .toBe(true)
    }
  )

  it('rejects a missing filings array', () => {
    expect(
      processFilings({ company: 'Example' }).status
    ).toBe('error')
  })

  it('handles an empty dataset', () => {
    const result = processFilings({
      company: 'Example',
      filings: [],
    })

    expect(result.status).toBe('empty')
    expect(result.financialYears).toEqual([])
    expect(result.timeline).toEqual([])
    expect(result.insights).toEqual([])
  })

  it('handles a corporate-only dataset', () => {
    const result = processFilings({
      company: 'Example',
      filings: [
        {
          id: 'INC-001',
          form: 'Incorporation',
          filed: '2024-06-01',
          financial_year: null,
          capital_inr: 100000,
          directors: ['Director A'],
        },
      ],
    })

    expect(result.status).toBe('ready')
    expect(result.financialYears).toEqual([])
    expect(result.timeline).toHaveLength(1)
    expect(result.milestones).toHaveLength(1)
  })

  it('handles malformed records without crashing', () => {
    const result = processFilings({
      company: 'Example',
      filings: [null, 42, {}],
    })

    expect(result.isFatal).toBe(false)
    expect(result.rawFilings).toHaveLength(3)
    expect(result.issues.length).toBeGreaterThan(0)
  })

  it('preserves long company names', () => {
    const company = 'Example Company '.repeat(100).trim()

    const result = processFilings({
      company,
      filings: [],
    })

    expect(result.company.name).toBe(company)
  })
})

describe('Presentation formatters', () => {
  it('formats crore values', () => {
    expect(formatCurrency(112460000))
      .toBe('₹11.25 Cr')
  })

  it('formats negative financial values', () => {
    expect(formatCurrency(-310000))
      .toBe('−₹3.1 L')
  })

  it('distinguishes zero from missing values', () => {
    expect(formatCurrency(0)).toBe('₹0')
    expect(formatCurrency(null)).toBe('Unavailable')
  })

  it('formats signed percentages', () => {
    expect(formatPercent(50, true)).toBe('+50%')
  })

  it('formats canonical filing dates', () => {
    expect(formatDate('2024-10-30'))
      .toBe('30 Oct 2024')
  })
})
