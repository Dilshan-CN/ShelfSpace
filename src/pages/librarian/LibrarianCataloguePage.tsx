import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
} from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { BookFormDialog } from '@/features/catalogue/BookFormDialog'
import {
  fetchBookCatalogueSummary,
  fetchCategories,
  setBookArchived,
  type AvailabilityFilter,
} from '@/services/catalogueService'
import type { BookCatalogueSummary } from '@/types/database'

const PAGE_SIZE = 10

export function LibrarianCataloguePage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('all')
  const [availability, setAvailability] = useState<AvailabilityFilter>('all')
  const [includeArchived, setIncludeArchived] = useState(false)
  const [page, setPage] = useState(1)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingBook, setEditingBook] = useState<BookCatalogueSummary | null>(
    null
  )
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
  })

  const catalogueQuery = useQuery({
    queryKey: [
      'librarian-catalogue',
      search,
      categoryId,
      availability,
      includeArchived,
      page,
    ],
    queryFn: () =>
      fetchBookCatalogueSummary({
        search,
        categoryId,
        availability,
        includeArchived,
        sort: 'title_asc',
        page,
        pageSize: PAGE_SIZE,
      }),
  })

  const totalCount = catalogueQuery.data?.totalCount ?? 0
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  async function handleArchiveToggle(book: BookCatalogueSummary) {
    setActionError(null)
    setActionMessage(null)
    try {
      const nextArchived = !book.archived_at
      await setBookArchived(book.id, nextArchived)
      setActionMessage(
        nextArchived
          ? `Archived "${book.title}". Historical loans remain intact.`
          : `Restored "${book.title}" to the active catalogue.`
      )
      await queryClient.invalidateQueries({ queryKey: ['librarian-catalogue'] })
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update archive status.'
      )
    }
  }

  function handleClearFilters() {
    setSearch('')
    setCategoryId('all')
    setAvailability('all')
    setIncludeArchived(false)
    setPage(1)
  }

  return (
    <AppShell
      title="Catalogue & Copies"
      primaryAction={
        <Button
          size="sm"
          onClick={() => {
            setEditingBook(null)
            setDialogOpen(true)
          }}
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} />
          Add Book
        </Button>
      }
    >
      <div className="space-y-5">
        {actionMessage ? (
          <div
            role="status"
            className="rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs text-[#065F46]"
          >
            {actionMessage}
          </div>
        ) : null}

        {actionError ? (
          <ErrorState
            title="Action could not be completed"
            message={actionError}
          />
        ) : null}

        {/* Filter bar */}
        <Card>
          <CardContent className="p-4">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="relative md:col-span-5">
                <Search
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]"
                  strokeWidth={1.75}
                />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder="Search by title, author, or ISBN..."
                  className="pl-9"
                  aria-label="Search books"
                />
              </div>

              <div className="md:col-span-3">
                <Select
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value)
                    setPage(1)
                  }}
                  aria-label="Filter by category"
                >
                  <option value="all">All categories</option>
                  {(categoriesQuery.data ?? []).map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select
                  value={availability}
                  onChange={(e) => {
                    setAvailability(e.target.value as AvailabilityFilter)
                    setPage(1)
                  }}
                  aria-label="Filter by availability"
                >
                  <option value="all">All availability</option>
                  <option value="available">Available copies</option>
                  <option value="unavailable">None available</option>
                </Select>
              </div>

              <div className="flex items-center justify-between gap-2 md:col-span-2 md:justify-end">
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[#4B5563]">
                  <input
                    type="checkbox"
                    checked={includeArchived}
                    onChange={(e) => {
                      setIncludeArchived(e.target.checked)
                      setPage(1)
                    }}
                    className="h-3.5 w-3.5 rounded border-[#D1D5DB] accent-[#1E3A5F]"
                  />
                  Archived
                </label>
                {(search ||
                  categoryId !== 'all' ||
                  availability !== 'all' ||
                  includeArchived) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleClearFilters}
                  >
                    Reset
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {catalogueQuery.isLoading ? (
          <DashboardSkeleton />
        ) : catalogueQuery.isError ? (
          <ErrorState
            message={
              catalogueQuery.error instanceof Error
                ? catalogueQuery.error.message
                : 'Unable to load catalogue.'
            }
            onRetry={() => void catalogueQuery.refetch()}
          />
        ) : (catalogueQuery.data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No matching titles found"
            description="Register a new bibliographic title or clear your search and category filters."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setEditingBook(null)
                  setDialogOpen(true)
                }}
              >
                Add Book Title
              </Button>
            }
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                    <tr>
                      <th className="px-5 py-3">Title &amp; Authors</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">ISBN-13</th>
                      <th className="px-4 py-3 text-right">Available</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {catalogueQuery.data!.items.map((book) => (
                      <tr
                        key={book.id}
                        className="transition-colors hover:bg-[#FAF9F6]"
                      >
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <Link
                              to={`/librarian/books/${book.id}`}
                              className="font-medium text-[#1E3A5F] hover:underline"
                            >
                              {book.title}
                            </Link>
                            {book.archived_at ? (
                              <StatusBadge
                                tone="maintenance"
                                label="Archived"
                              />
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-[#6B7280]">
                            {book.author_names_text || 'Author not listed'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#4B5563]">
                          {book.category_name ?? 'Uncategorized'}
                        </td>
                        <td className="tabular-mono px-4 py-3 text-xs text-[#374151]">
                          {book.isbn13 ?? book.isbn10 ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <StatusBadge
                            tone={
                              book.available_copies > 0
                                ? 'available'
                                : 'on_loan'
                            }
                            label={`${book.available_copies}`}
                            mono
                          />
                        </td>
                        <td className="tabular-mono px-4 py-3 text-right text-xs font-medium text-[#111827]">
                          {book.total_copies}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button asChild variant="outline" size="sm">
                              <Link to={`/librarian/books/${book.id}`}>
                                Copies
                              </Link>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`Edit ${book.title}`}
                              onClick={() => {
                                setEditingBook(book)
                                setDialogOpen(true)
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={
                                book.archived_at
                                  ? `Restore ${book.title}`
                                  : `Archive ${book.title}`
                              }
                              onClick={() => void handleArchiveToggle(book)}
                            >
                              {book.archived_at ? (
                                <ArchiveRestore
                                  className="h-3.5 w-3.5"
                                  strokeWidth={1.75}
                                />
                              ) : (
                                <Archive
                                  className="h-3.5 w-3.5"
                                  strokeWidth={1.75}
                                />
                              )}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile stacked cards */}
              <div className="divide-y divide-[#E5E7EB] md:hidden">
                {catalogueQuery.data!.items.map((book) => (
                  <div key={book.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={`/librarian/books/${book.id}`}
                          className="font-medium text-[#1E3A5F] hover:underline"
                        >
                          {book.title}
                        </Link>
                        <p className="mt-0.5 text-xs text-[#6B7280]">
                          {book.author_names_text || 'Author not listed'}
                        </p>
                      </div>
                      <StatusBadge
                        tone={
                          book.available_copies > 0 ? 'available' : 'on_loan'
                        }
                        label={`${book.available_copies}/${book.total_copies}`}
                        mono
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563]">
                      <span>{book.category_name ?? 'Uncategorized'}</span>
                      <span className="tabular-mono">
                        {book.isbn13 ?? book.isbn10 ?? 'No ISBN'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <Button asChild variant="outline" size="sm">
                        <Link to={`/librarian/books/${book.id}`}>
                          Manage Copies
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingBook(book)
                          setDialogOpen(true)
                        }}
                      >
                        Edit
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] px-5 py-3 text-xs text-[#6B7280]">
                <span>
                  Showing page{' '}
                  <span className="tabular-mono font-medium text-[#111827]">
                    {page}
                  </span>{' '}
                  of{' '}
                  <span className="tabular-mono font-medium text-[#111827]">
                    {totalPages}
                  </span>{' '}
                  (
                  <span className="tabular-mono">{totalCount}</span> titles)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <BookFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        categories={categoriesQuery.data ?? []}
        initialBook={editingBook}
        onSaved={() => {
          setActionMessage(
            editingBook
              ? 'Updated bibliographic record.'
              : 'Registered new book title in the catalogue.'
          )
          void queryClient.invalidateQueries({
            queryKey: ['librarian-catalogue'],
          })
        }}
      />
    </AppShell>
  )
}
