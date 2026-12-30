
import { useMemo, useState } from 'react'

import {
  Files,
  Search,
  ChevronDown,
  AlertTriangle,
  FileText,
} from 'lucide-react'

import {
  formatCurrency,
  formatDate,
} from '../utils/formatters.js'

function readableLabel(value) {
  return String(value ?? 'Unavailable')
    .replaceAll('_', ' ')
    .replace(/^./, (character) => character.toUpperCase())
}

function ResolutionLabel({ status }) {
  const styles = {
    effective: 'bg-teal-50 text-teal-800',
    duplicate: 'bg-slate-100 text-slate-700',
    superseded: 'bg-blue-50 text-blue-800',
    unresolved: 'bg-amber-100 text-amber-900',
  }

  return (
    <span className={`rounded-md px-2 py-1 text-xs font-semibold ${
      styles[status] ?? 'bg-slate-100 text-slate-700'
    }`}>
      {readableLabel(status)}
    </span>
  )
}

function FilingField({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500">
        {label}
      </dt>

      <dd className="mt-1 break-words text-sm font-medium text-slate-800">
        {value ?? 'Unavailable'}
      </dd>
    </div>
  )
}

function FilingCard({ filing, relatedIssues }) {
  const {
    originalRecord,
    sourceIndex,
    filingId,
    filingType,
    filingDate,
    reportedFinancialYear,
    timelineFinancialYear,
    financialYearSource,
    resolutionStatus,
    revenueInr,
    profitInr,
    sourceUnit,
  } = filing

  const requiresReview = relatedIssues.some(
    (issue) =>
      issue.severity === 'warning' ||
      issue.severity === 'error' ||
      issue.status === 'unresolved'
  )

  return (
    <details
      id={`filing-${sourceIndex}`}
      className="group min-w-0 rounded-xl border border-slate-200 bg-white"
    >

      <summary className="flex min-h-20 cursor-pointer list-none items-start justify-between gap-3 p-4 sm:p-5">

        <div className="flex min-w-0 items-start gap-3">

          <span className="shrink-0 rounded-lg bg-slate-100 p-2 text-brand">
            <FileText size={19} aria-hidden="true" />
          </span>

          <div className="min-w-0">

            <div className="flex flex-wrap items-center gap-2">

              <span className="break-all font-mono text-sm font-bold text-navy">
                {filingId ?? 'ID unavailable'}
              </span>

              <ResolutionLabel status={resolutionStatus} />

              {requiresReview && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900">
                  <AlertTriangle size={13} aria-hidden="true" />
                  Review
                </span>
              )}

            </div>

            <p className="mt-2 break-words text-sm font-semibold text-slate-800">
              {filingType ?? 'Unknown filing type'}
            </p>

            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Filed {formatDate(filingDate)}
              {' · '}
              Source record #{sourceIndex + 1}
            </p>

          </div>

        </div>

        <ChevronDown
          size={20}
          aria-hidden="true"
          className="mt-1 shrink-0 text-slate-500 transition-transform group-open:rotate-180"
        />

      </summary>

      <div className="space-y-5 border-t border-slate-100 p-4 sm:p-5">

        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">

          <FilingField
            label="Reported financial year"
            value={reportedFinancialYear}
          />

          <FilingField
            label="Timeline financial year"
            value={timelineFinancialYear}
          />

          <FilingField
            label="Financial year source"
            value={readableLabel(financialYearSource)}
          />

          <FilingField
            label="Normalised filing date"
            value={formatDate(filingDate)}
          />

          <FilingField
            label="Resolution status"
            value={readableLabel(resolutionStatus)}
          />

          <FilingField
            label="Original monetary unit"
            value={sourceUnit}
          />

          {filingType === 'Accounts' && (
            <>
              <FilingField
                label="Reported revenue"
                value={formatCurrency(revenueInr)}
              />

              <FilingField
                label="Reported profit / loss"
                value={formatCurrency(profitInr)}
              />
            </>
          )}

        </dl>

        {filing.relatedSourceIndices?.length > 0 && (
          <div className="rounded-lg bg-slate-50 p-3">

            <p className="text-xs font-semibold text-slate-600">
              Related source records
            </p>

            <p className="mt-1 text-sm text-slate-700">
              {filing.relatedSourceIndices
                .map((index) => `#${index + 1}`)
                .join(', ')}
            </p>

          </div>
        )}

        {relatedIssues.length > 0 && (
          <div className="space-y-2">

            <h4 className="text-sm font-semibold text-navy">
              Associated data quality findings
            </h4>

            {relatedIssues.map((issue, index) => (
              <div
                key={`${issue.code}-${index}`}
                className={`rounded-lg border p-3 text-sm leading-relaxed ${
                  issue.severity === 'warning' ||
                  issue.severity === 'error'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {issue.message}
              </div>
            ))}

          </div>
        )}

        <details className="rounded-lg border border-slate-200">

          <summary className="min-h-11 cursor-pointer p-3 text-sm font-semibold text-brand">
            View original filing JSON
          </summary>

          <pre
            tabIndex={0}
            aria-label={`Original JSON for source record ${sourceIndex + 1}`}
            className="max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-b-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100"
          >
            {JSON.stringify(originalRecord, null, 2)}
          </pre>

        </details>

      </div>

    </details>
  )
}

export default function FilingExplorer({ model }) {
  const { filings, rawFilings, issues } = model

  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortOrder, setSortOrder] = useState('source')

  const allFilings = useMemo(() => {
    const processedByIndex = new Map(
      filings.map((filing) => [
        filing.sourceIndex,
        filing,
      ])
    )

    return rawFilings.map((raw, sourceIndex) => {
      const processed = processedByIndex.get(sourceIndex)

      if (processed) {
        return {
          ...processed,
          originalRecord: raw,
        }
      }

      return {
        sourceIndex,
        filingId: null,
        filingType: null,
        filingDate: null,
        resolutionStatus: 'unavailable',
        originalRecord: raw,
      }
    })
  }, [filings, rawFilings])

  const filingTypes = useMemo(() => {
    return [...new Set(
      allFilings.map((filing) => filing.filingType)
        .filter(Boolean)
    )].sort()
  }, [allFilings])

  const statuses = useMemo(() => {
    return [...new Set(
      allFilings.map((filing) => filing.resolutionStatus)
        .filter(Boolean)
    )].sort()
  }, [allFilings])

  const issuesBySource = useMemo(() => {
    const index = new Map()

    issues.forEach((issue) => {
      const sourceIndices = new Set([
        issue.sourceIndex,
        ...(issue.evidence?.sourceIndices ?? []),
      ].filter(Number.isInteger))

      sourceIndices.forEach((sourceIndex) => {
        if (!index.has(sourceIndex)) {
          index.set(sourceIndex, [])
        }

        index.get(sourceIndex).push(issue)
      })
    })

    return index
  }, [issues])

  const visibleFilings = useMemo(() => {
    const search = query.trim().toLowerCase()

    const filtered = allFilings.filter((filing) => {
      const matchesType =
        typeFilter === 'all' ||
        filing.filingType === typeFilter

      const matchesStatus =
        statusFilter === 'all' ||
        filing.resolutionStatus === statusFilter

      const searchableText = [
        filing.filingId,
        filing.filingType,
        filing.filingDate,
        filing.timelineFinancialYear,
        filing.reportedFinancialYear,
        JSON.stringify(filing.originalRecord),
      ].filter(Boolean).join(' ').toLowerCase()

      return (
        matchesType &&
        matchesStatus &&
        (!search || searchableText.includes(search))
      )
    })

    return filtered.sort((first, second) => {
      if (sortOrder === 'source') {
        return first.sourceIndex - second.sourceIndex
      }

      if (!first.filingDate && !second.filingDate) {
        return first.sourceIndex - second.sourceIndex
      }

      if (!first.filingDate) return 1
      if (!second.filingDate) return -1

      const comparison = first.filingDate.localeCompare(
        second.filingDate
      )

      return sortOrder === 'newest'
        ? -comparison
        : comparison
    })
  }, [
    allFilings,
    query,
    typeFilter,
    statusFilter,
    sortOrder,
  ])

  function resetFilters() {
    setQuery('')
    setTypeFilter('all')
    setStatusFilter('all')
    setSortOrder('source')
  }

  const controlClass =
    'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800'

  return (
    <section
      id="filing-explorer"
      aria-labelledby="filing-explorer-heading"
      className="min-w-0 space-y-6"
    >

      <div className="flex items-start gap-3">

        <span className="rounded-lg bg-slate-200/70 p-3 text-brand">
          <Files size={24} aria-hidden="true" />
        </span>

        <div>
          <h2
            id="filing-explorer-heading"
            className="text-2xl font-bold tracking-tight text-navy"
          >
            Source filing explorer
          </h2>

          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Inspect every original filing, including duplicate
            and superseded records excluded from calculations.
          </p>
        </div>

      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">

        <div>
          <label
            htmlFor="filing-search"
            className="mb-2 block text-sm font-semibold text-navy"
          >
            Search filings
          </label>

          <div className="relative">

            <Search
              size={18}
              aria-hidden="true"
              className="absolute left-3 top-3.5 text-slate-500"
            />

            <input
              id="filing-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search ID, year, director, lender..."
              className={`${controlClass} pl-10`}
            />

          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">

          <div>
            <label
              htmlFor="filing-type"
              className="mb-2 block text-xs font-semibold text-slate-600"
            >
              Filing type
            </label>

            <select
              id="filing-type"
              value={typeFilter}
              onChange={(event) =>
                setTypeFilter(event.target.value)
              }
              className={controlClass}
            >
              <option value="all">All filing types</option>

              {filingTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filing-status"
              className="mb-2 block text-xs font-semibold text-slate-600"
            >
              Resolution status
            </label>

            <select
              id="filing-status"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              className={controlClass}
            >
              <option value="all">All statuses</option>

              {statuses.map((status) => (
                <option key={status} value={status}>
                  {readableLabel(status)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filing-sort"
              className="mb-2 block text-xs font-semibold text-slate-600"
            >
              Sort by
            </label>

            <select
              id="filing-sort"
              value={sortOrder}
              onChange={(event) =>
                setSortOrder(event.target.value)
              }
              className={controlClass}
            >
              <option value="source">Original source order</option>
              <option value="oldest">Oldest filing first</option>
              <option value="newest">Newest filing first</option>
            </select>
          </div>

        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">

          <p
            role="status"
            className="text-sm text-slate-600"
          >
            Showing {visibleFilings.length} of{' '}
            {allFilings.length} original records
          </p>

          <button
            type="button"
            onClick={resetFilters}
            className="min-h-11 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-brand hover:bg-slate-50"
          >
            Reset filters
          </button>

        </div>

      </div>

      {visibleFilings.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">

          <Search
            size={28}
            aria-hidden="true"
            className="mx-auto text-slate-400"
          />

          <h3 className="mt-3 font-semibold text-navy">
            No matching filings
          </h3>

          <p className="mt-2 text-sm text-slate-600">
            Try a different search or reset your filters.
          </p>

        </div>
      ) : (
        <div className="space-y-3">

          {visibleFilings.map((filing) => (
            <FilingCard
              key={filing.sourceIndex}
              filing={filing}
              relatedIssues={
                issuesBySource.get(filing.sourceIndex) ?? []
              }
            />
          ))}

        </div>
      )}

      <p className="text-xs leading-relaxed text-slate-500">
        Source record numbers refer to positions in the
        original supplied JSON, starting from 1. Filing IDs
        may repeat. Original source values are preserved
        separately from processed financial values.
      </p>

    </section>
  )
}
