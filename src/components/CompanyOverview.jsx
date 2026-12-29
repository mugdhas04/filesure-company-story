import { createElement } from 'react'

import {
  Building2,
  TrendingUp,
  Wallet,
  Percent,
  ChartNoAxesCombined,
  AlertTriangle,
  FileText,
  CalendarDays,
} from 'lucide-react'

import {
  formatCurrency,
  formatPercent,
  formatNumber,
} from '../utils/formatters.js'

function MetricCard({
  icon: Icon,
  label,
  value,
  subtitle,
  warning = false,
}) {
  return (
    <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-2">
        <span className="rounded-lg bg-slate-100 p-2.5 text-brand">
          {createElement(Icon, {
  size: 20,
  'aria-hidden': true,
})}
        </span>

        {warning && (
          <span className="flex items-center gap-1 text-xs font-medium text-amber-800">
            <AlertTriangle size={15} aria-hidden="true" />
            Review
          </span>
        )}
      </div>

      <p className="text-sm font-medium text-slate-600">
        {label}
      </p>

      <p className="mt-2 break-words text-2xl font-bold tracking-tight text-navy sm:text-3xl">
        {value}
      </p>

      <p className="mt-2 text-xs leading-relaxed text-slate-500">
        {subtitle}
      </p>
    </article>
  )
}

export default function CompanyOverview({ model }) {
  const {
    company,
    summary,
    statistics,
    timeline,
  } = model

  const firstYear =
    timeline[0]?.financialYear ?? null

  const lastYear =
    timeline[timeline.length - 1]?.financialYear ?? null

  const latestYear =
    summary.latestReportedYear
      ? `FY ${summary.latestReportedYear}`
      : 'No accounts available'

  const period =
    firstYear && lastYear
      ? `${firstYear} to ${lastYear}`
      : 'Period unavailable'

  return (
    <section
      id="overview"
      aria-labelledby="company-title"
      className="space-y-6"
    >
      <div className="relative overflow-hidden rounded-2xl bg-navy px-6 py-8 text-white sm:px-10 sm:py-12">

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full border-[40px] border-white/5"
        />

        <div className="relative max-w-4xl">
          <div className="mb-5 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">
            <Building2 size={18} aria-hidden="true" />
            Company intelligence
          </div>

          <h1
            id="company-title"
            className="text-3xl font-bold leading-tight tracking-tight sm:text-5xl"
          >
            {company.name}
          </h1>

          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Explore the company's financial performance,
            corporate milestones and filing history through
            a year-by-year, evidence-based narrative.
          </p>

          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-200">

            <span className="flex items-center gap-2">
              <CalendarDays size={17} aria-hidden="true" />
              {period}
            </span>

            <span className="flex items-center gap-2">
              <FileText size={17} aria-hidden="true" />
              {statistics.rawRecordCount} source filings
            </span>

            <span className="flex items-center gap-2">
              <ChartNoAxesCombined
                size={17}
                aria-hidden="true"
              />
              {summary.availableYearCount} years with accounts
            </span>

          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">

        <MetricCard
          icon={TrendingUp}
          label="Latest revenue"
          value={formatCurrency(
            summary.latestRevenueInr
          )}
          subtitle={latestYear}
          warning={summary.latestIsSuspicious}
        />

        <MetricCard
          icon={Wallet}
          label="Latest net profit"
          value={formatCurrency(
            summary.latestProfitInr
          )}
          subtitle={latestYear}
          warning={summary.latestIsSuspicious}
        />

        <MetricCard
          icon={Percent}
          label="Net profit margin"
          value={formatPercent(
            summary.latestProfitMargin
          )}
          subtitle={latestYear}
          warning={summary.latestIsSuspicious}
        />

        <MetricCard
          icon={ChartNoAxesCombined}
          label="Revenue expansion"
          value={
            summary.revenueMultiple === null
              ? 'Unavailable'
              : `${formatNumber(summary.revenueMultiple)}×`
          }
          subtitle="First to latest reported revenue"
          warning={summary.revenueMultipleIsSuspicious}
        />

      </div>

      {summary.latestGrowthIsSuspicious && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <AlertTriangle
            size={20}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />

          <div>
            <p className="text-sm font-semibold">
              Revenue growth requires careful interpretation
            </p>

            <p className="mt-1 text-sm leading-relaxed">
              Latest reported revenue growth is{' '}
              {formatPercent(
                summary.latestRevenueGrowth,
                true
              )}.
              The comparison involves suspicious financial
              figures. Reported values have been preserved
              without correction.
            </p>
          </div>
        </div>
      )}

      {company.note && (
        <p className="text-xs leading-relaxed text-slate-500">
          Source note: {company.note}
        </p>
      )}
    </section>
  )
}
