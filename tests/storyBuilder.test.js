
import { describe, it, expect } from 'vitest'
import { buildCorporateEvent } from '../src/lib/storyBuilder.js'
import { normalizeDataset } from '../src/lib/normalization.js'

function buildEvent(filing) {
  const dataset = {
    company: 'Test Company',
    filings: [filing],
  }

  const normalized = normalizeDataset(dataset)

  return buildCorporateEvent(normalized.records[0])
}

describe('Story builder validation boundaries', () => {
  it('does not restore rejected incorporation capital', () => {
    const event = buildEvent({
      id: 'TEST001',
      form: 'Incorporation',
      filed: '2020-07-11',
      financial_year: null,
      capital_inr: -500000,
      directors: ['Test Director'],
    })

    expect(event.description).not.toContain('₹')
    expect(event.description).toContain('Test Director')
  })

  it('does not restore rejected shareholder counts', () => {
    const event = buildEvent({
      id: 'TEST002',
      form: 'Annual return',
      filed: '2021-10-30',
      financial_year: '2020-21',
      shareholders: -10,
    })

    expect(event.description).not.toContain('-10')
  })

  it('does not restore rejected share allotment values', () => {
    const event = buildEvent({
      id: 'TEST003',
      form: 'Share allotment',
      filed: '2020-07-11',
      financial_year: null,
      shares: -100,
      raised_inr: -500000,
    })

    expect(event.description).not.toContain('-100')
    expect(event.description).not.toContain('₹')
  })

  it('does not derive a replacement for an invalid reported financial year', () => {
    const event = buildEvent({
      id: 'TEST004',
      form: 'Director joined',
      filed: '2020-07-11',
      financial_year: '2020-25',
      name: 'Test Director',
    })

    expect(event.financialYear).toBeNull()
  })

  it('preserves legitimate zero shareholder counts', () => {
    const event = buildEvent({
      id: 'TEST005',
      form: 'Annual return',
      filed: '2021-10-30',
      financial_year: '2020-21',
      shareholders: 0,
    })

    expect(event.description).toContain('0 shareholders')
  })

  it('preserves valid derived financial years', () => {
    const event = buildEvent({
      id: 'TEST006',
      form: 'Director joined',
      filed: '2020-07-11',
      financial_year: null,
      name: 'Test Director',
    })

    expect(event.financialYear).toBe('2020-21')
    expect(event.description).toContain('Test Director')
  })
})
