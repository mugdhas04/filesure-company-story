
import {
  FILING_TYPES,
  SUPPORTED_FILING_TYPES,
  CURRENCY_FACTORS,
  FIELD_STATUS,
  ISSUE_CODES,
  ISSUE_SEVERITY,
  ISSUE_STATUS,
  FINANCIAL_YEAR_SOURCE,
} from '../config/constants.js'

import {
  normalizeDate,
  parseFinancialYear,
  deriveFinancialYear,
} from '../utils/financialYear.js'

import {
  validateDataset,
  isPlainObject,
} from './validation.js'

/**
 * Converts a monetary value to INR.
 *
 * Uses decimal arithmetic internally to avoid
 * floating-point multiplication artefacts.
 *
 * Returns null for unsupported units, invalid
 * values, fractional paise or unsafe amounts.
 *
 * @param {unknown} value
 * @param {unknown} unit
 * @returns {number|null}
 */
export function convertToInr(value, unit) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    typeof unit !== 'string' ||
    !Object.hasOwn(CURRENCY_FACTORS, unit)
  ) {
    return null
  }

  const factor = CURRENCY_FACTORS[unit]

  const match = String(value).match(
    /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i
  )

  if (!match) {
    return null
  }

  const [, sign, whole, fraction = '', exponent = '0'] =
    match

  const digits = BigInt(whole + fraction)

  const decimalPlaces =
    fraction.length - Number(exponent)

  // Convert to paise using exact integer arithmetic.
  let paise = digits * BigInt(factor) * 100n

  if (decimalPlaces > 0) {
    const divisor = 10n ** BigInt(decimalPlaces)

    // Do not silently round fractional paise.
    if (paise % divisor !== 0n) {
      return null
    }

    paise /= divisor
  } else if (decimalPlaces < 0) {
    paise *= 10n ** BigInt(-decimalPlaces)
  }

  if (sign === '-') {
    paise = -paise
  }

  const maxSafe = BigInt(Number.MAX_SAFE_INTEGER)

  if (paise > maxSafe || paise < -maxSafe) {
    return null
  }

  const result = Number(paise) / 100

  // Ensure converting back to paise preserves the
  // exact integer amount.
  if (
    BigInt(Math.round(result * 100)) !== paise
  ) {
    return null
  }

  return result
}

/**
 * Creates a traceable normalisation issue.
 */
function createNormalizationIssue({
  code,
  message,
  field,
  sourceIndex,
  filingId,
  evidence = null,
  severity = ISSUE_SEVERITY.INFO,
  status = ISSUE_STATUS.NORMALIZED,
}) {
  return {
    code,
    severity,
    status,
    field,
    sourceIndex,
    filingId,
    message,
    evidence: structuredClone(evidence),
  }
}

function hasErrors(issues) {
  return issues.some(
    (issue) => issue.severity === ISSUE_SEVERITY.ERROR
  )
}

/**
 * Normalises a single filing using its
 * corresponding validation result.
 *
 * The original record is never modified.
 */
export function normalizeFiling(record, validationResult) {
  const {
    sourceIndex,
    filingId,
    filingType,
    isUsable,
    fields,
  } = validationResult

  const issues = structuredClone(
    validationResult.issues
  )

  const normalized = {
    filingId,
    sourceIndex,
    filingType,

    filingDate: null,

    reportedFinancialYear: null,
    derivedFinancialYear: null,
    timelineFinancialYear: null,

    financialYearSource:
      FINANCIAL_YEAR_SOURCE.UNAVAILABLE,

    sourceUnit: null,

    revenueInr: null,
    profitInr: null,

    details: {},
    note: null,

    isUsable,
    isValid: validationResult.isValid,

    fieldStatuses: { ...fields },

    originalRecord: structuredClone(record),
    issues,
  }

  // Preserve malformed records for source traceability.
  if (!isUsable || !isPlainObject(record)) {
    return normalized
  }

  function isValidField(field) {
    return fields[field] === FIELD_STATUS.VALID
  }

  function getValidField(field) {
    return isValidField(field)
      ? structuredClone(record[field])
      : null
  }

  function addIssue(options) {
    issues.push(
      createNormalizationIssue({
        ...options,
        sourceIndex,
        filingId,
      })
    )
  }

  /**
   * Converts an independently validated monetary field.
   */
  function normalizeMoney(field, unit) {
    if (!isValidField(field) || unit === null) {
      return null
    }

    const value = record[field]
    const converted = convertToInr(value, unit)

    if (converted === null) {
      addIssue({
        code: ISSUE_CODES.UNSAFE_MONETARY_VALUE,
        message:
          `${field} cannot be represented safely in INR.`,
        field,
        severity: ISSUE_SEVERITY.ERROR,
        status: ISSUE_STATUS.FLAGGED,
        evidence: {
          value,
          unit,
        },
      })

      normalized.fieldStatuses[field] =
        FIELD_STATUS.INVALID

      return null
    }

    return converted
  }

  // 1. Standardise the filing date.

  if (isValidField('filed')) {
    normalized.filingDate = normalizeDate(
      record.filed
    )

    if (normalized.filingDate !== record.filed) {
      addIssue({
        code: ISSUE_CODES.DATE_NORMALIZED,
        message: 'Filing date standardised to ISO format.',
        field: 'filed',
        evidence: {
          original: record.filed,
          normalized: normalized.filingDate,
        },
      })
    }
  }

  // 2. Preserve reported and derived FY separately.

  if (isValidField('financial_year')) {
    normalized.reportedFinancialYear =
      parseFinancialYear(
        record.financial_year
      )?.label ?? null
  }

  if (normalized.filingDate !== null) {
    normalized.derivedFinancialYear =
      deriveFinancialYear(normalized.filingDate)
  }

  const isCorporateEvent =
    SUPPORTED_FILING_TYPES.includes(filingType) &&
    filingType !== FILING_TYPES.ACCOUNTS &&
    filingType !== FILING_TYPES.ANNUAL_RETURN

  if (normalized.reportedFinancialYear !== null) {
    normalized.timelineFinancialYear =
      normalized.reportedFinancialYear

    normalized.financialYearSource =
      FINANCIAL_YEAR_SOURCE.REPORTED
  } else if (
    isCorporateEvent &&
    fields.financial_year ===
      FIELD_STATUS.NOT_APPLICABLE &&
    normalized.derivedFinancialYear !== null
  ) {
    normalized.timelineFinancialYear =
      normalized.derivedFinancialYear

    normalized.financialYearSource =
      FINANCIAL_YEAR_SOURCE.DERIVED

    addIssue({
      code: ISSUE_CODES.FINANCIAL_YEAR_DERIVED,
      message:
        'Timeline financial year derived from the filing date.',
      field: 'financial_year',
      evidence: {
        reported: record.financial_year ?? null,
        filingDate: normalized.filingDate,
        derived: normalized.derivedFinancialYear,
      },
    })
  }

  // 3. Preserve optional notes, including revisions.

  normalized.note = getValidField('note')

  // 4. Normalise form-specific fields.

  switch (filingType) {
    case FILING_TYPES.ACCOUNTS: {
      normalized.sourceUnit = getValidField('unit')

      normalized.revenueInr = normalizeMoney(
        'revenue',
        normalized.sourceUnit
      )

      normalized.profitInr = normalizeMoney(
        'profit',
        normalized.sourceUnit
      )

      if (
        normalized.sourceUnit !== null &&
        normalized.sourceUnit !== 'rupees' &&
        (
          normalized.revenueInr !== null ||
          normalized.profitInr !== null
        )
      ) {
        addIssue({
          code: ISSUE_CODES.CURRENCY_NORMALIZED,
          message:
            'Reported monetary values converted to INR.',
          field: 'unit',
          evidence: {
            originalUnit: normalized.sourceUnit,
            conversionFactor:
              CURRENCY_FACTORS[normalized.sourceUnit],

            originalRevenue: record.revenue ?? null,
            originalProfit: record.profit ?? null,

            revenueInr: normalized.revenueInr,
            profitInr: normalized.profitInr,
          },
        })
      }

      break
    }

    case FILING_TYPES.INCORPORATION:
      normalized.details = {
        directors: getValidField('directors'),
        capitalInr: normalizeMoney(
          'capital_inr',
          'rupees'
        ),
      }
      break

    case FILING_TYPES.ANNUAL_RETURN:
      normalized.details = {
        shareholders: getValidField('shareholders'),
      }
      break

    case FILING_TYPES.SHARE_ALLOTMENT:
      normalized.details = {
        shares: getValidField('shares'),
        raisedInr: normalizeMoney(
          'raised_inr',
          'rupees'
        ),
      }
      break

    case FILING_TYPES.LOAN_REGISTERED:
    case FILING_TYPES.LOAN_REPAID:
      normalized.details = {
        lender: getValidField('lender'),
        amountInr: normalizeMoney(
          'amount_inr',
          'rupees'
        ),
      }
      break

    case FILING_TYPES.DIRECTOR_JOINED:
    case FILING_TYPES.DIRECTOR_LEFT:
      normalized.details = {
        name: getValidField('name'),
      }
      break

    default:
      // Unknown form-specific fields remain available
      // in originalRecord without interpretation.
      break
  }

  normalized.isValid = !hasErrors(issues)

  return normalized
}

/**
 * Normalises the complete dataset.
 *
 * Accepts an optional validation report generated
 * from the same source dataset.
 *
 * Does not deduplicate, reorder or resolve records.
 */
export function normalizeDataset(
  input,
  validationReport = validateDataset(input)
) {
  const company =
    typeof input?.company === 'string' &&
    input.company.trim() !== ''
      ? input.company.trim()
      : null

  const note =
    typeof input?.note === 'string' &&
    input.note.trim() !== ''
      ? input.note
      : null

  const result = {
    company,
    note,

    isFatal: validationReport.isFatal,
    isValid: validationReport.isValid,

    records: [],
    issues: [],

    statistics: {
      rawRecordCount: Array.isArray(input?.filings)
        ? input.filings.length
        : 0,

      normalizedRecordCount: 0,
      usableRecordCount: 0,
      invalidRecordCount: 0,
    },
  }

  if (validationReport.isFatal) {
    result.issues = structuredClone(
      validationReport.issues
    )

    return result
  }

  // Dataset-level issues have no source record index.
  result.issues = structuredClone(
    validationReport.issues.filter(
      (issue) => issue.sourceIndex === null
    )
  )

  result.records = validationReport.recordResults.map(
    (recordResult) =>
      normalizeFiling(
        input.filings[recordResult.sourceIndex],
        recordResult
      )
  )

  for (const record of result.records) {
    for (const issue of record.issues) {
      result.issues.push(issue)
    }
  }

  result.statistics.normalizedRecordCount =
    result.records.length

  result.statistics.usableRecordCount =
    result.records.filter(
      (record) => record.isUsable
    ).length

  result.statistics.invalidRecordCount =
    result.records.filter(
      (record) => !record.isValid
    ).length

  result.isValid = !hasErrors(result.issues)

  return result
}
