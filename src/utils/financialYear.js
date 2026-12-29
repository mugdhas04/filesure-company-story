
import {
  FINANCIAL_YEAR_START_MONTH,
} from '../config/constants.js'

const MIN_YEAR = 1000
const MAX_YEAR = 9999

/**
 * Checks whether a year is within the supported
 * four-digit calendar-year range.
 */
function isSupportedYear(year) {
  return (
    Number.isInteger(year) &&
    year >= MIN_YEAR &&
    year <= MAX_YEAR
  )
}

/**
 * Determines whether a year is a Gregorian leap year.
 *
 * @param {number} year
 * @returns {boolean}
 */
export function isLeapYear(year) {
  if (!isSupportedYear(year)) {
    return false
  }

  return (
    year % 400 === 0 ||
    (year % 4 === 0 && year % 100 !== 0)
  )
}

/**
 * Validates individual calendar-date components.
 *
 * Does not use JavaScript's automatic date parsing.
 *
 * @returns {boolean}
 */
export function isValidCalendarDate(year, month, day) {
  if (
    !isSupportedYear(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false
  }

  if (month < 1 || month > 12 || day < 1) {
    return false
  }

  const daysInMonth = [
    31,
    isLeapYear(year) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ]

  return day <= daysInMonth[month - 1]
}

/**
 * Parses explicitly supported filing-date formats:
 *
 * YYYY-MM-DD
 * DD/MM/YYYY
 *
 * @param {unknown} value
 * @returns {object|null}
 */
export function parseFilingDate(value) {
  if (typeof value !== 'string') {
    return null
  }

  const input = value.trim()

  const isoPattern = /^(\d{4})-(\d{2})-(\d{2})$/
  const indianPattern = /^(\d{2})\/(\d{2})\/(\d{4})$/

  let year
  let month
  let day
  let originalFormat

  const isoMatch = input.match(isoPattern)
  const indianMatch = input.match(indianPattern)

  if (isoMatch) {
    year = Number(isoMatch[1])
    month = Number(isoMatch[2])
    day = Number(isoMatch[3])
    originalFormat = 'YYYY-MM-DD'
  } else if (indianMatch) {
    day = Number(indianMatch[1])
    month = Number(indianMatch[2])
    year = Number(indianMatch[3])
    originalFormat = 'DD/MM/YYYY'
  } else {
    return null
  }

  if (!isValidCalendarDate(year, month, day)) {
    return null
  }

  const isoDate = [
    String(year).padStart(4, '0'),
    String(month).padStart(2, '0'),
    String(day).padStart(2, '0'),
  ].join('-')

  return {
    year,
    month,
    day,
    isoDate,
    originalFormat,
  }
}

/**
 * Converts a supported date into ISO format.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
export function normalizeDate(value) {
  return parseFilingDate(value)?.isoDate ?? null
}

/**
 * Formats a financial year using its starting year.
 *
 * Example: 2023 -> "2023-24"
 *
 * @param {number} startYear
 * @returns {string|null}
 */
export function formatFinancialYear(startYear) {
  if (
    !isSupportedYear(startYear) ||
    !isSupportedYear(startYear + 1)
  ) {
    return null
  }

  const endYear = startYear + 1

  return `${startYear}-${String(endYear % 100).padStart(2, '0')}`
}

/**
 * Parses a financial year in YYYY-YY format.
 *
 * Rejects non-consecutive year combinations.
 *
 * @param {unknown} value
 * @returns {object|null}
 */
export function parseFinancialYear(value) {
  if (typeof value !== 'string') {
    return null
  }

  const input = value.trim()
  const match = input.match(/^(\d{4})-(\d{2})$/)

  if (!match) {
    return null
  }

  const startYear = Number(match[1])
  const endYear = startYear + 1
  const label = formatFinancialYear(startYear)

  if (label === null || label !== input) {
    return null
  }

  return {
    label,
    startYear,
    endYear,
  }
}

/**
 * Derives the Indian financial year from a filing date.
 *
 * This must not automatically replace a reported FY.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
export function deriveFinancialYear(value) {
  const date = parseFilingDate(value)

  if (!date) {
    return null
  }

  const startYear =
    date.month >= FINANCIAL_YEAR_START_MONTH
      ? date.year
      : date.year - 1

  return formatFinancialYear(startYear)
}

/**
 * Compares two valid financial years.
 *
 * Returns:
 * -1: first is earlier
 *  0: both are equal
 *  1: first is later
 * null: either input is invalid
 */
export function compareFinancialYears(first, second) {
  const firstYear = parseFinancialYear(first)
  const secondYear = parseFinancialYear(second)

  if (!firstYear || !secondYear) {
    return null
  }

  return Math.sign(
    firstYear.startYear - secondYear.startYear
  )
}

/**
 * Compares two valid filing dates chronologically.
 *
 * Both dates are normalized before comparison.
 *
 * @returns {number|null}
 */
export function compareFilingDates(first, second) {
  const firstDate = normalizeDate(first)
  const secondDate = normalizeDate(second)

  if (firstDate === null || secondDate === null) {
    return null
  }

  if (firstDate === secondDate) {
    return 0
  }

  return firstDate < secondDate ? -1 : 1
}

/**
 * Determines whether the second FY immediately
 * follows the first FY.
 *
 * The comparison is directional.
 *
 * @returns {boolean}
 */
export function areConsecutiveFinancialYears(first, second) {
  const firstYear = parseFinancialYear(first)
  const secondYear = parseFinancialYear(second)

  if (!firstYear || !secondYear) {
    return false
  }

  return (
    secondYear.startYear - firstYear.startYear === 1
  )
}

/**
 * Generates an inclusive, ascending financial-year range.
 *
 * Missing years can subsequently be identified by
 * comparing this range with available accounts.
 *
 * @returns {string[]|null}
 */
export function generateFinancialYearRange(start, end) {
  const startFY = parseFinancialYear(start)
  const endFY = parseFinancialYear(end)

  if (
    !startFY ||
    !endFY ||
    startFY.startYear > endFY.startYear
  ) {
    return null
  }

  const years = []

  for (
    let year = startFY.startYear;
    year <= endFY.startYear;
    year++
  ) {
    years.push(formatFinancialYear(year))
  }

  return years
}
