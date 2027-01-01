import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { IndianRupee, Info } from 'lucide-react'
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
import { useAuth } from '@/features/auth/AuthContext'
import { fetchFines } from '@/services/fineService'
import { formatLibraryDate } from '@/lib/date'
import { formatPaiseToInr } from '@/lib/utils'
import type { FineStatus } from '@/types/database'

function getFineTone(status: FineStatus): StatusTone {
  switch (status) {
    case 'unpaid':
      return 'overdue'
    case 'paid':
      return 'available'
    case 'waived':
      return 'maintenance'
    case 'disputed':
      return 'on_loan'
  }
}

export function StudentFinesPage() {
  const { user } = useAuth()

  const finesQuery = useQuery({
    queryKey: ['student-fines', user?.id],
    queryFn: () => fetchFines({ memberId: user!.id, status: 'all' }),
    enabled: Boolean(user?.id),
  })

  const fines = finesQuery.data ?? []
  const unpaidTotalPaise = fines
    .filter((f) => f.status === 'unpaid')
    .reduce((sum, f) => sum + Number(f.amount_paise), 0)

  return (
    <AppShell
      title="My Fines"
      primaryAction={
        <Button asChild variant="outline" size="sm">
          <Link to="/student/loans">My Loans</Link>
        </Button>
      }
    >
      <div className="space-y-6">
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-4 text-xs text-[#1E40AF]"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>
            Offline settlement policy: Fines are calculated from configured
            library policy rates and settled directly at the circulation desk.
            Online payment gateways are not used.
          </span>
        </div>

        {finesQuery.isLoading ? (
          <DashboardSkeleton />
        ) : finesQuery.isError ? (
          <ErrorState
            message={
              finesQuery.error instanceof Error
                ? finesQuery.error.message
                : 'Unable to load your fines.'
            }
            onRetry={() => void finesQuery.refetch()}
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Card>
                <CardHeader className="pb-1">
                  <CardDescription>Outstanding Balance</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                    {formatPaiseToInr(unpaidTotalPaise)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1">
                  <CardDescription>Assessed Entries</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                    {fines.length}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Fine Ledger</CardTitle>
                <CardDescription>
                  Itemized overdue assessments and staff settlement notes
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {fines.length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon={IndianRupee}
                      title="No fines assessed"
                      description="You have a clean borrowing record with zero overdue fines."
                    />
                  </div>
                ) : (
                  <>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                          <tr>
                            <th className="px-5 py-2.5">Book &amp; Copy</th>
                            <th className="px-4 py-2.5">Reason</th>
                            <th className="px-4 py-2.5">Status</th>
                            <th className="px-4 py-2.5 text-right">Assessed</th>
                            <th className="px-5 py-2.5 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E7EB]">
                          {fines.map((fine) => (
                            <tr key={fine.id}>
                              <td className="px-5 py-3 text-xs">
                                <div className="font-medium text-[#111827]">
                                  {fine.seat_booking
                                    ? `Study Table Breach · ${fine.seat_booking.seat?.seat_code ?? 'Study Table'}`
                                    : fine.loan?.copy?.book?.title ?? 'Library Loan'}
                                </div>
                                <div className="tabular-mono text-[11px] text-[#6B7280]">
                                  {fine.seat_booking
                                    ? `${fine.seat_booking.purpose_category} · ${fine.seat_booking.purpose_details}`
                                    : fine.loan?.copy?.accession_number ?? '—'}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs text-[#4B5563]">
                                <div>{fine.reason}</div>
                                {fine.adjustment_reason ? (
                                  <div className="mt-0.5 text-[11px] text-[#6B7280]">
                                    Note: {fine.adjustment_reason}
                                  </div>
                                ) : null}
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge
                                  tone={getFineTone(fine.status)}
                                  label={fine.status}
                                />
                              </td>
                              <td className="tabular-mono px-4 py-3 text-right text-xs text-[#6B7280]">
                                {formatLibraryDate(fine.assessed_at)}
                              </td>
                              <td className="tabular-mono px-5 py-3 text-right text-xs font-semibold text-[#111827]">
                                {formatPaiseToInr(fine.amount_paise)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="divide-y divide-[#E5E7EB] md:hidden">
                      {fines.map((fine) => (
                        <div key={fine.id} className="space-y-1.5 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="tabular-mono text-sm font-semibold text-[#111827]">
                              {formatPaiseToInr(fine.amount_paise)}
                            </span>
                            <StatusBadge
                              tone={getFineTone(fine.status)}
                              label={fine.status}
                            />
                          </div>
                          <p className="text-xs font-medium text-[#111827]">
                            {fine.seat_booking
                              ? `Study Table Breach · ${fine.seat_booking.seat?.seat_code ?? 'Study Table'}`
                              : fine.loan?.copy?.book?.title ?? 'Library Loan'}
                          </p>
                          <p className="text-xs text-[#4B5563]">{fine.reason}</p>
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
    </AppShell>
  )
}
