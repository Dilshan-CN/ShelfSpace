import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, Download } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { fetchLibraryAnalytics } from '@/services/analyticsService'
import { formatPaiseToInr } from '@/lib/utils'
import type { LibraryAnalyticsResponse } from '@/types/database'

const PALETTE = {
  navy: '#1E3A5F',
  teal: '#0F766E',
  amber: '#B45309',
  crimson: '#991B1B',
  slate: '#64748B',
}

type WindowOption = '30' | '90' | '365' | 'all'

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val)
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function buildAnalyticsCsv(data: LibraryAnalyticsResponse, windowLabel: string): string {
  const lines: string[] = []
  lines.push(['ShelfSpace Library Intelligence Report', windowLabel].map(escapeCsvCell).join(','))
  lines.push('')
  lines.push('Summary Metric,Value')
  const s = data.summary
  const summaryRows: Array<[string, string | number]> = [
    ['Total Active Titles', s.total_titles],
    ['Total Physical Copies', s.total_copies],
    ['Available Copies', s.available_copies],
    ['On Loan Copies', s.on_loan_copies],
    ['Reserved Copies', s.reserved_copies],
    ['Maintenance Copies', s.maintenance_copies],
    ['Lost Copies', s.lost_copies],
    ['Withdrawn Copies', s.withdrawn_copies],
    ['Active Loans', s.active_loans],
    ['Overdue Loans', s.overdue_loans],
    ['Active Reservations', s.active_holds],
    ['Unpaid Fines (INR)', (s.unpaid_fines_paise / 100).toFixed(2)],
    ['Collected Fines (INR)', (s.collected_fines_paise / 100).toFixed(2)],
    ['Active Members', s.active_members],
  ]
  for (const [label, value] of summaryRows) {
    lines.push([label, value].map(escapeCsvCell).join(','))
  }

  lines.push('')
  lines.push('Monthly Trend (Last 6 Months)')
  lines.push('Month,Issued,Returned,Overdue')
  for (const row of data.monthly_trend) {
    lines.push([row.month_label, row.issued_count, row.returned_count, row.overdue_count].map(escapeCsvCell).join(','))
  }

  lines.push('')
  lines.push('Category Demand')
  lines.push('Category,Loans,Reservations,Copies')
  for (const row of data.category_demand) {
    lines.push([row.category_name, row.loan_count, row.reservation_count, row.copy_count].map(escapeCsvCell).join(','))
  }

  lines.push('')
  lines.push('High-Demand Stock Planning')
  lines.push('Title,Active Holds,Available Copies,Total Copies,Demand Ratio')
  for (const row of data.high_demand_ratios) {
    lines.push([row.title, row.active_holds, row.available_copies, row.total_copies, row.demand_ratio].map(escapeCsvCell).join(','))
  }

  lines.push('')
  lines.push('Most Borrowed Titles')
  lines.push('Title,Category,Borrows,Active Holds,Available Copies')
  for (const row of data.most_borrowed) {
    lines.push([row.title, row.category_name, row.borrow_count, row.active_holds, row.available_copies].map(escapeCsvCell).join(','))
  }

  lines.push('')
  lines.push('Least Circulated Titles')
  lines.push('Title,Category,Borrows,Total Copies,Available Copies')
  for (const row of data.least_circulated) {
    lines.push([row.title, row.category_name, row.borrow_count, row.total_copies, row.available_copies].map(escapeCsvCell).join(','))
  }

  return `${lines.join('\n')}\n`
}

export function LibrarianAnalyticsPage() {
  const [windowOpt, setWindowOpt] = useState<WindowOption>('90')
  const pDays = windowOpt === 'all' ? null : Number(windowOpt)

  const analyticsQuery = useQuery({
    queryKey: ['library-analytics', pDays],
    queryFn: () => fetchLibraryAnalytics(pDays),
  })

  const windowLabel =
    windowOpt === 'all'
      ? 'All time'
      : windowOpt === '30'
        ? 'Last 30 days'
        : windowOpt === '90'
          ? 'Last 90 days'
          : 'Last 365 days'

  function handleExportCsv() {
    if (!analyticsQuery.data) return
    const csv = buildAnalyticsCsv(analyticsQuery.data, windowLabel)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `shelfspace-analytics-${windowOpt}d.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const data = analyticsQuery.data
  const hasMonthlyActivity =
    (data?.monthly_trend ?? []).some(
      (m) => m.issued_count > 0 || m.returned_count > 0 || m.overdue_count > 0
    )
  const hasCategoryDemand =
    (data?.category_demand ?? []).some(
      (c) => c.loan_count > 0 || c.reservation_count > 0
    )

  const inventoryBreakdown = data
    ? [
        { state: 'Available', count: data.summary.available_copies, color: PALETTE.teal },
        { state: 'On Loan', count: data.summary.on_loan_copies, color: PALETTE.navy },
        { state: 'Reserved', count: data.summary.reserved_copies, color: PALETTE.amber },
        { state: 'Maintenance', count: data.summary.maintenance_copies, color: PALETTE.slate },
        { state: 'Lost', count: data.summary.lost_copies, color: PALETTE.crimson },
      ]
    : []

  return (
    <AppShell
      title="Library Insights"
      primaryAction={
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!data}
          onClick={handleExportCsv}
        >
          <Download className="h-4 w-4" strokeWidth={1.75} />
          Export CSV
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Filter bar */}
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="text-xs text-[#4B5563]">
              Aggregated SQL operational metrics for{' '}
              <span className="font-medium text-[#111827]">{windowLabel}</span>{' '}
              (individual member borrowing histories are never exposed).
            </div>
            <div className="w-44">
              <Select
                value={windowOpt}
                onChange={(e) => setWindowOpt(e.target.value as WindowOption)}
                aria-label="Analytics date window"
              >
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
                <option value="365">Last 365 days</option>
                <option value="all">All time</option>
              </Select>
            </div>
          </CardContent>
        </Card>

        {analyticsQuery.isLoading ? (
          <DashboardSkeleton />
        ) : analyticsQuery.isError ? (
          <ErrorState
            message={
              analyticsQuery.error instanceof Error
                ? analyticsQuery.error.message
                : 'Unable to load analytics.'
            }
            onRetry={() => void analyticsQuery.refetch()}
          />
        ) : data ? (
          <>
            {/* Real KPI counts only (no invented percentages or sparklines) */}
            <section
              aria-label="Operational KPIs"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <Card>
                <CardHeader className="pb-1">
                  <CardDescription>Titles &amp; Physical Copies</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                    {data.summary.total_titles}
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    <span className="tabular-mono">{data.summary.total_copies}</span>{' '}
                    copies ({data.summary.available_copies} available)
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-1">
                  <CardDescription>Active &amp; Overdue Loans</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                    {data.summary.active_loans}
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    <span className="tabular-mono">{data.summary.overdue_loans}</span>{' '}
                    overdue · {data.summary.active_holds} active holds
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-1">
                  <CardDescription>Outstanding Fines</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                    {formatPaiseToInr(data.summary.unpaid_fines_paise)}
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Collected:{' '}
                    <span className="tabular-mono">
                      {formatPaiseToInr(data.summary.collected_fines_paise)}
                    </span>
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-1">
                  <CardDescription>Active Members</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                    {data.summary.active_members}
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    <span className="tabular-mono">
                      {data.summary.maintenance_copies}
                    </span>{' '}
                    copies under maintenance
                  </p>
                </CardContent>
              </Card>
            </section>

            {/* Charts Row */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader className="border-b border-[#E5E7EB]">
                  <CardTitle>Monthly Circulation &amp; Overdue Trend</CardTitle>
                  <CardDescription>
                    Issued, returned, and overdue loans over the past 6 months
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-5">
                  {!hasMonthlyActivity ? (
                    <EmptyState
                      icon={BarChart3}
                      title="Not enough data yet"
                      description="Monthly issue and return trends appear automatically once circulation transactions are recorded."
                    />
                  ) : (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.monthly_trend}>
                          <CartesianGrid
                            stroke="#E5E7EB"
                            strokeDasharray="3 3"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="month_label"
                            tick={{ fontSize: 11, fill: '#6B7280' }}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: '#6B7280' }}
                          />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          <Bar
                            dataKey="issued_count"
                            name="Issued"
                            fill={PALETTE.navy}
                            radius={[2, 2, 0, 0]}
                          />
                          <Bar
                            dataKey="returned_count"
                            name="Returned"
                            fill={PALETTE.teal}
                            radius={[2, 2, 0, 0]}
                          />
                          <Bar
                            dataKey="overdue_count"
                            name="Overdue"
                            fill={PALETTE.crimson}
                            radius={[2, 2, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="border-b border-[#E5E7EB]">
                  <CardTitle>Inventory State Breakdown</CardTitle>
                  <CardDescription>
                    Physical copy distribution across operational statuses
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-5">
                  {data.summary.total_copies === 0 ? (
                    <EmptyState
                      icon={BarChart3}
                      title="Not enough data yet"
                      description="Register physical copies in the catalogue to see inventory state distribution."
                    />
                  ) : (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={inventoryBreakdown}>
                          <CartesianGrid
                            stroke="#E5E7EB"
                            strokeDasharray="3 3"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="state"
                            tick={{ fontSize: 11, fill: '#6B7280' }}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: '#6B7280' }}
                          />
                          <Tooltip />
                          <Bar
                            dataKey="count"
                            name="Physical Copies"
                            radius={[2, 2, 0, 0]}
                          >
                            {inventoryBreakdown.map((entry) => (
                              <Cell key={entry.state} fill={entry.color} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Category Demand Chart */}
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Category-Wise Circulation &amp; Demand</CardTitle>
                <CardDescription>
                  Loans and reservation requests across subject categories ({windowLabel})
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5">
                {!hasCategoryDemand ? (
                  <EmptyState
                    icon={BarChart3}
                    title="Not enough data yet"
                    description="Category-level loan and reservation demand populates once members borrow or reserve titles in this period."
                  />
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.category_demand}>
                        <CartesianGrid
                          stroke="#E5E7EB"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="category_name"
                          tick={{ fontSize: 11, fill: '#6B7280' }}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: '#6B7280' }}
                        />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar
                          dataKey="loan_count"
                          name="Loans"
                          fill={PALETTE.navy}
                          radius={[2, 2, 0, 0]}
                        />
                        <Bar
                          dataKey="reservation_count"
                          name="Reservations"
                          fill={PALETTE.amber}
                          radius={[2, 2, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* High-Demand Stock Planning */}
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>High-Demand Titles (Stock Planning)</CardTitle>
                <CardDescription>
                  Ranked by active reservation holds relative to available copies
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {data.high_demand_ratios.length === 0 ? (
                  <div className="p-5 text-xs text-[#6B7280]">
                    Not enough data yet — no titles currently have active
                    holds or checked-out demand.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                        <tr>
                          <th className="px-5 py-2.5">Title</th>
                          <th className="px-4 py-2.5 text-right">Active Holds</th>
                          <th className="px-4 py-2.5 text-right">Available</th>
                          <th className="px-4 py-2.5 text-right">Total Copies</th>
                          <th className="px-5 py-2.5 text-right">Demand Ratio</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {data.high_demand_ratios.map((row) => (
                          <tr key={row.book_id}>
                            <td className="px-5 py-3 text-xs font-medium text-[#111827]">
                              {row.title}
                            </td>
                            <td className="tabular-mono px-4 py-3 text-right text-xs text-[#374151]">
                              {row.active_holds}
                            </td>
                            <td className="tabular-mono px-4 py-3 text-right text-xs text-[#374151]">
                              {row.available_copies}
                            </td>
                            <td className="tabular-mono px-4 py-3 text-right text-xs text-[#374151]">
                              {row.total_copies}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <StatusBadge
                                tone={
                                  row.available_copies === 0 &&
                                  row.active_holds > 0
                                    ? 'overdue'
                                    : 'reserved'
                                }
                                label={String(row.demand_ratio)}
                                mono
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Most & Least Borrowed Tables */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader className="border-b border-[#E5E7EB]">
                  <CardTitle>Most Borrowed Titles</CardTitle>
                  <CardDescription>
                    Highest checkout counts ({windowLabel})
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  {data.most_borrowed.length === 0 ? (
                    <div className="p-5 text-xs text-[#6B7280]">
                      Not enough data yet — no loans recorded in this window.
                    </div>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                        <tr>
                          <th className="px-5 py-2.5">Title</th>
                          <th className="px-4 py-2.5">Category</th>
                          <th className="px-5 py-2.5 text-right">Borrows</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {data.most_borrowed.map((row) => (
                          <tr key={row.book_id}>
                            <td className="px-5 py-3 text-xs font-medium text-[#111827]">
                              {row.title}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#6B7280]">
                              {row.category_name}
                            </td>
                            <td className="tabular-mono px-5 py-3 text-right text-xs font-semibold text-[#111827]">
                              {row.borrow_count}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="border-b border-[#E5E7EB]">
                  <CardTitle>Least Circulated Titles</CardTitle>
                  <CardDescription>
                    Lowest checkout counts among active catalogue titles
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  {data.least_circulated.length === 0 ? (
                    <div className="p-5 text-xs text-[#6B7280]">
                      Not enough data yet.
                    </div>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                        <tr>
                          <th className="px-5 py-2.5">Title</th>
                          <th className="px-4 py-2.5 text-right">Copies</th>
                          <th className="px-5 py-2.5 text-right">Borrows</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {data.least_circulated.map((row) => (
                          <tr key={row.book_id}>
                            <td className="px-5 py-3 text-xs font-medium text-[#111827]">
                              {row.title}
                            </td>
                            <td className="tabular-mono px-4 py-3 text-right text-xs text-[#6B7280]">
                              {row.total_copies}
                            </td>
                            <td className="tabular-mono px-5 py-3 text-right text-xs font-semibold text-[#111827]">
                              {row.borrow_count}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  )
}
