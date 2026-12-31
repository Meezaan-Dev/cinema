const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export function formatWatchedDate(
  isoDate: string,
  style: 'short' | 'long' | 'ticket' = 'short'
): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || ''
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d || m < 1 || m > 12) return isoDate
  if (style === 'ticket') {
    return `${String(d).padStart(2, '0')} ${MONTHS_SHORT[m - 1].toUpperCase()} ${y}`
  }
  if (style === 'long') {
    return `${d} ${MONTHS_LONG[m - 1]} ${y}`
  }
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`
}

export function formatMonthYearGroup(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'Earlier'
  const [y, m] = isoDate.split('-').map(Number)
  if (!y || !m || m < 1 || m > 12) return 'Earlier'
  return `${MONTHS_LONG[m - 1]} ${y}`
}

export function getTodayIsoDate(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
