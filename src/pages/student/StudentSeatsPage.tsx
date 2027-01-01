import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  QrCode,
  ShieldAlert,
  Users,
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
import { StatusBadge, type StatusTone } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { QrScannerPanel } from '@/features/qr/QrScannerPanel'
import { useAuth } from '@/features/auth/AuthContext'
import { fetchLibraryPolicySettings } from '@/services/adminService'
import {
  bookStudyTableRpc,
  cancelStudyBookingRpc,
  checkInStudyTableRpc,
  fetchMySeatBookings,
  fetchSeatAvailability,
} from '@/services/seatService'
import {
  DEFAULT_LIBRARY_TIMEZONE,
  formatLibraryDate,
  formatLibraryTime,
  getTodayDateInTimezone,
  zonedDateTimeToIso,
} from '@/lib/date'
import type {
  SeatAvailabilityItem,
  SeatBookingDetail,
  SeatBookingStatus,
  SeatPurposeCategory,
} from '@/types/database'

const START_TIME_OPTIONS: string[] = []
for (let hour = 8; hour <= 20; hour++) {
  START_TIME_OPTIONS.push(`${String(hour).padStart(2, '0')}:00`)
  if (hour < 20) {
    START_TIME_OPTIONS.push(`${String(hour).padStart(2, '0')}:30`)
  }
}

const DURATION_OPTIONS = [
  { label: '30 minutes', minutes: 30 },
  { label: '1 hour', minutes: 60 },
  { label: '1.5 hours', minutes: 90 },
  { label: '2 hours', minutes: 120 },
  { label: '3 hours', minutes: 180 },
  { label: '4 hours (max)', minutes: 240 },
]

const PURPOSE_OPTIONS: Array<{
  value: SeatPurposeCategory
  label: string
  hint: string
}> = [
  {
    value: 'project',
    label: 'Project',
    hint: 'Capstone, coursework, or engineering build session',
  },
  {
    value: 'research',
    label: 'Research',
    hint: 'Literature review, thesis drafting, or team synthesis',
  },
  {
    value: 'hackathon',
    label: 'Hackathon',
    hint: 'Time-boxed sprint, prototype preparation, or competition',
  },
]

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

function addMinutesToIso(startIso: string, minutes: number): string {
  return new Date(new Date(startIso).getTime() + minutes * 60000).toISOString()
}

export function StudentSeatsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const settingsQuery = useQuery({
    queryKey: ['library-policy'],
    queryFn: fetchLibraryPolicySettings,
  })

  const timezone =
    settingsQuery.data?.timezone ?? DEFAULT_LIBRARY_TIMEZONE
  const seatBookingEnabled =
    settingsQuery.data?.seat_booking_enabled ?? false

  const [selectedFloor, setSelectedFloor] = useState<'floor-1' | 'floor-2'>(
    'floor-2'
  )
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getTodayDateInTimezone(DEFAULT_LIBRARY_TIMEZONE)
  )
  const [startTime, setStartTime] = useState<string>('10:00')
  const [durationMinutes, setDurationMinutes] = useState<number>(120)

  const [bookingTable, setBookingTable] = useState<SeatAvailabilityItem | null>(
    null
  )
  const [purposeCategory, setPurposeCategory] =
    useState<SeatPurposeCategory>('project')
  const [purposeDetails, setPurposeDetails] = useState('')
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false)
  const [bookSubmitting, setBookSubmitting] = useState(false)
  const [bookError, setBookError] = useState<string | null>(null)

  const [checkInBooking, setCheckInBooking] =
    useState<SeatBookingDetail | null>(null)
  const [checkInBusy, setCheckInBusy] = useState(false)
  const [checkInError, setCheckInError] = useState<string | null>(null)

  const [cancellingBooking, setCancellingBooking] =
    useState<SeatBookingDetail | null>(null)
  const [cancelBusy, setCancelBusy] = useState(false)

  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const availabilityQuery = useQuery({
    queryKey: ['seat-availability', selectedDate],
    queryFn: () => fetchSeatAvailability(selectedDate),
    enabled: Boolean(user?.id && seatBookingEnabled),
  })

  const myBookingsQuery = useQuery({
    queryKey: ['my-seat-bookings', user?.id],
    queryFn: () => fetchMySeatBookings(user!.id),
    enabled: Boolean(user?.id && seatBookingEnabled),
  })

  const desiredStartIso = useMemo(
    () => zonedDateTimeToIso(selectedDate, startTime, timezone),
    [selectedDate, startTime, timezone]
  )
  const desiredEndIso = useMemo(
    () => addMinutesToIso(desiredStartIso, durationMinutes),
    [desiredStartIso, durationMinutes]
  )

  const floorTables = useMemo(
    () =>
      (availabilityQuery.data ?? []).filter(
        (seat) => seat.map_floor_id === selectedFloor
      ),
    [availabilityQuery.data, selectedFloor]
  )

  const reservableTables = useMemo(
    () => floorTables.filter((s) => s.table_mode === 'reservable_academic'),
    [floorTables]
  )

  const walkInTables = useMemo(
    () => floorTables.filter((s) => s.table_mode === 'open_walkin'),
    [floorTables]
  )

  function hasSlotConflict(seat: SeatAvailabilityItem): boolean {
    const startMs = new Date(desiredStartIso).getTime()
    const endMs = new Date(desiredEndIso).getTime()
    return seat.booked_slots.some((slot) => {
      const s = new Date(slot.starts_at).getTime()
      const e = new Date(slot.ends_at).getTime()
      return s < endMs && e > startMs
    })
  }

  async function invalidateSeatQueries() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['seat-availability'] }),
      queryClient.invalidateQueries({ queryKey: ['my-seat-bookings'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications-list'] }),
      queryClient.invalidateQueries({
        queryKey: ['unread-notifications-count'],
      }),
    ])
  }

  function openReserveDialog(seat: SeatAvailabilityItem) {
    setBookingTable(seat)
    setPurposeCategory('project')
    setPurposeDetails('')
    setDisclaimerAccepted(false)
    setBookError(null)
  }

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault()
    if (!bookingTable) return
    setBookSubmitting(true)
    setBookError(null)
    setFeedbackMsg(null)
    setActionError(null)

    try {
      await bookStudyTableRpc({
        seatId: bookingTable.seat_id,
        startsAtIso: desiredStartIso,
        endsAtIso: desiredEndIso,
        purposeCategory,
        purposeDetails,
        disclaimerAccepted,
      })

      setFeedbackMsg(
        `Reserved table ${bookingTable.seat_code} for ${purposeCategory} (${formatLibraryTime(desiredStartIso, timezone)} – ${formatLibraryTime(desiredEndIso, timezone)}). Check in using the table QR within 15 minutes of start.`
      )
      setBookingTable(null)
      await invalidateSeatQueries()
    } catch (err) {
      setBookError(
        err instanceof Error ? err.message : 'Unable to reserve study table.'
      )
    } finally {
      setBookSubmitting(false)
    }
  }

  async function handleQrCheckIn(token: string) {
    if (!checkInBooking) return
    setCheckInBusy(true)
    setCheckInError(null)
    setFeedbackMsg(null)
    try {
      const result = await checkInStudyTableRpc(checkInBooking.id, token)
      setFeedbackMsg(
        `Checked in cleanly to table ${result.seat_code}.`
      )
      setCheckInBooking(null)
      await invalidateSeatQueries()
    } catch (err) {
      setCheckInError(
        err instanceof Error ? err.message : 'Unable to complete table check-in.'
      )
    } finally {
      setCheckInBusy(false)
    }
  }

  async function handleConfirmCancel() {
    if (!cancellingBooking) return
    setCancelBusy(true)
    setActionError(null)
    setFeedbackMsg(null)
    try {
      await cancelStudyBookingRpc(cancellingBooking.id)
      setFeedbackMsg(
        `Cancelled reservation for table ${cancellingBooking.seat?.seat_code ?? ''}.`
      )
      setCancellingBooking(null)
      await invalidateSeatQueries()
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to cancel reservation.'
      )
      setCancellingBooking(null)
    } finally {
      setCancelBusy(false)
    }
  }

  if (settingsQuery.isLoading) {
    return (
      <AppShell title="Study Spaces">
        <DashboardSkeleton />
      </AppShell>
    )
  }

  if (!seatBookingEnabled) {
    return (
      <AppShell title="Study Spaces">
        <EmptyState
          icon={Calendar}
          title="Study table reservations are currently disabled"
          description="Library administration has turned off advance table booking in Library Policy. Open walk-in tables remain available on both floors."
        />
      </AppShell>
    )
  }

  const myBookings = myBookingsQuery.data ?? []

  return (
    <AppShell title="Study Spaces">
      <div className="space-y-6">
        {feedbackMsg ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs text-[#065F46]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{feedbackMsg}</span>
          </div>
        ) : null}

        {actionError ? (
          <ErrorState title="Booking update failed" message={actionError} />
        ) : null}

        <div
          role="note"
          className="flex items-start gap-2.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>
            <strong>Academic Use Policy:</strong> Tables <span className="font-mono">T01</span> and{' '}
            <span className="font-mono">T02</span> on each floor are strictly reserved for{' '}
            <strong>Project, Research, and Hackathon</strong> work. Tables{' '}
            <span className="font-mono">T03</span> and <span className="font-mono">T04</span> are
            open walk-in quiet study tables. Fake bookings or misuse may result in a warning and
            monetary fine.
          </span>
        </div>

        {/* Floor & Time Window Filter Bar */}
        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <CardTitle>Select Floor &amp; Time Slot</CardTitle>
            <CardDescription>
              All timestamps follow configured library timezone ({timezone})
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Library Floor</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={selectedFloor === 'floor-1' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedFloor('floor-1')}
                  >
                    Floor 1
                  </Button>
                  <Button
                    type="button"
                    variant={selectedFloor === 'floor-2' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedFloor('floor-2')}
                  >
                    Floor 2
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="seat-date">Date</Label>
                <Input
                  id="seat-date"
                  type="date"
                  className="tabular-mono"
                  value={selectedDate}
                  min={getTodayDateInTimezone(timezone)}
                  onChange={(e) => setSelectedDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="seat-start-time">Start Time</Label>
                <Select
                  id="seat-start-time"
                  className="tabular-mono"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                >
                  {START_TIME_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="seat-duration">Duration</Label>
                <Select
                  id="seat-duration"
                  value={String(durationMinutes)}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                >
                  {DURATION_OPTIONS.map((d) => (
                    <option key={d.minutes} value={d.minutes}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <p className="tabular-mono mt-3 text-xs text-[#4B5563]">
              Selected window: {formatLibraryDate(desiredStartIso, timezone)} ·{' '}
              {formatLibraryTime(desiredStartIso, timezone)} –{' '}
              {formatLibraryTime(desiredEndIso, timezone)}
            </p>
          </CardContent>
        </Card>

        {availabilityQuery.isLoading ? (
          <DashboardSkeleton />
        ) : availabilityQuery.isError ? (
          <ErrorState
            message={
              availabilityQuery.error instanceof Error
                ? availabilityQuery.error.message
                : 'Unable to load study tables.'
            }
            onRetry={() => void availabilityQuery.refetch()}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Reservable Academic Tables (T01, T02) */}
            <div className="space-y-4 lg:col-span-2">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-lg font-semibold text-[#111827]">
                  Reservable Project / Research / Hackathon Tables
                </h2>
                <span className="tabular-mono text-xs text-[#6B7280]">
                  {selectedFloor === 'floor-1' ? 'Floor 1' : 'Floor 2'} · T01 &amp; T02
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {reservableTables.map((seat) => {
                  const conflict = hasSlotConflict(seat)
                  const isActiveSeat = seat.seat_status === 'active'
                  const slotPast = new Date(desiredEndIso).getTime() <= Date.now()

                  return (
                    <Card key={seat.seat_id} className="flex flex-col justify-between">
                      <CardHeader className="border-b border-[#E5E7EB] pb-3">
                        <div className="flex items-center justify-between gap-2">
                          <CardTitle className="tabular-mono text-base">
                            {seat.seat_code}
                          </CardTitle>
                          <StatusBadge
                            tone={
                              !isActiveSeat
                                ? 'maintenance'
                                : conflict
                                  ? 'on_loan'
                                  : 'available'
                            }
                            label={
                              !isActiveSeat
                                ? seat.seat_status
                                : conflict
                                  ? 'Slot Reserved'
                                  : 'Slot Open'
                            }
                          />
                        </div>
                        <CardDescription className="text-xs">
                          {seat.area_name} ·{' '}
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" strokeWidth={1.75} />
                            {seat.capacity} seats
                          </span>
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-4">
                        <div className="space-y-2">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-[#6B7280]">
                            Bookings on {selectedDate}
                          </p>
                          {seat.booked_slots.length === 0 ? (
                            <p className="text-xs text-[#6B7280]">
                              No active reservations on this date.
                            </p>
                          ) : (
                            <ul className="space-y-1.5">
                              {seat.booked_slots.map((slot) => (
                                <li
                                  key={slot.booking_id}
                                  className="flex items-center justify-between rounded border border-[#E5E7EB] bg-[#FAF9F6] px-2.5 py-1.5 text-xs"
                                >
                                  <span className="tabular-mono text-[#111827]">
                                    {formatLibraryTime(slot.starts_at, timezone)} –{' '}
                                    {formatLibraryTime(slot.ends_at, timezone)}
                                  </span>
                                  <span className="text-[11px] capitalize text-[#4B5563]">
                                    {slot.purpose_category}
                                    {slot.is_mine ? ' (Yours)' : ''}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          disabled={!isActiveSeat || conflict || slotPast}
                          onClick={() => openReserveDialog(seat)}
                          className="w-full"
                        >
                          {slotPast
                            ? 'Window Elapsed'
                            : conflict
                              ? 'Already Reserved'
                              : 'Reserve Table'}
                        </Button>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            </div>

            {/* Open Walk-In Quiet Study Tables (T03, T04) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-lg font-semibold text-[#111827]">
                  Open Walk-In Tables
                </h2>
                <span className="tabular-mono text-xs text-[#6B7280]">T03 &amp; T04</span>
              </div>

              <Card>
                <CardContent className="divide-y divide-[#E5E7EB] p-0">
                  {walkInTables.map((seat) => (
                    <div key={seat.seat_id} className="space-y-1.5 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="tabular-mono text-sm font-semibold text-[#111827]">
                          {seat.seat_code}
                        </span>
                        <StatusBadge tone="maintenance" label="Walk-In Only" />
                      </div>
                      <p className="text-xs text-[#4B5563]">
                        Open seating ({seat.capacity} seats) for quiet individual study. No
                        booking required or accepted.
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* My Study Table Bookings */}
        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <CardTitle>My Study Table Bookings</CardTitle>
            <CardDescription>
              Check in via table QR within 15 minutes of your start time to prevent
              automatic no-show release
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {myBookingsQuery.isLoading ? (
              <div className="p-5">
                <DashboardSkeleton />
              </div>
            ) : myBookings.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Clock}
                  title="No study table bookings yet"
                  description="Select an available T01 or T02 table above to book a Project, Research, or Hackathon session."
                />
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {myBookings.map((booking) => (
                  <div
                    key={booking.id}
                    className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular-mono text-sm font-semibold text-[#111827]">
                          {booking.seat?.seat_code ?? 'Study Table'}
                        </span>
                        <StatusBadge
                          tone={getBookingTone(booking.status)}
                          label={booking.status}
                        />
                        <span className="rounded border border-[#E5E7EB] bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-medium capitalize text-[#374151]">
                          {booking.purpose_category}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#374151]">
                        {booking.purpose_details}
                      </p>
                      <p className="tabular-mono text-xs text-[#6B7280]">
                        {booking.seat?.area?.floor_label ?? ''} ·{' '}
                        {formatLibraryDate(booking.starts_at, timezone)} ·{' '}
                        {formatLibraryTime(booking.starts_at, timezone)} –{' '}
                        {formatLibraryTime(booking.ends_at, timezone)}
                      </p>
                      {booking.status === 'breached' && booking.breach_reason ? (
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-[#991B1B]">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                          <span>
                            Policy breach: {booking.breach_reason}.{' '}
                            <Link
                              to="/student/fines"
                              className="font-medium underline underline-offset-2"
                            >
                              View Fines
                            </Link>
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {booking.status === 'reserved' ? (
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setCheckInError(null)
                            setCheckInBooking(booking)
                          }}
                        >
                          <QrCode className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Check In (QR)
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setCancellingBooking(booking)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Reserve Table Modal with Mandatory Purpose + Academic Policy Disclaimer */}
      <Dialog
        open={Boolean(bookingTable)}
        onOpenChange={(open) => {
          if (!open) setBookingTable(null)
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Reserve Table {bookingTable?.seat_code ?? ''}
            </DialogTitle>
            <DialogDescription className="tabular-mono">
              {formatLibraryDate(desiredStartIso, timezone)} ·{' '}
              {formatLibraryTime(desiredStartIso, timezone)} –{' '}
              {formatLibraryTime(desiredEndIso, timezone)}
            </DialogDescription>
          </DialogHeader>

          {bookError ? (
            <ErrorState title="Unable to reserve table" message={bookError} />
          ) : null}

          <form onSubmit={(e) => void handleConfirmBooking(e)} className="space-y-4">
            <div className="space-y-2">
              <Label>Academic Purpose</Label>
              <div className="grid gap-2 sm:grid-cols-3">
                {PURPOSE_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={`cursor-pointer rounded-md border p-2.5 text-xs transition-colors ${
                      purposeCategory === opt.value
                        ? 'border-[#1E3A5F] bg-[#EFF6FF] text-[#111827]'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-medium text-[#111827]">
                      <input
                        type="radio"
                        name="purpose_category"
                        value={opt.value}
                        checked={purposeCategory === opt.value}
                        onChange={() => setPurposeCategory(opt.value)}
                        className="accent-[#1E3A5F]"
                      />
                      <span>{opt.label}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#6B7280]">
                      {opt.hint}
                    </p>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="purpose-details">
                Project / Research Topic or Team Name
              </Label>
              <Input
                id="purpose-details"
                required
                placeholder="e.g., Smart Grid Telemetry Prototype — Team Beta"
                value={purposeDetails}
                onChange={(e) => setPurposeDetails(e.target.value)}
              />
            </div>

            <div className="space-y-3 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <p className="font-semibold text-[#78350F]">
                  Academic Use Policy Disclaimer
                </p>
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 leading-relaxed">
                <input
                  type="checkbox"
                  checked={disclaimerAccepted}
                  onChange={(e) => setDisclaimerAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#1E3A5F]"
                />
                <span>
                  I confirm this table is reserved strictly for legitimate Project,
                  Research, or Hackathon work. I understand that fake bookings, casual
                  misuse, or breaching reservation rules will result in a formal warning
                  and a monetary fine.
                </span>
              </label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBookingTable(null)}
                disabled={bookSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  bookSubmitting ||
                  !disclaimerAccepted ||
                  purposeDetails.trim().length === 0
                }
              >
                {bookSubmitting ? 'Reserving...' : 'Confirm Reservation'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Check In Modal (Camera QR or Manual Table QR Token) */}
      <Dialog
        open={Boolean(checkInBooking)}
        onOpenChange={(open) => {
          if (!open) setCheckInBooking(null)
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Check In to Table {checkInBooking?.seat?.seat_code ?? ''}
            </DialogTitle>
            <DialogDescription>
              Scan the QR sticker on your reserved study table or paste its token
              to check in cleanly.
            </DialogDescription>
          </DialogHeader>

          {checkInError ? (
            <ErrorState title="Check-in rejected" message={checkInError} />
          ) : null}

          <QrScannerPanel
            resolving={checkInBusy}
            onResolveIdentifier={handleQrCheckIn}
            inputLabel="Table QR Token"
            placeholder="Scan or paste table QR token..."
            submitLabel="Confirm Check In"
            scannerPrompt="Point camera at the study table QR label"
          />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCheckInBooking(null)}
              disabled={checkInBusy}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Booking Confirmation Dialog */}
      <Dialog
        open={Boolean(cancellingBooking)}
        onOpenChange={(open) => {
          if (!open) setCancellingBooking(null)
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Study Table Reservation</DialogTitle>
            <DialogDescription>
              Release table {cancellingBooking?.seat?.seat_code ?? ''} so another team can book this slot?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCancellingBooking(null)}
              disabled={cancelBusy}
            >
              Keep Booking
            </Button>
            <Button
              type="button"
              disabled={cancelBusy}
              onClick={() => void handleConfirmCancel()}
            >
              {cancelBusy ? 'Cancelling...' : 'Confirm Cancel'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
