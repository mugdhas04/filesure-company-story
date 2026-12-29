
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

import {
  validateDataset,
  validateFiling,
  isPlainObject,
  isMissingValue,
} from '../src/lib/validation.js'

import {
  FIELD_STATUS,
  ISSUE_CODES,
  ISSUE_SEVERITY,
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

function containsIssue(result, code) {
  return result.issues.some(
    (issue) => issue.code === code
  )
}

describe('Validation helpers', () => {
  it('recognises plain objects', () => {
    expect(isPlainObject({})).toBe(true)
  })

  it.each([null, undefined, [], 10, 'text', new Date()])(
    'rejects non-plain objects: %j',
    (value) => {
      expect(isPlainObject(value)).toBe(false)
    }
  )

  it.each([null, undefined, '', '   '])(
    'recognises missing values: %j',
    (value) => {
      expect(isMissingValue(value)).toBe(true)
    }
  )

  it.each([0, false, -10, 100, [], {}])(
    'does not incorrectly classify %j as missing',
    (value) => {
      expect(isMissingValue(value)).toBe(false)
    }
  )
})

describe('Root-level validation', () => {
  it.each([null, undefined, [], 'invalid', 123])(
    'rejects invalid root input: %j',
    (value) => {
      const result = validateDataset(value)

      expect(result.isFatal).toBe(true)
      expect(result.isValid).toBe(false)
      expect(result.recordResults).toEqual([])
      expect(
        containsIssue(result, ISSUE_CODES.INVALID_ROOT)
      ).toBe(true)
    }
  )

  it.each([null, undefined, {}, 'filings', 100])(
    'rejects invalid filings array: %j',
    (filings) => {
      const result = validateDataset({
        company: 'Example Company',
        filings,
      })

      expect(result.isFatal).toBe(true)
      expect(
        containsIssue(
          result,
          ISSUE_CODES.INVALID_FILINGS_ARRAY
        )
      ).toBe(true)
    }
  )

  it('accepts an empty dataset', () => {
    const result = validateDataset(createDataset())

    expect(result.isValid).toBe(true)
    expect(result.isFatal).toBe(false)
    expect(result.issues).toEqual([])
    expect(result.recordResults).toEqual([])
  })

  it('treats missing company name as recoverable', () => {
    const result = validateDataset({
      filings: [createAccounts()],
    })

    expect(result.isFatal).toBe(false)
    expect(result.isValid).toBe(false)
    expect(result.recordResults).toHaveLength(1)
    expect(
      containsIssue(
        result,
        ISSUE_CODES.INVALID_COMPANY_NAME
      )
    ).toBe(true)
  })

  it('accepts long company names', () => {
    const result = validateDataset({
      company: 'Example '.repeat(100),
      filings: [],
    })

    expect(result.isValid).toBe(true)
  })
})

describe('Record-level validation', () => {
  it('accepts a valid accounts filing', () => {
    const result = validateFiling(createAccounts(), 0)

    expect(result.isValid).toBe(true)
    expect(result.isUsable).toBe(true)
    expect(result.issues).toEqual([])
  })

  it.each([null, undefined, [], 'invalid', 123])(
    'rejects malformed record: %j',
    (record) => {
      const result = validateFiling(record, 3)

      expect(result.isUsable).toBe(false)
      expect(result.isValid).toBe(false)
      expect(result.sourceIndex).toBe(3)
      expect(
        containsIssue(result, ISSUE_CODES.INVALID_RECORD)
      ).toBe(true)
    }
  )

  it('continues after a malformed record', () => {
    const result = validateDataset(
      createDataset([
        createAccounts(),
        null,
        createAccounts({ id: 'TEST-002' }),
      ])
    )

    expect(result.isFatal).toBe(false)
    expect(result.recordResults).toHaveLength(3)

    expect(result.recordResults[0].isUsable).toBe(true)
    expect(result.recordResults[1].isUsable).toBe(false)
    expect(result.recordResults[2].isUsable).toBe(true)

    expect(result.recordResults[2].sourceIndex).toBe(2)
  })

  it('preserves the source index when ID is missing', () => {
    const result = validateFiling(
      createAccounts({ id: null }),
      7
    )

    expect(result.filingId).toBeNull()
    expect(result.sourceIndex).toBe(7)
    expect(result.isUsable).toBe(true)

    expect(
      containsIssue(
        result,
        ISSUE_CODES.MISSING_FILING_ID
      )
    ).toBe(true)
  })

  it('rejects numeric filing IDs without coercion', () => {
    const result = validateFiling(
      createAccounts({ id: 123 }),
      0
    )

    expect(result.fields.id).toBe(FIELD_STATUS.INVALID)
    expect(result.filingId).toBeNull()
  })

  it('preserves unknown filing types with a warning', () => {
    const result = validateFiling(
      {
        id: 'UNKNOWN-001',
        form: 'Other statutory form',
        filed: '2024-01-01',
        financial_year: null,
      },
      0
    )

    expect(result.isUsable).toBe(true)
    expect(result.isValid).toBe(true)

    expect(result.filingType).toBe('Other statutory form')

    expect(
      containsIssue(
        result,
        ISSUE_CODES.UNKNOWN_FILING_TYPE
      )
    ).toBe(true)

    expect(result.issues[0].severity).toBe(
      ISSUE_SEVERITY.WARNING
    )
  })

  it('does not resolve duplicate IDs during validation', () => {
    const result = validateDataset(
      createDataset([
        createAccounts(),
        createAccounts(),
      ])
    )

    expect(result.recordResults).toHaveLength(2)
    expect(result.isValid).toBe(true)
  })
})

describe('Date and financial-year validation', () => {
  it.each(['2024-10-30', '30/10/2024'])(
    'accepts supported filing date %s',
    (filed) => {
      const result = validateFiling(
        createAccounts({ filed }),
        0
      )

      expect(result.fields.filed).toBe(
        FIELD_STATUS.VALID
      )
    }
  )

  it.each([
    '2023-02-29',
    '2024-04-31',
    '2024-13-01',
    'invalid',
  ])('rejects invalid filing date %s', (filed) => {
    const result = validateFiling(
      createAccounts({ filed }),
      0
    )

    expect(result.fields.filed).toBe(
      FIELD_STATUS.INVALID
    )

    expect(result.fields.profit).toBe(
      FIELD_STATUS.VALID
    )
  })

  it('distinguishes a missing date from an invalid date', () => {
    const result = validateFiling(
      createAccounts({ filed: null }),
      0
    )

    expect(result.fields.filed).toBe(
      FIELD_STATUS.MISSING
    )

    expect(
      containsIssue(result, ISSUE_CODES.MISSING_DATE)
    ).toBe(true)
  })

  it('requires a financial year for accounts', () => {
    const result = validateFiling(
      createAccounts({ financial_year: null }),
      0
    )

    expect(result.fields.financial_year).toBe(
      FIELD_STATUS.MISSING
    )
  })

  it('rejects a malformed financial year', () => {
    const result = validateFiling(
      createAccounts({ financial_year: '2023-26' }),
      0
    )

    expect(result.fields.financial_year).toBe(
      FIELD_STATUS.INVALID
    )
  })

  it('allows missing FY for corporate events', () => {
    const result = validateFiling(
      {
        id: 'EVENT-001',
        form: 'Director joined',
        filed: '2024-01-01',
        financial_year: null,
        name: 'Example Director',
      },
      0
    )

    expect(result.isValid).toBe(true)

    expect(result.fields.financial_year).toBe(
      FIELD_STATUS.NOT_APPLICABLE
    )
  })

  it('accepts an accounts filing submitted in a later FY', () => {
    const result = validateFiling(
      createAccounts({
        filed: '2021-01-12',
        financial_year: '2019-20',
      }),
      0
    )

    expect(result.isValid).toBe(true)
  })
})

describe('Monetary field validation', () => {
  it.each(['rupees', 'lakhs', 'crores'])(
    'accepts supported unit %s',
    (unit) => {
      const result = validateFiling(
        createAccounts({ unit }),
        0
      )

      expect(result.fields.unit).toBe(
        FIELD_STATUS.VALID
      )
    }
  )

  it.each([
    'millions',
    'thousands',
    'USD',
    'constructor',
    'toString',
    '__proto__',
    100,
  ])('rejects unsupported unit %j', (unit) => {
    const result = validateFiling(
      createAccounts({ unit }),
      0
    )

    expect(result.fields.unit).toBe(
      FIELD_STATUS.INVALID
    )

    expect(
      containsIssue(
        result,
        ISSUE_CODES.UNSUPPORTED_CURRENCY_UNIT
      )
    ).toBe(true)
  })

  it('detects missing monetary units', () => {
    const result = validateFiling(
      createAccounts({ unit: null }),
      0
    )

    expect(result.fields.unit).toBe(
      FIELD_STATUS.MISSING
    )
  })

  it('accepts negative profit as a legitimate loss', () => {
    const result = validateFiling(
      createAccounts({ profit: -25 }),
      0
    )

    expect(result.isValid).toBe(true)
    expect(result.fields.profit).toBe(
      FIELD_STATUS.VALID
    )
    expect(result.issues).toEqual([])
  })

  it('accepts zero revenue and zero profit', () => {
    const result = validateFiling(
      createAccounts({ revenue: 0, profit: 0 }),
      0
    )

    expect(result.isValid).toBe(true)

    expect(result.fields.revenue).toBe(
      FIELD_STATUS.VALID
    )

    expect(result.fields.profit).toBe(
      FIELD_STATUS.VALID
    )
  })

  it('flags negative revenue without discarding it', () => {
    const result = validateFiling(
      createAccounts({ revenue: -10 }),
      0
    )

    expect(result.fields.revenue).toBe(
      FIELD_STATUS.VALID
    )

    expect(result.isValid).toBe(true)

    expect(
      containsIssue(
        result,
        ISSUE_CODES.NEGATIVE_REVENUE
      )
    ).toBe(true)

    expect(result.issues[0].severity).toBe(
      ISSUE_SEVERITY.WARNING
    )
  })

  it.each([
    '100',
    false,
    true,
    {},
    [],
    Infinity,
    -Infinity,
    NaN,
  ])('rejects invalid monetary value %j', (revenue) => {
    const result = validateFiling(
      createAccounts({ revenue }),
      0
    )

    expect(result.fields.revenue).toBe(
      FIELD_STATUS.INVALID
    )

    expect(result.fields.profit).toBe(
      FIELD_STATUS.VALID
    )

    expect(result.isUsable).toBe(true)
  })

  it.each([null, undefined, '', '   '])(
    'identifies missing monetary value %j',
    (profit) => {
      const result = validateFiling(
        createAccounts({ profit }),
        0
      )

      expect(result.fields.profit).toBe(
        FIELD_STATUS.MISSING
      )

      expect(
        containsIssue(
          result,
          ISSUE_CODES.MISSING_FINANCIAL_VALUE
        )
      ).toBe(true)
    }
  )

  it('preserves valid revenue when profit is invalid', () => {
    const result = validateFiling(
      createAccounts({ profit: 'invalid' }),
      0
    )

    expect(result.fields.revenue).toBe(
      FIELD_STATUS.VALID
    )

    expect(result.fields.profit).toBe(
      FIELD_STATUS.INVALID
    )
  })
})

describe('Form-specific validation', () => {
  const common = {
    id: 'EVENT-001',
    filed: '2024-01-01',
    financial_year: null,
  }

  it.each([
    {
      form: 'Incorporation',
      directors: ['Director A', 'Director B'],
      capital_inr: 100000,
    },
    {
      form: 'Annual return',
      financial_year: '2023-24',
      shareholders: 5,
    },
    {
      form: 'Share allotment',
      shares: 15000,
      raised_inr: 4500000,
    },
    {
      form: 'Loan registered',
      lender: 'Example Bank',
      amount_inr: 12000000,
    },
    {
      form: 'Loan repaid',
      lender: 'Example Bank',
      amount_inr: 12000000,
    },
    {
      form: 'Director joined',
      name: 'Director A',
    },
    {
      form: 'Director left',
      name: 'Director B',
    },
  ])('accepts valid $form filing', (details) => {
    const result = validateFiling(
      { ...common, ...details },
      0
    )

    expect(result.isValid).toBe(true)
  })

  it('rejects invalid directors without losing capital', () => {
    const result = validateFiling(
      {
        ...common,
        form: 'Incorporation',
        directors: ['Director A', 123],
        capital_inr: 100000,
      },
      0
    )

    expect(result.fields.directors).toBe(
      FIELD_STATUS.INVALID
    )

    expect(result.fields.capital_inr).toBe(
      FIELD_STATUS.VALID
    )
  })

  it.each([-1, 1.5, '5', Infinity])(
    'rejects invalid shareholder count %j',
    (shareholders) => {
      const result = validateFiling(
        {
          ...common,
          form: 'Annual return',
          financial_year: '2023-24',
          shareholders,
        },
        0
      )

      expect(result.fields.shareholders).toBe(
        FIELD_STATUS.INVALID
      )
    }
  )

  it('rejects negative loan amounts', () => {
    const result = validateFiling(
      {
        ...common,
        form: 'Loan registered',
        lender: 'Example Bank',
        amount_inr: -100,
      },
      0
    )

    expect(result.fields.amount_inr).toBe(
      FIELD_STATUS.INVALID
    )

    expect(result.fields.lender).toBe(
      FIELD_STATUS.VALID
    )
  })

  it('preserves optional revision notes', () => {
    const record = createAccounts({
      note: 'Revised',
    })

    const result = validateFiling(record, 0)

    expect(result.fields.note).toBe(
      FIELD_STATUS.VALID
    )

    expect(record.note).toBe('Revised')
  })
})

describe('Traceability and immutability', () => {
  it('includes evidence and source metadata in issues', () => {
    const result = validateFiling(
      createAccounts({ revenue: 'incorrect' }),
      5
    )

    expect(result.issues).toContainEqual(
      expect.objectContaining({
        code: ISSUE_CODES.INVALID_FINANCIAL_VALUE,
        filingId: 'TEST-001',
        sourceIndex: 5,
        field: 'revenue',
        evidence: 'incorrect',
        severity: ISSUE_SEVERITY.ERROR,
        status: 'flagged',
      })
    )
  })

  it('does not modify the original dataset', () => {
    const dataset = createDataset([
      createAccounts({ revenue: 'incorrect' }),
      createAccounts({ profit: -10 }),
    ])

    const original = structuredClone(dataset)

    dataset.filings.forEach(Object.freeze)
    Object.freeze(dataset.filings)
    Object.freeze(dataset)

    validateDataset(dataset)

    expect(dataset).toEqual(original)
  })

  it('does not expose mutable evidence references', () => {
    const record = createAccounts({
      revenue: { amount: 100 },
    })

    const result = validateFiling(record, 0)

    const issue = result.issues.find(
      (item) => item.field === 'revenue'
    )

    issue.evidence.amount = 999

    expect(record.revenue.amount).toBe(100)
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

  it('accepts the original dataset structure', () => {
    const result = validateDataset(dataset)

    expect(result.isFatal).toBe(false)
    expect(result.isValid).toBe(true)
  })

  it('preserves all 19 original filing records', () => {
    const result = validateDataset(dataset)

    expect(result.recordResults).toHaveLength(19)

    expect(
      result.recordResults.every(
        (record) => record.isUsable
      )
    ).toBe(true)
  })

  it('retains original source indices and filing IDs', () => {
    const result = validateDataset(dataset)

    result.recordResults.forEach((record, index) => {
      expect(record.sourceIndex).toBe(index)
      expect(record.filingId).toBe(
        dataset.filings[index].id
      )
    })
  })

  it('does not remove duplicate or revised accounts', () => {
    const result = validateDataset(dataset)

    const accounts = result.recordResults.filter(
      (record) => record.filingType === 'Accounts'
    )

    expect(accounts).toHaveLength(10)
  })

  it('does not mutate the original source', () => {
    const original = structuredClone(dataset)

    validateDataset(dataset)

    expect(dataset).toEqual(original)
  })
})
