import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowLeftRight, MapPin } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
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
import { fetchLibrarianDashboardSummary } from '@/services/dashboardService'
import { formatLibraryDate } from '@/lib/date'
import { formatPaiseToInr } from '@/lib/utils'

export function LibrarianDashboardPage() {
  const summaryQuery = useQuery({
    queryKey: ['librarian-dashboard'],
    queryFn: fetchLibrarianDashboardSummary,
  })

  return (
    <AppShell
      title="Circulation Desk"
      primaryAction={
        <Button asChild size="sm">
          <Link to="/librarian/shelves">Shelf Directory</Link>
        </Button>
      }
    >
      {summaryQuery.isLoading ? (
        <DashboardSkeleton />
      ) : summaryQuery.isError ? (
        <ErrorState
          message={
            summaryQuery.error instanceof Error
              ? summaryQuery.error.message
              : 'Unable to load librarian metrics.'
          }
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : summaryQuery.data ? (
        <div className="space-y-6">
          <section
            aria-label="Library operational counts"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Catalogued Titles</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                  {summaryQuery.data.titlesCount}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Across {summaryQuery.data.categories.length} categories
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Physical Copies</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                  {summaryQuery.data.totalCopiesCount}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  <span className="tabular-mono">
                    {summaryQuery.data.availableCopiesCount}
                  </span>{' '}
                  available ·{' '}
                  <span className="tabular-mono">
                    {summaryQuery.data.onLoanCopiesCount}
                  </span>{' '}
                  on loan
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Active Loans</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                  {summaryQuery.data.activeLoansCount}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  <span className="tabular-mono">
                    {summaryQuery.data.overdueLoansCount}
                  </span>{' '}
                  currently overdue
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Active Holds &amp; Fines</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                  {summaryQuery.data.activeReservationsCount}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  <span className="tabular-mono">
                    {formatPaiseToInr(summaryQuery.data.unpaidFineTotalPaise)}
                  </span>{' '}
                  unpaid fines
                </p>
              </CardContent>
            </Card>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Copy State Breakdown</CardTitle>
                <CardDescription>
                  Live physical inventory counts by operational status
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                    <tr>
                      <th className="px-5 py-2.5">Status</th>
                      <th className="px-5 py-2.5 text-right">Copies</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    <tr>
                      <td className="px-5 py-3">
                        <StatusBadge tone="available" label="Available" />
                      </td>
                      <td className="tabular-mono px-5 py-3 text-right text-sm font-medium text-[#111827]">
                        {summaryQuery.data.availableCopiesCount}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-3">
                        <StatusBadge tone="on_loan" label="On Loan" />
                      </td>
                      <td className="tabular-mono px-5 py-3 text-right text-sm font-medium text-[#111827]">
                        {summaryQuery.data.onLoanCopiesCount}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-3">
                        <StatusBadge tone="reserved" label="Reserved" />
                      </td>
                      <td className="tabular-mono px-5 py-3 text-right text-sm font-medium text-[#111827]">
                        {summaryQuery.data.reservedCopiesCount}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-3">
                        <StatusBadge tone="maintenance" label="Maintenance" />
                      </td>
                      <td className="tabular-mono px-5 py-3 text-right text-sm font-medium text-[#111827]">
                        {summaryQuery.data.maintenanceCopiesCount}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Recent Active Loans</CardTitle>
                <CardDescription>
                  Latest issued physical copies awaiting return
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                {summaryQuery.data.recentLoans.length === 0 ? (
                  <EmptyState
                    icon={ArrowLeftRight}
                    title="No active loans recorded"
                    description="Circulation transactions issued in Phase 2 will populate this ledger in real time."
                    action={
                      <Button asChild variant="outline" size="sm">
                        <Link to="/librarian/catalogue">View inventory</Link>
                      </Button>
                    }
                  />
                ) : (
                  <div className="divide-y divide-[#E5E7EB]">
                    {summaryQuery.data.recentLoans.map((loan) => (
                      <div
                        key={loan.id}
                        className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                      >
                        <div>
                          <p className="tabular-mono text-xs font-medium text-[#111827]">
                            Loan {loan.id.slice(0, 8)}
                          </p>
                          <p className="mt-0.5 text-xs text-[#6B7280]">
                            Due{' '}
                            <span className="tabular-mono">
                              {formatLibraryDate(loan.due_at)}
                            </span>
                          </p>
                        </div>
                        <StatusBadge tone="on_loan" label="Active" />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="border-b border-[#E5E7EB]">
              <CardTitle>Configured Shelf Locations</CardTitle>
              <CardDescription>
                Active floor, section, rack, and shelf hierarchy (
                <span className="tabular-mono">
                  {summaryQuery.data.shelvesCount}
                </span>{' '}
                total)
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {summaryQuery.data.shelves.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    icon={MapPin}
                    title="No shelf locations configured"
                    description="Run supabase/seed.sql or register shelves to enable Smart Shelf navigation."
                  />
                </div>
              ) : (
                <>
                  {/* Desktop table */}
                  <div className="hidden md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                        <tr>
                          <th className="px-5 py-2.5">Shelf Path</th>
                          <th className="px-5 py-2.5">Floor</th>
                          <th className="px-5 py-2.5">Section</th>
                          <th className="px-5 py-2.5 text-right">Rack</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {summaryQuery.data.shelves.slice(0, 6).map((shelf) => (
                          <tr key={shelf.id}>
                            <td className="tabular-mono px-5 py-3 text-xs font-medium text-[#111827]">
                              {shelf.display_label}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#4B5563]">
                              {shelf.floor_label}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#4B5563]">
                              {shelf.section_name}
                            </td>
                            <td className="tabular-mono px-5 py-3 text-right text-xs text-[#374151]">
                              {shelf.rack_code}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile stacked cards */}
                  <div className="divide-y divide-[#E5E7EB] md:hidden">
                    {summaryQuery.data.shelves.slice(0, 6).map((shelf) => (
                      <div key={shelf.id} className="space-y-1 px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="tabular-mono text-xs font-medium text-[#111827]">
                            {shelf.display_label}
                          </span>
                          <span className="text-xs text-[#6B7280]">
                            {shelf.floor_label}
                          </span>
                        </div>
                        <p className="text-xs text-[#4B5563]">
                          {shelf.section_name} · Rack{' '}
                          <span className="tabular-mono">{shelf.rack_code}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </AppShell>
  )
}
