
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

import {
  convertToInr,
  normalizeFiling,
  normalizeDataset,
} from '../src/lib/normalization.js'

import {
  validateFiling,
  validateDataset,
} from '../src/lib/validation.js'

import {
  ISSUE_CODES,
  FIELD_STATUS,
  FINANCIAL_YEAR_SOURCE,
} from '../src/config/constants.js'

function createAccounts(overrides = {}) {
  return {
    id: 'TEST-001',
    form: 'Accounts',
    filed: '2024-10-30',
    financial_year: '2023-24',
    unit: 'lakhs',
    revenue: 100,
    profit: 10,
    ...overrides,
  }
}

function createDataset(filings = []) {
  return {
    company: 'Example Private Limited',
    filings,
  }
}

function normalizeRecord(record, sourceIndex = 0) {
  return normalizeFiling(
    record,
    validateFiling(record, sourceIndex)
  )
}

function hasIssue(result, code) {
  return result.issues.some(
    (issue) => issue.code === code
  )
}

describe('Monetary conversion', () => {
  it.each([
    [100, 'rupees', 100],
    [96.4, 'lakhs', 9640000],
    [6.38, 'crores', 63800000],
    [0.54, 'crores', 5400000],
    [1124.6, 'lakhs', 112460000],
    [8.91, 'lakhs', 891000],
    [0.77, 'lakhs', 77000],
    [-22.6, 'lakhs', -2260000],
    [-310000, 'rupees', -310000],
    [0, 'lakhs', 0],
    [0, 'crores', 0],
    [0, 'rupees', 0],
    [0.01, 'rupees', 0.01],
    [0.29, 'rupees', 0.29],
    [0.0000001, 'lakhs', 0.01],
    [1e-7, 'crores', 1],
  ])(
    'converts %j %s to %j INR',
    (amount, unit, expected) => {
      expect(convertToInr(amount, unit)).toBe(expected)
    }
  )

  it.each([
    'millions',
    'USD',
    'thousands',
    'constructor',
    'toString',
    '__proto__',
    '',
    null,
    undefined,
  ])('rejects unsupported unit %j', (unit) => {
    expect(convertToInr(100, unit)).toBeNull()
  })

  it.each([
    null,
    undefined,
    '',
    '100',
    true,
    false,
    {},
    [],
    Infinity,
    -Infinity,
    NaN,
  ])('rejects invalid monetary input %j', (value) => {
    expect(convertToInr(value, 'lakhs')).toBeNull()
  })

  it('rejects fractional paise', () => {
    expect(convertToInr(0.001, 'rupees')).toBeNull()
  })

  it('rejects unsafe monetary amounts', () => {
    expect(
      convertToInr(Number.MAX_SAFE_INTEGER, 'crores')
    ).toBeNull()
  })

  it('rejects amounts beyond safe paise precision', () => {
    expect(
      convertToInr(Number.MAX_SAFE_INTEGER, 'rupees')
    ).toBeNull()
  })

  it('rejects conversion overflow', () => {
    expect(
      convertToInr(Number.MAX_VALUE, 'crores')
    ).toBeNull()
  })

  it('rejects values too small to represent in paise', () => {
    expect(
      convertToInr(Number.MIN_VALUE, 'rupees')
    ).toBeNull()
  })
})

describe('Date normalisation', () => {
  it('preserves an already valid ISO date', () => {
    const result = normalizeRecord(createAccounts())

    expect(result.filingDate).toBe('2024-10-30')

    expect(
      hasIssue(result, ISSUE_CODES.DATE_NORMALIZED)
    ).toBe(false)
  })

  it('standardises Indian date format', () => {
    const result = normalizeRecord(
      createAccounts({ filed: '30/10/2024' })
    )

    expect(result.filingDate).toBe('2024-10-30')

    expect(
      hasIssue(result, ISSUE_CODES.DATE_NORMALIZED)
    ).toBe(true)

    expect(result.originalRecord.filed).toBe(
      '30/10/2024'
    )
  })

  it('preserves date normalisation evidence', () => {
    const result = normalizeRecord(
      createAccounts({ filed: '30/10/2024' }),
      4
    )

    expect(result.issues).toContainEqual(
      expect.objectContaining({
        code: ISSUE_CODES.DATE_NORMALIZED,
        sourceIndex: 4,
        filingId: 'TEST-001',
        evidence: {
          original: '30/10/2024',
          normalized: '2024-10-30',
        },
      })
    )
  })

  it('does not invent a replacement for invalid dates', () => {
    const result = normalizeRecord(
      createAccounts({ filed: '2024-02-30' })
    )

    expect(result.filingDate).toBeNull()
    expect(result.derivedFinancialYear).toBeNull()

    expect(result.revenueInr).toBe(10000000)
  })

  it('preserves missing dates as null', () => {
    const result = normalizeRecord(
      createAccounts({ filed: null })
    )

    expect(result.filingDate).toBeNull()
  })
})

describe('Financial-year selection', () => {
  it('preserves the reported FY over the derived FY', () => {
    const result = normalizeRecord(
      createAccounts({
        filed: '2021-01-12',
        financial_year: '2019-20',
      })
    )

    expect(result.reportedFinancialYear).toBe('2019-20')
    expect(result.derivedFinancialYear).toBe('2020-21')
    expect(result.timelineFinancialYear).toBe('2019-20')

    expect(result.financialYearSource).toBe(
      FINANCIAL_YEAR_SOURCE.REPORTED
    )
  })

  it('derives timeline FY for a corporate event', () => {
    const result = normalizeRecord({
      id: 'EVENT-001',
      form: 'Director joined',
      filed: '2024-01-01',
      financial_year: null,
      name: 'Example Director',
    })

    expect(result.reportedFinancialYear).toBeNull()
    expect(result.derivedFinancialYear).toBe('2023-24')
    expect(result.timelineFinancialYear).toBe('2023-24')

    expect(result.financialYearSource).toBe(
      FINANCIAL_YEAR_SOURCE.DERIVED
    )

    expect(
      hasIssue(
        result,
        ISSUE_CODES.FINANCIAL_YEAR_DERIVED
      )
    ).toBe(true)
  })

  it('does not infer missing accounts FY', () => {
    const result = normalizeRecord(
      createAccounts({ financial_year: null })
    )

    expect(result.reportedFinancialYear).toBeNull()
    expect(result.derivedFinancialYear).toBe('2024-25')
    expect(result.timelineFinancialYear).toBeNull()

    expect(result.financialYearSource).toBe(
      FINANCIAL_YEAR_SOURCE.UNAVAILABLE
    )
  })

  it('does not infer missing annual return FY', () => {
    const result = normalizeRecord({
      id: 'RETURN-001',
      form: 'Annual return',
      filed: '2024-10-30',
      financial_year: null,
      shareholders: 5,
    })

    expect(result.timelineFinancialYear).toBeNull()
    expect(result.details.shareholders).toBe(5)
  })

  it('does not overwrite an invalid reported FY', () => {
    const result = normalizeRecord({
      id: 'EVENT-001',
      form: 'Director joined',
      filed: '2024-01-01',
      financial_year: '2023-27',
      name: 'Example Director',
    })

    expect(result.timelineFinancialYear).toBeNull()
    expect(result.derivedFinancialYear).toBe('2023-24')
  })

  it('preserves valid reported FY despite invalid date', () => {
    const result = normalizeRecord(
      createAccounts({ filed: 'invalid' })
    )

    expect(result.filingDate).toBeNull()
    expect(result.timelineFinancialYear).toBe('2023-24')
  })
})

describe('Independent financial field recovery', () => {
  it('normalises both valid financial fields', () => {
    const result = normalizeRecord(createAccounts())

    expect(result.revenueInr).toBe(10000000)
    expect(result.profitInr).toBe(1000000)
  })

  it('preserves valid profit when revenue is invalid', () => {
    const result = normalizeRecord(
      createAccounts({ revenue: 'invalid' })
    )

    expect(result.revenueInr).toBeNull()
    expect(result.profitInr).toBe(1000000)
    expect(result.isUsable).toBe(true)
    expect(result.isValid).toBe(false)
  })

  it('preserves valid revenue when profit is invalid', () => {
    const result = normalizeRecord(
      createAccounts({ profit: 'invalid' })
    )

    expect(result.revenueInr).toBe(10000000)
    expect(result.profitInr).toBeNull()
  })

  it('distinguishes missing revenue from zero profit', () => {
    const result = normalizeRecord(
      createAccounts({ revenue: null, profit: 0 })
    )

    expect(result.revenueInr).toBeNull()
    expect(result.profitInr).toBe(0)
  })

  it('preserves negative profit', () => {
    const result = normalizeRecord(
      createAccounts({ profit: -22.6 })
    )

    expect(result.profitInr).toBe(-2260000)
  })

  it('preserves negative revenue with its warning', () => {
    const result = normalizeRecord(
      createAccounts({ revenue: -10 })
    )

    expect(result.revenueInr).toBe(-1000000)

    expect(
      hasIssue(result, ISSUE_CODES.NEGATIVE_REVENUE)
    ).toBe(true)
  })

  it.each(['millions', null, 'USD', 'constructor'])(
    'does not infer conversion for unit %j',
    (unit) => {
      const result = normalizeRecord(
        createAccounts({ unit })
      )

      expect(result.revenueInr).toBeNull()
      expect(result.profitInr).toBeNull()

      expect(result.originalRecord.revenue).toBe(100)
      expect(result.originalRecord.profit).toBe(10)
    }
  )

  it('flags unsafe conversion without losing valid profit', () => {
    const result = normalizeRecord(
      createAccounts({
        revenue: Number.MAX_VALUE,
        profit: 10,
      })
    )

    expect(result.revenueInr).toBeNull()
    expect(result.profitInr).toBe(1000000)
    expect(result.isValid).toBe(false)

    expect(result.fieldStatuses.revenue).toBe(
      FIELD_STATUS.INVALID
    )

    expect(
      hasIssue(
        result,
        ISSUE_CODES.UNSAFE_MONETARY_VALUE
      )
    ).toBe(true)
  })

  it('records currency conversion evidence', () => {
    const result = normalizeRecord(createAccounts())

    expect(result.issues).toContainEqual(
      expect.objectContaining({
        code: ISSUE_CODES.CURRENCY_NORMALIZED,
        evidence: expect.objectContaining({
          originalUnit: 'lakhs',
          conversionFactor: 100000,
          revenueInr: 10000000,
          profitInr: 1000000,
        }),
      })
    )
  })

  it('does not claim conversion for rupee amounts', () => {
    const result = normalizeRecord(
      createAccounts({ unit: 'rupees' })
    )

    expect(result.revenueInr).toBe(100)

    expect(
      hasIssue(result, ISSUE_CODES.CURRENCY_NORMALIZED)
    ).toBe(false)
  })
})

describe('Corporate filing normalisation', () => {
  const common = {
    id: 'EVENT-001',
    filed: '2024-01-01',
    financial_year: null,
  }

  it('preserves incorporation capital in INR', () => {
    const result = normalizeRecord({
      ...common,
      form: 'Incorporation',
      directors: ['Director A', 'Director B'],
      capital_inr: 100000,
    })

    expect(result.details).toEqual({
      directors: ['Director A', 'Director B'],
      capitalInr: 100000,
    })
  })

  it('preserves share allotment values', () => {
    const result = normalizeRecord({
      ...common,
      form: 'Share allotment',
      shares: 15000,
      raised_inr: 4500000,
    })

    expect(result.details).toEqual({
      shares: 15000,
      raisedInr: 4500000,
    })
  })

  it.each(['Loan registered', 'Loan repaid'])(
    'preserves INR amount for %s',
    (form) => {
      const result = normalizeRecord({
        ...common,
        form,
        lender: 'Example Bank',
        amount_inr: 12000000,
      })

      expect(result.details).toEqual({
        lender: 'Example Bank',
        amountInr: 12000000,
      })
    }
  )

  it.each(['Director joined', 'Director left'])(
    'preserves director name for %s',
    (form) => {
      const result = normalizeRecord({
        ...common,
        form,
        name: 'Example Director',
      })

      expect(result.details.name).toBe(
        'Example Director'
      )
    }
  )

  it('preserves zero shareholders', () => {
    const result = normalizeRecord({
      ...common,
      form: 'Annual return',
      financial_year: '2023-24',
      shareholders: 0,
    })

    expect(result.details.shareholders).toBe(0)
  })

  it('preserves unknown filing data without interpretation', () => {
    const result = normalizeRecord({
      ...common,
      form: 'Unknown form',
      customField: 'Original information',
    })

    expect(result.filingType).toBe('Unknown form')

    expect(result.originalRecord.customField).toBe(
      'Original information'
    )

    expect(result.details).toEqual({})
  })

  it('preserves revision notes', () => {
    const result = normalizeRecord(
      createAccounts({ note: 'Revised' })
    )

    expect(result.note).toBe('Revised')
  })
})

describe('Dataset normalisation', () => {
  it('handles a fatal root error', () => {
    const result = normalizeDataset(null)

    expect(result.isFatal).toBe(true)
    expect(result.isValid).toBe(false)
    expect(result.records).toEqual([])
  })

  it('handles an empty filings array', () => {
    const result = normalizeDataset(createDataset())

    expect(result.isFatal).toBe(false)
    expect(result.isValid).toBe(true)
    expect(result.records).toEqual([])
    expect(result.statistics.rawRecordCount).toBe(0)
  })

  it('continues when one record is malformed', () => {
    const result = normalizeDataset(
      createDataset([
        createAccounts(),
        null,
        createAccounts({ id: 'TEST-002' }),
      ])
    )

    expect(result.records).toHaveLength(3)
    expect(result.records[1].isUsable).toBe(false)
    expect(result.records[2].sourceIndex).toBe(2)

    expect(result.statistics).toEqual({
      rawRecordCount: 3,
      normalizedRecordCount: 3,
      usableRecordCount: 2,
      invalidRecordCount: 1,
    })
  })

  it('preserves duplicate records for later resolution', () => {
    const result = normalizeDataset(
      createDataset([
        createAccounts(),
        createAccounts(),
      ])
    )

    expect(result.records).toHaveLength(2)

    expect(result.records[0].filingId).toBe(
      result.records[1].filingId
    )

    expect(result.records[0].sourceIndex).toBe(0)
    expect(result.records[1].sourceIndex).toBe(1)
  })

  it('preserves original record ordering', () => {
    const result = normalizeDataset(
      createDataset([
        createAccounts({ filed: '2025-01-01' }),
        createAccounts({ filed: '2020-01-01' }),
      ])
    )

    expect(result.records[0].filingDate).toBe(
      '2025-01-01'
    )

    expect(result.records[1].filingDate).toBe(
      '2020-01-01'
    )
  })

  it('accepts a previously generated validation report', () => {
    const dataset = createDataset([createAccounts()])
    const report = validateDataset(dataset)

    expect(normalizeDataset(dataset, report)).toEqual(
      normalizeDataset(dataset)
    )
  })

  it('does not duplicate validation issues', () => {
    const result = normalizeDataset(
      createDataset([
        createAccounts({ revenue: 'invalid' }),
      ])
    )

    const revenueErrors = result.issues.filter(
      (issue) =>
        issue.code === ISSUE_CODES.INVALID_FINANCIAL_VALUE
    )

    expect(revenueErrors).toHaveLength(1)
  })

  it('preserves recoverable root-level issues', () => {
    const result = normalizeDataset({
      filings: [createAccounts()],
    })

    expect(result.company).toBeNull()
    expect(result.isFatal).toBe(false)

    expect(
      hasIssue(result, ISSUE_CODES.INVALID_COMPANY_NAME)
    ).toBe(true)
  })
})

describe('Immutability and traceability', () => {
  it('does not mutate the original dataset', () => {
    const dataset = createDataset([
      createAccounts({ filed: '30/10/2024' }),
    ])

    const original = structuredClone(dataset)

    dataset.filings.forEach(Object.freeze)
    Object.freeze(dataset.filings)
    Object.freeze(dataset)

    normalizeDataset(dataset)

    expect(dataset).toEqual(original)
  })

  it('does not mutate the validation report', () => {
    const dataset = createDataset([
      createAccounts({ revenue: Number.MAX_VALUE }),
    ])

    const report = validateDataset(dataset)
    const originalReport = structuredClone(report)

    normalizeDataset(dataset, report)

    expect(report).toEqual(originalReport)
  })

  it('does not expose mutable source record references', () => {
    const record = createAccounts()
    const result = normalizeRecord(record)

    result.originalRecord.revenue = 999

    expect(record.revenue).toBe(100)
  })

  it('copies nested corporate details', () => {
    const record = {
      id: 'EVENT-001',
      form: 'Incorporation',
      filed: '2024-01-01',
      financial_year: null,
      directors: ['Director A'],
      capital_inr: 100000,
    }

    const result = normalizeRecord(record)

    result.details.directors.push('Director B')

    expect(record.directors).toEqual(['Director A'])
  })

  it('retains the original filing ID and source index', () => {
    const result = normalizeRecord(
      createAccounts({ id: 'ORIGINAL-ID' }),
      12
    )

    expect(result.filingId).toBe('ORIGINAL-ID')
    expect(result.sourceIndex).toBe(12)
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

  const result = normalizeDataset(dataset)

  function findRecord(id) {
    return result.records.find(
      (record) => record.filingId === id
    )
  }

  it('preserves all 19 original records', () => {
    expect(result.records).toHaveLength(19)
    expect(result.isFatal).toBe(false)
    expect(result.isValid).toBe(true)
  })

  it('preserves all 10 accounts records', () => {
    const accounts = result.records.filter(
      (record) => record.filingType === 'Accounts'
    )

    expect(accounts).toHaveLength(10)
  })

  it('normalises rupee-denominated accounts', () => {
    const record = findRecord('S1014')

    expect(record.revenueInr).toBe(1840000)
    expect(record.profitInr).toBe(-310000)
  })

  it('normalises lakh-denominated accounts', () => {
    const record = findRecord('S1042')

    expect(record.revenueInr).toBe(9640000)
    expect(record.profitInr).toBe(410000)
  })

  it('normalises crore-denominated accounts', () => {
    const record = findRecord('S1204')

    expect(record.revenueInr).toBe(63800000)
    expect(record.profitInr).toBe(5400000)
  })

  it('preserves both duplicate accounts with equal dates', () => {
    const duplicates = result.records.filter(
      (record) => record.filingId === 'S1081'
    )

    expect(duplicates).toHaveLength(2)

    expect(duplicates[0].filingDate).toBe('2019-10-29')
    expect(duplicates[1].filingDate).toBe('2019-10-29')

    expect(duplicates[0].sourceIndex).not.toBe(
      duplicates[1].sourceIndex
    )
  })

  it('preserves original and revised accounts', () => {
    const original = findRecord('S1166')
    const revised = findRecord('S1171')

    expect(original.revenueInr).toBe(40290000)
    expect(revised.revenueInr).toBe(41290000)

    expect(revised.note).toBe('Revised')
  })

  it('does not silently correct suspicious reported values', () => {
    const record = findRecord('S1239')

    expect(record.sourceUnit).toBe('lakhs')
    expect(record.revenueInr).toBe(891000)
    expect(record.profitInr).toBe(77000)
  })

  it('normalises the latest accounts correctly', () => {
    const record = findRecord('S1266')

    expect(record.revenueInr).toBe(112460000)
    expect(record.profitInr).toBe(10230000)
  })

  it('does not invent accounts for a missing FY', () => {
    const missingAccounts = result.records.filter(
      (record) =>
        record.filingType === 'Accounts' &&
        record.reportedFinancialYear === '2020-21'
    )

    expect(missingAccounts).toHaveLength(0)
  })

  it('preserves the inconsistent loan chronology', () => {
    const registered = findRecord('S1102')
    const repaid = findRecord('S1190')

    expect(registered.filingDate).toBe('2020-01-20')
    expect(repaid.filingDate).toBe('2019-06-30')

    expect(registered.details.amountInr).toBe(12000000)
    expect(repaid.details.amountInr).toBe(12000000)
  })

  it('preserves every original record and source index', () => {
    result.records.forEach((record, index) => {
      expect(record.sourceIndex).toBe(index)

      expect(record.originalRecord).toEqual(
        dataset.filings[index]
      )
    })
  })
})
