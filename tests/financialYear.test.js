
import { describe, it, expect } from 'vitest'

import {
  isLeapYear,
  isValidCalendarDate,
  parseFilingDate,
  normalizeDate,
  formatFinancialYear,
  parseFinancialYear,
  deriveFinancialYear,
  compareFinancialYears,
  compareFilingDates,
  areConsecutiveFinancialYears,
  generateFinancialYearRange,
} from '../src/utils/financialYear.js'

describe('Leap-year validation', () => {
  it.each([2024, 2000, 2028])(
    'recognises %i as a leap year',
    (year) => {
      expect(isLeapYear(year)).toBe(true)
    }
  )

  it.each([2023, 1900, 2100, 2025])(
    'recognises %i as a non-leap year',
    (year) => {
      expect(isLeapYear(year)).toBe(false)
    }
  )

  it('rejects invalid year types', () => {
    expect(isLeapYear('2024')).toBe(false)
    expect(isLeapYear(null)).toBe(false)
    expect(isLeapYear(2024.5)).toBe(false)
  })
})

describe('Calendar-date validation', () => {
  it('accepts an ordinary valid date', () => {
    expect(isValidCalendarDate(2024, 10, 29)).toBe(true)
  })

  it('accepts leap day in a leap year', () => {
    expect(isValidCalendarDate(2024, 2, 29)).toBe(true)
  })

  it.each([
    [2023, 2, 29],
    [2024, 4, 31],
    [2024, 2, 30],
    [2024, 13, 1],
    [2024, 0, 1],
    [2024, 1, 0],
    [2024, 1, -1],
    [2024, 1, 32],
    [2024, 1.5, 10],
    [2024, 1, 10.5],
  ])(
    'rejects invalid calendar date %i-%i-%i',
    (year, month, day) => {
      expect(
        isValidCalendarDate(year, month, day)
      ).toBe(false)
    }
  )
})

describe('Filing-date parsing', () => {
  it('parses ISO dates', () => {
    expect(parseFilingDate('2019-10-29')).toEqual({
      year: 2019,
      month: 10,
      day: 29,
      isoDate: '2019-10-29',
      originalFormat: 'YYYY-MM-DD',
    })
  })

  it('parses Indian date format', () => {
    expect(parseFilingDate('29/10/2019')).toEqual({
      year: 2019,
      month: 10,
      day: 29,
      isoDate: '2019-10-29',
      originalFormat: 'DD/MM/YYYY',
    })
  })

  it('handles surrounding whitespace', () => {
    expect(normalizeDate('  2019-10-29  ')).toBe(
      '2019-10-29'
    )
  })

  it('preserves leading zeroes in ISO dates', () => {
    expect(normalizeDate('01/04/2024')).toBe(
      '2024-04-01'
    )
  })

  it('normalizes equivalent date formats identically', () => {
    expect(normalizeDate('29/10/2019')).toBe(
      normalizeDate('2019-10-29')
    )
  })

  it.each([
    '2023-02-29',
    '2024-04-31',
    '2024-13-01',
    '2024-00-01',
    '2024-01-00',
    '31/04/2024',
    '10/29/2019',
    '2019/10/29',
    '29-10-2019',
    '2024-4-1',
    '2024-04-01T00:00:00Z',
    'invalid date',
    '',
    '   ',
    null,
    undefined,
    20240401,
    {},
    [],
  ])('rejects invalid date input %j', (value) => {
    expect(parseFilingDate(value)).toBeNull()
    expect(normalizeDate(value)).toBeNull()
  })
})

describe('Financial-year formatting', () => {
  it('formats a standard financial year', () => {
    expect(formatFinancialYear(2023)).toBe('2023-24')
  })

  it('handles the century boundary', () => {
    expect(formatFinancialYear(1999)).toBe('1999-00')
  })

  it('preserves leading zeroes in the ending year', () => {
    expect(formatFinancialYear(2000)).toBe('2000-01')
  })

  it.each([
    null,
    undefined,
    '2023',
    2023.5,
    -1,
    999,
    9999,
    Infinity,
    NaN,
  ])('rejects invalid starting year %j', (value) => {
    expect(formatFinancialYear(value)).toBeNull()
  })
})

describe('Financial-year parsing', () => {
  it('parses a valid financial year', () => {
    expect(parseFinancialYear('2021-22')).toEqual({
      label: '2021-22',
      startYear: 2021,
      endYear: 2022,
    })
  })

  it('handles a century transition correctly', () => {
    expect(parseFinancialYear('1999-00')).toEqual({
      label: '1999-00',
      startYear: 1999,
      endYear: 2000,
    })
  })

  it('handles surrounding whitespace', () => {
    expect(parseFinancialYear(' 2021-22 ')?.label).toBe(
      '2021-22'
    )
  })

  it.each([
    '2021-24',
    '2021-21',
    '2021-20',
    '2021-2022',
    '21-22',
    '2021/22',
    'FY 2021-22',
    '2021-2',
    '9999-00',
    '',
    null,
    undefined,
    202122,
    {},
  ])('rejects invalid financial year %j', (value) => {
    expect(parseFinancialYear(value)).toBeNull()
  })
})

describe('Financial-year derivation', () => {
  it.each([
    ['2024-03-31', '2023-24'],
    ['2024-04-01', '2024-25'],
    ['2024-01-01', '2023-24'],
    ['2024-12-31', '2024-25'],
    ['2024-02-29', '2023-24'],
    ['31/03/2024', '2023-24'],
    ['01/04/2024', '2024-25'],
    ['2000-01-01', '1999-00'],
    ['1999-04-01', '1999-00'],
  ])(
    'derives the correct FY for %s',
    (date, expectedFY) => {
      expect(deriveFinancialYear(date)).toBe(expectedFY)
    }
  )

  it('returns null for an invalid date', () => {
    expect(deriveFinancialYear('2023-02-29')).toBeNull()
  })

  it('returns null for a missing date', () => {
    expect(deriveFinancialYear(null)).toBeNull()
  })
})

describe('Financial-year comparison', () => {
  it('identifies an earlier financial year', () => {
    expect(compareFinancialYears('2020-21', '2021-22')).toBe(-1)
  })

  it('identifies a later financial year', () => {
    expect(compareFinancialYears('2023-24', '2021-22')).toBe(1)
  })

  it('identifies equal financial years', () => {
    expect(compareFinancialYears('2021-22', '2021-22')).toBe(0)
  })

  it('returns null for invalid inputs', () => {
    expect(compareFinancialYears('2021-24', '2022-23')).toBeNull()
    expect(compareFinancialYears(null, '2022-23')).toBeNull()
  })

  it('supports chronological sorting of valid FY labels', () => {
    const years = ['2024-25', '2020-21', '2022-23']

    const sorted = [...years].sort(compareFinancialYears)

    expect(sorted).toEqual([
      '2020-21',
      '2022-23',
      '2024-25',
    ])

    expect(years).toEqual([
      '2024-25',
      '2020-21',
      '2022-23',
    ])
  })
})

describe('Filing-date comparison', () => {
  it('recognises equivalent dates in different formats', () => {
    expect(
      compareFilingDates('29/10/2019', '2019-10-29')
    ).toBe(0)
  })

  it('identifies an earlier date', () => {
    expect(
      compareFilingDates('2019-06-30', '2020-01-20')
    ).toBe(-1)
  })

  it('identifies a later date', () => {
    expect(
      compareFilingDates('2022-12-15', '2022-10-27')
    ).toBe(1)
  })

  it('returns null if either date is invalid', () => {
    expect(
      compareFilingDates('2024-02-30', '2024-03-01')
    ).toBeNull()
  })
})

describe('Consecutive financial years', () => {
  it('recognises consecutive years', () => {
    expect(
      areConsecutiveFinancialYears('2021-22', '2022-23')
    ).toBe(true)
  })

  it('rejects a gap between years', () => {
    expect(
      areConsecutiveFinancialYears('2019-20', '2021-22')
    ).toBe(false)
  })

  it('rejects reverse chronological order', () => {
    expect(
      areConsecutiveFinancialYears('2022-23', '2021-22')
    ).toBe(false)
  })

  it('rejects identical years', () => {
    expect(
      areConsecutiveFinancialYears('2021-22', '2021-22')
    ).toBe(false)
  })

  it('handles invalid financial years safely', () => {
    expect(
      areConsecutiveFinancialYears(null, '2021-22')
    ).toBe(false)
  })

  it('handles century transitions', () => {
    expect(
      areConsecutiveFinancialYears('1999-00', '2000-01')
    ).toBe(true)
  })
})

describe('Financial-year range generation', () => {
  it('generates an inclusive chronological range', () => {
    expect(
      generateFinancialYearRange('2018-19', '2021-22')
    ).toEqual([
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
    ])
  })

  it('supports a single-year range', () => {
    expect(
      generateFinancialYearRange('2023-24', '2023-24')
    ).toEqual(['2023-24'])
  })

  it('handles century transitions', () => {
    expect(
      generateFinancialYearRange('1998-99', '2000-01')
    ).toEqual([
      '1998-99',
      '1999-00',
      '2000-01',
    ])
  })

  it('rejects reverse ranges', () => {
    expect(
      generateFinancialYearRange('2024-25', '2021-22')
    ).toBeNull()
  })

  it('rejects invalid financial years', () => {
    expect(
      generateFinancialYearRange('2021-24', '2024-25')
    ).toBeNull()
  })

  it('rejects missing financial years', () => {
    expect(
      generateFinancialYearRange(null, '2024-25')
    ).toBeNull()
  })
})
