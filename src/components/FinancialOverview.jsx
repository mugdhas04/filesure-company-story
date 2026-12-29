
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts'

import {
  AlertTriangle,
  BarChart3,
  Table2,
} from 'lucide-react'

import {
  formatNumber,
  formatPercent,
} from '../utils/formatters.js'

const COLORS = {
  revenue: '#315675',
  profit: '#0F766E',
  loss: '#B45353',
  suspicious: '#D97706',
}

function FinancialTooltip({ active, payload }) {
  if (!active || !payload?.length) {
    return null
  }

  const year = payload[0].payload

  return (
    <div className="max-w-64 rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-lg">

      <p className="mb-3 font-bold text-navy">
        FY {year.financialYear}
      </p>

      <div className="space-y-2 text-slate-600">

        <p>
          Revenue: {' '}
          <strong className="text-navy">
            {formatNumber(year.revenueLakhs)} lakh
          </strong>
        </p>

        <p>
          Profit: {' '}
          <strong className="text-navy">
            {formatNumber(year.profitLakhs)} lakh
          </strong>
        </p>

        <p>
          Margin: {formatPercent(year.profitMargin)}
        </p>

      </div>

      {year.isSuspicious && (
        <p className="mt-3 border-t border-slate-200 pt-3 text-xs font-medium text-amber-800">
          Reported figures require verification.
        </p>
      )}

      {year.isRevised && (
        <p className="mt-2 text-xs text-slate-500">
          Revised accounts used.
        </p>
      )}

    </div>
  )
}

function LegendItem({ color, label }) {
  return (
    <span className="flex items-center gap-2 text-xs text-slate-600">
      <span
        aria-hidden="true"
        className="h-3 w-3 shrink-0 rounded-sm"
        style={{ backgroundColor: color }}
      />
      {label}
    </span>
  )
}

function FinancialChart({ data, type }) {
  const isRevenue = type === 'revenue'

  const dataKey = isRevenue
    ? 'revenueLakhs'
    : 'profitLakhs'

  const title = isRevenue
    ? 'Revenue trajectory'
    : 'Profitability over time'

  function getColor(year) {
    if (year.isSuspicious) {
      return COLORS.suspicious
    }

    if (isRevenue) {
      return COLORS.revenue
    }

    return year.profitLakhs < 0
      ? COLORS.loss
      : COLORS.profit
  }

  const hasValues = data.some(
    (year) => Number.isFinite(year[dataKey])
  )

  return (
    <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">

      <h3 className="text-lg font-semibold text-navy">
        {title}
      </h3>

      <p className="mt-1 text-xs text-slate-500">
        Annual reported values in ₹ lakh
      </p>

      {hasValues ? (
        <div
          role="group"
          aria-label={`${title} chart. Numerical values are available in the financial table below.`}
          className="mt-6 h-[280px] w-full min-w-0 sm:h-[320px]"
        >
          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={0}
          >
            <BarChart
              data={data}
              margin={{
                top: 12,
                right: 8,
                left: 0,
                bottom: 8,
              }}
              accessibilityLayer
            >
              <CartesianGrid
                stroke="#E2E8F0"
                strokeDasharray="3 3"
                vertical={false}
              />

              <XAxis
                dataKey="financialYear"
                tickFormatter={(value) => value.slice(2)}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                interval={0}
                angle={-35}
                textAnchor="end"
                height={48}
              />

              <YAxis
                width={48}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={formatNumber}
              />

              <Tooltip
                content={<FinancialTooltip />}
                cursor={{ fill: '#F1F5F9' }}
              />

              <ReferenceLine
                y={0}
                stroke="#94A3B8"
              />

              <Bar
                dataKey={dataKey}
                radius={[4, 4, 0, 0]}
                maxBarSize={38}
                isAnimationActive={false}
              >
                {data.map((year) => (
                  <Cell
                    key={year.financialYear}
                    fill={getColor(year)}
                  />
                ))}
              </Bar>

            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="flex h-[280px] items-center justify-center text-sm text-slate-500">
          No usable financial values available.
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">

        {isRevenue ? (
          <LegendItem
            color={COLORS.revenue}
            label="Reported revenue"
          />
        ) : (
          <>
            <LegendItem
              color={COLORS.profit}
              label="Profit"
            />

            <LegendItem
              color={COLORS.loss}
              label="Loss"
            />
          </>
        )}

        {data.some((year) => year.isSuspicious) && (
          <LegendItem
            color={COLORS.suspicious}
            label="Requires verification"
          />
        )}

      </div>

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Missing or unresolved values are not plotted.
        Exact values and warnings are provided below.
      </p>

    </article>
  )
}

function FinancialTable({ data }) {
  const cellClass =
    'whitespace-nowrap px-4 py-4 text-sm'

  return (
    <details
      open
      className="rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <summary className="flex min-h-14 items-center gap-3 p-5 font-semibold text-navy">

        <Table2 size={20} aria-hidden="true" />

        Annual financial figures

        <span className="ml-auto text-xs font-normal text-slate-500">
          Expand / collapse
        </span>

      </summary>

      <div className="border-t border-slate-200">

        <div
          tabIndex={0}
          role="region"
          aria-label="Scrollable annual financial data table"
          className="overflow-x-auto"
        >
          <table className="w-full border-collapse text-left">

            <caption className="px-4 py-3 text-left text-xs text-slate-500">
              Monetary values in ₹ lakh. A dash indicates
              unavailable data, not zero.
            </caption>

            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                {[
                  'Financial year',
                  'Revenue',
                  'Net profit',
                  'Margin',
                  'Revenue YoY',
                  'Data status',
                ].map((heading) => (
                  <th
                    key={heading}
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 font-semibold"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">

              {data.map((year) => (
                <tr
                  key={year.financialYear}
                  className={
                    year.isSuspicious
                      ? 'bg-amber-50'
                      : 'hover:bg-slate-50'
                  }
                >

                  <th
                    scope="row"
                    className={`${cellClass} font-semibold text-navy`}
                  >
                    {year.financialYear}
                  </th>

                  <td className={`${cellClass} tabular-nums`}>
                    {year.revenueLakhs === null
                      ? '—'
                      : formatNumber(year.revenueLakhs)}
                  </td>

                  <td
                    className={`${cellClass} tabular-nums ${
                      year.profitLakhs < 0
                        ? 'font-medium text-red-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {year.profitLakhs === null
                      ? '—'
                      : formatNumber(year.profitLakhs)}
                  </td>

                  <td className={`${cellClass} tabular-nums`}>
                    {year.profitMargin === null
                      ? '—'
                      : formatPercent(year.profitMargin)}
                  </td>

                  <td className={`${cellClass} tabular-nums`}>

                    <span className="flex items-center gap-2">

                      {year.revenueGrowth === null
                        ? '—'
                        : formatPercent(
                            year.revenueGrowth,
                            true
                          )}

                      {year.growthIsSuspicious && (
                        <span className="flex items-center gap-1 text-xs font-medium text-amber-800">
                          <AlertTriangle
                            size={14}
                            aria-hidden="true"
                          />
                          Caution
                        </span>
                      )}

                    </span>

                  </td>

                  <td className={cellClass}>

                    {year.status === 'missing' ? (
                      <span className="font-medium text-slate-600">
                        Accounts missing
                      </span>
                    ) : year.status === 'unresolved' ? (
                      <span className="font-medium text-red-700">
                        Unresolved accounts
                      </span>
                    ) : year.isSuspicious ? (
                      <span className="flex items-center gap-1 font-medium text-amber-800">
                        <AlertTriangle
                          size={15}
                          aria-hidden="true"
                        />
                        Verify figures
                      </span>
                    ) : year.isRevised ? (
                      <span className="font-medium text-brand">
                        Revised accounts
                      </span>
                    ) : (
                      <span className="text-slate-600">
                        Reported
                      </span>
                    )}

                  </td>

                </tr>
              ))}

            </tbody>

          </table>
        </div>
      </div>
    </details>
  )
}

export default function FinancialOverview({ model }) {
  const { financialYears, summary } = model

  return (
    <section
      id="financials"
      aria-labelledby="financial-heading"
      className="space-y-5"
    >

      <div className="flex items-start gap-3">

        <span className="rounded-lg bg-slate-200/70 p-3 text-brand">
          <BarChart3 size={23} aria-hidden="true" />
        </span>

        <div>
          <h2
            id="financial-heading"
            className="text-2xl font-bold tracking-tight text-navy"
          >
            Financial performance
          </h2>

          <p className="mt-1 text-sm text-slate-600">
            Revenue, profitability and annual financial
            movements across the reporting period.
          </p>
        </div>

      </div>

      {financialYears.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          No annual financial accounts are available
          in the supplied dataset.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">

            <FinancialChart
              data={financialYears}
              type="revenue"
            />

            <FinancialChart
              data={financialYears}
              type="profit"
            />

          </div>

          {(summary.missingYearCount > 0 ||
            summary.unresolvedYearCount > 0 ||
            financialYears.some(
              (year) => year.isSuspicious
            )) && (

            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">

              <AlertTriangle
                size={20}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />

              <div className="space-y-2">

                <p className="font-semibold">
                  Understanding the financial data
                </p>

                {summary.missingYearCount > 0 && (
                  <p>
                    Accounts missing for FY{' '}
                    {financialYears
                      .filter(
                        (year) => year.status === 'missing'
                      )
                      .map((year) => year.financialYear)
                      .join(', ')}.
                    No values have been estimated.
                  </p>
                )}

                {summary.unresolvedYearCount > 0 && (
                  <p>
                    Unresolved accounts have been excluded
                    from financial calculations.
                  </p>
                )}

                {financialYears.some(
                  (year) => year.isSuspicious
                ) && (
                  <p>
                    Figures for FY{' '}
                    {financialYears
                      .filter((year) => year.isSuspicious)
                      .map((year) => year.financialYear)
                      .join(', ')}{' '}
                    require verification. The reported
                    amounts remain unchanged.
                  </p>
                )}

              </div>
            </div>
          )}

          <FinancialTable data={financialYears} />

        </>
      )}

    </section>
  )
}
