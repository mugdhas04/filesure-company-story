
import { useEffect, useState } from 'react'

const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'financials', label: 'Financials' },
  { id: 'timeline', label: 'Company journey' },
  { id: 'insights', label: 'Insights' },
  { id: 'data-quality', label: 'Data quality' },
  { id: 'filing-explorer', label: 'Source filings' },
]

function getActiveSection() {
  const hash = window.location.hash.slice(1)

  return SECTIONS.some((section) => section.id === hash)
    ? hash
    : 'overview'
}

export default function SectionNavigation() {
  const [activeSection, setActiveSection] =
    useState(getActiveSection)

  useEffect(() => {
    function handleHashChange() {
      setActiveSection(getActiveSection())
    }

    window.addEventListener('hashchange', handleHashChange)

    return () => {
      window.removeEventListener(
        'hashchange',
        handleHashChange
      )
    }
  }, [])

  return (
    <nav
      aria-label="Company story sections"
      className="border-t border-slate-100 bg-white"
    >
      <div className="mx-auto max-w-7xl overflow-x-auto px-4 sm:px-6 lg:px-8">

        <div className="flex min-w-max items-center gap-5 sm:gap-7">

          {SECTIONS.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              onClick={() => setActiveSection(section.id)}
              aria-current={
                activeSection === section.id
                  ? 'location'
                  : undefined
              }
              className={`inline-flex min-h-12 items-center whitespace-nowrap border-b-2 px-1 text-sm font-medium transition-colors ${
                activeSection === section.id
                  ? 'border-brand text-navy'
                  : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-navy'
              }`}
            >
              {section.label}
            </a>
          ))}

        </div>

      </div>
    </nav>
  )
}
