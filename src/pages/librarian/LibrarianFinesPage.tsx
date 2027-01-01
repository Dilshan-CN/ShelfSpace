import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, IndianRupee } from 'lucide-react'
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
import {
  fetchFines,
  markFinePaidRpc,
  waiveFineRpc,
} from '@/services/fineService'
import { formatLibraryDate } from '@/lib/date'
import { formatPaiseToInr } from '@/lib/utils'
import type { FineDetail, FineStatus } from '@/types/database'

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

export function LibrarianFinesPage() {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<FineStatus | 'all'>('unpaid')

  const [payingFine, setPayingFine] = useState<FineDetail | null>(null)
  const [payNote, setPayNote] = useState('')

  const [waivingFine, setWaivingFine] = useState<FineDetail | null>(null)
  const [waiveReason, setWaiveReason] = useState('')
  const [modalError, setModalError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const finesQuery = useQuery({
    queryKey: ['librarian-fines', statusFilter],
    queryFn: () => fetchFines({ status: statusFilter }),
  })

  async function invalidateAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['librarian-fines'] }),
      queryClient.invalidateQueries({ queryKey: ['librarian-dashboard'] }),
    ])
  }

  async function handleConfirmPayment() {
    if (!payingFine) return
    setSubmitting(true)
    setModalError(null)
    setSuccessMsg(null)
    setErrorMsg(null)
    try {
      await markFinePaidRpc(payingFine.id, payNote)
      setSuccessMsg(
        `Recorded offline payment of ${formatPaiseToInr(payingFine.amount_paise)} for ${payingFine.member?.full_name ?? 'member'}.`
      )
      setPayingFine(null)
      setPayNote('')
      await invalidateAll()
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Unable to record payment.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleConfirmWaive() {
    if (!waivingFine) return
    if (!waiveReason.trim()) {
      setModalError('A waiver reason is required for the audit log.')
      return
    }
    setSubmitting(true)
    setModalError(null)
    setSuccessMsg(null)
    setErrorMsg(null)
    try {
      await waiveFineRpc(waivingFine.id, waiveReason)
      setSuccessMsg(
        `Waived fine of ${formatPaiseToInr(waivingFine.amount_paise)} for ${waivingFine.member?.full_name ?? 'member'}.`
      )
      setWaivingFine(null)
      setWaiveReason('')
      await invalidateAll()
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Unable to waive fine.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  const fines = finesQuery.data ?? []

  return (
    <AppShell title="Fines Management">
      <div className="space-y-6">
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
          <ErrorState title="Fine action failed" message={errorMsg} />
        ) : null}

        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Assessed Overdue Fines</CardTitle>
                <CardDescription>
                  Record offline desk payments or audited fee waivers
                </CardDescription>
              </div>
              <div className="w-44">
                <Select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as FineStatus | 'all')
                  }
                  aria-label="Filter fines by status"
                >
                  <option value="unpaid">Unpaid only</option>
                  <option value="paid">Paid</option>
                  <option value="waived">Waived</option>
                  <option value="all">All fines</option>
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {finesQuery.isLoading ? (
              <div className="p-5">
                <DashboardSkeleton />
              </div>
            ) : finesQuery.isError ? (
              <div className="p-5">
                <ErrorState
                  message={
                    finesQuery.error instanceof Error
                      ? finesQuery.error.message
                      : 'Unable to load fines.'
                  }
                  onRetry={() => void finesQuery.refetch()}
                />
              </div>
            ) : fines.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={IndianRupee}
                  title="No matching fines"
                  description="No overdue fine assessments match the selected status filter."
                />
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                      <tr>
                        <th className="px-5 py-2.5">Member</th>
                        <th className="px-4 py-2.5">Source &amp; Reason</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Assessed</th>
                        <th className="px-4 py-2.5 text-right">Amount</th>
                        <th className="px-5 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {fines.map((fine) => (
                        <tr key={fine.id}>
                          <td className="px-5 py-3 text-xs">
                            <div className="font-medium text-[#111827]">
                              {fine.member?.full_name ?? 'Member'}
                            </div>
                            <div className="tabular-mono text-[11px] text-[#6B7280]">
                              {fine.member?.member_code ??
                                fine.member?.email ??
                                ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4B5563]">
                            <div className="font-medium text-[#111827]">
                              {fine.seat_booking ? (
                                <>
                                  Study Table Breach (
                                  <span className="tabular-mono">
                                    {fine.seat_booking.seat?.seat_code ?? '—'}
                                  </span>
                                  )
                                </>
                              ) : (
                                <>
                                  {fine.loan?.copy?.book?.title ?? 'Loan'} (
                                  <span className="tabular-mono">
                                    {fine.loan?.copy?.accession_number ?? '—'}
                                  </span>
                                  )
                                </>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#6B7280]">
                              {fine.reason}
                            </div>
                            {fine.adjustment_reason ? (
                              <div className="mt-0.5 text-[11px] text-[#374151]">
                                Audit note: {fine.adjustment_reason}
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
                          <td className="tabular-mono px-4 py-3 text-right text-xs font-semibold text-[#111827]">
                            {formatPaiseToInr(fine.amount_paise)}
                          </td>
                          <td className="px-5 py-3 text-right">
                            {fine.status === 'unpaid' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => {
                                    setModalError(null)
                                    setPayNote('')
                                    setPayingFine(fine)
                                  }}
                                >
                                  Record Payment
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setModalError(null)
                                    setWaiveReason('')
                                    setWaivingFine(fine)
                                  }}
                                >
                                  Waive
                                </Button>
                              </div>
                            ) : (
                              <span className="tabular-mono text-xs text-[#6B7280]">
                                {fine.settled_at
                                  ? formatLibraryDate(fine.settled_at)
                                  : 'Settled'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-[#E5E7EB] md:hidden">
                  {fines.map((fine) => (
                    <div key={fine.id} className="space-y-2 p-4">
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
                        {fine.member?.full_name} ·{' '}
                        {fine.seat_booking
                          ? `Table ${fine.seat_booking.seat?.seat_code ?? '—'}`
                          : fine.loan?.copy?.accession_number ?? '—'}
                      </p>
                      <p className="text-xs text-[#6B7280]">{fine.reason}</p>
                      {fine.status === 'unpaid' ? (
                        <div className="flex gap-2 pt-1">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setModalError(null)
                              setPayNote('')
                              setPayingFine(fine)
                            }}
                          >
                            Record Payment
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setModalError(null)
                              setWaiveReason('')
                              setWaivingFine(fine)
                            }}
                          >
                            Waive
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Record Offline Payment Dialog */}
      <Dialog
        open={Boolean(payingFine)}
        onOpenChange={(open) => {
          if (!open) setPayingFine(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Offline Fine Payment</DialogTitle>
            <DialogDescription>
              Confirm cash/counter receipt at the circulation desk. This action
              updates the ledger and logs an audit entry.
            </DialogDescription>
          </DialogHeader>
          {payingFine ? (
            <div className="space-y-3">
              <div className="rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-3 text-xs">
                <p className="font-medium text-[#111827]">
                  {payingFine.member?.full_name} —{' '}
                  <span className="tabular-mono">
                    {formatPaiseToInr(payingFine.amount_paise)}
                  </span>
                </p>
                <p className="mt-0.5 text-[#6B7280]">{payingFine.reason}</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fine-pay-note">
                  Receipt / Desk Note (optional)
                </Label>
                <Input
                  id="fine-pay-note"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Receipt #DESK-2027-014"
                />
              </div>
              {modalError ? (
                <p className="text-xs text-[#991B1B]">{modalError}</p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setPayingFine(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirmPayment()}
            >
              {submitting ? 'Recording...' : 'Confirm Payment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Waive Fine Dialog */}
      <Dialog
        open={Boolean(waivingFine)}
        onOpenChange={(open) => {
          if (!open) setWaivingFine(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Waive Overdue Fine</DialogTitle>
            <DialogDescription>
              An audit reason is mandatory when waiving a fine.
            </DialogDescription>
          </DialogHeader>
          {waivingFine ? (
            <div className="space-y-3">
              <div className="rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-3 text-xs">
                <p className="font-medium text-[#111827]">
                  {waivingFine.member?.full_name} —{' '}
                  <span className="tabular-mono">
                    {formatPaiseToInr(waivingFine.amount_paise)}
                  </span>
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fine-waive-reason">Waiver Reason</Label>
                <Textarea
                  id="fine-waive-reason"
                  rows={3}
                  value={waiveReason}
                  onChange={(e) => setWaiveReason(e.target.value)}
                  placeholder="Medical leave documentation verified at desk..."
                />
              </div>
              {modalError ? (
                <p className="text-xs text-[#991B1B]">{modalError}</p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setWaivingFine(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={submitting}
              onClick={() => void handleConfirmWaive()}
            >
              {submitting ? 'Waiving...' : 'Confirm Waiver'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
