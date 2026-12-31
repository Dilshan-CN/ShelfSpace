import { Fragment, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Search, ShieldCheck } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { StatusBadge, type StatusTone } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import {
  fetchAuditLogs,
  fetchLibraryPolicySettings,
} from '@/services/adminService'
import { DEFAULT_LIBRARY_TIMEZONE, formatLibraryDateTime } from '@/lib/date'

function getActionTone(action: string): StatusTone {
  if (action.includes('waived') || action.includes('expired')) return 'overdue'
  if (action.includes('settings') || action.includes('profile')) return 'reserved'
  if (action.includes('paid') || action.includes('returned') || action.includes('fulfilled')) {
    return 'available'
  }
  return 'maintenance'
}

export function AuditLogsPage() {
  const [search, setSearch] = useState('')
  const [entityTypeFilter, setEntityTypeFilter] = useState('all')
  const [actionFilter, setActionFilter] = useState('all')
  const [limit, setLimit] = useState(200)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())

  const settingsQuery = useQuery({
    queryKey: ['library-policy'],
    queryFn: fetchLibraryPolicySettings,
  })

  const logsQuery = useQuery({
    queryKey: ['audit-logs', entityTypeFilter, actionFilter, limit],
    queryFn: () =>
      fetchAuditLogs({
        entityType: entityTypeFilter,
        action: actionFilter,
        limit,
      }),
  })

  const timezone = settingsQuery.data?.timezone ?? DEFAULT_LIBRARY_TIMEZONE

  const entityTypes = useMemo(() => {
    const items = logsQuery.data ?? []
    return Array.from(new Set(items.map((i) => i.entity_type))).sort()
  }, [logsQuery.data])

  const actions = useMemo(() => {
    const items = logsQuery.data ?? []
    return Array.from(new Set(items.map((i) => i.action))).sort()
  }, [logsQuery.data])

  const filteredLogs = useMemo(() => {
    const items = logsQuery.data ?? []
    const needle = search.trim().toLowerCase()
    if (!needle) return items

    return items.filter((entry) => {
      const metadataStr = JSON.stringify(entry.metadata ?? {}).toLowerCase()
      return (
        entry.action.toLowerCase().includes(needle) ||
        entry.entity_type.toLowerCase().includes(needle) ||
        (entry.entity_id ?? '').toLowerCase().includes(needle) ||
        (entry.actor?.full_name ?? '').toLowerCase().includes(needle) ||
        (entry.actor?.email ?? '').toLowerCase().includes(needle) ||
        metadataStr.includes(needle)
      )
    })
  }, [logsQuery.data, search])

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <AppShell title="Audit Trail">
      {logsQuery.isLoading ? (
        <DashboardSkeleton />
      ) : logsQuery.isError ? (
        <ErrorState
          message={
            logsQuery.error instanceof Error
              ? logsQuery.error.message
              : 'Unable to load audit logs.'
          }
          onRetry={() => void logsQuery.refetch()}
        />
      ) : (
        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <CardTitle>Append-Only Audit Trail</CardTitle>
                <CardDescription>
                  Immutable database-enforced record of circulation, reservation, fine,
                  account, and policy actions ({timezone}). Zero edit or delete controls.
                </CardDescription>
              </div>
              <span className="tabular-mono text-xs text-[#6B7280]">
                {filteredLogs.length} events shown
              </span>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative lg:col-span-2">
                <Search
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]"
                  strokeWidth={1.75}
                />
                <Input
                  aria-label="Search audit events"
                  placeholder="Search action, actor, entity ID, metadata..."
                  className="pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div>
                <Select
                  aria-label="Filter by entity type"
                  value={entityTypeFilter}
                  onChange={(e) => setEntityTypeFilter(e.target.value)}
                >
                  <option value="all">All Entity Types</option>
                  {entityTypes.map((et) => (
                    <option key={et} value={et}>
                      {et}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Select
                  aria-label="Filter by action"
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                >
                  <option value="all">All Actions</option>
                  {actions.map((act) => (
                    <option key={act} value={act}>
                      {act}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Select
                  aria-label="Max audit rows"
                  value={String(limit)}
                  onChange={(e) => setLimit(Number(e.target.value))}
                >
                  <option value="100">Latest 100</option>
                  <option value="200">Latest 200</option>
                  <option value="500">Latest 500</option>
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {filteredLogs.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={ShieldCheck}
                  title="No matching audit events"
                  description="Circulation, account, and policy mutations appear here automatically."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                    <tr>
                      <th className="px-5 py-2.5">Timestamp</th>
                      <th className="px-5 py-2.5">Action</th>
                      <th className="px-5 py-2.5">Entity</th>
                      <th className="px-5 py-2.5">Actor</th>
                      <th className="px-5 py-2.5 text-right">Metadata</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {filteredLogs.map((entry) => {
                      const isExpanded = expandedIds.has(entry.id)
                      return (
                        <Fragment key={entry.id}>
                          <tr>
                            <td className="tabular-mono whitespace-nowrap px-5 py-3 text-xs text-[#4B5563]">
                              {formatLibraryDateTime(entry.created_at, timezone)}
                            </td>
                            <td className="px-5 py-3">
                              <StatusBadge
                                tone={getActionTone(entry.action)}
                                label={entry.action}
                                mono
                              />
                            </td>
                            <td className="px-5 py-3 text-xs text-[#374151]">
                              <span className="font-medium">{entry.entity_type}</span>
                              {entry.entity_id ? (
                                <span className="tabular-mono block text-[11px] text-[#6B7280]">
                                  {entry.entity_id}
                                </span>
                              ) : null}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#374151]">
                              {entry.actor ? (
                                <>
                                  <span className="font-medium text-[#111827]">
                                    {entry.actor.full_name}
                                  </span>
                                  <span className="block text-[11px] text-[#6B7280]">
                                    {entry.actor.role}
                                    {entry.actor.member_code
                                      ? ` · ${entry.actor.member_code}`
                                      : ''}
                                  </span>
                                </>
                              ) : (
                                <span className="text-[#6B7280]">System</span>
                              )}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => toggleExpanded(entry.id)}
                              >
                                {isExpanded ? (
                                  <ChevronDown
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.75}
                                  />
                                ) : (
                                  <ChevronRight
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.75}
                                  />
                                )}
                                JSON
                              </Button>
                            </td>
                          </tr>
                          {isExpanded ? (
                            <tr className="bg-[#FAF9F6]">
                              <td colSpan={5} className="px-5 py-3">
                                <pre className="overflow-x-auto rounded border border-[#E5E7EB] bg-white p-3 font-mono text-xs leading-relaxed text-[#111827]">
                                  {JSON.stringify(entry.metadata ?? {}, null, 2)}
                                </pre>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </AppShell>
  )
}
