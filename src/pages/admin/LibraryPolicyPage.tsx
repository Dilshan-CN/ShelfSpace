import { useQuery } from '@tanstack/react-query'
import { Settings } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { getSupabaseClient } from '@/lib/supabase'
import { formatLibraryDateTime } from '@/lib/date'
import { formatPaiseToInr } from '@/lib/utils'
import type { LibrarySettings } from '@/types/database'

async function fetchLibraryPolicy(): Promise<LibrarySettings | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('library_settings')
    .select('*')
    .eq('singleton_key', true)
    .maybeSingle()

  if (error) {
    throw new Error('Unable to load library policy settings.')
  }

  return (data as LibrarySettings | null) ?? null
}

export function LibraryPolicyPage() {
  const query = useQuery({
    queryKey: ['library-policy'],
    queryFn: fetchLibraryPolicy,
  })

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
        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <CardTitle>{query.data.library_name}</CardTitle>
            <CardDescription>
              Read-only Phase 1 view of persisted circulation, fine, and module
              settings (policy editing ships in Phase 6).
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <tbody className="divide-y divide-[#E5E7EB]">
                <tr>
                  <td className="px-5 py-3 text-xs text-[#4B5563]">Timezone</td>
                  <td className="tabular-mono px-5 py-3 text-right text-xs font-medium text-[#111827]">
                    {query.data.timezone}
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 text-xs text-[#4B5563]">
                    Max Active Loans per Student
                  </td>
                  <td className="tabular-mono px-5 py-3 text-right text-xs font-medium text-[#111827]">
                    {query.data.max_active_loans}
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 text-xs text-[#4B5563]">
                    Loan Duration
                  </td>
                  <td className="tabular-mono px-5 py-3 text-right text-xs font-medium text-[#111827]">
                    {query.data.loan_duration_days} days
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 text-xs text-[#4B5563]">
                    Renewals &amp; Extension
                  </td>
                  <td className="tabular-mono px-5 py-3 text-right text-xs font-medium text-[#111827]">
                    {query.data.max_renewals} max ·{' '}
                    {query.data.renewal_extension_days} days each
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 text-xs text-[#4B5563]">
                    Grace Period
                  </td>
                  <td className="tabular-mono px-5 py-3 text-right text-xs font-medium text-[#111827]">
                    {query.data.grace_period_days} days
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 text-xs text-[#4B5563]">
                    Overdue Fine Rate &amp; Cap
                  </td>
                  <td className="tabular-mono px-5 py-3 text-right text-xs font-medium text-[#111827]">
                    {formatPaiseToInr(query.data.fine_per_day_paise)} / day ·
                    Cap{' '}
                    {query.data.fine_cap_paise !== null
                      ? formatPaiseToInr(query.data.fine_cap_paise)
                      : 'None'}
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 text-xs text-[#4B5563]">
                    Max Unpaid Fine Before Borrowing Block
                  </td>
                  <td className="tabular-mono px-5 py-3 text-right text-xs font-medium text-[#111827]">
                    {formatPaiseToInr(query.data.max_unpaid_fine_paise)}
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 text-xs text-[#4B5563]">
                    Reservation Pickup Window
                  </td>
                  <td className="tabular-mono px-5 py-3 text-right text-xs font-medium text-[#111827]">
                    {query.data.reservation_pickup_hours} hours
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 text-xs text-[#4B5563]">
                    Reservations / Self-Registration / Seat Booking
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <StatusBadge
                        tone={query.data.reservation_enabled ? 'available' : 'maintenance'}
                        label={query.data.reservation_enabled ? 'Holds On' : 'Holds Off'}
                      />
                      <StatusBadge
                        tone={query.data.self_registration_enabled ? 'available' : 'maintenance'}
                        label={query.data.self_registration_enabled ? 'Self-Reg On' : 'Invite Only'}
                      />
                      <StatusBadge
                        tone={query.data.seat_booking_enabled ? 'available' : 'maintenance'}
                        label={query.data.seat_booking_enabled ? 'Seats On' : 'Seats Off'}
                      />
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 text-xs text-[#4B5563]">
                    Last Updated
                  </td>
                  <td className="tabular-mono px-5 py-3 text-right text-xs text-[#6B7280]">
                    {formatLibraryDateTime(
                      query.data.updated_at,
                      query.data.timezone
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </AppShell>
  )
}
