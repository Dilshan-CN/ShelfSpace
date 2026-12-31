import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react'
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
import {
  cancelReservationRpc,
  expireReservationsRpc,
  fetchStaffReservations,
} from '@/services/reservationService'
import { formatLibraryDateTime } from '@/lib/date'
import { cn } from '@/lib/utils'
import type { ReservationDetail, ReservationStatus } from '@/types/database'

function getTone(status: ReservationStatus): StatusTone {
  switch (status) {
    case 'ready':
      return 'available'
    case 'queued':
      return 'reserved'
    case 'fulfilled':
      return 'available'
    case 'expired':
      return 'overdue'
    default:
      return 'maintenance'
  }
}

export function LibrarianReservationsPage() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<'active' | 'all'>('active')
  const [expiring, setExpiring] = useState(false)
  const [cancellingTarget, setCancellingTarget] =
    useState<ReservationDetail | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const reservationsQuery = useQuery({
    queryKey: ['staff-reservations', filter],
    queryFn: () => fetchStaffReservations(filter),
  })

  async function invalidateAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['staff-reservations'] }),
      queryClient.invalidateQueries({ queryKey: ['librarian-dashboard'] }),
    ])
  }

  async function handleExpireOverdue() {
    setExpiring(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const count = await expireReservationsRpc()
      setSuccessMsg(
        count > 0
          ? `Expired ${count} overdue pickup hold(s) and reallocated or released the copies.`
          : 'No overdue ready holds found to expire.'
      )
      await invalidateAll()
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to run hold expiry.'
      )
    } finally {
      setExpiring(false)
    }
  }

  async function handleConfirmCancel() {
    if (!cancellingTarget) return
    setCancelling(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await cancelReservationRpc(cancellingTarget.id)
      const note = res.reallocated_reservation_id
        ? ' Allocated copy advanced to the next queued borrower.'
        : ''
      setSuccessMsg(
        `Cancelled hold for "${cancellingTarget.book?.title ?? 'title'}".${note}`
      )
      setCancellingTarget(null)
      await invalidateAll()
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to cancel reservation.'
      )
      setCancellingTarget(null)
    } finally {
      setCancelling(false)
    }
  }

  const rows = reservationsQuery.data ?? []

  return (
    <AppShell
      title="Reservation Queue"
      primaryAction={
        <Button
          type="button"
          size="sm"
          disabled={expiring}
          onClick={() => void handleExpireOverdue()}
        >
          <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
          {expiring ? 'Checking Holds...' : 'Expire Overdue Holds'}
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

        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Hold &amp; Queue Management</CardTitle>
                <CardDescription>
                  FIFO queues and ready holds allocated on book return
                </CardDescription>
              </div>
              <div className="inline-flex rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-0.5">
                <button
                  type="button"
                  onClick={() => setFilter('active')}
                  className={cn(
                    'rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                    filter === 'active'
                      ? 'bg-[#1E3A5F] text-white'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  )}
                >
                  Active Queue &amp; Ready
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className={cn(
                    'rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                    filter === 'all'
                      ? 'bg-[#1E3A5F] text-white'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  )}
                >
                  All History
                </button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {reservationsQuery.isLoading ? (
              <div className="p-5">
                <DashboardSkeleton />
              </div>
            ) : reservationsQuery.isError ? (
              <div className="p-5">
                <ErrorState
                  message={
                    reservationsQuery.error instanceof Error
                      ? reservationsQuery.error.message
                      : 'Unable to load reservations.'
                  }
                  onRetry={() => void reservationsQuery.refetch()}
                />
              </div>
            ) : rows.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Clock}
                  title="No reservations in queue"
                  description="Student hold requests will appear here in chronological FIFO order."
                />
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                      <tr>
                        <th className="px-5 py-2.5">Title</th>
                        <th className="px-4 py-2.5">Requester</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Allocated Copy</th>
                        <th className="px-4 py-2.5 text-right">
                          Placed / Deadline
                        </th>
                        <th className="px-5 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {rows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-5 py-3 text-xs font-medium text-[#111827]">
                            {row.book?.title ?? 'Book Title'}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4B5563]">
                            <div>{row.requester?.full_name ?? 'Member'}</div>
                            <div className="tabular-mono text-[11px] text-[#6B7280]">
                              {row.requester?.member_code ??
                                row.requester?.email ??
                                ''}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              tone={getTone(row.status)}
                              label={row.status}
                            />
                          </td>
                          <td className="tabular-mono px-4 py-3 text-xs text-[#111827]">
                            {row.allocated_copy?.accession_number ?? '—'}
                          </td>
                          <td className="tabular-mono px-4 py-3 text-right text-xs text-[#4B5563]">
                            {row.status === 'ready' && row.pickup_deadline
                              ? `Until ${formatLibraryDateTime(row.pickup_deadline)}`
                              : formatLibraryDateTime(row.created_at)}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {row.status === 'ready' &&
                              row.allocated_copy?.accession_number ? (
                                <Button asChild size="sm">
                                  <Link
                                    to={`/librarian/circulation?accession=${encodeURIComponent(row.allocated_copy.accession_number)}&borrower=${encodeURIComponent(row.requester_id)}`}
                                  >
                                    Issue Hold
                                  </Link>
                                </Button>
                              ) : null}
                              {row.status === 'queued' ||
                              row.status === 'ready' ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setCancellingTarget(row)}
                                >
                                  <XCircle
                                    className="h-3.5 w-3.5 text-[#991B1B]"
                                    strokeWidth={1.75}
                                  />
                                  Cancel Hold
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-[#E5E7EB] md:hidden">
                  {rows.map((row) => (
                    <div key={row.id} className="space-y-2 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#111827]">
                          {row.book?.title ?? 'Book Title'}
                        </span>
                        <StatusBadge
                          tone={getTone(row.status)}
                          label={row.status}
                        />
                      </div>
                      <p className="text-xs text-[#4B5563]">
                        {row.requester?.full_name} (
                        <span className="tabular-mono">
                          {row.requester?.member_code ?? row.requester?.email}
                        </span>
                        )
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {row.status === 'ready' &&
                        row.allocated_copy?.accession_number ? (
                          <Button asChild size="sm">
                            <Link
                              to={`/librarian/circulation?accession=${encodeURIComponent(row.allocated_copy.accession_number)}&borrower=${encodeURIComponent(row.requester_id)}`}
                            >
                              Issue Hold ({row.allocated_copy.accession_number})
                            </Link>
                          </Button>
                        ) : null}
                        {row.status === 'queued' || row.status === 'ready' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setCancellingTarget(row)}
                          >
                            Cancel Hold
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={Boolean(cancellingTarget)}
        onOpenChange={(open) => {
          if (!open) setCancellingTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Member Reservation</DialogTitle>
            <DialogDescription>
              If this hold has an allocated copy, cancelling automatically
              advances the queue to the next eligible member or returns the copy
              to available.
            </DialogDescription>
          </DialogHeader>
          {cancellingTarget ? (
            <div className="space-y-1 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-3 text-xs">
              <p className="font-medium text-[#111827]">
                {cancellingTarget.book?.title}
              </p>
              <p className="text-[#4B5563]">
                Requester: {cancellingTarget.requester?.full_name}
              </p>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={cancelling}
              onClick={() => setCancellingTarget(null)}
            >
              Back
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={cancelling}
              onClick={() => void handleConfirmCancel()}
            >
              {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
