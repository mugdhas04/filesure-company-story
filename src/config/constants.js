
/**
 * Shared configuration for the company filing processor.
 *
 * This module contains no company-specific values
 * and has no dependency on React or browser APIs.
 */

export const FILING_TYPES = Object.freeze({
  INCORPORATION: 'Incorporation',
  ACCOUNTS: 'Accounts',
  ANNUAL_RETURN: 'Annual return',
  SHARE_ALLOTMENT: 'Share allotment',
  LOAN_REGISTERED: 'Loan registered',
  LOAN_REPAID: 'Loan repaid',
  DIRECTOR_LEFT: 'Director left',
  DIRECTOR_JOINED: 'Director joined',
})

export const SUPPORTED_FILING_TYPES = Object.freeze(
  Object.values(FILING_TYPES)
)

/**
 * Multipliers for converting reported monetary values
 * into Indian Rupees (INR).
 */
export const CURRENCY_FACTORS = Object.freeze({
  rupees: 1,
  lakhs: 100_000,
  crores: 10_000_000,
})

/**
 * Indian financial year starts on 1 April.
 * Months use the human-readable range 1–12.
 */
export const FINANCIAL_YEAR_START_MONTH = 4

/**
 * Revenue-change thresholds expressed as percentages.
 *
 * These are application-level detection heuristics,
 * not official accounting or regulatory standards.
 */
export const ANOMALY_THRESHOLDS = Object.freeze({
  REVENUE_DECLINE_PERCENT: 90,
  REVENUE_INCREASE_PERCENT: 900,
})

export const ISSUE_SEVERITY = Object.freeze({
  INFO: 'info',
  WARNING: 'warning',
  ERROR: 'error',
})

export const ISSUE_STATUS = Object.freeze({
  NORMALIZED: 'normalized',
  RESOLVED: 'resolved',
  FLAGGED: 'flagged',
  UNRESOLVED: 'unresolved',
})

export const ISSUE_CODES = Object.freeze({
  INVALID_ROOT: 'INVALID_ROOT',
  INVALID_FILINGS_ARRAY: 'INVALID_FILINGS_ARRAY',
  INVALID_COMPANY_NAME: 'INVALID_COMPANY_NAME',

  INVALID_RECORD: 'INVALID_RECORD',
  MISSING_FILING_ID: 'MISSING_FILING_ID',
  UNKNOWN_FILING_TYPE: 'UNKNOWN_FILING_TYPE',

  MISSING_DATE: 'MISSING_DATE',
  INVALID_DATE: 'INVALID_DATE',
  DATE_NORMALIZED: 'DATE_NORMALIZED',

  MISSING_FINANCIAL_YEAR: 'MISSING_FINANCIAL_YEAR',
  INVALID_FINANCIAL_YEAR: 'INVALID_FINANCIAL_YEAR',

  MISSING_FINANCIAL_VALUE: 'MISSING_FINANCIAL_VALUE',
  INVALID_FINANCIAL_VALUE: 'INVALID_FINANCIAL_VALUE',
  NEGATIVE_REVENUE: 'NEGATIVE_REVENUE',

  MISSING_CURRENCY_UNIT: 'MISSING_CURRENCY_UNIT',
  UNSUPPORTED_CURRENCY_UNIT: 'UNSUPPORTED_CURRENCY_UNIT',
  UNSAFE_MONETARY_VALUE: 'UNSAFE_MONETARY_VALUE',

  INVALID_FILING_ID: 'INVALID_FILING_ID',
MISSING_FILING_TYPE: 'MISSING_FILING_TYPE',
INVALID_FILING_TYPE: 'INVALID_FILING_TYPE',

MISSING_FIELD: 'MISSING_FIELD',
INVALID_FIELD: 'INVALID_FIELD',

CURRENCY_NORMALIZED: 'CURRENCY_NORMALIZED',
FINANCIAL_YEAR_DERIVED: 'FINANCIAL_YEAR_DERIVED',

DUPLICATE_FILING: 'DUPLICATE_FILING',
CONFLICTING_DUPLICATE: 'CONFLICTING_DUPLICATE',
REVISED_ACCOUNTS: 'REVISED_ACCOUNTS',
CONFLICTING_ACCOUNTS: 'CONFLICTING_ACCOUNTS',

MISSING_FINANCIAL_YEAR_ACCOUNTS: 'MISSING_FINANCIAL_YEAR_ACCOUNTS',
SUSPICIOUS_FINANCIAL_VALUES: 'SUSPICIOUS_FINANCIAL_VALUES',
LOAN_CHRONOLOGY_INCONSISTENCY: 'LOAN_CHRONOLOGY_INCONSISTENCY',
})

export const FIELD_STATUS = Object.freeze({
  VALID: 'valid',
  MISSING: 'missing',
  INVALID: 'invalid',
  NOT_APPLICABLE: 'not_applicable',
})

export const FINANCIAL_YEAR_SOURCE = Object.freeze({
  REPORTED: 'reported',
  DERIVED: 'derived',
  UNAVAILABLE: 'unavailable',
})

export const RESOLUTION_STATUS = Object.freeze({
  EFFECTIVE: 'effective',
  DUPLICATE: 'duplicate',
  SUPERSEDED: 'superseded',
  UNRESOLVED: 'unresolved',
  UNUSABLE: 'unusable',
})

export const FINANCIAL_YEAR_STATUS = Object.freeze({
  AVAILABLE: 'available',
  MISSING: 'missing',
  UNRESOLVED: 'unresolved',
})
