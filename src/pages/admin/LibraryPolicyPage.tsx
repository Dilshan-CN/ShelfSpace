import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Settings } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import {
  adminUpdateLibrarySettings,
  fetchLibraryPolicySettings,
} from '@/services/adminService'
import { formatLibraryDateTime } from '@/lib/date'
import { formatPaiseToInr } from '@/lib/utils'

function paiseToInrInput(paise: number | null): string {
  if (paise === null || paise === undefined) return ''
  return (paise / 100).toFixed(2)
}

function inrInputToPaise(raw: string, fieldLabel: string): number {
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new Error(`${fieldLabel} is required.`)
  }
  const num = Number(trimmed)
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`${fieldLabel} must be a non-negative INR amount.`)
  }
  return Math.round(num * 100)
}

export function LibraryPolicyPage() {
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['library-policy'],
    queryFn: fetchLibraryPolicySettings,
  })

  const [timezone, setTimezone] = useState('Asia/Kolkata')
  const [maxActiveLoans, setMaxActiveLoans] = useState('5')
  const [loanDurationDays, setLoanDurationDays] = useState('14')
  const [maxRenewals, setMaxRenewals] = useState('2')
  const [renewalExtensionDays, setRenewalExtensionDays] = useState('7')
  const [gracePeriodDays, setGracePeriodDays] = useState('1')
  const [finePerDayInr, setFinePerDayInr] = useState('5.00')
  const [fineCapInr, setFineCapInr] = useState('250.00')
  const [maxUnpaidFineInr, setMaxUnpaidFineInr] = useState('0.00')
  const [reservationPickupHours, setReservationPickupHours] = useState('48')
  const [reservationEnabled, setReservationEnabled] = useState(true)
  const [seatBookingEnabled, setSeatBookingEnabled] = useState(false)

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  useEffect(() => {
    const s = query.data
    if (!s) return
    setTimezone(s.timezone)
    setMaxActiveLoans(String(s.max_active_loans))
    setLoanDurationDays(String(s.loan_duration_days))
    setMaxRenewals(String(s.max_renewals))
    setRenewalExtensionDays(String(s.renewal_extension_days))
    setGracePeriodDays(String(s.grace_period_days))
    setFinePerDayInr(paiseToInrInput(s.fine_per_day_paise))
    setFineCapInr(s.fine_cap_paise !== null ? paiseToInrInput(s.fine_cap_paise) : '')
    setMaxUnpaidFineInr(paiseToInrInput(s.max_unpaid_fine_paise))
    setReservationPickupHours(String(s.reservation_pickup_hours))
    setReservationEnabled(s.reservation_enabled)
    setSeatBookingEnabled(s.seat_booking_enabled)
  }, [query.data])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    setFeedback(null)

    try {
      const parsedMaxLoans = Number(maxActiveLoans)
      const parsedLoanDays = Number(loanDurationDays)
      const parsedMaxRenewals = Number(maxRenewals)
      const parsedExtensionDays = Number(renewalExtensionDays)
      const parsedGraceDays = Number(gracePeriodDays)
      const parsedPickupHours = Number(reservationPickupHours)

      if (!Number.isInteger(parsedMaxLoans) || parsedMaxLoans < 1) {
        throw new Error('Max Active Loans must be an integer >= 1.')
      }
      if (!Number.isInteger(parsedLoanDays) || parsedLoanDays < 1) {
        throw new Error('Loan Duration must be an integer >= 1 day.')
      }
      if (!Number.isInteger(parsedMaxRenewals) || parsedMaxRenewals < 0) {
        throw new Error('Max Renewals must be an integer >= 0.')
      }
      if (!Number.isInteger(parsedExtensionDays) || parsedExtensionDays < 1) {
        throw new Error('Renewal Extension must be an integer >= 1 day.')
      }
      if (!Number.isInteger(parsedGraceDays) || parsedGraceDays < 0) {
        throw new Error('Grace Period must be an integer >= 0 days.')
      }
      if (!Number.isInteger(parsedPickupHours) || parsedPickupHours < 1) {
        throw new Error('Reservation Pickup Window must be an integer >= 1 hour.')
      }

      const finePerDayPaise = inrInputToPaise(finePerDayInr, 'Fine per Day (INR)')
      const maxUnpaidPaise = inrInputToPaise(
        maxUnpaidFineInr,
        'Max Unpaid Fine Threshold (INR)'
      )
      const fineCapPaise =
        fineCapInr.trim().length > 0
          ? inrInputToPaise(fineCapInr, 'Fine Cap (INR)')
          : null

      const updated = await adminUpdateLibrarySettings({
        timezone: timezone.trim(),
        max_active_loans: parsedMaxLoans,
        loan_duration_days: parsedLoanDays,
        max_renewals: parsedMaxRenewals,
        renewal_extension_days: parsedExtensionDays,
        grace_period_days: parsedGraceDays,
        fine_per_day_paise: finePerDayPaise,
        fine_cap_paise: fineCapPaise,
        max_unpaid_fine_paise: maxUnpaidPaise,
        reservation_pickup_hours: parsedPickupHours,
        reservation_enabled: reservationEnabled,
        seat_booking_enabled: seatBookingEnabled,
      })

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['library-policy'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ])

      setFeedback(
        `Saved policy settings (Fine: ${formatPaiseToInr(updated.fine_per_day_paise)}/day). Audit entry logged.`
      )
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save policy settings.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppShell title="Library Policy">
      {query.isLoading ? (
        <DashboardSkeleton />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof Error
              ? query.error.message
              : 'Unable to load settings.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : !query.data ? (
        <EmptyState
          icon={Settings}
          title="Policy settings row not initialized"
          description="Apply supabase/seed.sql to insert the singleton library_settings configuration."
        />
      ) : (
        <div className="space-y-5">
          {feedback ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{feedback}</span>
            </div>
          ) : null}

          {formError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{formError}</span>
            </div>
          ) : null}

          <Card>
            <CardHeader className="border-b border-[#E5E7EB]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>{query.data.library_name}</CardTitle>
                  <CardDescription>
                    Server-enforced circulation rules, overdue fine tariffs (saved in
                    exact integer paise), and hold queue settings.
                  </CardDescription>
                </div>
                <span className="tabular-mono text-xs text-[#6B7280]">
                  Updated{' '}
                  {formatLibraryDateTime(
                    query.data.updated_at,
                    query.data.timezone
                  )}
                </span>
              </div>
            </CardHeader>

            <CardContent className="pt-5">
              <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="policy-timezone">Library Timezone (IANA)</Label>
                    <Input
                      id="policy-timezone"
                      className="font-mono"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      placeholder="Asia/Kolkata"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="policy-max-loans">
                      Max Active Loans per Student
                    </Label>
                    <Input
                      id="policy-max-loans"
                      type="number"
                      min={1}
                      className="tabular-mono"
                      value={maxActiveLoans}
                      onChange={(e) => setMaxActiveLoans(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="policy-loan-days">Loan Duration (Days)</Label>
                    <Input
                      id="policy-loan-days"
                      type="number"
                      min={1}
                      className="tabular-mono"
                      value={loanDurationDays}
                      onChange={(e) => setLoanDurationDays(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="policy-max-renewals">Max Renewals</Label>
                    <Input
                      id="policy-max-renewals"
                      type="number"
                      min={0}
                      className="tabular-mono"
                      value={maxRenewals}
                      onChange={(e) => setMaxRenewals(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="policy-renewal-days">
                      Renewal Extension (Days)
                    </Label>
                    <Input
                      id="policy-renewal-days"
                      type="number"
                      min={1}
                      className="tabular-mono"
                      value={renewalExtensionDays}
                      onChange={(e) => setRenewalExtensionDays(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="policy-grace-days">Grace Period (Days)</Label>
                    <Input
                      id="policy-grace-days"
                      type="number"
                      min={0}
                      className="tabular-mono"
                      value={gracePeriodDays}
                      onChange={(e) => setGracePeriodDays(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="policy-fine-day">Fine per Day (INR)</Label>
                    <Input
                      id="policy-fine-day"
                      type="number"
                      step="0.01"
                      min={0}
                      className="tabular-mono"
                      value={finePerDayInr}
                      onChange={(e) => setFinePerDayInr(e.target.value)}
                    />
                    <p className="text-[11px] text-[#6B7280]">
                      Stored as integer paise (e.g. INR 5.00 = 500 paise)
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="policy-fine-cap">
                      Fine Cap per Loan (INR, blank = none)
                    </Label>
                    <Input
                      id="policy-fine-cap"
                      type="number"
                      step="0.01"
                      min={0}
                      className="tabular-mono"
                      placeholder="No cap"
                      value={fineCapInr}
                      onChange={(e) => setFineCapInr(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="policy-max-unpaid">
                      Unpaid Fine Block Threshold (INR)
                    </Label>
                    <Input
                      id="policy-max-unpaid"
                      type="number"
                      step="0.01"
                      min={0}
                      className="tabular-mono"
                      value={maxUnpaidFineInr}
                      onChange={(e) => setMaxUnpaidFineInr(e.target.value)}
                    />
                    <p className="text-[11px] text-[#6B7280]">
                      INR 0.00 disables automatic fine-based loan blocks
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="policy-pickup-hours">
                      Reservation Pickup Window (Hours)
                    </Label>
                    <Input
                      id="policy-pickup-hours"
                      type="number"
                      min={1}
                      className="tabular-mono"
                      value={reservationPickupHours}
                      onChange={(e) => setReservationPickupHours(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-3 border-t border-[#E5E7EB] pt-5 sm:grid-cols-2">
                  <label className="flex items-start justify-between gap-3 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-3.5 text-sm">
                    <div>
                      <span className="font-medium text-[#111827]">
                        Reservations Queue Enabled
                      </span>
                      <p className="mt-0.5 text-xs text-[#6B7280]">
                        Allow students to join the FIFO hold queue when all copies
                        are unavailable.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={reservationEnabled}
                      onChange={(e) => setReservationEnabled(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-[#1E3A5F]"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-3.5 text-sm">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[#111827]">
                          Study-Seat Booking Flag
                        </span>
                        <StatusBadge tone="maintenance" label="Future P2" />
                      </div>
                      <p className="mt-0.5 text-xs text-[#6B7280]">
                        Policy toggle persisted for future study-seat booking module.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={seatBookingEnabled}
                      onChange={(e) => setSeatBookingEnabled(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-[#1E3A5F]"
                    />
                  </label>
                </div>

                <div className="flex justify-end border-t border-[#E5E7EB] pt-4">
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Saving Policy...' : 'Save Library Policy'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  )
}
