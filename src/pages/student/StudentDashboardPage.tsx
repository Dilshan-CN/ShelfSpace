import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Bell, BookOpen, Clock, ArrowLeftRight } from 'lucide-react'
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
import { useAuth } from '@/features/auth/AuthContext'
import { fetchStudentDashboardSummary } from '@/services/dashboardService'
import { fetchStudentRecommendations } from '@/services/recommendationService'
import { formatLibraryDate } from '@/lib/date'
import { formatPaiseToInr } from '@/lib/utils'

export function StudentDashboardPage() {
  const { user, profile } = useAuth()

  const summaryQuery = useQuery({
    queryKey: ['student-dashboard', user?.id],
    queryFn: () => fetchStudentDashboardSummary(user!.id),
    enabled: Boolean(user?.id),
  })

  const recommendationsQuery = useQuery({
    queryKey: ['student-recommendations', user?.id, 3],
    queryFn: () => fetchStudentRecommendations(3),
    enabled: Boolean(user?.id),
  })

  return (
    <AppShell
      title="My Library"
      primaryAction={
        <Button asChild size="sm">
          <Link to="/student/catalogue">Explore Catalogue</Link>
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
              : 'Unable to load your library overview.'
          }
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : summaryQuery.data ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E5E7EB] pb-4">
            <div>
              <p className="text-sm text-[#4B5563]">
                Signed in as{' '}
                <span className="font-medium text-[#111827]">
                  {profile?.full_name}
                </span>
              </p>
            </div>
            {profile?.member_code ? (
              <span className="tabular-mono rounded border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs text-[#374151]">
                {profile.member_code}
              </span>
            ) : null}
          </div>

          <section
            aria-label="Account summary counts"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Active Loans</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                  {summaryQuery.data.activeLoansCount}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Currently borrowed physical copies
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Active Holds</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                  {summaryQuery.data.activeReservationsCount}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Queued or ready for pickup
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Unpaid Fines</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                  {formatPaiseToInr(summaryQuery.data.unpaidFinePaise)}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Assessed overdue balance
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Unread Notices</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="tabular-mono text-2xl font-semibold text-[#111827]">
                  {summaryQuery.data.unreadNotificationsCount}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  {summaryQuery.data.catalogueTitlesCount} titles ·{' '}
                  {summaryQuery.data.digitalResourcesCount} digital items
                </p>
              </CardContent>
            </Card>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Active Loans</CardTitle>
                <CardDescription>
                  Due dates and renewal counts from your borrowing ledger
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                {summaryQuery.data.recentLoans.length === 0 ? (
                  <EmptyState
                    icon={ArrowLeftRight}
                    title="No active loans"
                    description="You do not have any physical books checked out right now."
                    action={
                      <Button asChild variant="outline" size="sm">
                        <Link to="/student/catalogue">Browse catalogue</Link>
                      </Button>
                    }
                  />
                ) : (
                  <div className="divide-y divide-[#E5E7EB]">
                    {summaryQuery.data.recentLoans.map((loan) => {
                      const isOverdue =
                        new Date(loan.due_at).getTime() < Date.now()
                      return (
                        <div
                          key={loan.id}
                          className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="tabular-mono truncate text-xs font-medium text-[#111827]">
                              Loan {loan.id.slice(0, 8)}
                            </p>
                            <p className="mt-0.5 text-xs text-[#6B7280]">
                              Due{' '}
                              <span className="tabular-mono">
                                {formatLibraryDate(loan.due_at)}
                              </span>{' '}
                              · Renewals{' '}
                              <span className="tabular-mono">
                                {loan.renewal_count}
                              </span>
                            </p>
                          </div>
                          <StatusBadge
                            tone={isOverdue ? 'overdue' : 'on_loan'}
                            label={isOverdue ? 'Overdue' : 'Active'}
                          />
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Reservations &amp; Notifications</CardTitle>
                <CardDescription>
                  Live queue positions and recent library alerts
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                {summaryQuery.data.recentReservations.length === 0 &&
                summaryQuery.data.recentNotifications.length === 0 ? (
                  <EmptyState
                    icon={Clock}
                    title="No active holds or unread notices"
                    description="When you reserve an unavailable title or receive circulation alerts, they appear here."
                    action={
                      <Button asChild variant="outline" size="sm">
                        <Link to="/student/reservations">View queue</Link>
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    {summaryQuery.data.recentReservations.map((res) => (
                      <div
                        key={res.id}
                        className="flex items-center justify-between gap-3 rounded-md border border-[#E5E7EB] p-3"
                      >
                        <div className="min-w-0">
                          <p className="tabular-mono truncate text-xs font-medium text-[#111827]">
                            Reservation {res.id.slice(0, 8)}
                          </p>
                          <p className="mt-0.5 text-xs text-[#6B7280]">
                            Placed{' '}
                            <span className="tabular-mono">
                              {formatLibraryDate(res.created_at)}
                            </span>
                          </p>
                        </div>
                        <StatusBadge
                          tone={res.status === 'ready' ? 'available' : 'reserved'}
                          label={res.status === 'ready' ? 'Ready' : 'Queued'}
                        />
                      </div>
                    ))}
                    {summaryQuery.data.recentNotifications.map((notif) => (
                      <div
                        key={notif.id}
                        className="flex items-start gap-2.5 rounded-md border border-[#E5E7EB] p-3"
                      >
                        <Bell
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]"
                          strokeWidth={1.75}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#111827]">
                            {notif.title}
                          </p>
                          <p className="mt-0.5 text-xs text-[#4B5563]">
                            {notif.message}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="border-b border-[#E5E7EB]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Recommended for You</CardTitle>
                  <CardDescription>
                    Rule-based suggestions from your saved interests, lists, and
                    borrowing history
                  </CardDescription>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link to="/student/recommendations">Manage Interests</Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {recommendationsQuery.isLoading ? (
                <p className="text-xs text-[#6B7280]">
                  Loading recommendations...
                </p>
              ) : (recommendationsQuery.data?.length ?? 0) === 0 ? (
                <p className="text-xs text-[#6B7280]">
                  Save interest categories or build reading lists to see matched
                  titles here.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-3">
                  {recommendationsQuery.data!.map((rec) => (
                    <div
                      key={rec.book_id}
                      className="flex flex-col justify-between rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-3.5"
                    >
                      <div>
                        <Link
                          to={`/student/books/${rec.book_id}`}
                          className="font-editorial text-base font-semibold text-[#1E3A5F] hover:underline"
                        >
                          {rec.title}
                        </Link>
                        <p className="mt-1 text-xs text-[#4B5563]">
                          {rec.reason}
                        </p>
                      </div>
                      <div className="mt-3 flex items-center justify-between text-xs">
                        <StatusBadge
                          tone={
                            rec.available_copies > 0 ? 'available' : 'on_loan'
                          }
                          label={`${rec.available_copies}/${rec.total_copies} avail`}
                          mono
                        />
                        <Link
                          to={`/student/books/${rec.book_id}`}
                          className="font-medium text-[#1E3A5F] hover:underline"
                        >
                          Inspect
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-[#E5E7EB]">
              <CardTitle>Subject Categories</CardTitle>
              <CardDescription>
                Active collection classifications persisted in the catalogue
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              {summaryQuery.data.categories.length === 0 ? (
                <EmptyState
                  icon={BookOpen}
                  title="No subject categories configured"
                  description="Categories created by library staff will be listed here."
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {summaryQuery.data.categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-3.5"
                    >
                      <p className="text-sm font-medium text-[#111827]">
                        {cat.name}
                      </p>
                      {cat.description ? (
                        <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                          {cat.description}
                        </p>
                      ) : null}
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
