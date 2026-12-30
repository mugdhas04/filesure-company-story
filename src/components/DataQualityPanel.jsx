
import { useState } from 'react'

import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Info,
  ChevronDown,
  FileText,
} from 'lucide-react'

const ISSUE_TITLES = {
  FINANCIAL_YEAR_DERIVED: 'Financial year derived',
  CURRENCY_NORMALIZED: 'Currency units standardised',
  DATE_NORMALIZED: 'Filing date standardised',
  DUPLICATE_FILING: 'Duplicate filing detected',
  REVISED_ACCOUNTS: 'Revised accounts selected',
  MISSING_FINANCIAL_YEAR_ACCOUNTS: 'Missing annual accounts',
  SUSPICIOUS_FINANCIAL_VALUES: 'Suspicious financial figures',
  LOAN_CHRONOLOGY_INCONSISTENCY: 'Loan chronology inconsistency',
}

const HANDLING = {
  FINANCIAL_YEAR_DERIVED:
    'Use the derived year for timeline grouping only. Preserve the original reported financial year.',

  CURRENCY_NORMALIZED:
    'Convert reported amounts to INR using the declared currency unit. Preserve the original values and units.',

  DATE_NORMALIZED:
    'Convert the date to ISO format without changing the actual calendar date.',

  DUPLICATE_FILING:
    'Retain one equivalent filing for calculations. Preserve every original record.',

  REVISED_ACCOUNTS:
    'Use the explicitly revised accounts for financial calculations. Preserve the earlier accounts for reference.',
}

function readableLabel(value) {
  return String(value ?? 'Unavailable')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')
    .replace(/^./, (character) => character.toUpperCase())
}

function getIssueTitle(issue) {
  return ISSUE_TITLES[issue.code] ??
    readableLabel(issue.code.toLowerCase())
}

function EvidenceValue({ value }) {
  if (value === null || value === undefined) {
    return <span>Unavailable (null)</span>
  }

  if (typeof value === 'object') {
    return (
      <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-md bg-slate-100 p-3 text-xs leading-relaxed">
        {JSON.stringify(value, null, 2)}
      </pre>
    )
  }

  return (
    <span className="break-all">
      {String(value)}
    </span>
  )
}

function IssueCard({ issue }) {
  const warning =
    issue.severity === 'warning' ||
    issue.severity === 'error' ||
    issue.status === 'unresolved'

  const sourceIndices = [
    ...new Set([
      ...(issue.evidence?.sourceIndices ?? []),
      issue.sourceIndex,
    ].filter(Number.isInteger)),
  ]

  const filingIds = [
    ...new Set([
      ...(issue.evidence?.filingIds ?? []),
      issue.filingId,
    ].filter(Boolean)),
  ]

  return (
    <article className={`min-w-0 rounded-xl border p-4 sm:p-5 ${
      warning
        ? 'border-amber-200 bg-amber-50'
        : 'border-slate-200 bg-white'
    }`}>

      <div className="flex items-start gap-3">

        <span className={`shrink-0 rounded-lg p-2 ${
          warning
            ? 'bg-amber-100 text-amber-900'
            : 'bg-slate-100 text-brand'
        }`}>
          {warning ? (
            <AlertTriangle size={20} aria-hidden="true" />
          ) : issue.status === 'resolved' ? (
            <CheckCircle2 size={20} aria-hidden="true" />
          ) : (
            <Info size={20} aria-hidden="true" />
          )}
        </span>

        <div className="min-w-0 flex-1">

          <div className="flex flex-wrap items-center gap-2">

            <span className={`rounded-md px-2 py-1 text-xs font-semibold ${
              warning
                ? 'bg-amber-100 text-amber-900'
                : 'bg-slate-100 text-slate-700'
            }`}>
              {readableLabel(issue.status)}
            </span>

            <span className="text-xs text-slate-600">
              {readableLabel(issue.severity)}
            </span>

          </div>

          <h3 className="mt-2 break-words font-bold text-navy">
            {getIssueTitle(issue)}
          </h3>

          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            {issue.message}
          </p>

          {issue.affectedFinancialYears?.length > 0 && (
            <p className="mt-2 text-xs font-medium text-slate-600">
              Affected financial years:{' '}
              {issue.affectedFinancialYears.join(', ')}
            </p>
          )}

        </div>

      </div>

      {(issue.handling || HANDLING[issue.code]) && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-white/80 p-3">

          <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
            How we handled it
          </p>

          <p className="mt-1 text-sm leading-relaxed text-slate-700">
            {issue.handling ?? HANDLING[issue.code]}
          </p>

        </div>
      )}

      {filingIds.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">

          <FileText size={15} aria-hidden="true" />

          {filingIds.map((id) => (
            <span
              key={id}
              className="max-w-full break-all rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-700"
            >
              {id}
            </span>
          ))}

        </div>
      )}

      {sourceIndices.length > 0 && (
        <p className="mt-2 text-xs text-slate-600">
          Source record numbers:{' '}
          {sourceIndices.map((index) => index + 1).join(', ')}
        </p>
      )}

      {issue.evidence &&
        Object.keys(issue.evidence).length > 0 && (

        <details className="group mt-4 border-t border-slate-200 pt-3">

          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-brand">
            Inspect supporting evidence

            <ChevronDown
              size={17}
              aria-hidden="true"
              className="shrink-0 transition-transform group-open:rotate-180"
            />
          </summary>

          <dl className="mt-3 space-y-3">

            {Object.entries(issue.evidence).map(([key, value]) => (
              <div
                key={key}
                className="min-w-0 rounded-lg bg-white p-3"
              >

                <dt className="mb-1 text-xs font-semibold text-slate-600">
                  {readableLabel(key)}
                </dt>

                <dd className="min-w-0 text-sm text-slate-800">
                  <EvidenceValue value={value} />
                </dd>

              </div>
            ))}

          </dl>

        </details>
      )}

    </article>
  )
}

function QualityMetric({ label, value, description }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">

      <p className="text-sm font-medium text-slate-600">
        {label}
      </p>

      <p className="mt-2 text-3xl font-bold text-navy">
        {value}
      </p>

      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        {description}
      </p>

    </div>
  )
}

export default function DataQualityPanel({ model }) {
  const { issues, statistics } = model
  const quality = statistics.dataQuality

  const [filter, setFilter] = useState('all')

  const needsReview = (issue) =>
    issue.severity === 'warning' ||
    issue.severity === 'error' ||
    issue.status === 'flagged' ||
    issue.status === 'unresolved'

  const filters = [
    {
      value: 'all',
      label: 'All findings',
      count: issues.length,
    },
    {
      value: 'review',
      label: 'Requires review',
      count: issues.filter(needsReview).length,
    },
    {
      value: 'resolved',
      label: 'Resolved',
      count: quality.resolved,
    },
    {
      value: 'normalized',
      label: 'Normalised',
      count: quality.normalized,
    },
  ]

  const severityRank = {
    error: 0,
    warning: 1,
    info: 2,
  }

  const visibleIssues = issues
    .filter((issue) => {
      if (filter === 'all') return true
      if (filter === 'review') return needsReview(issue)
      return issue.status === filter
    })
    .sort((first, second) =>
      (severityRank[first.severity] ?? 3) -
      (severityRank[second.severity] ?? 3)
    )

  return (
    <section
      id="data-quality"
      aria-labelledby="quality-heading"
      className="min-w-0 space-y-6"
    >

      <div className="flex items-start gap-3">

        <span className="rounded-lg bg-slate-200/70 p-3 text-brand">
          <ShieldCheck size={24} aria-hidden="true" />
        </span>

        <div>
          <h2
            id="quality-heading"
            className="text-2xl font-bold tracking-tight text-navy"
          >
            Data quality and transparency
          </h2>

          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Understand what was detected, what was safely
            standardised and what still requires verification.
          </p>
        </div>

      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

        <QualityMetric
          label="Total findings"
          value={quality.total}
          description="All processing observations"
        />

        <QualityMetric
          label="Normalised"
          value={quality.normalized}
          description="Safe format and unit conversions"
        />

        <QualityMetric
          label="Resolved"
          value={quality.resolved}
          description="Record selection decisions"
        />

        <QualityMetric
          label="Requires review"
          value={issues.filter(needsReview).length}
          description="Findings requiring attention"
        />

      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">

        <h3 className="font-semibold text-navy">
          Our data-handling policy
        </h3>

        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Original filings are preserved unchanged.
          Duplicate and revised records are resolved only
          when supported by the supplied data. Missing values
          are never estimated, and suspicious financial figures
          are retained with explicit warnings.
        </p>

        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Automated findings are not independent verification
          of the company's filings or financial condition.
        </p>

      </div>

      <div
        role="group"
        aria-label="Filter data quality findings"
        className="flex flex-wrap gap-2"
      >

        {filters.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={filter === item.value}
            onClick={() => setFilter(item.value)}
            className={`min-h-11 rounded-lg border px-4 py-2 text-sm font-medium ${
              filter === item.value
                ? 'border-navy bg-navy text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {item.label} ({item.count})
          </button>
        ))}

      </div>

      <p
        role="status"
        className="text-sm text-slate-600"
      >
        Showing {visibleIssues.length} of {issues.length} findings
      </p>

      {visibleIssues.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          No findings match the selected filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">

          {visibleIssues.map((issue, index) => (
            <IssueCard
              key={`${issue.code}-${issue.sourceIndex}-${index}`}
              issue={issue}
            />
          ))}

        </div>
      )}

    </section>
  )
}
