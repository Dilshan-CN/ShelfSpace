export interface OpenLibraryAutofillResult {
  title: string
  subtitle: string
  authors: string[]
  publisher: string
  publicationYear: string
  edition: string
  language: string
  isbn10: string
  isbn13: string
  description: string
  subjects: string[]
}

const isbnLookupCache = new Map<string, OpenLibraryAutofillResult>()

function cleanIsbnInput(raw: string): string {
  return raw.replace(/[^0-9Xx]/g, '').toUpperCase()
}

function mapLanguageCode(rawKey?: string): string {
  if (!rawKey) return 'English'
  const code = rawKey.split('/').pop()?.toLowerCase()
  switch (code) {
    case 'eng':
    case 'en':
      return 'English'
    case 'hin':
    case 'hi':
      return 'Hindi'
    case 'fra':
    case 'fre':
      return 'French'
    case 'deu':
    case 'ger':
      return 'German'
    case 'spa':
      return 'Spanish'
    default:
      return 'English'
  }
}

function extractPublishYear(raw?: string): string {
  if (!raw) return ''
  const match = raw.match(/\b(1[0-9]{3}|20[0-9]{2}|2100)\b/)
  return match ? match[1] : ''
}

function extractDescription(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim()
  if (raw && typeof raw === 'object' && 'value' in raw) {
    const val = (raw as { value?: unknown }).value
    if (typeof val === 'string') return val.trim()
  }
  return ''
}

async function fetchAuthorName(
  authorKey: string,
  signal: AbortSignal
): Promise<string | null> {
  try {
    const res = await fetch(`https://openlibrary.org${authorKey}.json`, {
      signal,
    })
    if (!res.ok) return null
    const data = (await res.json()) as { name?: unknown }
    return typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : null
  } catch {
    return null
  }
}

export async function lookupBookByIsbn(
  rawIsbn: string
): Promise<OpenLibraryAutofillResult> {
  const cleanIsbn = cleanIsbnInput(rawIsbn)
  if (cleanIsbn.length !== 10 && cleanIsbn.length !== 13) {
    throw new Error('Enter a valid 10-digit or 13-digit ISBN before fetching.')
  }

  const cached = isbnLookupCache.get(cleanIsbn)
  if (cached) {
    return cached
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 6500)

  try {
    const response = await fetch(
      `https://openlibrary.org/isbn/${cleanIsbn}.json`,
      { signal: controller.signal }
    )

    if (response.status === 404) {
      throw new Error(
        `No matching Open Library edition was found for ISBN ${cleanIsbn}. You can enter metadata manually.`
      )
    }

    if (!response.ok) {
      throw new Error(
        `Open Library returned HTTP ${response.status}. You can enter metadata manually.`
      )
    }

    const editionData = (await response.json()) as {
      title?: string
      subtitle?: string
      publishers?: string[]
      publish_date?: string
      edition_name?: string
      isbn_10?: string[]
      isbn_13?: string[]
      languages?: Array<{ key?: string }>
      authors?: Array<{ key?: string }>
      by_statement?: string
      description?: unknown
      subjects?: string[]
    }

    let authors: string[] = []
    const authorKeys = (editionData.authors ?? [])
      .map((a) => a.key)
      .filter((k): k is string => typeof k === 'string' && k.startsWith('/authors/'))
      .slice(0, 5)

    if (authorKeys.length > 0) {
      const resolved = await Promise.all(
        authorKeys.map((k) => fetchAuthorName(k, controller.signal))
      )
      authors = resolved.filter((name): name is string => Boolean(name))
    }

    if (authors.length === 0 && typeof editionData.by_statement === 'string') {
      authors = editionData.by_statement
        .replace(/^by\s+/i, '')
        .split(/[,;&]/)
        .map((s) => s.trim())
        .filter(Boolean)
    }

    const result: OpenLibraryAutofillResult = {
      title: editionData.title?.trim() ?? '',
      subtitle: editionData.subtitle?.trim() ?? '',
      authors,
      publisher: editionData.publishers?.[0]?.trim() ?? '',
      publicationYear: extractPublishYear(editionData.publish_date),
      edition: editionData.edition_name?.trim() ?? '',
      language: mapLanguageCode(editionData.languages?.[0]?.key),
      isbn10:
        editionData.isbn_10?.[0]?.trim() ||
        (cleanIsbn.length === 10 ? cleanIsbn : ''),
      isbn13:
        editionData.isbn_13?.[0]?.trim() ||
        (cleanIsbn.length === 13 ? cleanIsbn : ''),
      description: extractDescription(editionData.description),
      subjects: Array.isArray(editionData.subjects)
        ? editionData.subjects
            .slice(0, 5)
            .map((s) => String(s).trim().toLowerCase())
            .filter(Boolean)
        : [],
    }

    isbnLookupCache.set(cleanIsbn, result)
    return result
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        'Open Library lookup timed out. Check your connection or enter metadata manually.'
      )
    }
    if (err instanceof Error) {
      throw err
    }
    throw new Error('Unable to fetch metadata from Open Library.')
  } finally {
    clearTimeout(timeoutId)
  }
}
