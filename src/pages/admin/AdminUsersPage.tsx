import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Edit3, Search, ShieldAlert, Users } from 'lucide-react'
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
import { StatusBadge, type StatusTone } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { useAuth } from '@/features/auth/AuthContext'
import {
  adminUpdateMemberAccount,
  fetchAllDepartments,
  fetchMembersDirectory,
} from '@/services/adminService'
import { formatLibraryDate } from '@/lib/date'
import type { ProfileWithDepartment, UserRole, UserStatus } from '@/types/database'

function getRoleBadgeTone(role: UserRole): StatusTone {
  switch (role) {
    case 'admin':
      return 'reserved'
    case 'librarian':
      return 'on_loan'
    case 'student':
    default:
      return 'available'
  }
}

function getStatusBadgeTone(status: UserStatus): StatusTone {
  switch (status) {
    case 'active':
      return 'available'
    case 'suspended':
      return 'overdue'
    case 'pending':
    default:
      return 'on_loan'
  }
}

export function AdminUsersPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | UserStatus>('all')

  const [editingMember, setEditingMember] = useState<ProfileWithDepartment | null>(
    null
  )
  const [editRole, setEditRole] = useState<UserRole>('student')
  const [editStatus, setEditStatus] = useState<UserStatus>('active')
  const [editMemberCode, setEditMemberCode] = useState('')
  const [editDepartmentId, setEditDepartmentId] = useState('')
  const [confirmStep, setConfirmStep] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const membersQuery = useQuery({
    queryKey: ['admin-members-directory'],
    queryFn: fetchMembersDirectory,
  })

  const departmentsQuery = useQuery({
    queryKey: ['admin-departments'],
    queryFn: fetchAllDepartments,
  })

  const filteredMembers = useMemo(() => {
    const items = membersQuery.data ?? []
    const needle = search.trim().toLowerCase()

    return items.filter((member) => {
      if (roleFilter !== 'all' && member.role !== roleFilter) return false
      if (statusFilter !== 'all' && member.status !== statusFilter) return false
      if (!needle) return true
      return (
        member.full_name.toLowerCase().includes(needle) ||
        member.email.toLowerCase().includes(needle) ||
        (member.member_code ?? '').toLowerCase().includes(needle)
      )
    })
  }, [membersQuery.data, search, roleFilter, statusFilter])

  function openEditDialog(member: ProfileWithDepartment) {
    setEditingMember(member)
    setEditRole(member.role)
    setEditStatus(member.status)
    setEditMemberCode(member.member_code ?? '')
    setEditDepartmentId(member.department_id ?? '')
    setConfirmStep(false)
    setDialogError(null)
  }

  async function handleConfirmUpdate() {
    if (!editingMember) return
    setSubmitting(true)
    setDialogError(null)
    setFeedback(null)

    try {
      await adminUpdateMemberAccount({
        profileId: editingMember.id,
        role: editRole,
        status: editStatus,
        memberCode: editMemberCode.trim() || null,
        departmentId: editDepartmentId || null,
      })

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-members-directory'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ])

      setFeedback(
        `Updated account for ${editingMember.full_name} (${editRole}, ${editStatus}). Audit entry recorded.`
      )
      setEditingMember(null)
    } catch (err) {
      setDialogError(
        err instanceof Error ? err.message : 'Unable to update member account.'
      )
      setConfirmStep(false)
    } finally {
      setSubmitting(false)
    }
  }

  const isEditingSelf = Boolean(editingMember && editingMember.id === user?.id)

  return (
    <AppShell title="Member Directory">
      {membersQuery.isLoading ? (
        <DashboardSkeleton />
      ) : membersQuery.isError ? (
        <ErrorState
          message={
            membersQuery.error instanceof Error
              ? membersQuery.error.message
              : 'Unable to load members.'
          }
          onRetry={() => void membersQuery.refetch()}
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

          <Card>
            <CardHeader className="border-b border-[#E5E7EB]">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <CardTitle>Campus Member Accounts</CardTitle>
                  <CardDescription>
                    Manage account roles, access statuses, member codes, and academic
                    departments. Every role or status change writes an immutable audit log.
                  </CardDescription>
                </div>
                <span className="tabular-mono text-xs text-[#6B7280]">
                  {filteredMembers.length} of {membersQuery.data?.length ?? 0} shown
                </span>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-4">
                <div className="relative sm:col-span-2">
                  <Search
                    className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]"
                    strokeWidth={1.75}
                  />
                  <Input
                    aria-label="Search members"
                    placeholder="Search name, email, or member code..."
                    className="pl-9"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <div>
                  <Select
                    aria-label="Filter by role"
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                  >
                    <option value="all">All Roles</option>
                    <option value="student">Student</option>
                    <option value="librarian">Librarian</option>
                    <option value="admin">Admin</option>
                  </Select>
                </div>
                <div>
                  <Select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as 'all' | UserStatus)
                    }
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="pending">Pending</option>
                  </Select>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredMembers.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    icon={Users}
                    title="No matching member accounts"
                    description="Adjust your search query or role/status filters."
                  />
                </div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                        <tr>
                          <th className="px-5 py-2.5">Member</th>
                          <th className="px-5 py-2.5">Member Code</th>
                          <th className="px-5 py-2.5">Department</th>
                          <th className="px-5 py-2.5">Role</th>
                          <th className="px-5 py-2.5">Status</th>
                          <th className="px-5 py-2.5">Joined</th>
                          <th className="px-5 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {filteredMembers.map((member) => (
                          <tr key={member.id}>
                            <td className="px-5 py-3">
                              <p className="font-medium text-[#111827]">
                                {member.full_name}
                                {member.id === user?.id ? (
                                  <span className="ml-2 rounded border border-[#E5E7EB] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] font-medium text-[#6B7280]">
                                    You
                                  </span>
                                ) : null}
                              </p>
                              <p className="text-xs text-[#6B7280]">
                                {member.email}
                              </p>
                            </td>
                            <td className="tabular-mono px-5 py-3 text-xs text-[#374151]">
                              {member.member_code ?? '—'}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#4B5563]">
                              {member.department?.name ?? 'Unassigned'}
                            </td>
                            <td className="px-5 py-3">
                              <StatusBadge
                                tone={getRoleBadgeTone(member.role)}
                                label={
                                  member.role.charAt(0).toUpperCase() +
                                  member.role.slice(1)
                                }
                              />
                            </td>
                            <td className="px-5 py-3">
                              <StatusBadge
                                tone={getStatusBadgeTone(member.status)}
                                label={
                                  member.status.charAt(0).toUpperCase() +
                                  member.status.slice(1)
                                }
                              />
                            </td>
                            <td className="tabular-mono px-5 py-3 text-xs text-[#6B7280]">
                              {formatLibraryDate(member.created_at)}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openEditDialog(member)}
                              >
                                <Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                Edit
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="divide-y divide-[#E5E7EB] md:hidden">
                    {filteredMembers.map((member) => (
                      <div key={member.id} className="space-y-2 px-4 py-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-medium text-[#111827]">
                              {member.full_name}
                            </p>
                            <p className="text-xs text-[#6B7280]">
                              {member.email}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEditDialog(member)}
                          >
                            Edit
                          </Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            tone={getRoleBadgeTone(member.role)}
                            label={member.role}
                          />
                          <StatusBadge
                            tone={getStatusBadgeTone(member.status)}
                            label={member.status}
                          />
                          <span className="tabular-mono text-xs text-[#4B5563]">
                            {member.member_code ?? 'No code'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Dialog
        open={Boolean(editingMember)}
        onOpenChange={(open) => {
          if (!open) setEditingMember(null)
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Member Account</DialogTitle>
            <DialogDescription>
              {editingMember
                ? `${editingMember.full_name} (${editingMember.email})`
                : ''}
            </DialogDescription>
          </DialogHeader>

          {dialogError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{dialogError}</span>
            </div>
          ) : null}

          {isEditingSelf ? (
            <div className="flex items-start gap-2 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>
                Self-lockout protection active: you cannot demote or suspend your
                own active admin account.
              </span>
            </div>
          ) : null}

          {!confirmStep ? (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-member-role">Account Role</Label>
                  <Select
                    id="edit-member-role"
                    value={editRole}
                    disabled={isEditingSelf}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                  >
                    <option value="student">Student</option>
                    <option value="librarian">Librarian</option>
                    <option value="admin">Admin</option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-member-status">Account Status</Label>
                  <Select
                    id="edit-member-status"
                    value={editStatus}
                    disabled={isEditingSelf}
                    onChange={(e) => setEditStatus(e.target.value as UserStatus)}
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="pending">Pending</option>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-member-code">Member Code</Label>
                <Input
                  id="edit-member-code"
                  className="font-mono"
                  placeholder="STU-2026-001"
                  value={editMemberCode}
                  onChange={(e) => setEditMemberCode(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-member-dept">Academic Department</Label>
                <Select
                  id="edit-member-dept"
                  value={editDepartmentId}
                  onChange={(e) => setEditDepartmentId(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {(departmentsQuery.data ?? []).map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name} {dept.code ? `(${dept.code})` : ''}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-4 text-xs text-[#374151]">
              <p className="font-medium text-[#111827]">
                Confirm Audited Account Update
              </p>
              <dl className="grid grid-cols-2 gap-y-1.5">
                <dt className="text-[#6B7280]">Role</dt>
                <dd className="font-medium">{editRole}</dd>
                <dt className="text-[#6B7280]">Status</dt>
                <dd className="font-medium">{editStatus}</dd>
                <dt className="text-[#6B7280]">Member Code</dt>
                <dd className="font-mono">{editMemberCode.trim() || '—'}</dd>
                <dt className="text-[#6B7280]">Department</dt>
                <dd>
                  {(departmentsQuery.data ?? []).find(
                    (d) => d.id === editDepartmentId
                  )?.name ?? 'Unassigned'}
                </dd>
              </dl>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => {
                if (confirmStep) {
                  setConfirmStep(false)
                } else {
                  setEditingMember(null)
                }
              }}
            >
              {confirmStep ? 'Back' : 'Cancel'}
            </Button>
            {!confirmStep ? (
              <Button type="button" onClick={() => setConfirmStep(true)}>
                Review Changes
              </Button>
            ) : (
              <Button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmUpdate()}
              >
                {submitting ? 'Saving...' : 'Confirm & Save'}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
