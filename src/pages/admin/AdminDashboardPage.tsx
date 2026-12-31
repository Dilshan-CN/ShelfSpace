import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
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
import { fetchAdminDashboardSummary } from '@/services/dashboardService'
import { formatLibraryDateTime } from '@/lib/date'
import { formatPaiseToInr } from '@/lib/utils'

export function AdminDashboardPage() {
  const summaryQuery = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: fetchAdminDashboardSummary,
  })

  return (
    <AppShell
      title="System Overview"
      primaryAction={
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/admin/analytics">Library Insights</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/admin/settings">Library Policy</Link>
          </Button>
        </div>
      }
    >
      {summaryQuery.isLoading ? (
        <DashboardSkeleton />
      ) : summaryQuery.isError ? (
        <ErrorState
          message={
            summaryQuery.error instanceof Error
              ? summaryQuery.error.message
              : 'Unable to load system overview.'
          }
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : summaryQuery.data ? (
        <div className="space-y-6">
          <section
            aria-label="System metrics"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Registered Accounts</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                  {summaryQuery.data.totalMembersCount}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  <span className="tabular-mono">
                    {summaryQuery.data.studentsCount}
                  </span>{' '}
                  students ·{' '}
                  <span className="tabular-mono">
                    {summaryQuery.data.librariansCount}
                  </span>{' '}
                  librarians ·{' '}
                  <span className="tabular-mono">
                    {summaryQuery.data.adminsCount}
                  </span>{' '}
                  admins
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Departments &amp; Shelves</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                  {summaryQuery.data.departments.length}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Academic departments ·{' '}
                  <span className="tabular-mono">
                    {summaryQuery.data.shelves.length}
                  </span>{' '}
                  shelves
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Catalogue Inventory</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                  {summaryQuery.data.titlesCount}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Titles ·{' '}
                  <span className="tabular-mono">
                    {summaryQuery.data.copiesCount}
                  </span>{' '}
                  physical copies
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
                    {summaryQuery.data.suspendedCount}
                  </span>{' '}
                  suspended/pending accounts
                </p>
              </CardContent>
            </Card>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Operational Policy</CardTitle>
                <CardDescription>
                  Active singleton rules from{' '}
                  <code className="font-mono text-[11px]">
                    library_settings
                  </code>
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {summaryQuery.data.settings ? (
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-[#E5E7EB]">
                      <tr>
                        <td className="px-5 py-3 text-[#4B5563]">
                          Library Timezone
                        </td>
                        <td className="tabular-mono px-5 py-3 text-right font-medium text-[#111827]">
                          {summaryQuery.data.settings.timezone}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 text-[#4B5563]">
                          Loan Duration / Max Active
                        </td>
                        <td className="tabular-mono px-5 py-3 text-right font-medium text-[#111827]">
                          {summaryQuery.data.settings.loan_duration_days}d /{' '}
                          {summaryQuery.data.settings.max_active_loans} books
                        </td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 text-[#4B5563]">
                          Grace Period / Daily Fine
                        </td>
                        <td className="tabular-mono px-5 py-3 text-right font-medium text-[#111827]">
                          {summaryQuery.data.settings.grace_period_days}d /{' '}
                          {formatPaiseToInr(
                            summaryQuery.data.settings.fine_per_day_paise
                          )}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 text-[#4B5563]">
                          Max Unpaid Fine Threshold
                        </td>
                        <td className="tabular-mono px-5 py-3 text-right font-medium text-[#111827]">
                          {formatPaiseToInr(
                            summaryQuery.data.settings.max_unpaid_fine_paise
                          )}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 text-[#4B5563]">
                          Reservation Pickup Window
                        </td>
                        <td className="tabular-mono px-5 py-3 text-right font-medium text-[#111827]">
                          {summaryQuery.data.settings.reservation_pickup_hours}h
                        </td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  <div className="p-5 text-xs text-[#6B7280]">
                    No singleton policy row found. Apply{' '}
                    <code className="font-mono">supabase/seed.sql</code>.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Academic Departments</CardTitle>
                <CardDescription>
                  Configured departments in PostgreSQL
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-[#6B7280]">
                    <tr>
                      <th className="px-5 py-2.5">Department</th>
                      <th className="px-5 py-2.5 text-right">Code</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {summaryQuery.data.departments.map((dept) => (
                      <tr key={dept.id}>
                        <td className="px-5 py-3 font-medium text-[#111827]">
                          {dept.name}
                        </td>
                        <td className="tabular-mono px-5 py-3 text-right text-[#374151]">
                          {dept.code ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-[#E5E7EB]">
              <div>
                <CardTitle>Recent Audit Trail</CardTitle>
                <CardDescription>
                  Append-only operational and security events
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to="/admin/audit">View All</Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-4">
              {summaryQuery.data.recentAuditLogs.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="No audit events recorded yet"
                  description="Circulation transactions, copy updates, fine waivers, and policy changes are logged here automatically."
                />
              ) : (
                <div className="divide-y divide-[#E5E7EB]">
                  {summaryQuery.data.recentAuditLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-2.5">
                        <StatusBadge
                          tone="maintenance"
                          label={entry.action}
                          mono
                        />
                        <span className="text-xs text-[#4B5563]">
                          {entry.entity_type}
                        </span>
                      </div>
                      <span className="tabular-mono text-xs text-[#6B7280]">
                        {formatLibraryDateTime(entry.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </AppShell>
  )
}
