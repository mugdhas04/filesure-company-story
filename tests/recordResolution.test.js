
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

import { normalizeDataset } from '../src/lib/normalization.js'
import { resolveRecords } from '../src/lib/recordResolution.js'

import {
  RESOLUTION_STATUS as STATUS,
  ISSUE_CODES,
} from '../src/config/constants.js'

function account(overrides = {}) {
  return {
    id: 'A001',
    form: 'Accounts',
    filed: '2024-10-30',
    financial_year: '2023-24',
    unit: 'lakhs',
    revenue: 100,
    profit: 10,
    ...overrides,
  }
}

function normalize(filings) {
  return normalizeDataset({
    company: 'Example Company',
    filings,
  }).records
}

function resolve(filings) {
  return resolveRecords(normalize(filings))
}

describe('Duplicate resolution', () => {
  it('handles empty records', () => {
    const result = resolve([])

    expect(result.records).toEqual([])
    expect(result.effectiveRecords).toEqual([])
    expect(result.issues).toEqual([])
  })

  it('retains one exact duplicate', () => {
    const result = resolve([account(), account()])

    expect(result.records).toHaveLength(2)
    expect(result.uniqueRecords).toHaveLength(1)
    expect(result.effectiveAccounts).toHaveLength(1)
    expect(result.statistics.duplicateCount).toBe(1)
  })

  it('recognises duplicates with different date formats', () => {
    const result = resolve([
      account(),
      account({ filed: '30/10/2024' }),
    ])

    expect(result.records[0].resolutionStatus)
      .toBe(STATUS.EFFECTIVE)

    expect(result.records[1].resolutionStatus)
      .toBe(STATUS.DUPLICATE)

    expect(result.records[1].relatedSourceIndices)
      .toContain(0)
  })

  it('ignores object property ordering', () => {
    const first = account()

    const second = Object.fromEntries(
      Object.entries(first).reverse()
    )

    const result = resolve([first, second])

    expect(result.statistics.duplicateCount).toBe(1)
  })

  it('flags conflicting records with the same ID', () => {
    const result = resolve([
      account(),
      account({ revenue: 200 }),
    ])

    expect(result.effectiveAccounts).toHaveLength(0)
    expect(result.statistics.unresolvedCount).toBe(2)

    expect(result.issues).toContainEqual(
      expect.objectContaining({
        code: ISSUE_CODES.CONFLICTING_DUPLICATE,
      })
    )
  })

  it('does not merge records with different invalid values', () => {
    const result = resolve([
      account({ revenue: 'invalid A' }),
      account({ revenue: 'invalid B' }),
    ])

    expect(result.statistics.duplicateCount).toBe(0)
    expect(result.statistics.unresolvedCount).toBe(2)
  })

  it('does not deduplicate different filing IDs', () => {
    const result = resolve([
      account(),
      account({ id: 'A002' }),
    ])

    expect(result.uniqueRecords).toHaveLength(2)
    expect(result.statistics.duplicateCount).toBe(0)
    expect(result.effectiveAccounts).toHaveLength(0)
  })

  it('does not group missing filing IDs as duplicates', () => {
    const result = resolve([
      account({ id: null }),
      account({
        id: null,
        financial_year: '2022-23',
      }),
    ])

    expect(result.statistics.duplicateCount).toBe(0)
    expect(result.effectiveAccounts).toHaveLength(2)
  })
})

describe('Revised accounts resolution', () => {
  it('selects an explicitly revised later filing', () => {
    const result = resolve([
      account(),
      account({
        id: 'A002',
        filed: '2024-12-15',
        revenue: 110,
        profit: 8,
        note: 'Revised',
      }),
    ])

    expect(result.effectiveAccounts).toHaveLength(1)
    expect(result.effectiveAccounts[0].filingId).toBe('A002')
    expect(result.effectiveAccounts[0].revenueInr).toBe(11000000)
    expect(result.records[0].resolutionStatus).toBe(STATUS.SUPERSEDED)
  })

  it('resolves revisions independently of input ordering', () => {
    const result = resolve([
      account({
        id: 'A002',
        filed: '2024-12-15',
        note: 'Revised',
      }),
      account(),
    ])

    expect(result.effectiveAccounts[0].filingId).toBe('A002')
  })

  it('does not assume the latest filing is a revision', () => {
    const result = resolve([
      account(),
      account({
        id: 'A002',
        filed: '2024-12-15',
      }),
    ])

    expect(result.effectiveAccounts).toHaveLength(0)
    expect(result.unresolvedFinancialYears)
      .toContain('2023-24')
  })

  it('does not select a revision dated before the original', () => {
    const result = resolve([
      account(),
      account({
        id: 'A002',
        filed: '2024-01-01',
        note: 'Revised',
      }),
    ])

    expect(result.effectiveAccounts).toHaveLength(0)
  })

  it('does not resolve ambiguous multiple revisions', () => {
    const result = resolve([
      account(),
      account({
        id: 'A002',
        filed: '2024-11-01',
        note: 'Revised',
      }),
      account({
        id: 'A003',
        filed: '2024-12-01',
        note: 'Revised',
      }),
    ])

    expect(result.effectiveAccounts).toHaveLength(0)
    expect(result.statistics.unresolvedCount).toBe(3)
  })

  it('does not interpret "not revised" as a revision', () => {
    const result = resolve([
      account(),
      account({
        id: 'A002',
        filed: '2024-12-15',
        note: 'Not revised',
      }),
    ])

    expect(result.effectiveAccounts).toHaveLength(0)
  })

  it('does not select a revision with an invalid date', () => {
    const result = resolve([
      account(),
      account({
        id: 'A002',
        filed: 'invalid',
        note: 'Revised',
      }),
    ])

    expect(result.effectiveAccounts).toHaveLength(0)
  })

  it('does not bypass an unresolved filing ID conflict', () => {
    const result = resolve([
      account(),
      account({ revenue: 200 }),
      account({ id: 'A003' }),
    ])

    expect(result.effectiveAccounts).toHaveLength(0)
    expect(result.statistics.unresolvedCount).toBe(3)
  })

  it('does not borrow missing values from superseded accounts', () => {
    const result = resolve([
      account(),
      account({
        id: 'A002',
        filed: '2024-12-15',
        note: 'Revised',
        profit: null,
      }),
    ])

    expect(result.effectiveAccounts[0].profitInr).toBeNull()
    expect(result.effectiveAccounts[0].filingId).toBe('A002')
  })
})

describe('Field recovery and traceability', () => {
  it('retains valid profit despite invalid revenue', () => {
    const result = resolve([
      account({ revenue: 'invalid' }),
    ])

    expect(result.effectiveAccounts[0].revenueInr).toBeNull()
    expect(result.effectiveAccounts[0].profitInr).toBe(1000000)
  })

  it('excludes accounts without a reported FY', () => {
    const result = resolve([
      account({ financial_year: null }),
    ])

    expect(result.effectiveAccounts).toHaveLength(0)
    expect(result.records).toHaveLength(1)
  })

  it('retains malformed records for auditing', () => {
    const result = resolve([null, account()])

    expect(result.records).toHaveLength(2)
    expect(result.records[0].resolutionStatus)
      .toBe(STATUS.UNUSABLE)
  })

  it('preserves distinct same-day director filings', () => {
    const result = resolve([
      {
        id: 'D001',
        form: 'Director left',
        filed: '2024-01-01',
        financial_year: null,
        name: 'Director A',
      },
      {
        id: 'D002',
        form: 'Director joined',
        filed: '2024-01-01',
        financial_year: null,
        name: 'Director B',
      },
    ])

    expect(result.effectiveRecords).toHaveLength(2)
  })

  it('does not mutate normalised input records', () => {
    const records = normalize([account(), account()])
    const original = structuredClone(records)

    records.forEach(Object.freeze)
    Object.freeze(records)

    resolveRecords(records)

    expect(records).toEqual(original)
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

  const result = resolveRecords(
    normalizeDataset(dataset).records
  )

  it('produces the expected record counts', () => {
    expect(result.statistics).toEqual({
      rawRecordCount: 19,
      uniqueRecordCount: 18,
      effectiveRecordCount: 17,
      effectiveAccountsCount: 8,
      duplicateCount: 1,
      supersededCount: 1,
      unresolvedCount: 0,
    })
  })

  it('retains only one S1081 for calculations', () => {
    const records = result.effectiveAccounts.filter(
      (record) => record.filingId === 'S1081'
    )

    expect(records).toHaveLength(1)
    expect(records[0].revenueInr).toBe(21470000)
  })

  it('selects S1171 for FY 2021-22', () => {
    const record = result.effectiveAccounts.find(
      (item) =>
        item.reportedFinancialYear === '2021-22'
    )

    expect(record.filingId).toBe('S1171')
    expect(record.revenueInr).toBe(41290000)
    expect(record.profitInr).toBe(2980000)
  })

  it('preserves superseded S1166 for auditing', () => {
    const record = result.records.find(
      (item) => item.filingId === 'S1166'
    )

    expect(record.resolutionStatus).toBe(STATUS.SUPERSEDED)
    expect(record.revenueInr).toBe(40290000)
  })

  it('preserves suspicious financial figures', () => {
    const record = result.effectiveAccounts.find(
      (item) => item.filingId === 'S1239'
    )

    expect(record.revenueInr).toBe(891000)
    expect(record.profitInr).toBe(77000)
  })

  it('does not invent missing financial years', () => {
    expect(
      result.effectiveAccounts.some(
        (record) =>
          record.reportedFinancialYear === '2020-21'
      )
    ).toBe(false)
  })

  it('preserves every original source record', () => {
    result.records.forEach((record, index) => {
      expect(record.sourceIndex).toBe(index)
      expect(record.originalRecord)
        .toEqual(dataset.filings[index])
    })
  })
})
