
import {
  Lightbulb,
  AlertTriangle,
  TrendingUp,
  FileText,
} from 'lucide-react'

import {
  formatNumber,
} from '../utils/formatters.js'

function InsightCard({ insight }) {
  const warning =
    insight.severity === 'warning' ||
    insight.severity === 'error'

  return (
    <article className={`rounded-xl border p-5 shadow-sm ${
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
            <AlertTriangle
              size={18}
              aria-hidden="true"
            />
          ) : (
            <TrendingUp
              size={18}
              aria-hidden="true"
            />
          )}

        </span>

        <div className="min-w-0">

          {warning && (
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-900">
              Requires caution
            </p>
          )}

          <h3 className="text-sm font-bold leading-relaxed text-navy">
            {insight.title}
          </h3>

        </div>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-slate-700">
        {insight.description}
      </p>

      {insight.financialYears.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">

          {insight.financialYears.map((year) => (
            <span
              key={year}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600"
            >
              FY {year}
            </span>
          ))}

        </div>
      )}

      {insight.sources.length > 0 && (
        <details className="mt-4 border-t border-slate-200 pt-3">

          <summary className="flex min-h-11 items-center gap-2 text-xs font-medium text-brand">
            <FileText size={14} aria-hidden="true" />
            Source filings ({insight.sources.length})
          </summary>

          <div className="mt-2 flex flex-wrap gap-2">

            {insight.sources.map((source) => (
              <span
                key={source.sourceIndex}
                className="max-w-full break-all rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-600"
              >
                {source.filingId ?? 'ID unavailable'}
              </span>
            ))}

          </div>

        </details>
      )}

    </article>
  )
}

export default function KeyInsights({ model }) {
  const { insights, summary } = model

  const historicalInsight = insights.find(
    (insight) => insight.id === 'historical-growth'
  )

  const hasRevenueMultiple = Number.isFinite(
    summary.revenueMultiple
  )

  const remainingInsights = insights.filter(
    (insight) =>
      insight.id !== 'historical-growth' ||
      !hasRevenueMultiple
  )

  return (
    <section
      id="insights"
      aria-labelledby="insights-heading"
      className="min-w-0 space-y-5"
    >

      <div className="flex items-start gap-3">

        <span className="rounded-lg bg-slate-200/70 p-3 text-brand">
          <Lightbulb size={23} aria-hidden="true" />
        </span>

        <div>
          <h2
            id="insights-heading"
            className="text-2xl font-bold tracking-tight text-navy"
          >
            Key insights
          </h2>

          <p className="mt-1 text-sm text-slate-600">
            Findings derived from reported financial data.
          </p>
        </div>

      </div>

      {hasRevenueMultiple && (
        <div className="rounded-xl bg-navy p-6 text-white">

          <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Historical revenue expansion
          </p>

          <p className="mt-3 break-words text-4xl font-bold tracking-tight">
            {formatNumber(summary.revenueMultiple)}×
          </p>

          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            {historicalInsight?.description ??
              'Latest reported revenue compared with the first reported financial year.'}
          </p>

          <p className="mt-3 text-xs text-slate-300">
            FY {summary.firstReportedYear}
            {' — '}
            FY {summary.latestReportedYear}
          </p>

          {summary.revenueMultipleIsSuspicious && (
            <p className="mt-3 text-xs font-medium text-amber-200">
              Warning: this comparison involves suspicious figures.
            </p>
          )}

          {historicalInsight?.sources.length > 0 && (
            <details className="mt-4 border-t border-white/20 pt-3">

              <summary className="min-h-11 text-xs font-medium text-slate-200">
                Source filings
              </summary>

              <div className="flex flex-wrap gap-2">

                {historicalInsight.sources.map((source) => (
                  <span
                    key={source.sourceIndex}
                    className="max-w-full break-all rounded-md bg-white/10 px-2 py-1 font-mono text-xs text-white"
                  >
                    {source.filingId ?? 'ID unavailable'}
                  </span>
                ))}

              </div>

            </details>
          )}

        </div>
      )}

      {remainingInsights.length > 0 && (
        <div className="space-y-4">

          {remainingInsights.map((insight) => (
            <InsightCard
              key={insight.id}
              insight={insight}
            />
          ))}

        </div>
      )}

      {insights.length === 0 && !hasRevenueMultiple && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Insufficient financial data to generate insights.
        </div>
      )}

      <p className="text-xs leading-relaxed text-slate-500">
        These insights describe reported figures and observed
        changes. They do not establish the causes of financial
        performance or independently verify company health.
      </p>

    </section>
  )
}
