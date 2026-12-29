
import {
  FILING_TYPES,
  FINANCIAL_YEAR_STATUS,
} from '../config/constants.js'

import {
  formatCurrency,
  formatPercent,
  formatNumber,
} from '../utils/formatters.js'

import {
  generateFinancialYearRange,
} from '../utils/financialYear.js'

const TYPES = FILING_TYPES

function sourceReference(record) {
  return {
    filingId: record.filingId,
    sourceIndex: record.sourceIndex,
  }
}

/**
 * Converts corporate filings into factual events.
 * Original values remain available for auditing.
 */
export function buildCorporateEvent(record) {
  const details = record.details ?? {}
  const raw = record.originalRecord ?? {}

  let title = record.filingType || 'Other filing'
  let description = 'A filing was supplied.'

  switch (record.filingType) {
    case TYPES.INCORPORATION: {
      title = 'Company incorporation'

      const capital =
        details.capitalInr ?? raw.capital_inr

      description = 'An incorporation filing was recorded.'

      if (Number.isFinite(capital)) {
        description +=
          ` Reported capital: ${formatCurrency(capital)}.`
      }

      const directors =
        details.directors ?? raw.directors

      if (
        Array.isArray(directors) &&
        directors.length > 0
      ) {
        description +=
          ` Listed directors: ${directors.join(', ')}.`
      }

      break
    }

    case TYPES.ANNUAL_RETURN: {
      title = 'Annual return'

      const shareholders =
        details.shareholders ?? raw.shareholders

      description = Number.isFinite(shareholders)
        ? `The annual return reports ${formatNumber(shareholders)} shareholders.`
        : 'An annual return filing was recorded.'

      break
    }

    case TYPES.SHARE_ALLOTMENT: {
      title = 'Share allotment'

      const shares = details.shares ?? raw.shares

      const raised =
        details.raisedInr ?? raw.raised_inr

      const parts = []

      if (Number.isFinite(shares)) {
        parts.push(
          `${formatNumber(shares)} shares allotted`
        )
      }

      if (Number.isFinite(raised)) {
        parts.push(
          `${formatCurrency(raised)} reported raised`
        )
      }

      description = parts.length
        ? `${parts.join('; ')}.`
        : 'A share allotment filing was recorded.'

      break
    }

    case TYPES.LOAN_REGISTERED:
    case TYPES.LOAN_REPAID: {
      const registered =
        record.filingType === TYPES.LOAN_REGISTERED

      title = registered
        ? 'Loan registration filing'
        : 'Loan repayment filing'

      const lender = details.lender

      const amount = details.amountInr

      description =
        `${title} recorded` +
        (
          typeof lender === 'string' && lender
            ? ` for ${lender}`
            : ''
        ) +
        (
          Number.isFinite(amount)
            ? `, reporting ${formatCurrency(amount)}`
            : ''
        ) +
        '.'

      break
    }

    case TYPES.DIRECTOR_LEFT:
    case TYPES.DIRECTOR_JOINED: {
      const joined =
        record.filingType === TYPES.DIRECTOR_JOINED

      title = joined
        ? 'Director appointment filing'
        : 'Director departure filing'

      const name =
        details.name ??
        details.directorName ??
        raw.name ??
        raw.director

      description =
        typeof name === 'string' && name.trim()
          ? `${title} recorded for ${name}.`
          : `${title} recorded.`

      break
    }

    default:
      break
  }

  return {
    ...sourceReference(record),

    financialYear:
      record.timelineFinancialYear ??
      record.reportedFinancialYear ??
      record.derivedFinancialYear ??
      null,

    filingDate: record.filingDate,
    filingType: record.filingType,

    title,
    description,

    issues: structuredClone(record.issues ?? []),
  }
}

/**
 * Creates an annual financial narrative without
 * attributing changes to unverified causes.
 */
export function buildAnnualNarrative(financial) {
  if (!financial) {
    return 'Corporate filings are available for this period.'
  }

  if (
    financial.status ===
    FINANCIAL_YEAR_STATUS.MISSING
  ) {
    return 'No accounts filing was supplied for this financial year. Financial performance is unavailable.'
  }

  if (
    financial.status ===
    FINANCIAL_YEAR_STATUS.UNRESOLVED
  ) {
    return 'Competing accounts could not be safely resolved. No financial values were selected.'
  }

  const parts = []

  if (Number.isFinite(financial.revenueInr)) {
    parts.push(
      `Reported revenue was ${formatCurrency(financial.revenueInr)}.`
    )
  }

  if (Number.isFinite(financial.profitInr)) {
    const profit = financial.profitInr

    if (profit > 0) {
      parts.push(
        `Reported profit was ${formatCurrency(profit)}.`
      )
    } else if (profit < 0) {
      parts.push(
        `A loss of ${formatCurrency(Math.abs(profit))} was reported.`
      )
    } else {
      parts.push('Reported profit was zero.')
    }
  }

  if (Number.isFinite(financial.revenueGrowth)) {
    parts.push(
      `Year-on-year revenue change was ${formatPercent(financial.revenueGrowth, true)}.`
    )
  }

  if (financial.isRevised) {
    parts.push('Revised accounts were used.')
  }

  if (financial.isSuspicious) {
    parts.push(
      'The reported financial figures require verification.'
    )
  } else if (financial.growthIsSuspicious) {
    parts.push(
      'The growth comparison uses a suspicious prior-year baseline.'
    )
  }

  return parts.length
    ? parts.join(' ')
    : 'Accounts exist, but usable financial values are unavailable.'
}

/**
 * Creates the financial-year story, including
 * corporate events outside the accounts period.
 */
export function buildTimeline(
  resolutionResult,
  analyticsResult
) {
  const events = resolutionResult.effectiveRecords
    .filter(
      (record) =>
        record.filingType !== TYPES.ACCOUNTS
    )
    .map(buildCorporateEvent)
    .sort(
      (a, b) =>
        (a.filingDate ?? '9999-12-31')
          .localeCompare(
            b.filingDate ?? '9999-12-31'
          ) ||
        a.sourceIndex - b.sourceIndex
    )

  const financialMap = new Map(
    analyticsResult.financialYears.map(
      (year) => [year.financialYear, year]
    )
  )

  const years = [
    ...financialMap.keys(),
    ...events
      .map((event) => event.financialYear)
      .filter(Boolean),
  ].sort()

  const range = years.length
    ? generateFinancialYearRange(
        years[0],
        years[years.length - 1]
      ) ?? []
    : []

  const eventsByYear = new Map()

  for (const event of events) {
    if (!event.financialYear) continue

    if (!eventsByYear.has(event.financialYear)) {
      eventsByYear.set(event.financialYear, [])
    }

    eventsByYear
      .get(event.financialYear)
      .push(event)
  }

  const timeline = range.map((financialYear) => {
    const financial =
      financialMap.get(financialYear) ?? null

    const corporateEvents =
      eventsByYear.get(financialYear) ?? []

    const issues = [
      ...(financial?.issues ?? []),
      ...corporateEvents.flatMap(
        (event) => event.issues
      ),
    ]

    return {
      financialYear,
      financial,
      corporateEvents,

      narrative: financial
        ? buildAnnualNarrative(financial)
        : corporateEvents.length
          ? buildAnnualNarrative(null)
          : 'No filings were supplied for this period.',

      issues,
    }
  })

  return {
    timeline,

    undatedEvents: events.filter(
      (event) => !event.financialYear
    ),
  }
}

/**
 * Builds evidence-based financial insights.
 */
export function buildInsights(analyticsResult) {
  const { summary, financialYears } = analyticsResult

  const insights = []

  function findYear(year) {
    return financialYears.find(
      (item) => item.financialYear === year
    )
  }

  function addInsight(
    id,
    title,
    description,
    years,
    severity = 'info'
  ) {
    insights.push({
      id,
      title,
      description,
      category: 'financial',
      severity,

      financialYears: years,

      sources: years
        .map(findYear)
        .filter(Boolean)
        .filter(
          (record) => record.sourceIndex !== null
        )
        .map(sourceReference),
    })
  }

  if (summary.revenueMultiple !== null) {
    addInsight(
      'historical-growth',
      'Historical revenue expansion',
      `Latest reported revenue is ${formatNumber(summary.revenueMultiple)} times the first reported year's revenue. This is an endpoint comparison, not an annualised growth rate.`,
      [
        summary.firstReportedYear,
        summary.latestReportedYear,
      ],
      summary.revenueMultipleIsSuspicious
        ? 'warning'
        : 'info'
    )
  }

  if (summary.firstProfitableYear !== null) {
    const year = findYear(
      summary.firstProfitableYear
    )

    addInsight(
      'first-profit',
      'First reported profitable year',
      `FY ${year.financialYear} recorded a profit of ${formatCurrency(year.profitInr)}.`,
      [year.financialYear],
      year.isSuspicious ? 'warning' : 'info'
    )
  }

  if (summary.highestRevenue !== null) {
    const highest = summary.highestRevenue

    addInsight(
      'highest-revenue',
      'Highest reported revenue',
      `FY ${highest.financialYear} recorded the highest available revenue of ${formatCurrency(highest.valueInr)}.`,
      [highest.financialYear],
      highest.isSuspicious ? 'warning' : 'info'
    )
  }

  if (summary.lossMakingYears.length > 0) {
    addInsight(
      'loss-years',
      'Reported loss-making periods',
      `Losses were reported in ${summary.lossMakingYears.join(', ')}.`,
      summary.lossMakingYears
    )
  }

  if (summary.latestProfitMargin !== null) {
    addInsight(
      'latest-margin',
      'Latest reported profit margin',
      `FY ${summary.latestReportedYear} recorded a profit margin of ${formatPercent(summary.latestProfitMargin)}.`,
      [summary.latestReportedYear],
      summary.latestIsSuspicious
        ? 'warning'
        : 'info'
    )
  }

  if (
    summary.latestGrowthIsSuspicious &&
    summary.latestRevenueGrowth !== null
  ) {
    const index = financialYears.findIndex(
      (year) =>
        year.financialYear ===
        summary.latestReportedYear
    )

    const comparisonYears = financialYears
      .slice(Math.max(0, index - 1), index + 1)
      .map((year) => year.financialYear)

    addInsight(
      'growth-warning',
      'Growth comparison requires caution',
      `Latest reported revenue growth is ${formatPercent(summary.latestRevenueGrowth, true)}, but the comparison involves suspicious financial figures.`,
      comparisonYears,
      'warning'
    )
  }

  if (summary.missingYearCount > 0) {
    addInsight(
      'missing-accounts',
      'Incomplete financial history',
      `Accounts are unavailable for ${summary.missingYearCount} financial year(s) within the observed reporting period. Missing values have not been estimated.`,
      financialYears
        .filter(
          (year) =>
            year.status ===
            FINANCIAL_YEAR_STATUS.MISSING
        )
        .map((year) => year.financialYear),
      'warning'
    )
  }

  return insights
}

export function buildCompanyStory(
  resolutionResult,
  analyticsResult
) {
  const { timeline, undatedEvents } = buildTimeline(
    resolutionResult,
    analyticsResult
  )

  const milestones = [
    ...timeline.flatMap(
      (year) => year.corporateEvents
    ),
    ...undatedEvents,
  ].filter(
    (event) =>
      event.filingType !== TYPES.ANNUAL_RETURN
  )

  return {
    timeline,
    undatedEvents,
    milestones,
    insights: buildInsights(analyticsResult),
  }
}
