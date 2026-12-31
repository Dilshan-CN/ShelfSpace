import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { StatusBadge, type StatusTone } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { useAuth } from '@/features/auth/AuthContext'
import {
  cancelReservationRpc,
  fetchMyReservationHistory,
  fetchMyReservationPositions,
} from '@/services/reservationService'
import { formatLibraryDate, formatLibraryDateTime } from '@/lib/date'
import type { MyReservationPosition, ReservationStatus } from '@/types/database'

function getReservationTone(status: ReservationStatus): StatusTone {
  switch (status) {
    case 'ready':
      return 'available'
    case 'queued':
      return 'reserved'
    case 'fulfilled':
      return 'available'
    case 'expired':
      return 'overdue'
    case 'cancelled':
    case 'skipped':
    default:
      return 'maintenance'
  }
}

export function StudentReservationsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [cancellingItem, setCancellingItem] =
    useState<MyReservationPosition | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const activeQuery = useQuery({
    queryKey: ['student-reservations-active', user?.id],
    queryFn: fetchMyReservationPositions,
    enabled: Boolean(user?.id),
  })

  const historyQuery = useQuery({
    queryKey: ['student-reservations-history', user?.id],
    queryFn: () => fetchMyReservationHistory(user!.id),
    enabled: Boolean(user?.id),
  })

  async function handleConfirmCancel() {
    if (!cancellingItem) return
    setCancelling(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      await cancelReservationRpc(cancellingItem.id)
      setSuccessMsg(
        `Cancelled your reservation for "${cancellingItem.book_title}".`
      )
      setCancellingItem(null)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['student-reservations-active'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['student-reservations-history'],
        }),
        queryClient.invalidateQueries({ queryKey: ['student-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['unread-notifications-count'] }),
      ])
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to cancel reservation.'
      )
      setCancellingItem(null)
    } finally {
      setCancelling(false)
    }
  }

  return (
    <AppShell
      title="My Queue"
      primaryAction={
        <Button asChild size="sm">
          <Link to="/student/catalogue">Explore Catalogue</Link>
        </Button>
      }
    >
      <div className="space-y-6">
        {successMsg ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-xs text-[#065F46]"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              strokeWidth={1.75}
            />
            <span>{successMsg}</span>
          </div>
        ) : null}

        {errorMsg ? (
          <ErrorState title="Reservation action failed" message={errorMsg} />
        ) : null}

        {activeQuery.isLoading || historyQuery.isLoading ? (
          <DashboardSkeleton />
        ) : activeQuery.isError || historyQuery.isError ? (
          <ErrorState
            message="Unable to load your reservation queue."
            onRetry={() => {
              void activeQuery.refetch()
              void historyQuery.refetch()
            }}
          />
        ) : (
          <>
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Active Holds &amp; Queue Positions</CardTitle>
                <CardDescription>
                  FIFO queue ordering computed server-side; other borrowers are
                  never disclosed
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {(activeQuery.data?.length ?? 0) === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon={Clock}
                      title="No active reservations"
                      description="When all physical copies of a title are checked out, you can join its FIFO reservation queue from the book detail page."
                      action={
                        <Button asChild variant="outline" size="sm">
                          <Link to="/student/catalogue">Browse catalogue</Link>
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E7EB]">
                    {activeQuery.data!.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/student/books/${item.book_id}`}
                              className="font-medium text-[#1E3A5F] hover:underline"
                            >
                              {item.book_title}
                            </Link>
                            <StatusBadge
                              tone={getReservationTone(item.status)}
                              label={
                                item.status === 'ready'
                                  ? 'Ready for Pickup'
                                  : `Queued · #${item.queue_position ?? '—'}`
                              }
                              mono={item.status === 'queued'}
                            />
                          </div>
                          {item.status === 'ready' ? (
                            <p className="text-xs text-[#065F46]">
                              Allocated copy{' '}
                              <span className="tabular-mono font-semibold">
                                {item.allocated_accession_number ?? 'Assigned'}
                              </span>{' '}
                              · Collect before{' '}
                              <span className="tabular-mono font-medium">
                                {formatLibraryDateTime(item.pickup_deadline)}
                              </span>
                            </p>
                          ) : (
                            <p className="text-xs text-[#6B7280]">
                              Requested{' '}
                              <span className="tabular-mono">
                                {formatLibraryDateTime(item.created_at)}
                              </span>
                            </p>
                          )}
                        </div>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setCancellingItem(item)}
                        >
                          <XCircle
                            className="h-3.5 w-3.5 text-[#991B1B]"
                            strokeWidth={1.75}
                          />
                          Cancel Hold
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Past Reservation History</CardTitle>
                <CardDescription>
                  Fulfilled, cancelled, and expired holds
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {(historyQuery.data?.length ?? 0) === 0 ? (
                  <p className="p-5 text-xs text-[#6B7280]">
                    No past reservations recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB]">
                    {historyQuery.data!.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                      >
                        <div>
                          <Link
                            to={`/student/books/${item.book_id}`}
                            className="text-xs font-medium text-[#111827] hover:text-[#1E3A5F] hover:underline"
                          >
                            {item.book?.title ?? 'Book Title'}
                          </Link>
                          <p className="tabular-mono mt-0.5 text-[11px] text-[#6B7280]">
                            Requested {formatLibraryDate(item.created_at)}
                          </p>
                        </div>
                        <StatusBadge
                          tone={getReservationTone(item.status)}
                          label={item.status}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Dialog
        open={Boolean(cancellingItem)}
        onOpenChange={(open) => {
          if (!open) setCancellingItem(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Reservation</DialogTitle>
            <DialogDescription>
              {cancellingItem?.status === 'ready'
                ? 'A copy is already allocated to you. Cancelling immediately releases it to the next waiting student or back to shelf.'
                : 'Remove your request from the waiting queue for this title.'}
            </DialogDescription>
          </DialogHeader>
          {cancellingItem ? (
            <div className="rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-3 text-xs text-[#111827]">
              Title: <span className="font-medium">{cancellingItem.book_title}</span>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={cancelling}
              onClick={() => setCancellingItem(null)}
            >
              Keep Hold
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={cancelling}
              onClick={() => void handleConfirmCancel()}
            >
              {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
