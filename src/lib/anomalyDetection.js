
import {
  FILING_TYPES,
  ISSUE_CODES,
  ISSUE_SEVERITY,
  ISSUE_STATUS,
  ANOMALY_THRESHOLDS,
} from '../config/constants.js'

function getStartYear(financialYear) {
  return Number(financialYear.slice(0, 4))
}

function formatFinancialYear(startYear) {
  return (
    `${String(startYear).padStart(4, '0')}-` +
    String(startYear + 1).slice(-2).padStart(2, '0')
  )
}

function areConsecutiveYears(first, second) {
  return (
    getStartYear(second) -
      getStartYear(first) === 1
  )
}

function createIssue({
  code,
  message,
  records = [],
  affectedFinancialYears = [],
  field = null,
  evidence = {},
  handling,
}) {
  return {
    code,
    severity: ISSUE_SEVERITY.WARNING,
    status: ISSUE_STATUS.FLAGGED,

    field,
    filingId: records[0]?.filingId ?? null,
    sourceIndex: records[0]?.sourceIndex ?? null,

    affectedFinancialYears: [
      ...new Set(affectedFinancialYears),
    ].sort(),

    message,

    evidence: {
      ...evidence,

      filingIds: records.map(
        (record) => record.filingId
      ),

      sourceIndices: records.map(
        (record) => record.sourceIndex
      ),
    },

    handling,
  }
}

/**
 * Finds missing accounts years within the observed
 * reporting period.
 *
 * Unresolved accounts are not treated as absent.
 */
export function detectMissingFinancialYears(
  resolutionResult
) {
  const reportedYears = new Set(
    resolutionResult.records
      .filter(
        (record) =>
          record.isUsable &&
          record.filingType === FILING_TYPES.ACCOUNTS &&
          record.reportedFinancialYear !== null
      )
      .map(
        (record) => record.reportedFinancialYear
      )
  )

  if (reportedYears.size < 2) {
    return {
      missingFinancialYears: [],
      issues: [],
    }
  }

  const years = [...reportedYears].sort()

  const firstYear = getStartYear(years[0])

  const lastYear = getStartYear(
    years[years.length - 1]
  )

  const missingFinancialYears = []
  const issues = []

  for (
    let year = firstYear;
    year <= lastYear;
    year++
  ) {
    const label = formatFinancialYear(year)

    if (reportedYears.has(label)) {
      continue
    }

    missingFinancialYears.push(label)

    issues.push(
      createIssue({
        code: ISSUE_CODES.MISSING_FINANCIAL_YEAR_ACCOUNTS,

        message:
          `No accounts filing was supplied for FY ${label}.`,

        field: 'financial_year',

        affectedFinancialYears: [label],

        evidence: {
          missingFinancialYear: label,
          firstReportedFinancialYear: years[0],
          lastReportedFinancialYear:
            years[years.length - 1],
        },

        handling:
          'Represent the missing period as unavailable. Do not estimate financial values.',
      })
    )
  }

  return {
    missingFinancialYears,
    issues,
  }
}

/**
 * Calculates percentage change only when the
 * previous revenue is positive and both values
 * are finite and non-negative.
 */
function calculateRevenueChange(previous, current) {
  if (
    !Number.isFinite(previous) ||
    !Number.isFinite(current) ||
    previous <= 0 ||
    current < 0
  ) {
    return null
  }

  return ((current - previous) / previous) * 100
}

function financialEvidence(record) {
  return {
    filingId: record.filingId,
    sourceIndex: record.sourceIndex,
    financialYear: record.reportedFinancialYear,
    revenueInr: record.revenueInr,
    profitInr: record.profitInr,
    reportedUnit: record.sourceUnit,
  }
}

/**
 * Detects extreme revenue changes.
 *
 * A decline followed by a rebound is consolidated
 * into one suspicious middle-year finding.
 */
export function detectFinancialAnomalies(
  effectiveAccounts,
  thresholds = ANOMALY_THRESHOLDS
) {
  const accounts = [...effectiveAccounts]
    .filter(
      (record) =>
        record.reportedFinancialYear !== null
    )
    .sort(
      (a, b) =>
        a.reportedFinancialYear.localeCompare(
          b.reportedFinancialYear
        )
    )

  const transitions = []
  const issues = []
  const suspiciousYears = new Set()

  for (let index = 1; index < accounts.length; index++) {
    const previous = accounts[index - 1]
    const current = accounts[index]

    if (
      !areConsecutiveYears(
        previous.reportedFinancialYear,
        current.reportedFinancialYear
      )
    ) {
      continue
    }

    const change = calculateRevenueChange(
      previous.revenueInr,
      current.revenueInr
    )

    if (change === null) continue

    let direction = null

    if (
      change <= -thresholds.REVENUE_DECLINE_PERCENT
    ) {
      direction = 'decline'
    } else if (
      change >= thresholds.REVENUE_INCREASE_PERCENT
    ) {
      direction = 'increase'
    }

    if (direction !== null) {
      transitions.push({
        previous,
        current,
        change,
        direction,
      })
    }
  }

  const consumed = new Set()

  // Consolidate a severe decline and immediate rebound.

  for (
    let index = 0;
    index < transitions.length - 1;
    index++
  ) {
    if (consumed.has(index)) continue

    const decline = transitions[index]
    const rebound = transitions[index + 1]

    const isReboundPattern =
      decline.direction === 'decline' &&
      rebound.direction === 'increase' &&
      decline.current.sourceIndex ===
        rebound.previous.sourceIndex

    if (!isReboundPattern) continue

    const suspicious = decline.current
    const year = suspicious.reportedFinancialYear

    suspiciousYears.add(year)

    consumed.add(index)
    consumed.add(index + 1)

    issues.push(
      createIssue({
        code: ISSUE_CODES.SUSPICIOUS_FINANCIAL_VALUES,

        message:
          `FY ${year} contains an extreme revenue decline followed by an extreme rebound. The reported figures require verification.`,

        records: [
          suspicious,
          decline.previous,
          rebound.current,
        ],

        field: 'revenue',

        affectedFinancialYears: [year],

        evidence: {
          pattern: 'decline_and_rebound',

          previous: financialEvidence(
            decline.previous
          ),

          suspicious: financialEvidence(
            suspicious
          ),

          following: financialEvidence(
            rebound.current
          ),

          declinePercent: decline.change,
          reboundPercent: rebound.change,

          thresholds: { ...thresholds },
        },

        handling:
          'Retain reported revenue and profit. Display a contextual warning without assuming a different monetary unit.',
      })
    )
  }

  // Flag remaining extreme transitions individually.

  transitions.forEach((transition, index) => {
    if (consumed.has(index)) return

    const {
      previous,
      current,
      change,
      direction,
    } = transition

    const year = current.reportedFinancialYear

    suspiciousYears.add(year)

    issues.push(
      createIssue({
        code: ISSUE_CODES.SUSPICIOUS_FINANCIAL_VALUES,

        message:
          `An extreme revenue ${direction} was reported in FY ${year}. The change requires verification.`,

        records: [current, previous],

        field: 'revenue',

        affectedFinancialYears: [year],

        evidence: {
          pattern: direction,

          previous: financialEvidence(previous),
          current: financialEvidence(current),

          changePercent: change,

          thresholds: { ...thresholds },
        },

        handling:
          'Retain the reported figures and flag the unusual year-on-year movement.',
      })
    )
  })

  return {
    suspiciousFinancialYears:
      [...suspiciousYears].sort(),

    issues,
  }
}

/**
 * Creates a conservative possible-loan matching key.
 *
 * Matching lender and amount does not establish
 * that two records represent the same loan.
 */
function loanKey(record) {
  const { lender, amountInr } = record.details

  if (
    typeof lender !== 'string' ||
    lender.trim() === '' ||
    !Number.isFinite(amountInr) ||
    amountInr <= 0 ||
    record.filingDate === null
  ) {
    return null
  }

  return JSON.stringify([
    lender.trim().toLowerCase(),
    amountInr,
  ])
}

/**
 * Detects possible loan chronology inconsistencies.
 *
 * Ambiguous groups containing multiple registrations
 * or repayments are not automatically matched.
 */
export function detectLoanAnomalies(effectiveRecords) {
  const groups = new Map()
  const issues = []

  for (const record of effectiveRecords) {
    const isRegistration =
      record.filingType === FILING_TYPES.LOAN_REGISTERED

    const isRepayment =
      record.filingType === FILING_TYPES.LOAN_REPAID

    if (!isRegistration && !isRepayment) continue

    const key = loanKey(record)

    if (key === null) continue

    if (!groups.has(key)) {
      groups.set(key, {
        registrations: [],
        repayments: [],
      })
    }

    const group = groups.get(key)

    if (isRegistration) {
      group.registrations.push(record)
    } else {
      group.repayments.push(record)
    }
  }

  for (const group of groups.values()) {
    if (
      group.registrations.length !== 1 ||
      group.repayments.length !== 1
    ) {
      continue
    }

    const registration = group.registrations[0]
    const repayment = group.repayments[0]

    if (
      repayment.filingDate >= registration.filingDate
    ) {
      continue
    }

    issues.push(
      createIssue({
        code: ISSUE_CODES.LOAN_CHRONOLOGY_INCONSISTENCY,

        message:
          'A loan repayment filing predates a registration filing with the same lender and amount. The relationship between these filings is unverified.',

        records: [repayment, registration],

        field: 'filed',

        affectedFinancialYears: [
          repayment.timelineFinancialYear,
          registration.timelineFinancialYear,
        ].filter((year) => year !== null),

        evidence: {
          lender: registration.details.lender,
          amountInr: registration.details.amountInr,

          registration: {
            filingId: registration.filingId,
            sourceIndex: registration.sourceIndex,
            filingDate: registration.filingDate,
          },

          repayment: {
            filingId: repayment.filingId,
            sourceIndex: repayment.sourceIndex,
            filingDate: repayment.filingDate,
          },

          matchingBasis: 'lender_and_amount',

          confirmedLoanIdentity: false,
        },

        handling:
          'Preserve both filing dates. Do not infer repayment status, outstanding debt or a corrected chronology.',
      })
    )
  }

  return { issues }
}

/**
 * Runs all anomaly detectors.
 *
 * Does not mutate records or correct reported values.
 */
export function detectAnomalies(resolutionResult) {
  const missing = detectMissingFinancialYears(
    resolutionResult
  )

  const financial = detectFinancialAnomalies(
    resolutionResult.effectiveAccounts
  )

  const loans = detectLoanAnomalies(
    resolutionResult.effectiveRecords
  )

  const issues = [
    ...missing.issues,
    ...financial.issues,
    ...loans.issues,
  ]

  return {
    missingFinancialYears:
      missing.missingFinancialYears,

    suspiciousFinancialYears:
      financial.suspiciousFinancialYears,

    issues,

    statistics: {
      missingYearCount:
        missing.missingFinancialYears.length,

      financialAnomalyCount:
        financial.issues.length,

      loanAnomalyCount:
        loans.issues.length,

      totalAnomalyCount: issues.length,
    },
  }
}
