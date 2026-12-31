import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { BookOpen, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import {
  fetchBookCatalogueSummary,
  fetchCatalogueLanguages,
  fetchCategories,
  type AvailabilityFilter,
  type CatalogueSort,
} from '@/services/catalogueService'

const PAGE_SIZE = 12

export function StudentCataloguePage() {
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('all')
  const [availability, setAvailability] = useState<AvailabilityFilter>('all')
  const [language, setLanguage] = useState('all')
  const [sort, setSort] = useState<CatalogueSort>('title_asc')
  const [page, setPage] = useState(1)

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
  })

  const languagesQuery = useQuery({
    queryKey: ['catalogue-languages'],
    queryFn: fetchCatalogueLanguages,
  })

  const catalogueQuery = useQuery({
    queryKey: [
      'student-catalogue',
      search,
      categoryId,
      availability,
      language,
      sort,
      page,
    ],
    queryFn: () =>
      fetchBookCatalogueSummary({
        search,
        categoryId,
        availability,
        language,
        includeArchived: false,
        sort,
        page,
        pageSize: PAGE_SIZE,
      }),
  })

  const totalCount = catalogueQuery.data?.totalCount ?? 0
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  function handleClear() {
    setSearch('')
    setCategoryId('all')
    setAvailability('all')
    setLanguage('all')
    setSort('title_asc')
    setPage(1)
  }

  return (
    <AppShell
      title="Explore Catalogue"
      primaryAction={
        <Button asChild variant="outline" size="sm">
          <Link to="/student/loans">My Loans</Link>
        </Button>
      }
    >
      <div className="space-y-6">
        <Card>
          <CardContent className="p-4">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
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
                  placeholder="Search title, author, or ISBN..."
                  className="pl-9"
                  aria-label="Search catalogue"
                />
              </div>

              <div className="md:col-span-2">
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
                  <option value="all">All status</option>
                  <option value="available">Available now</option>
                  <option value="unavailable">Checked out</option>
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select
                  value={language}
                  onChange={(e) => {
                    setLanguage(e.target.value)
                    setPage(1)
                  }}
                  aria-label="Filter by language"
                >
                  <option value="all">All languages</option>
                  {(languagesQuery.data ?? ['English']).map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as CatalogueSort)
                    setPage(1)
                  }}
                  aria-label="Sort books"
                >
                  <option value="title_asc">Sort: Title (A–Z)</option>
                  <option value="title_desc">Sort: Title (Z–A)</option>
                  <option value="newest">Sort: Newest edition</option>
                  <option value="availability">Sort: Most available</option>
                </Select>
              </div>
            </div>

            {(search ||
              categoryId !== 'all' ||
              availability !== 'all' ||
              language !== 'all') && (
              <div className="mt-3 flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-xs text-[#6B7280]">
                <span>
                  Filtered results:{' '}
                  <span className="tabular-mono font-medium text-[#111827]">
                    {totalCount}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClear}
                >
                  Clear all filters
                </Button>
              </div>
            )}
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
            title="No books match your search"
            description="Try a different title, author name, ISBN, or reset your active filters."
            action={
              <Button type="button" variant="outline" size="sm" onClick={handleClear}>
                Reset filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {catalogueQuery.data!.items.map((book) => (
                <Card key={book.id} className="flex flex-col justify-between">
                  <CardHeader className="space-y-2 pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-medium uppercase tracking-wide text-[#6B7280]">
                        {book.category_name ?? 'General'}
                      </span>
                      <StatusBadge
                        tone={
                          book.available_copies > 0 ? 'available' : 'on_loan'
                        }
                        label={
                          book.available_copies > 0
                            ? `${book.available_copies} available`
                            : '0 available'
                        }
                        mono
                      />
                    </div>
                    <h2 className="font-editorial text-lg font-semibold leading-snug text-[#111827]">
                      <Link
                        to={`/student/books/${book.id}`}
                        className="hover:text-[#1E3A5F] hover:underline"
                      >
                        {book.title}
                      </Link>
                    </h2>
                    <p className="text-xs text-[#4B5563]">
                      {book.author_names_text || 'Author not listed'}
                    </p>
                  </CardHeader>

                  <CardContent className="space-y-3 pt-1">
                    {book.description ? (
                      <p className="line-clamp-2 text-xs leading-relaxed text-[#6B7280]">
                        {book.description}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6B7280]">
                      {book.publication_year ? (
                        <span className="tabular-mono">
                          {book.publication_year}
                        </span>
                      ) : null}
                      {book.isbn13 ? (
                        <span className="tabular-mono">
                          ISBN {book.isbn13}
                        </span>
                      ) : null}
                    </div>
                  </CardContent>

                  <CardFooter className="justify-between bg-[#FAF9F6]/60 text-xs">
                    <span className="tabular-mono text-[#6B7280]">
                      {book.total_copies} total{' '}
                      {book.total_copies === 1 ? 'copy' : 'copies'}
                    </span>
                    <Link
                      to={`/student/books/${book.id}`}
                      className="font-medium text-[#1E3A5F] hover:underline"
                    >
                      Details &amp; Shelf Location
                    </Link>
                  </CardFooter>
                </Card>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E5E7EB] bg-white px-5 py-3 text-xs text-[#6B7280]">
              <span>
                Page{' '}
                <span className="tabular-mono font-medium text-[#111827]">
                  {page}
                </span>{' '}
                of{' '}
                <span className="tabular-mono font-medium text-[#111827]">
                  {totalPages}
                </span>{' '}
                (<span className="tabular-mono">{totalCount}</span> titles)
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
          </>
        )}
      </div>
    </AppShell>
  )
}
