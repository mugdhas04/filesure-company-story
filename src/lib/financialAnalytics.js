
import {
  FILING_TYPES,
  CURRENCY_FACTORS,
  FINANCIAL_YEAR_STATUS,
  ISSUE_CODES,
} from '../config/constants.js'

const STATUS = FINANCIAL_YEAR_STATUS

/**
 * Converts canonical INR values to lakh.
 * Missing values remain null.
 */
export function toLakhs(value) {
  return Number.isFinite(value)
    ? value / CURRENCY_FACTORS.lakhs
    : null
}

/**
 * Calculates revenue growth as a percentage.
 * A positive previous revenue is required.
 */
export function calculateRevenueGrowth(previous, current) {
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

/**
 * Calculates net profit margin.
 * Negative profit is a legitimate financial loss.
 */
export function calculateProfitMargin(revenue, profit) {
  if (
    !Number.isFinite(revenue) ||
    !Number.isFinite(profit) ||
    revenue <= 0
  ) {
    return null
  }

  return (profit / revenue) * 100
}

/**
 * Calculates absolute profit movement.
 * Supports transitions between profit and loss.
 */
export function calculateProfitChange(previous, current) {
  if (
    !Number.isFinite(previous) ||
    !Number.isFinite(current)
  ) {
    return null
  }

  return current - previous
}

function formatFinancialYear(startYear) {
  return (
    `${String(startYear).padStart(4, '0')}-` +
    String(startYear + 1).slice(-2).padStart(2, '0')
  )
}

/**
 * Builds the observed reporting-year range.
 * Includes years with unresolved accounts.
 */
function getReportingYears(resolutionResult) {
  const reportedYears = resolutionResult.records
    .filter(
      (record) =>
        record.isUsable &&
        record.filingType === FILING_TYPES.ACCOUNTS &&
        record.reportedFinancialYear !== null
    )
    .map(
      (record) => record.reportedFinancialYear
    )
    .sort()

  if (reportedYears.length === 0) {
    return []
  }

  const first = Number(
    reportedYears[0].slice(0, 4)
  )

  const last = Number(
    reportedYears[reportedYears.length - 1].slice(0, 4)
  )

  const years = []

  for (let year = first; year <= last; year++) {
    years.push(formatFinancialYear(year))
  }

  return years
}

function createYearRecord({
  financialYear,
  status,
  account = null,
  isSuspicious = false,
  issues = [],
}) {
  const revenueInr = account?.revenueInr ?? null
  const profitInr = account?.profitInr ?? null

  return {
    financialYear,
    status,

    filingId: account?.filingId ?? null,
    sourceIndex: account?.sourceIndex ?? null,
    filingDate: account?.filingDate ?? null,

    revenueInr,
    profitInr,

    revenueLakhs: toLakhs(revenueInr),
    profitLakhs: toLakhs(profitInr),

    profitMargin: calculateProfitMargin(
      revenueInr,
      profitInr
    ),

    revenueGrowth: null,
    profitChangeInr: null,

    isSuspicious,
    growthIsSuspicious: false,

    isRevised:
      account?.issues.some(
        (issue) =>
          issue.code === ISSUE_CODES.REVISED_ACCOUNTS
      ) ?? false,

    issues: structuredClone(issues),
  }
}

/**
 * Builds a complete financial series.
 * Missing years are represented explicitly.
 */
export function buildFinancialSeries(
  resolutionResult,
  anomalyResult
) {
  const years = getReportingYears(resolutionResult)

  const accountMap = new Map(
    resolutionResult.effectiveAccounts.map(
      (account) => [
        account.reportedFinancialYear,
        account,
      ]
    )
  )

  const unresolvedYears = new Set(
    resolutionResult.unresolvedFinancialYears
  )

  const suspiciousYears = new Set(
    anomalyResult.suspiciousFinancialYears
  )

  const series = years.map((financialYear) => {
    const account =
      accountMap.get(financialYear) ?? null

    const anomalyIssues = anomalyResult.issues.filter(
      (issue) =>
        issue.affectedFinancialYears.includes(
          financialYear
        )
    )

    const resolutionIssues =
      resolutionResult.issues.filter(
        (issue) =>
          issue.evidence?.financialYear ===
            financialYear ||
          (
            issue.code ===
              ISSUE_CODES.CONFLICTING_DUPLICATE &&
            resolutionResult.records.some(
              (record) =>
                record.reportedFinancialYear ===
                  financialYear &&
                issue.evidence?.sourceIndices?.includes(
                  record.sourceIndex
                )
            )
          )
      )

    const combinedIssues = [
      ...(account?.issues ?? []),
      ...anomalyIssues,
      ...resolutionIssues,
    ]

    // Avoid repeating the same issue in a year.
    const issueMap = new Map()

    for (const issue of combinedIssues) {
      const key = JSON.stringify([
        issue.code,
        issue.sourceIndex,
        issue.field,
        issue.message,
      ])

      issueMap.set(key, issue)
    }

    let status = STATUS.MISSING

    if (unresolvedYears.has(financialYear)) {
      status = STATUS.UNRESOLVED
    } else if (account !== null) {
      status = STATUS.AVAILABLE
    }

    return createYearRecord({
      financialYear,
      status,

      account:
        status === STATUS.AVAILABLE
          ? account
          : null,

      isSuspicious:
        suspiciousYears.has(financialYear),

      issues: [...issueMap.values()],
    })
  })

  // Compare adjacent reporting years only.
  for (let index = 1; index < series.length; index++) {
    const previous = series[index - 1]
    const current = series[index]

    if (
      previous.status !== STATUS.AVAILABLE ||
      current.status !== STATUS.AVAILABLE
    ) {
      continue
    }

    current.revenueGrowth = calculateRevenueGrowth(
      previous.revenueInr,
      current.revenueInr
    )

    current.profitChangeInr = calculateProfitChange(
      previous.profitInr,
      current.profitInr
    )

    current.growthIsSuspicious =
      current.revenueGrowth !== null &&
      (
        previous.isSuspicious ||
        current.isSuspicious
      )
  }

  return series
}

/**
 * Finds the maximum reported value without
 * replacing missing values with zero.
 */
function findMaximum(series, field) {
  let maximum = null

  for (const year of series) {
    if (!Number.isFinite(year[field])) {
      continue
    }

    if (
      maximum === null ||
      year[field] > maximum.valueInr
    ) {
      maximum = {
        financialYear: year.financialYear,
        valueInr: year[field],
        filingId: year.filingId,
        sourceIndex: year.sourceIndex,
        isSuspicious: year.isSuspicious,
      }
    }
  }

  return maximum
}

/**
 * Generates company-level financial metrics.
 */
export function buildFinancialSummary(financialYears) {
  const available = financialYears.filter(
    (year) => year.status === STATUS.AVAILABLE
  )

  // Unresolved years still count as reported periods.
  const reported = financialYears.filter(
    (year) => year.status !== STATUS.MISSING
  )

  const first = reported[0] ?? null

  const latest =
    reported[reported.length - 1] ?? null

  const profitableYears = available
    .filter(
      (year) =>
        Number.isFinite(year.profitInr) &&
        year.profitInr > 0
    )
    .map((year) => year.financialYear)

  const lossMakingYears = available
    .filter(
      (year) =>
        Number.isFinite(year.profitInr) &&
        year.profitInr < 0
    )
    .map((year) => year.financialYear)

  const breakEvenYears = available
    .filter((year) => year.profitInr === 0)
    .map((year) => year.financialYear)

  let revenueMultiple = null

  if (
    first !== null &&
    latest !== null &&
    first.financialYear !== latest.financialYear &&
    Number.isFinite(first.revenueInr) &&
    Number.isFinite(latest.revenueInr) &&
    first.revenueInr > 0 &&
    latest.revenueInr >= 0
  ) {
    revenueMultiple =
      latest.revenueInr / first.revenueInr
  }

  return {
    firstReportedYear:
      first?.financialYear ?? null,

    latestReportedYear:
      latest?.financialYear ?? null,

    latestRevenueInr:
      latest?.revenueInr ?? null,

    latestProfitInr:
      latest?.profitInr ?? null,

    latestProfitMargin:
      latest?.profitMargin ?? null,

    latestRevenueGrowth:
      latest?.revenueGrowth ?? null,

    latestGrowthIsSuspicious:
      latest?.growthIsSuspicious ?? false,

    latestIsSuspicious:
      latest?.isSuspicious ?? false,

    highestRevenue: findMaximum(
      available,
      'revenueInr'
    ),

    highestProfit: findMaximum(
      available,
      'profitInr'
    ),

    firstProfitableYear:
      profitableYears[0] ?? null,

    profitableYears,
    lossMakingYears,
    breakEvenYears,

    revenueMultiple,

    revenueMultipleIsSuspicious:
      revenueMultiple !== null &&
      (
        first.isSuspicious ||
        latest.isSuspicious
      ),

    reportingYearCount: financialYears.length,

    availableYearCount: available.length,

    missingYearCount: financialYears.filter(
      (year) => year.status === STATUS.MISSING
    ).length,

    unresolvedYearCount: financialYears.filter(
      (year) => year.status === STATUS.UNRESOLVED
    ).length,
  }
}

/**
 * Main financial analytics entry point.
 * Pure and independent of React.
 */
export function buildFinancialAnalytics(
  resolutionResult,
  anomalyResult
) {
  const financialYears = buildFinancialSeries(
    resolutionResult,
    anomalyResult
  )

  return {
    financialYears,
    summary: buildFinancialSummary(financialYears),
  }
}
