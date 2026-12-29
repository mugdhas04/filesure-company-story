
import { useEffect, useState } from 'react'
import { processFilings } from '../lib/processFilings.js'

export function useCompanyStory() {
  const [model, setModel] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function loadCompany() {
      setLoading(true)
      setError(null)
      setModel(null)

      try {
        const response = await fetch(
          `${import.meta.env.BASE_URL}data/filings.json`,
          { signal: controller.signal }
        )

        if (!response.ok) {
          throw new Error(
            `Unable to load filings (${response.status}).`
          )
        }

        const dataset = await response.json()
        const result = processFilings(dataset)

        if (result.isFatal) {
          throw new Error(
            result.error || 'Unable to process filings.'
          )
        }

        if (!controller.signal.aborted) {
          setModel(result)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : 'An unexpected error occurred.'
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadCompany()

    return () => controller.abort()
  }, [attempt])

  function retry() {
    setAttempt((previous) => previous + 1)
  }

  return {
    model,
    loading,
    error,
    retry,
  }
}
