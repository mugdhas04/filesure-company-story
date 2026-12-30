
import { useState } from 'react'

import {
  History,
  CalendarDays,
  FileText,
  AlertTriangle,
  ChevronDown,
  Building2,
} from 'lucide-react'

import {
  formatCurrency,
  formatPercent,
  formatDate,
} from '../utils/formatters.js'

function getYearTitle(entry, summary) {
  const financial = entry.financial

  if (financial?.isSuspicious) {
    return 'Unusual reported financial movement'
  }

  if (financial?.status === 'missing') {
    return 'Financial reporting gap'
  }

  if (financial?.status === 'unresolved') {
    return 'Unresolved financial accounts'
  }

  if (
    entry.corporateEvents.some(
      (event) => event.filingType === 'Incorporation'
    )
  ) {
    return 'The beginning'
  }

  if (
    entry.financialYear === summary.firstProfitableYear
  ) {
    return 'First reported profitability'
  }

  if (
    entry.financialYear ===
    summary.highestRevenue?.financialYear
  ) {
    return 'Highest reported revenue'
  }

  if (financial?.isRevised) {
    return 'Revised financial results'
  }

  if (
    Number.isFinite(financial?.profitInr) &&
    financial.profitInr < 0
  ) {
    return 'Reported financial setback'
  }

  if (
    entry.corporateEvents.some(
      (event) => event.filingType === 'Share allotment'
    )
  ) {
    return 'Capital raising and financial growth'
  }

  if (financial?.growthIsSuspicious) {
    return 'Reported growth requires caution'
  }

  if (financial?.revenueGrowth > 0) {
    return 'Reported revenue growth'
  }

  if (financial?.revenueGrowth < 0) {
    return 'Reported revenue decline'
  }

  return 'Annual company update'
}

function WarningLabel({ children }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
      <AlertTriangle size={14} aria-hidden="true" />
      {children}
    </span>
  )
}

function CorporateEvent({ event }) {
  const hasWarning = event.issues.some(
    (issue) =>
      issue.severity === 'warning' ||
      issue.severity === 'error'
  )

  return (
    <article className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">

      <span className="shrink-0 rounded-lg bg-white p-2 text-brand">
        <Building2 size={18} aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1">

        <h4 className="text-sm font-semibold text-navy">
          {event.title}
        </h4>

        <p className="mt-1 break-words text-xs text-slate-500">
          Filed {formatDate(event.filingDate)}
          {' · '}
          {event.filingId ?? 'ID unavailable'}
        </p>

        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          {event.description}
        </p>

        {hasWarning && (
          <div className="mt-3">
            <WarningLabel>
              Filing requires review
            </WarningLabel>
          </div>
        )}

      </div>
    </article>
  )
}

function AnnualMetrics({ financial }) {
  if (!financial || financial.status !== 'available') {
    return null
  }

  return (
    <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">

      <div className="min-w-0">
        <p className="text-xs text-slate-600">
          Reported revenue
        </p>

        <p className="mt-1 break-words text-lg font-bold text-navy">
          {formatCurrency(financial.revenueInr)}
        </p>
      </div>

      <div className="min-w-0">
        <p className="text-xs text-slate-600">
          Net profit / loss
        </p>

        <p className={`mt-1 break-words text-lg font-bold ${
          financial.profitInr < 0
            ? 'text-red-700'
            : 'text-positive'
        }`}>
          {formatCurrency(financial.profitInr)}
        </p>
      </div>

      <div className="min-w-0">
        <p className="text-xs text-slate-600">
          Revenue YoY
        </p>

        <p className="mt-1 break-words text-lg font-bold text-navy">
          {formatPercent(financial.revenueGrowth, true)}
        </p>

        {financial.growthIsSuspicious && (
          <p className="mt-1 text-xs font-medium text-amber-800">
            Comparison requires caution
          </p>
        )}
      </div>

    </div>
  )
}

function TimelineEntry({
  entry,
  summary,
  expanded,
  onToggle,
}) {
  const financial = entry.financial

  const requiresReview =
    financial?.isSuspicious ||
    financial?.growthIsSuspicious ||
    financial?.status === 'missing' ||
    financial?.status === 'unresolved'

  const title = getYearTitle(entry, summary)

  return (
    <li className="relative min-w-0 pb-6 pl-6 sm:pl-9">

      <span
        aria-hidden="true"
        className={`absolute -left-[7px] top-6 h-3.5 w-3.5 rounded-full border-2 border-white ring-2 ${
          requiresReview
            ? 'bg-amber-500 ring-amber-200'
            : 'bg-brand ring-slate-200'
        }`}
      />

      <details
        open={expanded}
        onToggle={(event) =>
          onToggle(
            entry.financialYear,
            event.currentTarget.open
          )
        }
        className="group rounded-xl border border-slate-200 bg-white shadow-sm"
      >

        <summary className="flex min-h-20 list-none items-start justify-between gap-3 p-4 sm:p-5">

          <div className="min-w-0">

            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand">
              <CalendarDays size={14} aria-hidden="true" />
              FY {entry.financialYear}
            </p>

            <h3 className="mt-2 text-lg font-bold text-navy">
              {title}
            </h3>

            {requiresReview && (
              <div className="mt-2">
                <WarningLabel>
                  Requires attention
                </WarningLabel>
              </div>
            )}

          </div>

          <ChevronDown
            size={20}
            aria-hidden="true"
            className="mt-1 shrink-0 text-slate-500 transition-transform group-open:rotate-180"
          />

        </summary>

        <div className="space-y-4 px-4 pb-5 sm:px-5">

          <AnnualMetrics financial={financial} />

          <p className="text-sm leading-relaxed text-slate-700">
            {entry.narrative}
          </p>

          <div className="flex flex-wrap gap-2">

            {financial?.isSuspicious && (
              <WarningLabel>
                Verify reported figures
              </WarningLabel>
            )}

            {financial?.status === 'missing' && (
              <WarningLabel>
                Accounts unavailable
              </WarningLabel>
            )}

            {financial?.status === 'unresolved' && (
              <WarningLabel>
                Accounts unresolved
              </WarningLabel>
            )}

            {financial?.isRevised && (
              <span className="rounded-md bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-brand">
                Revised accounts
              </span>
            )}

          </div>

          {financial?.filingId && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <FileText size={15} aria-hidden="true" />
              Accounts: {financial.filingId}
              {' · Filed '}
              {formatDate(financial.filingDate)}
            </div>
          )}

          {entry.corporateEvents.length > 0 && (
            <div className="space-y-3 border-t border-slate-100 pt-4">

              <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Corporate filings
              </p>

              {entry.corporateEvents.map((event) => (
                <CorporateEvent
                  key={event.sourceIndex}
                  event={event}
                />
              ))}

            </div>
          )}

        </div>

      </details>
    </li>
  )
}

export default function CompanyTimeline({ model }) {
  const {
    timeline,
    summary,
    undatedEvents,
  } = model

  const [expandedYears, setExpandedYears] = useState(
    () => new Set(
      timeline.map((entry) => entry.financialYear)
    )
  )

  function toggleYear(year, isOpen) {
    setExpandedYears((previous) => {
      if (previous.has(year) === isOpen) {
        return previous
      }

      const next = new Set(previous)

      if (isOpen) {
        next.add(year)
      } else {
        next.delete(year)
      }

      return next
    })
  }

  function expandAll() {
    setExpandedYears(
      new Set(
        timeline.map((entry) => entry.financialYear)
      )
    )
  }

  function collapseAll() {
    setExpandedYears(new Set())
  }

  return (
    <section
      id="timeline"
      aria-labelledby="timeline-heading"
      className="min-w-0 space-y-6"
    >

      <div className="flex items-start gap-3">

        <span className="rounded-lg bg-slate-200/70 p-3 text-brand">
          <History size={23} aria-hidden="true" />
        </span>

        <div>
          <h2
            id="timeline-heading"
            className="text-2xl font-bold tracking-tight text-navy"
          >
            The company's journey
          </h2>

          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Financial results and corporate milestones,
            organised by financial year.
          </p>
        </div>

      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        Accounts follow their reported financial year.
        Corporate filings without a reported financial year
        are grouped by filing date when possible.
        Filing dates are not necessarily event dates.
      </p>

      {timeline.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">

          <p className="text-sm font-medium text-slate-600">
            {timeline.length} financial years
          </p>

          <div className="flex flex-wrap gap-2">

            <button
              type="button"
              onClick={expandAll}
              className="min-h-11 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-brand hover:bg-slate-50"
            >
              Expand all
            </button>

            <button
              type="button"
              onClick={collapseAll}
              className="min-h-11 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-brand hover:bg-slate-50"
            >
              Collapse all
            </button>

          </div>

        </div>
      )}

      {timeline.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          No dated financial-year story is available.
        </div>
      ) : (
        <ol className="ml-2 border-l-2 border-slate-200">

          {timeline.map((entry) => (
            <TimelineEntry
              key={entry.financialYear}
              entry={entry}
              summary={summary}
              expanded={expandedYears.has(
                entry.financialYear
              )}
              onToggle={toggleYear}
            />
          ))}

        </ol>
      )}

      {undatedEvents.length > 0 && (
        <div className="space-y-3">

          <h3 className="font-semibold text-navy">
            Filings without a resolved financial year
          </h3>

          {undatedEvents.map((event) => (
            <CorporateEvent
              key={event.sourceIndex}
              event={event}
            />
          ))}

        </div>
      )}

    </section>
  )
}
