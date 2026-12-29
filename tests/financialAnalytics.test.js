
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

import {
  normalizeDataset,
} from '../src/lib/normalization.js'

import {
  resolveRecords,
} from '../src/lib/recordResolution.js'

import {
  detectAnomalies,
} from '../src/lib/anomalyDetection.js'

import {
  toLakhs,
  calculateRevenueGrowth,
  calculateProfitMargin,
  calculateProfitChange,
  buildFinancialAnalytics,
} from '../src/lib/financialAnalytics.js'

function account(year, revenue, profit, overrides = {}) {
  const endYear = Number(year.slice(0, 4)) + 1

  return {
    id: `ACCOUNT-${year}`,
    form: 'Accounts',
    filed: `${endYear}-10-30`,
    financial_year: year,
    unit: 'lakhs',
    revenue,
    profit,
    ...overrides,
  }
}

function prepare(filings) {
  const normalized = normalizeDataset({
    company: 'Example Company',
    filings,
  })

  const resolved = resolveRecords(normalized.records)
  const anomalies = detectAnomalies(resolved)

  return {
    resolved,
    anomalies,
    analytics: buildFinancialAnalytics(
      resolved,
      anomalies
    ),
  }
}

describe('Financial calculations', () => {
  it.each([
    [100000, 1],
    [891000, 8.91],
    [-310000, -3.1],
    [0, 0],
    [null, null],
  ])('converts %j INR to %j lakh', (input, expected) => {
    expect(toLakhs(input)).toBe(expected)
  })

  it.each([
    [100, 150, 50],
    [100, 50, -50],
    [100, 0, -100],
    [100, 100, 0],
    [0, 100, null],
    [null, 100, null],
    [100, null, null],
    [-100, 100, null],
    [100, -100, null],
  ])(
    'calculates revenue growth from %j to %j',
    (previous, current, expected) => {
      expect(
        calculateRevenueGrowth(previous, current)
      ).toBe(expected)
    }
  )

  it.each([
    [100, 10, 10],
    [100, -20, -20],
    [100, 0, 0],
    [0, 10, null],
    [null, 10, null],
    [100, null, null],
    [-100, 10, null],
  ])(
    'calculates margin for revenue %j and profit %j',
    (revenue, profit, expected) => {
      expect(
        calculateProfitMargin(revenue, profit)
      ).toBe(expected)
    }
  )

  it.each([
    [10, 20, 10],
    [10, -20, -30],
    [-20, 10, 30],
    [-20, -10, 10],
    [null, 10, null],
  ])(
    'calculates profit change from %j to %j',
    (previous, current, expected) => {
      expect(
        calculateProfitChange(previous, current)
      ).toBe(expected)
    }
  )
})

describe('Annual financial series', () => {
  it('handles empty datasets', () => {
    const { analytics } = prepare([])

    expect(analytics.financialYears).toEqual([])
    expect(analytics.summary.latestRevenueInr).toBeNull()
    expect(analytics.summary.highestRevenue).toBeNull()
    expect(analytics.summary.reportingYearCount).toBe(0)
  })

  it('creates missing-year placeholders', () => {
    const { analytics } = prepare([
      account('2020-21', 100, 10),
      account('2022-23', 200, 20),
    ])

    expect(analytics.financialYears).toHaveLength(3)

    expect(analytics.financialYears[1]).toMatchObject({
      financialYear: '2021-22',
      status: 'missing',
      revenueInr: null,
      profitInr: null,
      revenueLakhs: null,
      profitLakhs: null,
      profitMargin: null,
    })
  })

  it('does not calculate growth across a missing year', () => {
    const { analytics } = prepare([
      account('2020-21', 100, 10),
      account('2022-23', 200, 20),
    ])

    expect(
      analytics.financialYears[2].revenueGrowth
    ).toBeNull()

    expect(
      analytics.financialYears[2].profitChangeInr
    ).toBeNull()
  })

  it('sorts financial years chronologically', () => {
    const { analytics } = prepare([
      account('2023-24', 200, 20),
      account('2021-22', 100, 10),
      account('2022-23', 150, 15),
    ])

    expect(
      analytics.financialYears.map(
        (year) => year.financialYear
      )
    ).toEqual([
      '2021-22',
      '2022-23',
      '2023-24',
    ])
  })

  it('distinguishes unresolved and missing accounts', () => {
    const { analytics } = prepare([
      account('2021-22', 100, 10),
      account('2021-22', 200, 20, {
        id: 'CONFLICT',
      }),
    ])

    expect(analytics.financialYears[0]).toMatchObject({
      status: 'unresolved',
      revenueInr: null,
      profitInr: null,
    })

    expect(
      analytics.financialYears[0].issues.length
    ).toBeGreaterThan(0)
  })

  it('does not fall back to older latest-year KPIs', () => {
    const { analytics } = prepare([
      account('2021-22', 100, 10),
      account('2022-23', 200, 20),
      account('2022-23', 300, 30, {
        id: 'CONFLICT',
      }),
    ])

    expect(
      analytics.summary.latestReportedYear
    ).toBe('2022-23')

    expect(
      analytics.summary.latestRevenueInr
    ).toBeNull()
  })

  it('preserves valid profit when revenue is unavailable', () => {
    const { analytics } = prepare([
      account('2021-22', null, 10),
    ])

    expect(analytics.financialYears[0]).toMatchObject({
      revenueInr: null,
      profitInr: 1000000,
      profitMargin: null,
    })
  })

  it('uses the effective revised accounts', () => {
    const { analytics } = prepare([
      account('2021-22', 100, 10),
      account('2021-22', 120, 8, {
        id: 'REVISED',
        filed: '2022-12-15',
        note: 'Revised',
      }),
    ])

    expect(analytics.financialYears[0]).toMatchObject({
      revenueInr: 12000000,
      profitInr: 800000,
      isRevised: true,
      filingId: 'REVISED',
    })
  })

  it('propagates warnings to suspicious growth comparisons', () => {
    const { analytics } = prepare([
      account('2021-22', 500, 50),
      account('2022-23', 5, 1),
      account('2023-24', 600, 60),
    ])

    expect(
      analytics.financialYears[1].isSuspicious
    ).toBe(true)

    expect(
      analytics.financialYears[1].growthIsSuspicious
    ).toBe(true)

    expect(
      analytics.financialYears[2].isSuspicious
    ).toBe(false)

    expect(
      analytics.financialYears[2].growthIsSuspicious
    ).toBe(true)

    expect(
      analytics.summary.latestGrowthIsSuspicious
    ).toBe(true)
  })

  it('does not invent accounts for corporate-only datasets', () => {
    const { analytics } = prepare([
      {
        id: 'INC-001',
        form: 'Incorporation',
        filed: '2024-01-01',
        financial_year: null,
        directors: ['Director A'],
        capital_inr: 100000,
      },
    ])

    expect(analytics.financialYears).toEqual([])
    expect(analytics.summary.latestReportedYear).toBeNull()
  })
})

describe('Financial summary', () => {
  it('identifies profitable, loss-making and break-even years', () => {
    const { analytics } = prepare([
      account('2020-21', 100, -10),
      account('2021-22', 200, 0),
      account('2022-23', 300, 30),
    ])

    expect(analytics.summary.lossMakingYears)
      .toEqual(['2020-21'])

    expect(analytics.summary.breakEvenYears)
      .toEqual(['2021-22'])

    expect(analytics.summary.profitableYears)
      .toEqual(['2022-23'])

    expect(analytics.summary.firstProfitableYear)
      .toBe('2022-23')
  })

  it('finds maximum profit even if all years contain losses', () => {
    const { analytics } = prepare([
      account('2021-22', 100, -20),
      account('2022-23', 150, -10),
    ])

    expect(analytics.summary.highestProfit)
      .toMatchObject({
        financialYear: '2022-23',
        valueInr: -1000000,
      })
  })

  it('calculates the historical revenue multiple', () => {
    const { analytics } = prepare([
      account('2021-22', 100, 10),
      account('2022-23', 300, 30),
    ])

    expect(analytics.summary.revenueMultiple).toBe(3)
  })

  it('does not divide by zero for revenue multiples', () => {
    const { analytics } = prepare([
      account('2021-22', 0, 0),
      account('2022-23', 300, 30),
    ])

    expect(
      analytics.summary.revenueMultiple
    ).toBeNull()
  })

  it('does not calculate historical growth for one year', () => {
    const { analytics } = prepare([
      account('2021-22', 100, 10),
    ])

    expect(
      analytics.summary.revenueMultiple
    ).toBeNull()
  })

  it('does not mutate processing inputs', () => {
    const { resolved, anomalies } = prepare([
      account('2021-22', 100, 10),
      account('2022-23', 200, 20),
    ])

    const originalResolved = structuredClone(resolved)
    const originalAnomalies = structuredClone(anomalies)

    buildFinancialAnalytics(resolved, anomalies)

    expect(resolved).toEqual(originalResolved)
    expect(anomalies).toEqual(originalAnomalies)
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

  const { analytics } = prepare(dataset.filings)

  const { financialYears, summary } = analytics

  function findYear(year) {
    return financialYears.find(
      (item) => item.financialYear === year
    )
  }

  it('produces nine financial-year entries', () => {
    expect(financialYears).toHaveLength(9)
    expect(summary.availableYearCount).toBe(8)
    expect(summary.missingYearCount).toBe(1)
    expect(summary.unresolvedYearCount).toBe(0)
  })

  it('calculates latest financial KPIs', () => {
    expect(summary.latestReportedYear).toBe('2024-25')
    expect(summary.latestRevenueInr).toBe(112460000)
    expect(summary.latestProfitInr).toBe(10230000)

    expect(summary.latestProfitMargin)
      .toBeCloseTo(9.09657, 4)
  })

  it('identifies the first profitable year', () => {
    expect(summary.firstProfitableYear).toBe('2017-18')
  })

  it('identifies both reported loss-making years', () => {
    expect(summary.lossMakingYears).toEqual([
      '2016-17',
      '2019-20',
    ])
  })

  it('calculates the historical revenue multiple', () => {
    expect(summary.revenueMultiple)
      .toBeCloseTo(112460000 / 1840000, 8)
  })

  it('identifies highest reported revenue and profit', () => {
    expect(summary.highestRevenue).toMatchObject({
      financialYear: '2024-25',
      valueInr: 112460000,
    })

    expect(summary.highestProfit).toMatchObject({
      financialYear: '2024-25',
      valueInr: 10230000,
    })
  })

  it('represents missing FY 2020-21 correctly', () => {
    expect(findYear('2020-21')).toMatchObject({
      status: 'missing',
      revenueInr: null,
      profitInr: null,
    })

    expect(
      findYear('2021-22').revenueGrowth
    ).toBeNull()
  })

  it('uses the revised FY 2021-22 values', () => {
    expect(findYear('2021-22')).toMatchObject({
      filingId: 'S1171',
      revenueInr: 41290000,
      profitInr: 2980000,
      isRevised: true,
    })
  })

  it('preserves the suspicious FY 2023-24 figures', () => {
    expect(findYear('2023-24')).toMatchObject({
      revenueLakhs: 8.91,
      profitLakhs: 0.77,
      isSuspicious: true,
      growthIsSuspicious: true,
    })
  })

  it('warns about the latest revenue growth baseline', () => {
    expect(summary.latestGrowthIsSuspicious).toBe(true)

    expect(summary.latestRevenueGrowth).toBeCloseTo(
      ((112460000 - 891000) / 891000) * 100,
      8
    )
  })

  it('calculates the transition from profit to loss', () => {
    expect(
      findYear('2019-20').profitChangeInr
    ).toBe(-4080000)
  })
})
