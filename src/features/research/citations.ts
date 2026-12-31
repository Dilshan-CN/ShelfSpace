import type { ReadingListItemDetail } from '@/types/database'

export type CitationStyle = 'apa' | 'mla'

export interface FormattedCitation {
  itemId: string
  title: string
  citationText: string
  missingFields: string[]
}

function formatApaAuthors(authors: string[]): string {
  if (authors.length === 0) return ''
  const formatted = authors.map((fullName) => {
    const parts = fullName.trim().split(/\s+/)
    if (parts.length <= 1) return fullName.trim()
    const last = parts[parts.length - 1]
    const initials = parts
      .slice(0, -1)
      .map((p) => `${p.charAt(0).toUpperCase()}.`)
      .join(' ')
    return `${last}, ${initials}`
  })

  if (formatted.length === 1) return formatted[0]
  if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`
  return `${formatted.slice(0, -1).join(', ')}, & ${formatted[formatted.length - 1]}`
}

function formatMlaAuthors(authors: string[]): string {
  if (authors.length === 0) return ''
  const firstParts = authors[0].trim().split(/\s+/)
  const firstFormatted =
    firstParts.length > 1
      ? `${firstParts[firstParts.length - 1]}, ${firstParts.slice(0, -1).join(' ')}`
      : authors[0].trim()

  if (authors.length === 1) return `${firstFormatted}.`
  if (authors.length === 2) return `${firstFormatted}, and ${authors[1].trim()}.`
  return `${firstFormatted}, et al.`
}

export function formatReadingListItemCitation(
  item: ReadingListItemDetail,
  style: CitationStyle
): FormattedCitation {
  if (item.book) {
    const b = item.book
    const missingFields: string[] = []
    if (b.author_names.length === 0) missingFields.push('Author(s)')
    if (!b.publication_year) missingFields.push('Publication year')
    if (!b.publisher) missingFields.push('Publisher')

    const fullTitle = b.subtitle ? `${b.title}: ${b.subtitle}` : b.title

    if (style === 'apa') {
      const segments: string[] = []
      if (b.author_names.length > 0) {
        segments.push(formatApaAuthors(b.author_names))
      }
      if (b.publication_year) {
        segments.push(`(${b.publication_year}).`)
      }
      const editionPart = b.edition ? ` (${b.edition})` : ''
      segments.push(`${fullTitle}${editionPart}.`)
      if (b.publisher) {
        segments.push(`${b.publisher}.`)
      }
      return {
        itemId: item.id,
        title: b.title,
        citationText: segments.join(' ').replace(/\s+/g, ' ').trim(),
        missingFields,
      }
    }

    // MLA formatting using persisted fields only
    const mlaSegments: string[] = []
    if (b.author_names.length > 0) {
      mlaSegments.push(formatMlaAuthors(b.author_names))
    }
    mlaSegments.push(`${fullTitle}.`)
    if (b.edition) {
      mlaSegments.push(`${b.edition},`)
    }
    if (b.publisher) {
      mlaSegments.push(
        b.publication_year
          ? `${b.publisher}, ${b.publication_year}.`
          : `${b.publisher}.`
      )
    } else if (b.publication_year) {
      mlaSegments.push(`${b.publication_year}.`)
    }

    return {
      itemId: item.id,
      title: b.title,
      citationText: mlaSegments.join(' ').replace(/\s+/g, ' ').trim(),
      missingFields,
    }
  }

  if (item.digital_resource) {
    const dr = item.digital_resource
    const missingFields: string[] = [
      'Author / Creator (not stored separately in digital_resources)',
      'Publication date',
    ]
    if (!dr.external_url) {
      missingFields.push('Public URL (institutional private PDF)')
    }

    if (style === 'apa') {
      const parts = [`${dr.title}.`]
      if (dr.external_url) {
        parts.push(dr.external_url)
      }
      return {
        itemId: item.id,
        title: dr.title,
        citationText: parts.join(' '),
        missingFields,
      }
    }

    const mlaParts = [`"${dr.title}."`]
    if (dr.external_url) {
      mlaParts.push(`${dr.external_url}.`)
    }
    return {
      itemId: item.id,
      title: dr.title,
      citationText: mlaParts.join(' '),
      missingFields,
    }
  }

  return {
    itemId: item.id,
    title: 'Unknown resource',
    citationText: 'Resource metadata unavailable.',
    missingFields: ['All bibliographic fields'],
  }
}
