import { useCallback, useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowLeftRight,
  CheckCircle2,
  RotateCcw,
  Search,
  UserCheck,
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
import { Textarea } from '@/components/ui/textarea'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { getSupabaseClient } from '@/lib/supabase'
import { QrScannerPanel } from '@/features/qr/QrScannerPanel'
import {
  fetchCirculationLoans,
  issueCopyRpc,
  lookupActiveLoanByAccession,
  requestRenewalRpc,
  resolveCopyByTokenRpc,
  returnCopyRpc,
  searchActiveMembers,
  searchCopiesByAccession,
} from '@/services/circulationService'
import { formatLibraryDate } from '@/lib/date'
import { cn, formatPaiseToInr } from '@/lib/utils'
import type {
  CirculationLoanDetail,
  CopyCondition,
  CopyLookupItem,
  Profile,
} from '@/types/database'

type DeskTab = 'issue' | 'return'

export function LibrarianCirculationPage() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [activeTab, setActiveTab] = useState<DeskTab>('issue')

  // Issue state
  const [copyQueryText, setCopyQueryText] = useState('')
  const [selectedCopy, setSelectedCopy] = useState<CopyLookupItem | null>(null)
  const [memberQueryText, setMemberQueryText] = useState('')
  const [selectedMember, setSelectedMember] = useState<Pick<
    Profile,
    'id' | 'full_name' | 'member_code' | 'email' | 'role' | 'status'
  > | null>(null)
  const [issueConfirmOpen, setIssueConfirmOpen] = useState(false)
  const [issuing, setIssuing] = useState(false)

  // Return state
  const [returnAccession, setReturnAccession] = useState('')
  const [returnLoan, setReturnLoan] = useState<CirculationLoanDetail | null>(
    null
  )
  const [returnLookupBusy, setReturnLookupBusy] = useState(false)
  const [returnLookupError, setReturnLookupError] = useState<string | null>(
    null
  )
  const [returnCondition, setReturnCondition] =
    useState<CopyCondition>('good')
  const [returnNotes, setReturnNotes] = useState('')
  const [returnConfirmOpen, setReturnConfirmOpen] = useState(false)
  const [returning, setReturning] = useState(false)

  // Global desk feedback
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null)
  const [bannerError, setBannerError] = useState<string | null>(null)
  const [renewingLoanId, setRenewingLoanId] = useState<string | null>(null)
  const [resolvingQr, setResolvingQr] = useState(false)

  const copiesSearchQuery = useQuery({
    queryKey: ['circulation-copy-search', copyQueryText],
    queryFn: () => searchCopiesByAccession(copyQueryText, true),
    enabled: activeTab === 'issue',
  })

  const membersSearchQuery = useQuery({
    queryKey: ['circulation-member-search', memberQueryText],
    queryFn: () => searchActiveMembers(memberQueryText),
    enabled: activeTab === 'issue',
  })

  const activeLoansQuery = useQuery({
    queryKey: ['circulation-active-loans'],
    queryFn: () => fetchCirculationLoans({ status: 'active' }),
  })

  async function invalidateCirculation() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['circulation-active-loans'] }),
      queryClient.invalidateQueries({ queryKey: ['circulation-copy-search'] }),
      queryClient.invalidateQueries({ queryKey: ['librarian-dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['librarian-catalogue'] }),
    ])
  }

  const handleResolveIdentifier = useCallback(async (identifier: string) => {
    setResolvingQr(true)
    setBannerError(null)
    setBannerSuccess(null)
    setReturnLookupError(null)
    try {
      const resolved = await resolveCopyByTokenRpc(identifier)
      if (!resolved) {
        setBannerError(
          `Unknown QR token or accession identifier "${identifier.trim()}". Verify the label and try again.`
        )
        return
      }

      const { copy, book, shelf, active_loan: activeLoan } = resolved

      if (book.archived_at) {
        setBannerError(
          `Copy ${copy.accession_number} belongs to archived title "${book.title}" and cannot be circulated.`
        )
        return
      }

      if (copy.status === 'available' || copy.status === 'reserved') {
        setActiveTab('issue')
        setCopyQueryText(copy.accession_number)
        setSelectedCopy({
          id: copy.id,
          book_id: book.id,
          accession_number: copy.accession_number,
          qr_token: copy.qr_token,
          shelf_id: copy.shelf_id,
          status: copy.status,
          condition: copy.condition,
          acquired_at: null,
          notes: null,
          created_at: '',
          updated_at: '',
          book: {
            id: book.id,
            title: book.title,
            isbn10: null,
            isbn13: book.isbn13,
            archived_at: book.archived_at,
          },
          shelf: shelf
            ? {
                id: shelf.id,
                site_name: 'Main Library',
                floor_label: shelf.floor_label,
                section_code: '',
                section_name: shelf.section_name,
                rack_code: shelf.rack_code,
                shelf_code: shelf.shelf_code,
                display_label: shelf.display_label,
                map_x: null,
                map_y: null,
                map_floor_id: null,
              }
            : null,
        })
        setBannerSuccess(
          `Resolved ${copy.accession_number} ("${book.title}") [${copy.status}]. Select an active borrower below to issue.`
        )
        return
      }

      if (copy.status === 'on_loan') {
        setActiveTab('return')
        setReturnAccession(copy.accession_number)
        if (!activeLoan) {
          setBannerError(
            `Copy ${copy.accession_number} is marked on_loan, but no active loan record was returned.`
          )
          setReturnLoan(null)
          return
        }
        setReturnLoan({
          id: activeLoan.loan_id,
          copy_id: copy.id,
          borrower_id: activeLoan.borrower?.id ?? '',
          issued_by: '',
          returned_by: null,
          issued_at: activeLoan.issued_at,
          due_at: activeLoan.due_at,
          returned_at: null,
          status: 'active',
          renewal_count: activeLoan.renewal_count,
          return_condition: null,
          notes: null,
          created_at: activeLoan.issued_at,
          copy: {
            id: copy.id,
            accession_number: copy.accession_number,
            qr_token: copy.qr_token,
            status: copy.status,
            condition: copy.condition,
            book: {
              id: book.id,
              title: book.title,
              isbn13: book.isbn13,
            },
            shelf: shelf
              ? {
                  id: shelf.id,
                  display_label: shelf.display_label,
                }
              : null,
          },
          borrower: activeLoan.borrower
            ? {
                id: activeLoan.borrower.id,
                full_name: activeLoan.borrower.full_name,
                member_code: activeLoan.borrower.member_code,
                email: activeLoan.borrower.email,
                status: 'active',
              }
            : null,
        })
        setReturnCondition(copy.condition)
        setReturnNotes('')
        setBannerSuccess(
          `Resolved active loan for ${copy.accession_number} ("${book.title}"). Inspect condition and confirm return below.`
        )
        return
      }

      setBannerError(
        `Copy ${copy.accession_number} ("${book.title}") is currently marked "${copy.status}" and is not eligible for issue or return.`
      )
    } catch (err) {
      setBannerError(
        err instanceof Error
          ? err.message
          : 'Unable to resolve copy identifier.'
      )
    } finally {
      setResolvingQr(false)
    }
  }, [])

  useEffect(() => {
    const accessionParam = searchParams.get('accession')
    const borrowerParam = searchParams.get('borrower')
    if (!accessionParam && !borrowerParam) return

    let cancelled = false
    async function prefillHoldIssue() {
      if (accessionParam) {
        await handleResolveIdentifier(accessionParam)
      }
      if (borrowerParam && !cancelled) {
        const supabase = getSupabaseClient()
        const { data } = await supabase
          .from('profiles')
          .select('id, full_name, member_code, email, role, status')
          .eq('id', borrowerParam)
          .maybeSingle()
        if (data && !cancelled) {
          setSelectedMember(
            data as Pick<
              Profile,
              'id' | 'full_name' | 'member_code' | 'email' | 'role' | 'status'
            >
          )
        }
      }
      if (!cancelled) {
        setSearchParams({}, { replace: true })
      }
    }

    void prefillHoldIssue()
    return () => {
      cancelled = true
    }
  }, [handleResolveIdentifier, searchParams, setSearchParams])

  async function handleConfirmIssue() {
    if (!selectedCopy || !selectedMember) return
    setIssuing(true)
    setBannerError(null)
    setBannerSuccess(null)
    try {
      const result = await issueCopyRpc(selectedCopy.id, selectedMember.id)
      setBannerSuccess(
        `Issued ${result.accession_number} ("${result.book_title}") to ${result.borrower_name}. Due ${formatLibraryDate(result.due_at)}.`
      )
      setSelectedCopy(null)
      setSelectedMember(null)
      setCopyQueryText('')
      setMemberQueryText('')
      setIssueConfirmOpen(false)
      await invalidateCirculation()
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Unable to complete copy issue.'
      )
      setIssueConfirmOpen(false)
    } finally {
      setIssuing(false)
    }
  }

  async function handleLookupReturnLoan(accessionOverride?: string) {
    const code = (accessionOverride ?? returnAccession).trim()
    setReturnLookupError(null)
    setReturnLoan(null)
    if (!code) {
      setReturnLookupError('Enter an accession number (e.g. LIB-0001).')
      return
    }
    setReturnLookupBusy(true)
    try {
      const loan = await lookupActiveLoanByAccession(code)
      if (!loan) {
        setReturnLookupError(
          `No active loan found for accession "${code.toUpperCase()}".`
        )
        return
      }
      setReturnLoan(loan)
      setReturnCondition(loan.copy?.condition ?? 'good')
      setReturnNotes('')
    } catch (err) {
      setReturnLookupError(
        err instanceof Error ? err.message : 'Lookup failed.'
      )
    } finally {
      setReturnLookupBusy(false)
    }
  }

  async function handleConfirmReturn() {
    if (!returnLoan) return
    setReturning(true)
    setBannerError(null)
    setBannerSuccess(null)
    try {
      const res = await returnCopyRpc(
        returnLoan.id,
        returnCondition,
        returnNotes
      )
      const fineNote =
        res.assessed_fine_paise > 0
          ? ` Assessed overdue fine: ${formatPaiseToInr(res.assessed_fine_paise)} (${res.billable_days} billable day(s)).`
          : ' Returned with no overdue fine.'
      setBannerSuccess(
        `Returned ${res.accession_number} ("${res.book_title}"). Copy status is now ${res.copy_status}.${fineNote}`
      )
      setReturnLoan(null)
      setReturnAccession('')
      setReturnNotes('')
      setReturnConfirmOpen(false)
      await invalidateCirculation()
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Unable to complete return.'
      )
      setReturnConfirmOpen(false)
    } finally {
      setReturning(false)
    }
  }

  async function handleRenewLoan(loan: CirculationLoanDetail) {
    setBannerError(null)
    setBannerSuccess(null)
    setRenewingLoanId(loan.id)
    try {
      const res = await requestRenewalRpc(loan.id)
      setBannerSuccess(
        `Renewed ${res.accession_number} ("${res.book_title}"). New due date: ${formatLibraryDate(res.due_at)} (renewal ${res.renewal_count}).`
      )
      await invalidateCirculation()
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Unable to renew loan.'
      )
    } finally {
      setRenewingLoanId(null)
    }
  }

  return (
    <AppShell title="Issue & Return">
      <div className="space-y-6">
        {bannerSuccess ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-xs text-[#065F46]"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              strokeWidth={1.75}
            />
            <span>{bannerSuccess}</span>
          </div>
        ) : null}

        {bannerError ? (
          <ErrorState
            title="Transaction blocked by policy or state"
            message={bannerError}
          />
        ) : null}

        {/* QR Camera Scanner & Quick Token/Accession Resolver */}
        <QrScannerPanel
          onResolveIdentifier={handleResolveIdentifier}
          resolving={resolvingQr}
        />

        {/* Two-tab Circulation Desk */}
        <Card>
          <CardHeader className="border-b border-[#E5E7EB] pb-0">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
              <div>
                <CardTitle>Circulation Transaction Desk</CardTitle>
                <CardDescription>
                  Verified issue and return operations backed by PostgreSQL
                  row-locking RPCs
                </CardDescription>
              </div>
              <div
                role="tablist"
                aria-label="Circulation mode"
                className="inline-flex rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'issue'}
                  onClick={() => setActiveTab('issue')}
                  className={cn(
                    'rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                    activeTab === 'issue'
                      ? 'bg-[#1E3A5F] text-white'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  )}
                >
                  Issue Copy
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'return'}
                  onClick={() => setActiveTab('return')}
                  className={cn(
                    'rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                    activeTab === 'return'
                      ? 'bg-[#1E3A5F] text-white'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  )}
                >
                  Return Copy
                </button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-5">
            {activeTab === 'issue' ? (
              <div className="space-y-5">
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Step 1: Select Physical Copy */}
                  <div className="space-y-3">
                    <Label htmlFor="issue-copy-search">
                      1. Lookup Available Copy by Accession Number
                    </Label>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]"
                        strokeWidth={1.75}
                      />
                      <Input
                        id="issue-copy-search"
                        value={copyQueryText}
                        onChange={(e) => setCopyQueryText(e.target.value)}
                        placeholder="Search LIB-0001..."
                        className="pl-9 font-mono"
                      />
                    </div>
                    <div className="max-h-56 divide-y divide-[#E5E7EB] overflow-y-auto rounded-md border border-[#E5E7EB]">
                      {copiesSearchQuery.isLoading ? (
                        <p className="p-3 text-xs text-[#6B7280]">
                          Searching physical copies...
                        </p>
                      ) : (copiesSearchQuery.data?.length ?? 0) === 0 ? (
                        <p className="p-3 text-xs text-[#6B7280]">
                          No available or reserved copies match that accession
                          query.
                        </p>
                      ) : (
                        copiesSearchQuery.data!.map((copy) => {
                          const isSelected = selectedCopy?.id === copy.id
                          return (
                            <button
                              key={copy.id}
                              type="button"
                              onClick={() => setSelectedCopy(copy)}
                              className={cn(
                                'flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors cursor-pointer',
                                isSelected
                                  ? 'bg-[#EFF6FF]'
                                  : 'bg-white hover:bg-[#FAF9F6]'
                              )}
                            >
                              <div className="min-w-0">
                                <p className="tabular-mono text-xs font-medium text-[#111827]">
                                  {copy.accession_number}
                                </p>
                                <p className="truncate text-xs text-[#4B5563]">
                                  {copy.book?.title ?? 'Untitled'}
                                </p>
                                <p className="tabular-mono text-[11px] text-[#6B7280]">
                                  {copy.shelf?.display_label ??
                                    'Location not configured'}
                                </p>
                              </div>
                              <StatusBadge
                                tone={
                                  copy.status === 'available'
                                    ? 'available'
                                    : 'reserved'
                                }
                                label={
                                  copy.status === 'available'
                                    ? 'Available'
                                    : 'Reserved'
                                }
                              />
                            </button>
                          )
                        })
                      )}
                    </div>
                  </div>

                  {/* Step 2: Select Active Borrower */}
                  <div className="space-y-3">
                    <Label htmlFor="issue-member-search">
                      2. Select Active Borrower (Name, Code, or Email)
                    </Label>
                    <div className="relative">
                      <UserCheck
                        className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]"
                        strokeWidth={1.75}
                      />
                      <Input
                        id="issue-member-search"
                        value={memberQueryText}
                        onChange={(e) => setMemberQueryText(e.target.value)}
                        placeholder="Search STU-2026-001 or member name..."
                        className="pl-9"
                      />
                    </div>
                    <div className="max-h-56 divide-y divide-[#E5E7EB] overflow-y-auto rounded-md border border-[#E5E7EB]">
                      {membersSearchQuery.isLoading ? (
                        <p className="p-3 text-xs text-[#6B7280]">
                          Searching active members...
                        </p>
                      ) : (membersSearchQuery.data?.length ?? 0) === 0 ? (
                        <p className="p-3 text-xs text-[#6B7280]">
                          No active members match your query.
                        </p>
                      ) : (
                        membersSearchQuery.data!.map((member) => {
                          const isSelected = selectedMember?.id === member.id
                          return (
                            <button
                              key={member.id}
                              type="button"
                              onClick={() => setSelectedMember(member)}
                              className={cn(
                                'flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors cursor-pointer',
                                isSelected
                                  ? 'bg-[#EFF6FF]'
                                  : 'bg-white hover:bg-[#FAF9F6]'
                              )}
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-[#111827]">
                                  {member.full_name}
                                </p>
                                <p className="tabular-mono truncate text-[11px] text-[#6B7280]">
                                  {member.member_code ?? member.email}
                                </p>
                              </div>
                              <StatusBadge
                                tone="maintenance"
                                label={member.role}
                                mono
                              />
                            </button>
                          )
                        })
                      )}
                    </div>
                  </div>
                </div>

                {/* Preview & Trigger */}
                <div className="flex flex-col gap-3 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1 text-xs">
                    <p className="text-[#4B5563]">
                      Copy:{' '}
                      <span className="tabular-mono font-medium text-[#111827]">
                        {selectedCopy
                          ? `${selectedCopy.accession_number} — ${selectedCopy.book?.title ?? ''}`
                          : 'None selected'}
                      </span>
                    </p>
                    <p className="text-[#4B5563]">
                      Borrower:{' '}
                      <span className="font-medium text-[#111827]">
                        {selectedMember
                          ? `${selectedMember.full_name} (${selectedMember.member_code ?? selectedMember.email})`
                          : 'None selected'}
                      </span>
                    </p>
                  </div>
                  <Button
                    type="button"
                    disabled={!selectedCopy || !selectedMember}
                    onClick={() => setIssueConfirmOpen(true)}
                  >
                    Review &amp; Issue Copy
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void handleLookupReturnLoan()
                  }}
                  className="flex flex-col gap-3 sm:flex-row sm:items-end"
                >
                  <div className="flex-1 space-y-1.5">
                    <Label htmlFor="return-accession">
                      Lookup Active Loan by Accession Number
                    </Label>
                    <Input
                      id="return-accession"
                      value={returnAccession}
                      onChange={(e) => setReturnAccession(e.target.value)}
                      placeholder="Enter LIB-0001..."
                      className="font-mono uppercase"
                    />
                  </div>
                  <Button type="submit" disabled={returnLookupBusy}>
                    {returnLookupBusy ? 'Looking up...' : 'Find Active Loan'}
                  </Button>
                </form>

                {returnLookupError ? (
                  <ErrorState
                    title="Active loan not found"
                    message={returnLookupError}
                  />
                ) : null}

                {returnLoan ? (
                  <div className="space-y-4 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E5E7EB] pb-3">
                      <div>
                        <p className="font-medium text-[#111827]">
                          {returnLoan.copy?.book?.title ?? 'Book Title'}
                        </p>
                        <p className="mt-0.5 text-xs text-[#4B5563]">
                          Copy{' '}
                          <span className="tabular-mono font-medium">
                            {returnLoan.copy?.accession_number}
                          </span>{' '}
                          · Borrower: {returnLoan.borrower?.full_name} (
                          <span className="tabular-mono">
                            {returnLoan.borrower?.member_code ??
                              returnLoan.borrower?.email}
                          </span>
                          )
                        </p>
                      </div>
                      <StatusBadge
                        tone={
                          new Date(returnLoan.due_at).getTime() < Date.now()
                            ? 'overdue'
                            : 'on_loan'
                        }
                        label={`Due ${formatLibraryDate(returnLoan.due_at)}`}
                        mono
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="return-condition">
                          Inspected Condition on Return
                        </Label>
                        <Select
                          id="return-condition"
                          value={returnCondition}
                          onChange={(e) =>
                            setReturnCondition(e.target.value as CopyCondition)
                          }
                        >
                          <option value="new">New</option>
                          <option value="good">Good</option>
                          <option value="worn">Worn</option>
                          <option value="damaged">
                            Damaged (moves copy to Maintenance)
                          </option>
                          <option value="unusable">
                            Unusable (moves copy to Maintenance)
                          </option>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="return-notes">
                          Inspection Notes (optional)
                        </Label>
                        <Textarea
                          id="return-notes"
                          rows={2}
                          value={returnNotes}
                          onChange={(e) => setReturnNotes(e.target.value)}
                          placeholder="Missing dust jacket, spine wear, water damage..."
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="button"
                        onClick={() => setReturnConfirmOpen(true)}
                      >
                        Review &amp; Return Copy
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Active Loans & Overdue Ledger */}
        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <CardTitle>Active Loans &amp; Overdue Ledger</CardTitle>
            <CardDescription>
              Currently checked-out physical copies across all members
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {activeLoansQuery.isLoading ? (
              <div className="p-5">
                <DashboardSkeleton />
              </div>
            ) : activeLoansQuery.isError ? (
              <div className="p-5">
                <ErrorState
                  message={
                    activeLoansQuery.error instanceof Error
                      ? activeLoansQuery.error.message
                      : 'Unable to load active loans.'
                  }
                  onRetry={() => void activeLoansQuery.refetch()}
                />
              </div>
            ) : (activeLoansQuery.data?.length ?? 0) === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={ArrowLeftRight}
                  title="No active loans right now"
                  description="Issued copies appear here with due dates, overdue flags, and quick Return or Renew controls."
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
                        <th className="px-4 py-2.5">Borrower</th>
                        <th className="px-4 py-2.5 text-right">Due Date</th>
                        <th className="px-4 py-2.5 text-right">Renewals</th>
                        <th className="px-5 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {activeLoansQuery.data!.map((loan) => {
                        const isOverdue =
                          new Date(loan.due_at).getTime() < Date.now()
                        return (
                          <tr key={loan.id}>
                            <td className="tabular-mono px-5 py-3 text-xs font-medium text-[#111827]">
                              {loan.copy?.accession_number ?? '—'}
                            </td>
                            <td className="px-4 py-3 text-xs font-medium text-[#111827]">
                              {loan.copy?.book?.title ?? '—'}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#4B5563]">
                              <div>{loan.borrower?.full_name ?? '—'}</div>
                              <div className="tabular-mono text-[11px] text-[#6B7280]">
                                {loan.borrower?.member_code ??
                                  loan.borrower?.email ??
                                  ''}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <StatusBadge
                                tone={isOverdue ? 'overdue' : 'on_loan'}
                                label={
                                  isOverdue
                                    ? `Overdue · ${formatLibraryDate(loan.due_at)}`
                                    : formatLibraryDate(loan.due_at)
                                }
                                mono
                              />
                            </td>
                            <td className="tabular-mono px-4 py-3 text-right text-xs text-[#374151]">
                              {loan.renewal_count}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={renewingLoanId === loan.id}
                                  onClick={() => void handleRenewLoan(loan)}
                                >
                                  <RotateCcw
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.75}
                                  />
                                  Renew
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => {
                                    setActiveTab('return')
                                    const code =
                                      loan.copy?.accession_number ?? ''
                                    setReturnAccession(code)
                                    setReturnLoan(loan)
                                    setReturnCondition(
                                      loan.copy?.condition ?? 'good'
                                    )
                                    setReturnNotes('')
                                    setReturnLookupError(null)
                                  }}
                                >
                                  Return
                                </Button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-[#E5E7EB] md:hidden">
                  {activeLoansQuery.data!.map((loan) => {
                    const isOverdue =
                      new Date(loan.due_at).getTime() < Date.now()
                    return (
                      <div key={loan.id} className="space-y-2 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="tabular-mono text-xs font-medium text-[#111827]">
                            {loan.copy?.accession_number ?? '—'}
                          </span>
                          <StatusBadge
                            tone={isOverdue ? 'overdue' : 'on_loan'}
                            label={
                              isOverdue
                                ? `Overdue · ${formatLibraryDate(loan.due_at)}`
                                : formatLibraryDate(loan.due_at)
                            }
                            mono
                          />
                        </div>
                        <p className="text-xs font-medium text-[#111827]">
                          {loan.copy?.book?.title ?? '—'}
                        </p>
                        <p className="text-xs text-[#6B7280]">
                          {loan.borrower?.full_name} · Renewals:{' '}
                          <span className="tabular-mono">
                            {loan.renewal_count}
                          </span>
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={renewingLoanId === loan.id}
                            onClick={() => void handleRenewLoan(loan)}
                          >
                            Renew
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setActiveTab('return')
                              setReturnAccession(
                                loan.copy?.accession_number ?? ''
                              )
                              setReturnLoan(loan)
                              setReturnCondition(
                                loan.copy?.condition ?? 'good'
                              )
                              setReturnNotes('')
                              setReturnLookupError(null)
                            }}
                          >
                            Return
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Confirm Issue Dialog */}
      <Dialog open={issueConfirmOpen} onOpenChange={setIssueConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Copy Issue</DialogTitle>
            <DialogDescription>
              Verify the physical copy and borrower before creating the active
              loan transaction.
            </DialogDescription>
          </DialogHeader>
          {selectedCopy && selectedMember ? (
            <div className="space-y-2 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-4 text-xs">
              <p>
                <span className="text-[#6B7280]">Accession:</span>{' '}
                <span className="tabular-mono font-medium text-[#111827]">
                  {selectedCopy.accession_number}
                </span>
              </p>
              <p>
                <span className="text-[#6B7280]">Title:</span>{' '}
                <span className="font-medium text-[#111827]">
                  {selectedCopy.book?.title}
                </span>
              </p>
              <p>
                <span className="text-[#6B7280]">Borrower:</span>{' '}
                <span className="font-medium text-[#111827]">
                  {selectedMember.full_name}
                </span>{' '}
                (
                <span className="tabular-mono">
                  {selectedMember.member_code ?? selectedMember.email}
                </span>
                )
              </p>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={issuing}
              onClick={() => setIssueConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={issuing}
              onClick={() => void handleConfirmIssue()}
            >
              {issuing ? 'Issuing...' : 'Confirm Issue'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Return Dialog */}
      <Dialog open={returnConfirmOpen} onOpenChange={setReturnConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Copy Return</DialogTitle>
            <DialogDescription>
              Closing this loan calculates any overdue fine server-side and
              updates physical copy availability.
            </DialogDescription>
          </DialogHeader>
          {returnLoan ? (
            <div className="space-y-2 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-4 text-xs">
              <p>
                <span className="text-[#6B7280]">Accession:</span>{' '}
                <span className="tabular-mono font-medium text-[#111827]">
                  {returnLoan.copy?.accession_number}
                </span>
              </p>
              <p>
                <span className="text-[#6B7280]">Title:</span>{' '}
                <span className="font-medium text-[#111827]">
                  {returnLoan.copy?.book?.title}
                </span>
              </p>
              <p>
                <span className="text-[#6B7280]">Return Condition:</span>{' '}
                <span className="font-medium capitalize text-[#111827]">
                  {returnCondition}
                </span>
              </p>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={returning}
              onClick={() => setReturnConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={returning}
              onClick={() => void handleConfirmReturn()}
            >
              {returning ? 'Returning...' : 'Confirm Return'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
