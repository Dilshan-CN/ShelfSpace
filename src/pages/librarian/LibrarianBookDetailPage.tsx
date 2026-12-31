import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookCopy,
  MapPin,
  Pencil,
  Plus,
  QrCode,
  Trash2,
} from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { StatusBadge, type StatusTone } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { BookFormDialog } from '@/features/catalogue/BookFormDialog'
import { CopyFormDialog } from '@/features/catalogue/CopyFormDialog'
import { QrLabelDialog } from '@/features/qr/QrLabelDialog'
import {
  deleteBookCopy,
  fetchBookCopies,
  fetchBookDetail,
  fetchCategories,
  fetchShelves,
} from '@/services/catalogueService'
import type { BookCopyWithShelf, CopyStatus } from '@/types/database'

function getCopyStatusTone(status: CopyStatus): StatusTone {
  switch (status) {
    case 'available':
      return 'available'
    case 'on_loan':
      return 'on_loan'
    case 'reserved':
      return 'reserved'
    case 'lost':
      return 'overdue'
    case 'maintenance':
    case 'withdrawn':
    default:
      return 'maintenance'
  }
}

function formatCopyStatusLabel(status: CopyStatus): string {
  switch (status) {
    case 'on_loan':
      return 'On Loan'
    case 'available':
      return 'Available'
    case 'reserved':
      return 'Reserved'
    case 'maintenance':
      return 'Maintenance'
    case 'lost':
      return 'Lost'
    case 'withdrawn':
      return 'Withdrawn'
  }
}

export function LibrarianBookDetailPage() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()

  const [bookDialogOpen, setBookDialogOpen] = useState(false)
  const [copyDialogOpen, setCopyDialogOpen] = useState(false)
  const [editingCopy, setEditingCopy] = useState<BookCopyWithShelf | null>(null)
  const [qrCopy, setQrCopy] = useState<BookCopyWithShelf | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const bookQuery = useQuery({
    queryKey: ['librarian-book-detail', id],
    queryFn: () => fetchBookDetail(id!),
    enabled: Boolean(id),
  })

  const copiesQuery = useQuery({
    queryKey: ['librarian-book-copies', id],
    queryFn: () => fetchBookCopies(id!),
    enabled: Boolean(id),
  })

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
  })

  const shelvesQuery = useQuery({
    queryKey: ['shelves-active'],
    queryFn: fetchShelves,
  })

  async function handleDeleteCopy(copy: BookCopyWithShelf) {
    setFeedback(null)
    setErrorMsg(null)
    if (copy.status === 'on_loan') {
      setErrorMsg(
        `Copy ${copy.accession_number} has an active loan and cannot be deleted. Return it first or mark it withdrawn.`
      )
      return
    }
    try {
      await deleteBookCopy(copy.id)
      setFeedback(`Removed copy ${copy.accession_number} from inventory.`)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['librarian-book-copies', id] }),
        queryClient.invalidateQueries({ queryKey: ['librarian-book-detail', id] }),
      ])
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete copy.'
      )
    }
  }

  return (
    <AppShell
      title="Title & Copy Inventory"
      primaryAction={
        <Button
          size="sm"
          onClick={() => {
            setEditingCopy(null)
            setCopyDialogOpen(true)
          }}
          disabled={!bookQuery.data}
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} />
          Add Copy
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/librarian/catalogue">
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              Back to Catalogue
            </Link>
          </Button>
          {bookQuery.data ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBookDialogOpen(true)}
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
              Edit Metadata
            </Button>
          ) : null}
        </div>

        {feedback ? (
          <div
            role="status"
            className="rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs text-[#065F46]"
          >
            {feedback}
          </div>
        ) : null}

        {errorMsg ? (
          <ErrorState title="Operation blocked" message={errorMsg} />
        ) : null}

        {bookQuery.isLoading || copiesQuery.isLoading ? (
          <DashboardSkeleton />
        ) : bookQuery.isError ? (
          <ErrorState
            message={
              bookQuery.error instanceof Error
                ? bookQuery.error.message
                : 'Unable to load book details.'
            }
            onRetry={() => void bookQuery.refetch()}
          />
        ) : !bookQuery.data ? (
          <EmptyState
            icon={BookCopy}
            title="Book title not found"
            description="The requested bibliographic record does not exist."
          />
        ) : (
          <>
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-editorial text-2xl font-semibold text-[#111827]">
                      {bookQuery.data.title}
                    </h2>
                    {bookQuery.data.subtitle ? (
                      <p className="mt-1 text-sm text-[#4B5563]">
                        {bookQuery.data.subtitle}
                      </p>
                    ) : null}
                    <p className="mt-1.5 text-xs text-[#6B7280]">
                      {bookQuery.data.author_names_text || 'Author not listed'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge
                      tone={
                        bookQuery.data.available_copies > 0
                          ? 'available'
                          : 'on_loan'
                      }
                      label={`${bookQuery.data.available_copies} of ${bookQuery.data.total_copies} available`}
                      mono
                    />
                    {bookQuery.data.archived_at ? (
                      <StatusBadge tone="maintenance" label="Archived" />
                    ) : null}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                {bookQuery.data.description ? (
                  <p className="text-sm leading-relaxed text-[#374151]">
                    {bookQuery.data.description}
                  </p>
                ) : null}
                <div className="grid gap-3 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <span className="text-[#6B7280]">Category</span>
                    <p className="mt-0.5 font-medium text-[#111827]">
                      {bookQuery.data.category_name ?? 'Uncategorized'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">ISBN-13 / ISBN-10</span>
                    <p className="tabular-mono mt-0.5 font-medium text-[#111827]">
                      {bookQuery.data.isbn13 ?? bookQuery.data.isbn10 ?? '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">Publisher &amp; Year</span>
                    <p className="mt-0.5 font-medium text-[#111827]">
                      {bookQuery.data.publisher ?? '—'}{' '}
                      {bookQuery.data.publication_year ? (
                        <span className="tabular-mono">
                          ({bookQuery.data.publication_year})
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">Edition &amp; Language</span>
                    <p className="mt-0.5 font-medium text-[#111827]">
                      {bookQuery.data.edition ?? 'Standard'} ·{' '}
                      {bookQuery.data.language}
                    </p>
                  </div>
                </div>

                {bookQuery.data.tags.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {bookQuery.data.tags.map((tag) => (
                      <span
                        key={tag}
                        className="tabular-mono rounded border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] text-[#4B5563]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Physical Copy Inventory</CardTitle>
                <CardDescription>
                  Individual physical copies, shelf assignments, conditions, and
                  generated QR tokens
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {(copiesQuery.data?.length ?? 0) === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon={BookCopy}
                      title="No physical copies registered"
                      description="Register at least one physical copy with an accession number and shelf assignment before circulating this title."
                      action={
                        <Button
                          size="sm"
                          onClick={() => {
                            setEditingCopy(null)
                            setCopyDialogOpen(true)
                          }}
                        >
                          Add First Copy
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  <>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                          <tr>
                            <th className="px-5 py-2.5">Accession</th>
                            <th className="px-4 py-2.5">Shelf Path</th>
                            <th className="px-4 py-2.5">Condition</th>
                            <th className="px-4 py-2.5">Status</th>
                            <th className="px-4 py-2.5">QR Token</th>
                            <th className="px-5 py-2.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E7EB]">
                          {copiesQuery.data!.map((copy) => (
                            <tr key={copy.id}>
                              <td className="tabular-mono px-5 py-3 text-xs font-medium text-[#111827]">
                                {copy.accession_number}
                              </td>
                              <td className="px-4 py-3 text-xs text-[#4B5563]">
                                {copy.shelf ? (
                                  <span className="tabular-mono inline-flex items-center gap-1.5 text-[#111827]">
                                    <MapPin
                                      className="h-3.5 w-3.5 text-[#1E3A5F]"
                                      strokeWidth={1.75}
                                    />
                                    {copy.shelf.display_label}
                                  </span>
                                ) : (
                                  <span className="text-[#6B7280]">
                                    Location not configured
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs capitalize text-[#374151]">
                                {copy.condition}
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge
                                  tone={getCopyStatusTone(copy.status)}
                                  label={formatCopyStatusLabel(copy.status)}
                                />
                              </td>
                              <td className="tabular-mono px-4 py-3 text-[11px] text-[#6B7280]">
                                {copy.qr_token.slice(0, 12)}...
                              </td>
                              <td className="px-5 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setQrCopy(copy)}
                                  >
                                    <QrCode
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.75}
                                    />
                                    QR Label
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setEditingCopy(copy)
                                      setCopyDialogOpen(true)
                                    }}
                                  >
                                    <Pencil
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.75}
                                    />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={copy.status === 'on_loan'}
                                    title={
                                      copy.status === 'on_loan'
                                        ? 'Cannot delete a copy on active loan'
                                        : 'Delete copy'
                                    }
                                    onClick={() => void handleDeleteCopy(copy)}
                                  >
                                    <Trash2
                                      className="h-3.5 w-3.5 text-[#991B1B]"
                                      strokeWidth={1.75}
                                    />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="divide-y divide-[#E5E7EB] md:hidden">
                      {copiesQuery.data!.map((copy) => (
                        <div key={copy.id} className="space-y-2 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="tabular-mono text-xs font-medium text-[#111827]">
                              {copy.accession_number}
                            </span>
                            <StatusBadge
                              tone={getCopyStatusTone(copy.status)}
                              label={formatCopyStatusLabel(copy.status)}
                            />
                          </div>
                          <p className="tabular-mono text-xs text-[#4B5563]">
                            {copy.shelf?.display_label ??
                              'Location not configured'}
                          </p>
                          <div className="flex items-center justify-between text-xs text-[#6B7280]">
                            <span className="capitalize">
                              Condition: {copy.condition}
                            </span>
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setQrCopy(copy)}
                              >
                                <QrCode
                                  className="h-3.5 w-3.5"
                                  strokeWidth={1.75}
                                />
                                QR Label
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setEditingCopy(copy)
                                  setCopyDialogOpen(true)
                                }}
                              >
                                Edit Copy
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {bookQuery.data ? (
        <>
          <BookFormDialog
            open={bookDialogOpen}
            onOpenChange={setBookDialogOpen}
            categories={categoriesQuery.data ?? []}
            initialBook={bookQuery.data}
            onSaved={() => {
              setFeedback('Bibliographic metadata updated.')
              void queryClient.invalidateQueries({
                queryKey: ['librarian-book-detail', id],
              })
            }}
          />
          <CopyFormDialog
            open={copyDialogOpen}
            onOpenChange={setCopyDialogOpen}
            bookId={bookQuery.data.id}
            shelves={shelvesQuery.data ?? []}
            initialCopy={editingCopy}
            onSaved={() => {
              setFeedback(
                editingCopy
                  ? 'Physical copy updated.'
                  : 'Registered new physical copy.'
              )
              void Promise.all([
                queryClient.invalidateQueries({
                  queryKey: ['librarian-book-copies', id],
                }),
                queryClient.invalidateQueries({
                  queryKey: ['librarian-book-detail', id],
                }),
              ])
            }}
          />
          <QrLabelDialog
            open={Boolean(qrCopy)}
            onOpenChange={(open) => {
              if (!open) setQrCopy(null)
            }}
            copy={qrCopy}
            bookTitle={bookQuery.data.title}
          />
        </>
      ) : null}
    </AppShell>
  )
}
