
import {
  normalizeDataset,
} from './normalization.js'

import {
  resolveRecords,
} from './recordResolution.js'

import {
  detectAnomalies,
} from './anomalyDetection.js'

import {
  buildFinancialAnalytics,
} from './financialAnalytics.js'

import {
  buildCompanyStory,
} from './storyBuilder.js'

import {
  ISSUE_CODES,
  ISSUE_SEVERITY,
  ISSUE_STATUS,
} from '../config/constants.js'

function deduplicateIssues(issues) {
  const unique = new Map()

  for (const issue of issues) {
    const key = JSON.stringify([
      issue.code,
      issue.sourceIndex,
      issue.field,
      issue.message,
    ])

    unique.set(key, issue)
  }

  return [...unique.values()]
}

function buildIssueStatistics(issues) {
  return {
    total: issues.length,

    errors: issues.filter(
      (issue) => issue.severity === 'error'
    ).length,

    warnings: issues.filter(
      (issue) => issue.severity === 'warning'
    ).length,

    informational: issues.filter(
      (issue) => issue.severity === 'info'
    ).length,

    resolved: issues.filter(
      (issue) => issue.status === 'resolved'
    ).length,

    normalized: issues.filter(
      (issue) => issue.status === 'normalized'
    ).length,

    flagged: issues.filter(
      (issue) => issue.status === 'flagged'
    ).length,
  }
}

function fatalResult(code, message) {
  return {
    status: 'error',
    isFatal: true,
    error: message,

    issues: [
      {
        code,
        message,
        severity: ISSUE_SEVERITY.ERROR,
        status: ISSUE_STATUS.FLAGGED,
        sourceIndex: null,
        filingId: null,
        field: null,
        evidence: {},
      },
    ],
  }
}

/**
 * Complete data-processing entry point.
 * No React, DOM, network requests or side effects.
 */
export function processFilings(input) {
  if (
    input === null ||
    typeof input !== 'object' ||
    Array.isArray(input)
  ) {
    return fatalResult(
      ISSUE_CODES.INVALID_ROOT,
      'The dataset must be a JSON object.'
    )
  }

  if (!Array.isArray(input.filings)) {
    return fatalResult(
      ISSUE_CODES.INVALID_FILINGS_ARRAY,
      'The dataset must contain a filings array.'
    )
  }

  const normalized = normalizeDataset(input)

  if (normalized.isFatal) {
    return {
      status: 'error',
      isFatal: true,
      error: 'The dataset could not be processed.',
      issues: normalized.issues ?? [],
    }
  }

  const resolved = resolveRecords(
    normalized.records
  )

  const anomalies = detectAnomalies(resolved)

  // Attach anomaly findings to their source filings.
  // These records belong to the derived pipeline,
  // not the original input.
  for (const issue of anomalies.issues) {
    const indices =
      issue.evidence?.sourceIndices ?? []

    for (const index of indices) {
      const record = resolved.records.find(
        (item) => item.sourceIndex === index
      )

      if (record) {
        record.issues.push(structuredClone(issue))
      }
    }
  }

  const analytics = buildFinancialAnalytics(
    resolved,
    anomalies
  )

  const story = buildCompanyStory(
    resolved,
    analytics
  )

  const issues = deduplicateIssues([
    ...(normalized.issues ?? []),

    ...normalized.records.flatMap(
      (record) => record.issues ?? []
    ),

    ...resolved.issues,
    ...anomalies.issues,
  ])

  const companyName =
    typeof input.company === 'string' &&
    input.company.trim()
      ? input.company.trim()
      : 'Unnamed company'

  return {
    status:
      input.filings.length === 0
        ? 'empty'
        : 'ready',

    isFatal: false,

    company: {
      name: companyName,
      note:
        typeof input.note === 'string'
          ? input.note
          : null,
    },

    summary: analytics.summary,

    financialYears: analytics.financialYears,

    timeline: story.timeline,
    undatedEvents: story.undatedEvents,
    milestones: story.milestones,
    insights: story.insights,

    issues,

    filings: resolved.records,

    rawFilings: structuredClone(input.filings),

    statistics: {
      ...resolved.statistics,

      anomalies: anomalies.statistics,

      dataQuality: buildIssueStatistics(issues),
    },
  }
}
