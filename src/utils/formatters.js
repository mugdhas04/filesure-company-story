
const numberFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 2,
})

export function formatNumber(value) {
  return Number.isFinite(value)
    ? numberFormatter.format(value)
    : 'Unavailable'
}

export function formatCurrency(value) {
  if (!Number.isFinite(value)) {
    return 'Unavailable'
  }

  const absolute = Math.abs(value)
  const sign = value < 0 ? '−' : ''

  if (absolute >= 10000000) {
    return `${sign}₹${formatNumber(absolute / 10000000)} Cr`
  }

  if (absolute >= 100000) {
    return `${sign}₹${formatNumber(absolute / 100000)} L`
  }

  return `${sign}₹${formatNumber(absolute)}`
}

export function formatPercent(value, signed = false) {
  if (!Number.isFinite(value)) {
    return 'Unavailable'
  }

  const prefix = signed && value > 0 ? '+' : ''

  return `${prefix}${formatNumber(value)}%`
}

export function formatLakhs(value) {
  return Number.isFinite(value)
    ? `₹${formatNumber(value)} L`
    : 'Unavailable'
}

export function formatDate(value) {
  if (typeof value !== 'string') {
    return 'Date unavailable'
  }

  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})$/
  )

  if (!match) return 'Date unavailable'

  const [, year, month, day] = match

  const months = [
    'Jan', 'Feb', 'Mar', 'Apr',
    'May', 'Jun', 'Jul', 'Aug',
    'Sep', 'Oct', 'Nov', 'Dec',
  ]

  const monthName = months[Number(month) - 1]

  if (!monthName) return 'Date unavailable'

  return `${Number(day)} ${monthName} ${year}`
}
