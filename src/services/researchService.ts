import { getSupabaseClient } from '@/lib/supabase'
import type {
  ReadingList,
  ReadingListItemDetail,
  ReadingProgressStatus,
} from '@/types/database'

export async function fetchMyReadingLists(
  ownerId: string
): Promise<ReadingList[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('reading_lists')
    .select('*')
    .eq('owner_id', ownerId)
    .order('updated_at', { ascending: false })

  if (error) {
    throw new Error('Unable to load your reading lists.')
  }

  return (data ?? []) as ReadingList[]
}

export async function createReadingList(
  ownerId: string,
  name: string,
  description?: string | null
): Promise<ReadingList> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('reading_lists')
    .insert({
      owner_id: ownerId,
      name: name.trim(),
      description: description?.trim() || null,
    })
    .select('*')
    .single()

  if (error || !data) {
    throw new Error(error?.message || 'Unable to create reading list.')
  }

  return data as ReadingList
}

export async function renameReadingList(
  listId: string,
  name: string,
  description?: string | null
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('reading_lists')
    .update({
      name: name.trim(),
      description: description?.trim() || null,
    })
    .eq('id', listId)

  if (error) {
    throw new Error(error.message || 'Unable to update reading list.')
  }
}

export async function deleteReadingList(listId: string): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('reading_lists')
    .delete()
    .eq('id', listId)

  if (error) {
    throw new Error(error.message || 'Unable to delete reading list.')
  }
}

interface RawBookRow {
  id: string
  title: string
  subtitle: string | null
  publisher: string | null
  publication_year: number | null
  edition: string | null
  isbn13: string | null
  category: { name: string } | null
  book_authors: Array<{ author: { name: string } | null }> | null
}

interface RawListItemRow {
  id: string
  reading_list_id: string
  book_id: string | null
  digital_resource_id: string | null
  status: ReadingProgressStatus
  progress_value: number | null
  progress_unit: 'percent' | 'pages' | null
  notes: string | null
  added_at: string
  book: RawBookRow | null
  digital_resource: {
    id: string
    title: string
    resource_type: 'pdf' | 'external_link' | 'epub'
    external_url: string | null
    license_note: string | null
    created_at: string
  } | null
}

export async function fetchReadingListItems(
  readingListId: string
): Promise<ReadingListItemDetail[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('reading_list_items')
    .select(
      'id, reading_list_id, book_id, digital_resource_id, status, progress_value, progress_unit, notes, added_at, book:books(id, title, subtitle, publisher, publication_year, edition, isbn13, category:categories(name), book_authors(author:authors(name))), digital_resource:digital_resources(id, title, resource_type, external_url, license_note, created_at)'
    )
    .eq('reading_list_id', readingListId)
    .order('added_at', { ascending: false })

  if (error) {
    throw new Error('Unable to load reading list items.')
  }

  const rows = (data ?? []) as unknown as RawListItemRow[]
  return rows.map((row) => ({
    id: row.id,
    reading_list_id: row.reading_list_id,
    book_id: row.book_id,
    digital_resource_id: row.digital_resource_id,
    status: row.status,
    progress_value: row.progress_value,
    progress_unit: row.progress_unit,
    notes: row.notes,
    added_at: row.added_at,
    book: row.book
      ? {
          id: row.book.id,
          title: row.book.title,
          subtitle: row.book.subtitle,
          publisher: row.book.publisher,
          publication_year: row.book.publication_year,
          edition: row.book.edition,
          isbn13: row.book.isbn13,
          category_name: row.book.category?.name ?? null,
          author_names: (row.book.book_authors ?? [])
            .map((ba) => ba.author?.name ?? '')
            .filter(Boolean)
            .sort((a, b) => a.localeCompare(b)),
        }
      : null,
    digital_resource: row.digital_resource,
  }))
}

export async function addBookToReadingList(
  readingListId: string,
  bookId: string
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase.from('reading_list_items').insert({
    reading_list_id: readingListId,
    book_id: bookId,
    status: 'want_to_read',
  })

  if (error) {
    if (error.code === '23505') {
      throw new Error('This book is already saved in that reading list.')
    }
    throw new Error(error.message || 'Unable to save book to reading list.')
  }
}

export async function addDigitalResourceToReadingList(
  readingListId: string,
  digitalResourceId: string
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase.from('reading_list_items').insert({
    reading_list_id: readingListId,
    digital_resource_id: digitalResourceId,
    status: 'want_to_read',
  })

  if (error) {
    if (error.code === '23505') {
      throw new Error(
        'This digital resource is already saved in that reading list.'
      )
    }
    throw new Error(
      error.message || 'Unable to save digital resource to reading list.'
    )
  }
}

export async function updateReadingListItem(
  itemId: string,
  patch: {
    status: ReadingProgressStatus
    progress_value: number | null
    progress_unit: 'percent' | 'pages' | null
    notes: string | null
  }
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('reading_list_items')
    .update({
      status: patch.status,
      progress_value: patch.progress_value,
      progress_unit: patch.progress_value !== null ? patch.progress_unit : null,
      notes: patch.notes?.trim() || null,
    })
    .eq('id', itemId)

  if (error) {
    throw new Error(error.message || 'Unable to update reading progress.')
  }
}

export async function removeReadingListItem(itemId: string): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('reading_list_items')
    .delete()
    .eq('id', itemId)

  if (error) {
    throw new Error(error.message || 'Unable to remove item from reading list.')
  }
}
