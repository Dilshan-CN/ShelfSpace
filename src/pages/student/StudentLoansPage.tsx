import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowLeftRight, CheckCircle2, RotateCcw } from 'lucide-react'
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
import {
  fetchCirculationLoans,
  requestRenewalRpc,
} from '@/services/circulationService'
import { formatLibraryDate } from '@/lib/date'
import type { CirculationLoanDetail } from '@/types/database'

function getLoanBadge(loan: CirculationLoanDetail): {
  tone: StatusTone
  label: string
} {
  if (loan.status === 'returned') {
    return { tone: 'available', label: 'Returned' }
  }
  if (loan.status === 'lost') {
    return { tone: 'overdue', label: 'Lost' }
  }
  if (loan.status === 'cancelled') {
    return { tone: 'maintenance', label: 'Cancelled' }
  }
  const isOverdue = new Date(loan.due_at).getTime() < Date.now()
  return isOverdue
    ? { tone: 'overdue', label: 'Overdue' }
    : { tone: 'on_loan', label: 'Active' }
}

export function StudentLoansPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [renewingId, setRenewingId] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const loansQuery = useQuery({
    queryKey: ['student-loans', user?.id],
    queryFn: () => fetchCirculationLoans({ borrowerId: user!.id }),
    enabled: Boolean(user?.id),
  })

  async function handleRenew(loan: CirculationLoanDetail) {
    setSuccessMsg(null)
    setErrorMsg(null)
    setRenewingId(loan.id)
    try {
      const res = await requestRenewalRpc(loan.id)
      setSuccessMsg(
        `Renewed "${res.book_title}" (${res.accession_number}). New due date: ${formatLibraryDate(res.due_at)}.`
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['student-loans', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['student-dashboard', user?.id] }),
      ])
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to renew this loan.'
      )
    } finally {
      setRenewingId(null)
    }
  }

  return (
    <AppShell
      title="My Loans"
      primaryAction={
        <Button asChild size="sm">
          <Link to="/student/catalogue">Explore Catalogue</Link>
        </Button>
      }
    >
      <div className="space-y-5">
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
          <ErrorState title="Renewal not permitted" message={errorMsg} />
        ) : null}

        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <CardTitle>Borrowing Ledger</CardTitle>
            <CardDescription>
              Active checkouts and completed borrowing history on your account
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {loansQuery.isLoading ? (
              <div className="p-5">
                <DashboardSkeleton />
              </div>
            ) : loansQuery.isError ? (
              <div className="p-5">
                <ErrorState
                  message={
                    loansQuery.error instanceof Error
                      ? loansQuery.error.message
                      : 'Unable to load your loans.'
                  }
                  onRetry={() => void loansQuery.refetch()}
                />
              </div>
            ) : (loansQuery.data?.length ?? 0) === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={ArrowLeftRight}
                  title="No borrowing records yet"
                  description="Books issued to your account at the circulation desk appear here with due dates and renewal eligibility."
                  action={
                    <Button asChild variant="outline" size="sm">
                      <Link to="/student/catalogue">Browse catalogue</Link>
                    </Button>
                  }
                />
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                      <tr>
                        <th className="px-5 py-2.5">Accession</th>
                        <th className="px-4 py-2.5">Title</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Issued</th>
                        <th className="px-4 py-2.5 text-right">Due Date</th>
                        <th className="px-4 py-2.5 text-right">Renewals</th>
                        <th className="px-5 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {loansQuery.data!.map((loan) => {
                        const badge = getLoanBadge(loan)
                        const isOverdue =
                          loan.status === 'active' &&
                          new Date(loan.due_at).getTime() < Date.now()
                        return (
                          <tr key={loan.id}>
                            <td className="tabular-mono px-5 py-3 text-xs font-medium text-[#111827]">
                              {loan.copy?.accession_number ?? '—'}
                            </td>
                            <td className="px-4 py-3 text-xs font-medium text-[#111827]">
                              {loan.copy?.book?.id ? (
                                <Link
                                  to={`/student/books/${loan.copy.book.id}`}
                                  className="text-[#1E3A5F] hover:underline"
                                >
                                  {loan.copy.book.title}
                                </Link>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge
                                tone={badge.tone}
                                label={badge.label}
                              />
                            </td>
                            <td className="tabular-mono px-4 py-3 text-right text-xs text-[#4B5563]">
                              {formatLibraryDate(loan.issued_at)}
                            </td>
                            <td className="tabular-mono px-4 py-3 text-right text-xs font-medium text-[#111827]">
                              {formatLibraryDate(loan.due_at)}
                            </td>
                            <td className="tabular-mono px-4 py-3 text-right text-xs text-[#374151]">
                              {loan.renewal_count}
                            </td>
                            <td className="px-5 py-3 text-right">
                              {loan.status === 'active' ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isOverdue || renewingId === loan.id}
                                  onClick={() => void handleRenew(loan)}
                                >
                                  <RotateCcw
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.75}
                                  />
                                  {renewingId === loan.id
                                    ? 'Renewing...'
                                    : 'Renew'}
                                </Button>
                              ) : (
                                <span className="tabular-mono text-xs text-[#6B7280]">
                                  {loan.returned_at
                                    ? `Returned ${formatLibraryDate(loan.returned_at)}`
                                    : 'Closed'}
                                </span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-[#E5E7EB] md:hidden">
                  {loansQuery.data!.map((loan) => {
                    const badge = getLoanBadge(loan)
                    const isOverdue =
                      loan.status === 'active' &&
                      new Date(loan.due_at).getTime() < Date.now()
                    return (
                      <div key={loan.id} className="space-y-2 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="tabular-mono text-xs font-medium text-[#111827]">
                            {loan.copy?.accession_number ?? '—'}
                          </span>
                          <StatusBadge tone={badge.tone} label={badge.label} />
                        </div>
                        <p className="text-xs font-medium text-[#111827]">
                          {loan.copy?.book?.title ?? '—'}
                        </p>
                        <div className="flex items-center justify-between text-xs text-[#6B7280]">
                          <span>
                            Due{' '}
                            <span className="tabular-mono">
                              {formatLibraryDate(loan.due_at)}
                            </span>
                          </span>
                          <span>
                            Renewals:{' '}
                            <span className="tabular-mono">
                              {loan.renewal_count}
                            </span>
                          </span>
                        </div>
                        {loan.status === 'active' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isOverdue || renewingId === loan.id}
                            onClick={() => void handleRenew(loan)}
                          >
                            <RotateCcw
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                            {renewingId === loan.id ? 'Renewing...' : 'Renew'}
                          </Button>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
