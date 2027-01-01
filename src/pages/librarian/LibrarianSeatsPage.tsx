import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  QrCode,
  ShieldAlert,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { StatusBadge, type StatusTone } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { TableQrLabelDialog } from '@/features/seats/TableQrLabelDialog'
import { fetchLibraryPolicySettings } from '@/services/adminService'
import {
  cancelStudyBookingRpc,
  checkInStudyTableRpc,
  expireNoShowBookingsRpc,
  fetchAllSeatBookings,
  fetchStaffSeats,
  flagSeatBookingBreachRpc,
} from '@/services/seatService'
import {
  DEFAULT_LIBRARY_TIMEZONE,
  formatLibraryDate,
  formatLibraryTime,
} from '@/lib/date'
import { formatPaiseToInr } from '@/lib/utils'
import type {
  SeatBookingDetail,
  SeatBookingStatus,
  SeatWithArea,
} from '@/types/database'

function getBookingTone(status: SeatBookingStatus): StatusTone {
  switch (status) {
    case 'reserved':
      return 'reserved'
    case 'checked_in':
    case 'completed':
      return 'available'
    case 'breached':
      return 'overdue'
    case 'no_show':
    case 'expired':
      return 'on_loan'
    case 'cancelled':
    default:
      return 'maintenance'
  }
}

export function LibrarianSeatsPage() {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<SeatBookingStatus | 'all'>(
    'all'
  )

  const [qrSeat, setQrSeat] = useState<SeatWithArea | null>(null)
  const [breachTarget, setBreachTarget] = useState<SeatBookingDetail | null>(
    null
  )
  const [breachReason, setBreachReason] = useState('')
  const [breachFineInr, setBreachFineInr] = useState('100.00')
  const [breachError, setBreachError] = useState<string | null>(null)
  const [breachBusy, setBreachBusy] = useState(false)

  const [busyBookingId, setBusyBookingId] = useState<string | null>(null)
  const [expiringNoShows, setExpiringNoShows] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const settingsQuery = useQuery({
    queryKey: ['library-policy'],
    queryFn: fetchLibraryPolicySettings,
  })

  const seatsQuery = useQuery({
    queryKey: ['staff-seats'],
    queryFn: fetchStaffSeats,
  })

  const bookingsQuery = useQuery({
    queryKey: ['librarian-seat-bookings', statusFilter],
    queryFn: () => fetchAllSeatBookings(statusFilter),
  })

  const timezone =
    settingsQuery.data?.timezone ?? DEFAULT_LIBRARY_TIMEZONE

  async function invalidateAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['librarian-seat-bookings'] }),
      queryClient.invalidateQueries({ queryKey: ['seat-availability'] }),
      queryClient.invalidateQueries({ queryKey: ['my-seat-bookings'] }),
      queryClient.invalidateQueries({ queryKey: ['librarian-fines'] }),
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
    ])
  }

  async function handleExpireNoShows() {
    setExpiringNoShows(true)
    setFeedback(null)
    setActionError(null)
    try {
      const count = await expireNoShowBookingsRpc()
      setFeedback(
        count > 0
          ? `Released ${count} reservation(s) past the 15-minute check-in window as no-show.`
          : 'No overdue un-checked-in bookings required release.'
      )
      await invalidateAll()
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to run no-show expiry.'
      )
    } finally {
      setExpiringNoShows(false)
    }
  }

  async function handleStaffCheckIn(booking: SeatBookingDetail) {
    setBusyBookingId(booking.id)
    setFeedback(null)
    setActionError(null)
    try {
      await checkInStudyTableRpc(booking.id)
      setFeedback(
        `Checked in ${booking.student?.full_name ?? 'student'} at table ${booking.seat?.seat_code ?? ''}.`
      )
      await invalidateAll()
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to check in booking.'
      )
    } finally {
      setBusyBookingId(null)
    }
  }

  async function handleStaffCancel(booking: SeatBookingDetail) {
    setBusyBookingId(booking.id)
    setFeedback(null)
    setActionError(null)
    try {
      await cancelStudyBookingRpc(booking.id)
      setFeedback(
        `Cancelled reservation for ${booking.student?.full_name ?? 'student'} (${booking.seat?.seat_code ?? ''}).`
      )
      await invalidateAll()
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to cancel booking.'
      )
    } finally {
      setBusyBookingId(null)
    }
  }

  async function handleSubmitBreach(e: React.FormEvent) {
    e.preventDefault()
    if (!breachTarget) return
    setBreachError(null)
    setFeedback(null)

    const cleanReason = breachReason.trim()
    if (!cleanReason) {
      setBreachError('Enter a clear policy breach reason.')
      return
    }

    const inrVal = breachFineInr.trim() ? Number(breachFineInr) : 0
    if (!Number.isFinite(inrVal) || inrVal < 0) {
      setBreachError('Fine amount in INR must be 0 or greater.')
      return
    }

    const finePaise = Math.round(inrVal * 100)
    setBreachBusy(true)
    try {
      const res = await flagSeatBookingBreachRpc({
        bookingId: breachTarget.id,
        reason: cleanReason,
        finePaise,
      })

      setFeedback(
        finePaise > 0
          ? `Flagged breach on ${res.seat_code} with formal warning and ${formatPaiseToInr(res.fine_paise)} fine.`
          : `Flagged breach on ${res.seat_code} and issued formal warning notification.`
      )
      setBreachTarget(null)
      setBreachReason('')
      await invalidateAll()
    } catch (err) {
      setBreachError(
        err instanceof Error ? err.message : 'Unable to flag policy breach.'
      )
    } finally {
      setBreachBusy(false)
    }
  }

  const seats = seatsQuery.data ?? []
  const reservableSeats = seats.filter(
    (s) => s.table_mode === 'reservable_academic'
  )
  const bookings = bookingsQuery.data ?? []

  return (
    <AppShell
      title="Study Tables"
      primaryAction={
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={expiringNoShows}
          onClick={() => void handleExpireNoShows()}
        >
          <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.75} />
          {expiringNoShows ? 'Expiring...' : 'Expire No-Shows'}
        </Button>
      }
    >
      <div className="space-y-6">
        {feedback ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs text-[#065F46]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{feedback}</span>
          </div>
        ) : null}

        {actionError ? (
          <ErrorState title="Study table action failed" message={actionError} />
        ) : null}

        {/* Reservable Table QR Directory */}
        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <CardTitle>Study Table Configuration &amp; QR Labels</CardTitle>
            <CardDescription>
              Print or copy QR check-in stickers for reservable Project/Research/Hackathon
              tables (T01 &amp; T02 per floor). T03 &amp; T04 remain walk-in only.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {seatsQuery.isLoading ? (
              <DashboardSkeleton />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {reservableSeats.map((seat) => (
                  <div
                    key={seat.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-3.5"
                  >
                    <div>
                      <p className="tabular-mono text-sm font-semibold text-[#111827]">
                        {seat.seat_code}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        {seat.area?.floor_label} · {seat.capacity} seats
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setQrSeat(seat)}
                    >
                      <QrCode className="h-3.5 w-3.5" strokeWidth={1.75} />
                      QR Label
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Table Bookings & Policy Enforcement */}
        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Project &amp; Research Table Bookings</CardTitle>
                <CardDescription>
                  Monitor table usage, check in arriving teams, or flag fake/breached
                  reservations with a warning and optional monetary fine
                </CardDescription>
              </div>
              <div className="w-44">
                <Select
                  aria-label="Filter bookings by status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as SeatBookingStatus | 'all'
                    )
                  }
                >
                  <option value="all">All Bookings</option>
                  <option value="reserved">Reserved</option>
                  <option value="checked_in">Checked In</option>
                  <option value="breached">Breached</option>
                  <option value="no_show">No-Show</option>
                  <option value="cancelled">Cancelled</option>
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {bookingsQuery.isLoading ? (
              <div className="p-5">
                <DashboardSkeleton />
              </div>
            ) : bookingsQuery.isError ? (
              <div className="p-5">
                <ErrorState
                  message={
                    bookingsQuery.error instanceof Error
                      ? bookingsQuery.error.message
                      : 'Unable to load table bookings.'
                  }
                  onRetry={() => void bookingsQuery.refetch()}
                />
              </div>
            ) : bookings.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={CalendarClock}
                  title="No matching study table bookings"
                  description="Reservations submitted by students for Project, Research, or Hackathon tables appear here."
                />
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                      <tr>
                        <th className="px-5 py-2.5">Table &amp; Floor</th>
                        <th className="px-4 py-2.5">Student</th>
                        <th className="px-4 py-2.5">Academic Purpose</th>
                        <th className="px-4 py-2.5">Window ({timezone})</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-5 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {bookings.map((booking) => (
                        <tr key={booking.id}>
                          <td className="px-5 py-3 text-xs">
                            <div className="tabular-mono font-semibold text-[#111827]">
                              {booking.seat?.seat_code ?? '—'}
                            </div>
                            <div className="text-[11px] text-[#6B7280]">
                              {booking.seat?.area?.floor_label ?? ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div className="font-medium text-[#111827]">
                              {booking.student?.full_name ?? 'Student'}
                            </div>
                            <div className="tabular-mono text-[11px] text-[#6B7280]">
                              {booking.student?.member_code ??
                                booking.student?.email ??
                                ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#374151]">
                            <span className="inline-block rounded border border-[#E5E7EB] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#1E3A5F]">
                              {booking.purpose_category}
                            </span>
                            <p className="mt-1 max-w-xs text-xs text-[#111827]">
                              {booking.purpose_details}
                            </p>
                            {booking.breach_reason ? (
                              <p className="mt-1 text-[11px] text-[#991B1B]">
                                Breach: {booking.breach_reason}
                              </p>
                            ) : null}
                          </td>
                          <td className="tabular-mono whitespace-nowrap px-4 py-3 text-xs text-[#4B5563]">
                            <div>
                              {formatLibraryDate(booking.starts_at, timezone)}
                            </div>
                            <div className="text-[11px] text-[#6B7280]">
                              {formatLibraryTime(booking.starts_at, timezone)} –{' '}
                              {formatLibraryTime(booking.ends_at, timezone)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              tone={getBookingTone(booking.status)}
                              label={booking.status}
                            />
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              {booking.status === 'reserved' ? (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={busyBookingId === booking.id}
                                    onClick={() => void handleStaffCheckIn(booking)}
                                  >
                                    Check In
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={busyBookingId === booking.id}
                                    onClick={() => void handleStaffCancel(booking)}
                                  >
                                    Cancel
                                  </Button>
                                </>
                              ) : null}

                              {booking.status !== 'breached' &&
                              booking.status !== 'cancelled' ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setBreachError(null)
                                    setBreachReason('')
                                    setBreachFineInr('100.00')
                                    setBreachTarget(booking)
                                  }}
                                >
                                  <AlertTriangle
                                    className="h-3.5 w-3.5 text-[#991B1B]"
                                    strokeWidth={1.75}
                                  />
                                  Flag Breach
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
                  {bookings.map((booking) => (
                    <div key={booking.id} className="space-y-2 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="tabular-mono text-sm font-semibold text-[#111827]">
                          {booking.seat?.seat_code ?? '—'} ·{' '}
                          <span className="capitalize">
                            {booking.purpose_category}
                          </span>
                        </span>
                        <StatusBadge
                          tone={getBookingTone(booking.status)}
                          label={booking.status}
                        />
                      </div>
                      <p className="text-xs font-medium text-[#111827]">
                        {booking.student?.full_name ?? 'Student'}
                      </p>
                      <p className="text-xs text-[#4B5563]">
                        {booking.purpose_details}
                      </p>
                      <p className="tabular-mono text-[11px] text-[#6B7280]">
                        {formatLibraryDate(booking.starts_at, timezone)} ·{' '}
                        {formatLibraryTime(booking.starts_at, timezone)} –{' '}
                        {formatLibraryTime(booking.ends_at, timezone)}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {booking.status === 'reserved' ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              disabled={busyBookingId === booking.id}
                              onClick={() => void handleStaffCheckIn(booking)}
                            >
                              Check In
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busyBookingId === booking.id}
                              onClick={() => void handleStaffCancel(booking)}
                            >
                              Cancel
                            </Button>
                          </>
                        ) : null}
                        {booking.status !== 'breached' &&
                        booking.status !== 'cancelled' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setBreachError(null)
                              setBreachReason('')
                              setBreachFineInr('100.00')
                              setBreachTarget(booking)
                            }}
                          >
                            Flag Breach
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

      <TableQrLabelDialog
        open={Boolean(qrSeat)}
        onOpenChange={(open) => {
          if (!open) setQrSeat(null)
        }}
        seat={qrSeat}
      />

      {/* Flag Breach / Issue Warning & Fine Modal */}
      <Dialog
        open={Boolean(breachTarget)}
        onOpenChange={(open) => {
          if (!open) setBreachTarget(null)
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Flag Policy Breach / Fake Booking</DialogTitle>
            <DialogDescription>
              {breachTarget
                ? `${breachTarget.seat?.seat_code ?? 'Study Table'} · ${breachTarget.student?.full_name ?? 'Student'} (${breachTarget.purpose_category})`
                : ''}
            </DialogDescription>
          </DialogHeader>

          {breachError ? (
            <ErrorState title="Unable to flag breach" message={breachError} />
          ) : null}

          <form onSubmit={(e) => void handleSubmitBreach(e)} className="space-y-4">
            <div className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>
                Flagging marks the reservation as <span className="font-mono">breached</span>,
                sends a formal warning notification to the student, records an immutable
                audit entry, and optionally creates an unpaid fine in their Fines ledger.
              </span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="breach-reason">Breach / Misuse Reason (Required)</Label>
              <Textarea
                id="breach-reason"
                rows={3}
                required
                placeholder="e.g., Table reserved under false hackathon claim; used for casual non-academic group hangout."
                value={breachReason}
                onChange={(e) => setBreachReason(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="breach-fine-inr">
                Optional Monetary Fine (INR — enter 0 for formal warning only)
              </Label>
              <Input
                id="breach-fine-inr"
                type="number"
                step="0.01"
                min={0}
                className="tabular-mono"
                value={breachFineInr}
                onChange={(e) => setBreachFineInr(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBreachTarget(null)}
                disabled={breachBusy}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={breachBusy}>
                {breachBusy ? 'Submitting...' : 'Confirm Breach & Issue Notice'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
