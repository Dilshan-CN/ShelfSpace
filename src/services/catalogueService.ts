import { getSupabaseClient } from '@/lib/supabase'
import type {
  BookCatalogueSummary,
  BookCopyWithShelf,
  Category,
  CopyCondition,
  CopyStatus,
  Shelf,
} from '@/types/database'

export type CatalogueSort = 'title_asc' | 'title_desc' | 'newest' | 'availability'
export type AvailabilityFilter = 'all' | 'available' | 'unavailable'

export interface CatalogueQueryParams {
  search?: string
  categoryId?: string
  availability?: AvailabilityFilter
  language?: string
  includeArchived?: boolean
  sort?: CatalogueSort
  page?: number
  pageSize?: number
}

export interface CataloguePageResult {
  items: BookCatalogueSummary[]
  totalCount: number
  page: number
  pageSize: number
}

export interface UpsertBookInput {
  id?: string
  title: string
  subtitle?: string | null
  description?: string | null
  isbn10?: string | null
  isbn13?: string | null
  publisher?: string | null
  publication_year?: number | null
  edition?: string | null
  language: string
  category_id?: string | null
  tags: string[]
  authors: string[]
  metadata_source?: string
}

export interface CopyInput {
  book_id: string
  accession_number: string
  shelf_id?: string | null
  status: CopyStatus
  condition: CopyCondition
  acquired_at?: string | null
  notes?: string | null
}

function sanitizePostgrestFilterTerm(raw: string): string {
  return raw.replace(/[,().%]/g, ' ').trim()
}

export async function fetchBookCatalogueSummary(
  params: CatalogueQueryParams
): Promise<CataloguePageResult> {
  const supabase = getSupabaseClient()
  const page = Math.max(1, params.page ?? 1)
  const pageSize = Math.max(1, Math.min(50, params.pageSize ?? 12))
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('book_catalogue_summary')
    .select('*', { count: 'exact' })

  if (!params.includeArchived) {
    query = query.is('archived_at', null)
  }

  if (params.categoryId && params.categoryId !== 'all') {
    query = query.eq('category_id', params.categoryId)
  }

  if (params.language && params.language !== 'all') {
    query = query.eq('language', params.language)
  }

  if (params.availability === 'available') {
    query = query.gt('available_copies', 0)
  } else if (params.availability === 'unavailable') {
    query = query.eq('available_copies', 0)
  }

  const cleanSearch = sanitizePostgrestFilterTerm(params.search ?? '')
  if (cleanSearch.length > 0) {
    const pattern = `%${cleanSearch}%`
    query = query.or(
      `title.ilike.${pattern},subtitle.ilike.${pattern},author_names_text.ilike.${pattern},isbn10.ilike.${pattern},isbn13.ilike.${pattern}`
    )
  }

  switch (params.sort) {
    case 'title_desc':
      query = query.order('title', { ascending: false })
      break
    case 'newest':
      query = query
        .order('publication_year', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
      break
    case 'availability':
      query = query
        .order('available_copies', { ascending: false })
        .order('title', { ascending: true })
      break
    case 'title_asc':
    default:
      query = query.order('title', { ascending: true })
      break
  }

  const { data, error, count } = await query.range(from, to)

  if (error) {
    throw new Error('Unable to load the book catalogue from the database.')
  }

  return {
    items: (data ?? []) as BookCatalogueSummary[],
    totalCount: count ?? 0,
    page,
    pageSize,
  }
}

export async function fetchBookDetail(
  bookId: string
): Promise<BookCatalogueSummary | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('book_catalogue_summary')
    .select('*')
    .eq('id', bookId)
    .maybeSingle()

  if (error) {
    throw new Error('Unable to load bibliographic record.')
  }

  return (data as BookCatalogueSummary | null) ?? null
}

export async function fetchBookCopies(
  bookId: string
): Promise<BookCopyWithShelf[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('book_copies')
    .select(
      'id, book_id, accession_number, qr_token, shelf_id, status, condition, acquired_at, notes, created_at, updated_at, shelf:shelves(id, site_name, floor_label, section_code, section_name, rack_code, shelf_code, display_label, map_x, map_y, map_floor_id)'
    )
    .eq('book_id', bookId)
    .order('accession_number', { ascending: true })

  if (error) {
    throw new Error('Unable to load physical copies for this title.')
  }

  return (data ?? []) as unknown as BookCopyWithShelf[]
}

export async function fetchCategories(): Promise<Category[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('name', { ascending: true })

  if (error) {
    throw new Error('Unable to load categories.')
  }

  return (data ?? []) as Category[]
}

export async function fetchCatalogueLanguages(): Promise<string[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('books')
    .select('language')
    .is('archived_at', null)

  if (error) {
    throw new Error('Unable to load catalogue languages.')
  }

  const unique = new Set<string>(
    (data ?? [])
      .map((row) => String(row.language ?? '').trim())
      .filter((lang) => lang.length > 0)
  )
  return Array.from(unique).sort((a, b) => a.localeCompare(b))
}

export async function fetchShelves(): Promise<Shelf[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('shelves')
    .select('*')
    .eq('active', true)
    .order('floor_label', { ascending: true })
    .order('display_label', { ascending: true })

  if (error) {
    throw new Error('Unable to load active shelf locations.')
  }

  return (data ?? []) as Shelf[]
}

async function resolveAuthorIds(authorNames: string[]): Promise<string[]> {
  const supabase = getSupabaseClient()
  const cleaned = Array.from(
    new Set(authorNames.map((n) => n.trim()).filter((n) => n.length > 0))
  )

  const ids: string[] = []
  for (const name of cleaned) {
    const { data: existing, error: lookupError } = await supabase
      .from('authors')
      .select('id, name')
      .ilike('name', name)
      .limit(1)

    if (lookupError) {
      throw new Error(`Unable to look up author "${name}".`)
    }

    if (existing && existing.length > 0) {
      ids.push(existing[0].id as string)
      continue
    }

    const { data: inserted, error: insertError } = await supabase
      .from('authors')
      .insert({ name })
      .select('id')
      .single()

    if (insertError || !inserted) {
      throw new Error(`Unable to save author "${name}".`)
    }

    ids.push(inserted.id as string)
  }

  return ids
}

export async function upsertBook(input: UpsertBookInput): Promise<string> {
  const supabase = getSupabaseClient()

  const payload = {
    title: input.title.trim(),
    subtitle: input.subtitle?.trim() || null,
    description: input.description?.trim() || null,
    isbn10: input.isbn10?.replace(/[-\s]/g, '').trim() || null,
    isbn13: input.isbn13?.replace(/[-\s]/g, '').trim() || null,
    publisher: input.publisher?.trim() || null,
    publication_year: input.publication_year ?? null,
    edition: input.edition?.trim() || null,
    language: input.language.trim() || 'English',
    category_id: input.category_id || null,
    tags: input.tags,
    metadata_source: input.metadata_source || 'manual',
  }

  let bookId = input.id

  if (bookId) {
    const { error } = await supabase
      .from('books')
      .update(payload)
      .eq('id', bookId)

    if (error) {
      throw new Error('Unable to update bibliographic record.')
    }
  } else {
    const { data, error } = await supabase
      .from('books')
      .insert(payload)
      .select('id')
      .single()

    if (error || !data) {
      throw new Error('Unable to create book title.')
    }
    bookId = data.id as string
  }

  const authorIds = await resolveAuthorIds(input.authors)

  const { error: deleteLinksError } = await supabase
    .from('book_authors')
    .delete()
    .eq('book_id', bookId)

  if (deleteLinksError) {
    throw new Error('Unable to update author associations.')
  }

  if (authorIds.length > 0) {
    const { error: linkError } = await supabase
      .from('book_authors')
      .insert(authorIds.map((author_id) => ({ book_id: bookId!, author_id })))

    if (linkError) {
      throw new Error('Unable to save book author links.')
    }
  }

  return bookId
}

export async function setBookArchived(
  bookId: string,
  archived: boolean
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('books')
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq('id', bookId)

  if (error) {
    throw new Error(
      archived ? 'Unable to archive book title.' : 'Unable to restore book title.'
    )
  }
}

export async function createBookCopy(input: CopyInput): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase.from('book_copies').insert({
    book_id: input.book_id,
    accession_number: input.accession_number.trim().toUpperCase(),
    shelf_id: input.shelf_id || null,
    status: input.status,
    condition: input.condition,
    acquired_at: input.acquired_at || null,
    notes: input.notes?.trim() || null,
  })

  if (error) {
    if (error.code === '23505') {
      throw new Error(
        `Accession number "${input.accession_number.trim().toUpperCase()}" already exists.`
      )
    }
    throw new Error('Unable to register physical copy.')
  }
}

export async function updateBookCopy(
  copyId: string,
  input: Omit<CopyInput, 'book_id'>
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('book_copies')
    .update({
      accession_number: input.accession_number.trim().toUpperCase(),
      shelf_id: input.shelf_id || null,
      status: input.status,
      condition: input.condition,
      acquired_at: input.acquired_at || null,
      notes: input.notes?.trim() || null,
    })
    .eq('id', copyId)

  if (error) {
    if (error.code === '23505') {
      throw new Error(
        `Accession number "${input.accession_number.trim().toUpperCase()}" is already assigned to another copy.`
      )
    }
    throw new Error('Unable to update physical copy details.')
  }
}

export async function deleteBookCopy(copyId: string): Promise<void> {
  const supabase = getSupabaseClient()

  const { count: activeLoansCount, error: loanCheckError } = await supabase
    .from('loans')
    .select('*', { count: 'exact', head: true })
    .eq('copy_id', copyId)
    .eq('status', 'active')

  if (loanCheckError) {
    throw new Error('Unable to verify active loan status before deleting copy.')
  }

  if ((activeLoansCount ?? 0) > 0) {
    throw new Error(
      'Cannot delete a physical copy while it has an active loan. Return the book first or mark it withdrawn.'
    )
  }

  const { error } = await supabase.from('book_copies').delete().eq('id', copyId)

  if (error) {
    if (error.code === '23503') {
      throw new Error(
        'This copy has historical circulation records and cannot be deleted. Change its status to Withdrawn instead.'
      )
    }
    throw new Error('Unable to delete physical copy.')
  }
}
