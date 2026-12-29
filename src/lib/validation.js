
import {
  FILING_TYPES,
  SUPPORTED_FILING_TYPES,
  CURRENCY_FACTORS,
  ISSUE_CODES,
  ISSUE_SEVERITY,
  ISSUE_STATUS,
  FIELD_STATUS,
} from '../config/constants.js'

import {
  parseFilingDate,
  parseFinancialYear,
} from '../utils/financialYear.js'

/**
 * Checks whether a value is a plain object.
 */
export function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return false
  }

  const prototype = Object.getPrototypeOf(value)

  return prototype === Object.prototype || prototype === null
}

/**
 * Missing values are different from zero and false.
 */
export function isMissingValue(value) {
  return (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '')
  )
}

function isNonEmptyString(value) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0
  )
}

function isFiniteNumber(value) {
  return (
    typeof value === 'number' &&
    Number.isFinite(value)
  )
}

function isNonNegativeNumber(value) {
  return isFiniteNumber(value) && value >= 0
}

function isNonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function isValidStringArray(value) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(isNonEmptyString)
  )
}

/**
 * Creates a consistent, traceable validation issue.
 *
 * Evidence is copied so the report does not expose
 * mutable references to the original JSON.
 */
function createIssue({
  code,
  message,
  field = null,
  sourceIndex = null,
  filingId = null,
  evidence = null,
  severity = ISSUE_SEVERITY.ERROR,
}) {
  return {
    code,
    severity,
    status: ISSUE_STATUS.FLAGGED,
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
 * Validates a single filing without modifying it.
 *
 * Invalid fields do not invalidate unrelated fields.
 */
export function validateFiling(record, sourceIndex) {
  const issues = []
  const fields = {}

  if (!isPlainObject(record)) {
    issues.push(
      createIssue({
        code: ISSUE_CODES.INVALID_RECORD,
        message: 'Filing must be a JSON object.',
        sourceIndex,
        evidence: record,
      })
    )

    return {
      sourceIndex,
      filingId: null,
      filingType: null,
      isUsable: false,
      isValid: false,
      fields,
      issues,
    }
  }

  const filingId = isNonEmptyString(record.id)
    ? record.id
    : null

  const filingType = isNonEmptyString(record.form)
    ? record.form
    : null

  /**
   * Validates a field independently.
   */
  function checkField(
    field,
    {
      required = true,
      predicate,
      missingCode = ISSUE_CODES.MISSING_FIELD,
      invalidCode = ISSUE_CODES.INVALID_FIELD,
      invalidMessage = `${field} contains an invalid value.`,
    }
  ) {
    const value = record[field]

    if (isMissingValue(value)) {
      fields[field] = required
        ? FIELD_STATUS.MISSING
        : FIELD_STATUS.NOT_APPLICABLE

      if (required) {
        issues.push(
          createIssue({
            code: missingCode,
            message: `${field} is missing.`,
            field,
            sourceIndex,
            filingId,
            evidence: value ?? null,
          })
        )
      }

      return
    }

    if (!predicate(value)) {
      fields[field] = FIELD_STATUS.INVALID

      issues.push(
        createIssue({
          code: invalidCode,
          message: invalidMessage,
          field,
          sourceIndex,
          filingId,
          evidence: value,
        })
      )

      return
    }

    fields[field] = FIELD_STATUS.VALID
  }

  // Common filing metadata

  checkField('id', {
    predicate: isNonEmptyString,
    missingCode: ISSUE_CODES.MISSING_FILING_ID,
    invalidCode: ISSUE_CODES.INVALID_FILING_ID,
    invalidMessage: 'Filing ID must be a non-empty string.',
  })

  checkField('form', {
    predicate: isNonEmptyString,
    missingCode: ISSUE_CODES.MISSING_FILING_TYPE,
    invalidCode: ISSUE_CODES.INVALID_FILING_TYPE,
    invalidMessage: 'Filing type must be a non-empty string.',
  })

  if (
    filingType !== null &&
    !SUPPORTED_FILING_TYPES.includes(filingType)
  ) {
    issues.push(
      createIssue({
        code: ISSUE_CODES.UNKNOWN_FILING_TYPE,
        message: `Unrecognised filing type: ${filingType}.`,
        field: 'form',
        sourceIndex,
        filingId,
        evidence: filingType,
        severity: ISSUE_SEVERITY.WARNING,
      })
    )
  }

  checkField('filed', {
    predicate: (value) => parseFilingDate(value) !== null,
    missingCode: ISSUE_CODES.MISSING_DATE,
    invalidCode: ISSUE_CODES.INVALID_DATE,
    invalidMessage: 'Filing date is invalid or unsupported.',
  })

  const requiresFinancialYear =
    filingType === FILING_TYPES.ACCOUNTS ||
    filingType === FILING_TYPES.ANNUAL_RETURN

  checkField('financial_year', {
    required: requiresFinancialYear,
    predicate: (value) => parseFinancialYear(value) !== null,
    missingCode: ISSUE_CODES.MISSING_FINANCIAL_YEAR,
    invalidCode: ISSUE_CODES.INVALID_FINANCIAL_YEAR,
    invalidMessage: 'Financial year must use a valid YYYY-YY format.',
  })

  checkField('note', {
    required: false,
    predicate: isNonEmptyString,
  })

  /**
   * Checks financial fields already expressed in INR.
   */
  function checkInrField(field) {
    checkField(field, {
      predicate: isNonNegativeNumber,
      missingCode: ISSUE_CODES.MISSING_FINANCIAL_VALUE,
      invalidCode: ISSUE_CODES.INVALID_FINANCIAL_VALUE,
      invalidMessage: `${field} must be a non-negative finite number.`,
    })
  }

  // Filing-specific validation

  switch (filingType) {
    case FILING_TYPES.ACCOUNTS: {
      checkField('unit', {
        predicate: (value) =>
          typeof value === 'string' &&
          Object.hasOwn(CURRENCY_FACTORS, value),
        missingCode: ISSUE_CODES.MISSING_CURRENCY_UNIT,
        invalidCode: ISSUE_CODES.UNSUPPORTED_CURRENCY_UNIT,
        invalidMessage: 'Unsupported monetary unit.',
      })

      for (const field of ['revenue', 'profit']) {
        checkField(field, {
          predicate: isFiniteNumber,
          missingCode: ISSUE_CODES.MISSING_FINANCIAL_VALUE,
          invalidCode: ISSUE_CODES.INVALID_FINANCIAL_VALUE,
          invalidMessage: `${field} must be a finite number.`,
        })
      }

      if (
        fields.revenue === FIELD_STATUS.VALID &&
        record.revenue < 0
      ) {
        issues.push(
          createIssue({
            code: ISSUE_CODES.NEGATIVE_REVENUE,
            message: 'Negative revenue requires verification.',
            field: 'revenue',
            sourceIndex,
            filingId,
            evidence: record.revenue,
            severity: ISSUE_SEVERITY.WARNING,
          })
        )
      }

      break
    }

    case FILING_TYPES.INCORPORATION:
      checkField('directors', {
        predicate: isValidStringArray,
        invalidMessage: 'Directors must be a non-empty array of names.',
      })

      checkInrField('capital_inr')
      break

    case FILING_TYPES.ANNUAL_RETURN:
      checkField('shareholders', {
        predicate: isNonNegativeInteger,
        invalidMessage: 'Shareholder count must be a non-negative safe integer.',
      })
      break

    case FILING_TYPES.SHARE_ALLOTMENT:
      checkField('shares', {
        predicate: isNonNegativeInteger,
        invalidMessage: 'Share count must be a non-negative safe integer.',
      })

      checkInrField('raised_inr')
      break

    case FILING_TYPES.LOAN_REGISTERED:
    case FILING_TYPES.LOAN_REPAID:
      checkField('lender', {
        predicate: isNonEmptyString,
      })

      checkInrField('amount_inr')
      break

    case FILING_TYPES.DIRECTOR_JOINED:
    case FILING_TYPES.DIRECTOR_LEFT:
      checkField('name', {
        predicate: isNonEmptyString,
      })
      break

    default:
      // Unknown forms are preserved.
      // Their form-specific schema is not assumed.
      break
  }

  return {
    sourceIndex,
    filingId,
    filingType,
    isUsable: true,
    isValid: !hasErrors(issues),
    fields,
    issues,
  }
}

/**
 * Validates the entire parsed JSON dataset.
 *
 * Fatal errors prevent processing.
 * Recoverable errors allow valid information to survive.
 */
export function validateDataset(input) {
  const issues = []
  const recordResults = []

  if (!isPlainObject(input)) {
    issues.push(
      createIssue({
        code: ISSUE_CODES.INVALID_ROOT,
        message: 'Dataset must be a JSON object.',
        evidence: input,
      })
    )

    return {
      isValid: false,
      isFatal: true,
      issues,
      recordResults,
    }
  }

  if (!isNonEmptyString(input.company)) {
    issues.push(
      createIssue({
        code: ISSUE_CODES.INVALID_COMPANY_NAME,
        message: 'Company name must be a non-empty string.',
        field: 'company',
        evidence: input.company ?? null,
      })
    )
  }

  if (
    !isMissingValue(input.note) &&
    !isNonEmptyString(input.note)
  ) {
    issues.push(
      createIssue({
        code: ISSUE_CODES.INVALID_FIELD,
        message: 'Dataset note must be a string.',
        field: 'note',
        evidence: input.note,
      })
    )
  }

  if (!Array.isArray(input.filings)) {
    issues.push(
      createIssue({
        code: ISSUE_CODES.INVALID_FILINGS_ARRAY,
        message: 'Dataset must contain a filings array.',
        field: 'filings',
        evidence: input.filings ?? null,
      })
    )

    return {
      isValid: false,
      isFatal: true,
      issues,
      recordResults,
    }
  }

  for (
    let sourceIndex = 0;
    sourceIndex < input.filings.length;
    sourceIndex++
  ) {
    const result = validateFiling(
      input.filings[sourceIndex],
      sourceIndex
    )

    recordResults.push(result)

    for (const issue of result.issues) {
      issues.push(issue)
    }
  }

  return {
    isValid: !hasErrors(issues),
    isFatal: false,
    issues,
    recordResults,
  }
}
