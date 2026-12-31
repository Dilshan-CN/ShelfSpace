import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, BookmarkPlus, BookOpen, CheckCircle2, Clock, MapPin } from 'lucide-react'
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
import { SmartShelfMap } from '@/features/shelf-navigation/SmartShelfMap'
import { SaveToReadingListDialog } from '@/features/research/SaveToReadingListDialog'
import { useAuth } from '@/features/auth/AuthContext'
import {
  fetchBookCopies,
  fetchBookDetail,
  fetchShelves,
} from '@/services/catalogueService'
import {
  fetchMyReservationPositions,
  placeReservationRpc,
} from '@/services/reservationService'
import { cn } from '@/lib/utils'
import type { BookCopyWithShelf, CopyStatus } from '@/types/database'

function getCopyTone(status: CopyStatus): StatusTone {
  switch (status) {
    case 'available':
      return 'available'
    case 'on_loan':
      return 'on_loan'
    case 'reserved':
      return 'reserved'
    case 'lost':
      return 'overdue'
    default:
      return 'maintenance'
  }
}

function getCopyLabel(status: CopyStatus): string {
  switch (status) {
    case 'available':
      return 'Available'
    case 'on_loan':
      return 'On Loan'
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

function pickInitialCopy(copies: BookCopyWithShelf[]): BookCopyWithShelf | null {
  if (copies.length === 0) return null
  return (
    copies.find(
      (c) =>
        c.status === 'available' &&
        c.shelf?.map_floor_id &&
        c.shelf?.map_x !== null &&
        c.shelf?.map_y !== null
    ) ??
    copies.find((c) => c.status === 'available') ??
    copies[0]
  )
}

export function StudentBookDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [selectedCopyId, setSelectedCopyId] = useState<string | null>(null)
  const [reserving, setReserving] = useState(false)
  const [reserveFeedback, setReserveFeedback] = useState<string | null>(null)
  const [reserveError, setReserveError] = useState<string | null>(null)
  const [saveDialogOpen, setSaveDialogOpen] = useState(false)

  const bookQuery = useQuery({
    queryKey: ['student-book-detail', id],
    queryFn: () => fetchBookDetail(id!),
    enabled: Boolean(id),
  })

  const copiesQuery = useQuery({
    queryKey: ['student-book-copies', id],
    queryFn: () => fetchBookCopies(id!),
    enabled: Boolean(id),
  })

  const shelvesQuery = useQuery({
    queryKey: ['shelves-active'],
    queryFn: fetchShelves,
  })

  const myReservationsQuery = useQuery({
    queryKey: ['student-reservations-active', user?.id],
    queryFn: fetchMyReservationPositions,
    enabled: Boolean(user?.id),
  })

  const existingHold = (myReservationsQuery.data ?? []).find(
    (r) => r.book_id === id
  )

  async function handleReserveTitle() {
    if (!id) return
    setReserving(true)
    setReserveError(null)
    setReserveFeedback(null)
    try {
      const res = await placeReservationRpc(id)
      setReserveFeedback(
        `Reservation placed. You are #${res.queue_position} in the queue for "${res.book_title}".`
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['student-reservations-active'] }),
        queryClient.invalidateQueries({ queryKey: ['student-book-detail', id] }),
        queryClient.invalidateQueries({ queryKey: ['student-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['unread-notifications-count'] }),
      ])
    } catch (err) {
      setReserveError(
        err instanceof Error ? err.message : 'Unable to reserve this title.'
      )
    } finally {
      setReserving(false)
    }
  }

  const copies = copiesQuery.data ?? []

  useEffect(() => {
    if (copies.length === 0) {
      setSelectedCopyId(null)
      return
    }
    const stillExists = copies.some((c) => c.id === selectedCopyId)
    if (!stillExists) {
      setSelectedCopyId(pickInitialCopy(copies)?.id ?? null)
    }
  }, [copies, selectedCopyId])

  const selectedCopy =
    copies.find((c) => c.id === selectedCopyId) ?? pickInitialCopy(copies)

  return (
    <AppShell title="Book Details">
      <div className="space-y-5">
        <div>
          <Button asChild variant="outline" size="sm">
            <Link to="/student/catalogue">
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              Back to Catalogue
            </Link>
          </Button>
        </div>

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
            icon={BookOpen}
            title="Title not found"
            description="The requested catalogue item could not be found."
          />
        ) : (
          <>
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
                      {bookQuery.data.category_name ?? 'Uncategorized'}
                    </span>
                    <h2 className="font-editorial mt-1 text-2xl font-semibold text-[#111827]">
                      {bookQuery.data.title}
                    </h2>
                    {bookQuery.data.subtitle ? (
                      <p className="mt-1 text-sm text-[#4B5563]">
                        {bookQuery.data.subtitle}
                      </p>
                    ) : null}
                    <p className="mt-1.5 text-sm text-[#374151]">
                      By {bookQuery.data.author_names_text || 'Author not listed'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      tone={
                        bookQuery.data.available_copies > 0
                          ? 'available'
                          : 'on_loan'
                      }
                      label={
                        bookQuery.data.available_copies > 0
                          ? `${bookQuery.data.available_copies} of ${bookQuery.data.total_copies} available`
                          : 'No copies currently available'
                      }
                      mono
                    />
                    {existingHold ? (
                      <Button asChild variant="outline" size="sm">
                        <Link to="/student/reservations">
                          <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
                          {existingHold.status === 'ready'
                            ? 'Hold Ready for Pickup'
                            : `In Queue (#${existingHold.queue_position ?? '—'})`}
                        </Link>
                      </Button>
                    ) : bookQuery.data.available_copies === 0 &&
                      bookQuery.data.total_copies > 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={reserving}
                        onClick={() => void handleReserveTitle()}
                      >
                        <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {reserving ? 'Reserving...' : 'Reserve Title'}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSaveDialogOpen(true)}
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Save to Reading List
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-4">
                {reserveFeedback ? (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0"
                      strokeWidth={1.75}
                    />
                    <span>{reserveFeedback}</span>
                  </div>
                ) : null}

                {reserveError ? (
                  <ErrorState
                    title="Reservation blocked"
                    message={reserveError}
                  />
                ) : null}

                {bookQuery.data.description ? (
                  <p className="text-sm leading-relaxed text-[#374151]">
                    {bookQuery.data.description}
                  </p>
                ) : null}

                <div className="grid gap-3 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <span className="text-[#6B7280]">ISBN-13 / ISBN-10</span>
                    <p className="tabular-mono mt-0.5 font-medium text-[#111827]">
                      {bookQuery.data.isbn13 ?? bookQuery.data.isbn10 ?? '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">Publisher</span>
                    <p className="mt-0.5 font-medium text-[#111827]">
                      {bookQuery.data.publisher ?? '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">Year &amp; Edition</span>
                    <p className="mt-0.5 font-medium text-[#111827]">
                      <span className="tabular-mono">
                        {bookQuery.data.publication_year ?? '—'}
                      </span>{' '}
                      · {bookQuery.data.edition ?? 'Standard'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">Availability Breakdown</span>
                    <p className="tabular-mono mt-0.5 font-medium text-[#111827]">
                      {bookQuery.data.available_copies} avail ·{' '}
                      {bookQuery.data.on_loan_copies} out ·{' '}
                      {bookQuery.data.maintenance_copies} maint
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

            {/* Smart Shelf Navigation Map */}
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Find on Shelf</CardTitle>
                <CardDescription>
                  Select any physical copy below to inspect its exact floor,
                  wing, rack, and shelf location
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <SmartShelfMap
                  selectedCopy={selectedCopy}
                  shelves={shelvesQuery.data ?? []}
                />
              </CardContent>
            </Card>

            {/* Physical Copies Selector List */}
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Physical Copies</CardTitle>
                <CardDescription>
                  Click a copy to switch the shelf map highlight
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {copies.length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon={MapPin}
                      title="No physical copies registered"
                      description="This title currently has no physical copies in inventory."
                    />
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E7EB]">
                    {copies.map((copy) => {
                      const isSelected = selectedCopy?.id === copy.id
                      return (
                        <button
                          key={copy.id}
                          type="button"
                          onClick={() => setSelectedCopyId(copy.id)}
                          className={cn(
                            'flex w-full flex-col gap-2 px-5 py-3.5 text-left transition-colors sm:flex-row sm:items-center sm:justify-between cursor-pointer',
                            isSelected
                              ? 'bg-[#EFF6FF] shadow-[inset_3px_0_0_#1E3A5F]'
                              : 'bg-white hover:bg-[#FAF9F6]'
                          )}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2.5">
                              <span className="tabular-mono text-xs font-semibold text-[#111827]">
                                {copy.accession_number}
                              </span>
                              <span className="text-xs capitalize text-[#6B7280]">
                                Condition: {copy.condition}
                              </span>
                              {isSelected ? (
                                <span className="text-[11px] font-medium text-[#1E3A5F]">
                                  Showing on map
                                </span>
                              ) : null}
                            </div>
                            <div className="flex items-start gap-1.5 text-xs text-[#4B5563]">
                              <MapPin
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E3A5F]"
                                strokeWidth={1.75}
                              />
                              {copy.shelf ? (
                                <span>
                                  {copy.shelf.site_name} &rarr;{' '}
                                  {copy.shelf.floor_label} &rarr;{' '}
                                  {copy.shelf.section_name} &rarr; Rack{' '}
                                  <span className="tabular-mono">
                                    {copy.shelf.rack_code}
                                  </span>{' '}
                                  &rarr; Shelf{' '}
                                  <span className="tabular-mono">
                                    {copy.shelf.shelf_code}
                                  </span>{' '}
                                  (
                                  <span className="tabular-mono font-medium text-[#111827]">
                                    {copy.shelf.display_label}
                                  </span>
                                  )
                                </span>
                              ) : (
                                <span className="text-[#6B7280]">
                                  Location not configured
                                </span>
                              )}
                            </div>
                          </div>

                          <StatusBadge
                            tone={getCopyTone(copy.status)}
                            label={getCopyLabel(copy.status)}
                          />
                        </button>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
      <SaveToReadingListDialog
        open={saveDialogOpen}
        onOpenChange={setSaveDialogOpen}
        target={
          bookQuery.data
            ? {
                kind: 'book',
                id: bookQuery.data.id,
                title: bookQuery.data.title,
              }
            : null
        }
      />
    </AppShell>
  )
}
