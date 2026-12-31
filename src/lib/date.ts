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
