export const DEFAULT_LIBRARY_TIMEZONE = 'Asia/Kolkata'

export function formatLibraryDate(
  isoString: string | null | undefined,
  timezone: string = DEFAULT_LIBRARY_TIMEZONE
): string {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '—'

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(date)
}

export function formatLibraryDateTime(
  isoString: string | null | undefined,
  timezone: string = DEFAULT_LIBRARY_TIMEZONE
): string {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '—'

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

export function formatLibraryTime(
  isoString: string | null | undefined,
  timezone: string = DEFAULT_LIBRARY_TIMEZONE
): string {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '—'

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

export function getTodayDateInTimezone(
  timezone: string = DEFAULT_LIBRARY_TIMEZONE
): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? '00'
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function zonedDateTimeToIso(
  dateStr: string,
  timeStr: string,
  timezone: string = DEFAULT_LIBRARY_TIMEZONE
): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const [hh, mm] = timeStr.split(':').map(Number)
  const targetUtc = Date.UTC(y, m - 1, d, hh, mm, 0)

  const resolveWall = (tsMs: number) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(tsMs))
    const n = (t: string) =>
      Number(parts.find((p) => p.type === t)?.value ?? '0')
    return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'))
  }

  const guess1 = targetUtc - (resolveWall(targetUtc) - targetUtc)
  const guess2 = guess1 - (resolveWall(guess1) - targetUtc)
  return new Date(guess2).toISOString()
}
