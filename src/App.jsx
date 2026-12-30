import { lazy, Suspense } from 'react'

import {
  Layers,
  LoaderCircle,
  AlertCircle,
  RefreshCw,
  FileText,
  ShieldCheck,
} from 'lucide-react'

import { useCompanyStory } from './hooks/useCompanyStory.js'
import CompanyOverview from './components/CompanyOverview.jsx'
import CompanyTimeline from './components/CompanyTimeline.jsx'
import KeyInsights from './components/KeyInsights.jsx'
import DataQualityPanel from './components/DataQualityPanel.jsx'
import FilingExplorer from './components/FilingExplorer.jsx'
import SectionNavigation from './components/SectionNavigation.jsx'

const FinancialOverview = lazy(
  () => import('./components/FinancialOverview.jsx')
)


function Header({ showNavigation }) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">

        <a
          href={showNavigation ? '#overview' : '#main-content'}
          className="flex items-center gap-3"
          aria-label="Filing Intelligence overview"
        >
          <span className="rounded-lg bg-navy p-2.5 text-white">
            <Layers size={21} aria-hidden="true" />
          </span>

          <div>
            <p className="font-bold tracking-tight text-navy">
              Filing Intelligence
            </p>

            <p className="text-xs text-slate-500">
              Company story
            </p>
          </div>
        </a>

        <span className="hidden items-center gap-2 text-xs font-medium text-slate-600 sm:flex">
          <ShieldCheck size={17} aria-hidden="true" />
          Source-based reporting
        </span>

      </div>

      {showNavigation && <SectionNavigation />}

    </header>
  )
}


function LoadingState() {
  return (
    <div
      role="status"
      className="flex min-h-[65vh] flex-col items-center justify-center gap-4 text-center"
    >
      <LoaderCircle
        size={32}
        className="animate-spin text-brand"
        aria-hidden="true"
      />

      <p className="font-semibold text-navy">
        Preparing company report
      </p>

      <p className="text-sm text-slate-500">
        Validating filings and calculating financial metrics.
      </p>
    </div>
  )
}

function ErrorState({ error, retry }) {
  return (
    <div className="flex min-h-[65vh] items-center justify-center">

      <div
        role="alert"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm"
      >
        <AlertCircle
          size={36}
          className="mx-auto text-red-700"
          aria-hidden="true"
        />

        <h1 className="mt-4 text-xl font-bold text-navy">
          Unable to prepare company report
        </h1>

        <p className="mt-3 text-sm text-slate-600">
          {error}
        </p>

        <button
          type="button"
          onClick={retry}
          className="mx-auto mt-6 flex min-h-11 items-center gap-2 rounded-lg bg-navy px-5 py-3 text-sm font-medium text-white hover:bg-brand"
        >
          <RefreshCw size={16} aria-hidden="true" />
          Try again
        </button>
      </div>

    </div>
  )
}

function EmptyState() {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
      <FileText
        size={32}
        className="mx-auto text-slate-400"
        aria-hidden="true"
      />

      <h2 className="mt-4 text-lg font-semibold text-navy">
        No filings available
      </h2>

      <p className="mt-2 text-sm text-slate-600">
        The supplied dataset contains no filing records.
        Financial information cannot be calculated.
      </p>
    </div>
  )
}

function Footer() {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-6 text-xs leading-relaxed text-slate-500 sm:px-6 lg:px-8">
        <p className="font-semibold text-slate-700">
          Filing Intelligence &middot; FileSure Take-Home Assignment
        </p>

        <p className="mt-2">
          Based on supplied filing records. Reported figures
          are not independently verified. Missing values
          have not been estimated.
        </p>
      </div>
    </footer>
  )
}

export default function App() {
  const {
    model,
    loading,
    error,
    retry,
  } = useCompanyStory()

  return (
    <div className="flex min-h-screen flex-col">

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3"
      >
        Skip to main content
      </a>

      <Header
  showNavigation={
    !loading &&
    !error &&
    Boolean(model) &&
    model.status !== 'empty'
  }
/>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
      >

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState error={error} retry={retry} />
        ) : model ? (
          <>
            <CompanyOverview model={model} />

{model.status !== 'empty' && (
  <Suspense
    fallback={
      <div
        role="status"
        className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600"
      >
        Loading financial visualisations...
      </div>
    }
  >
    <FinancialOverview model={model} />
  </Suspense>
)}

{model.status !== 'empty' && (
  <>
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">

      <CompanyTimeline model={model} />

      <KeyInsights model={model} />

    </div>

    <DataQualityPanel model={model} />

    <FilingExplorer model={model} />
  </>
)}

{model.status === 'empty' && (
  <EmptyState />
)}
          </>
        ) : null}

      </main>

      <Footer />

    </div>
  )
}
