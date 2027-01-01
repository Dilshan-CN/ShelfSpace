import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck } from 'lucide-react'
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
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/services/notificationService'
import { formatLibraryDateTime } from '@/lib/date'

export function NotificationsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [markingAll, setMarkingAll] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const notificationsQuery = useQuery({
    queryKey: ['notifications-list', user?.id],
    queryFn: () => fetchNotifications(user!.id),
    enabled: Boolean(user?.id),
  })

  const items = notificationsQuery.data ?? []
  const unreadCount = items.filter((n) => !n.read_at).length

  async function invalidateNotifications() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notifications-list'] }),
      queryClient.invalidateQueries({ queryKey: ['unread-notifications-count'] }),
      queryClient.invalidateQueries({ queryKey: ['student-dashboard'] }),
    ])
  }

  async function handleMarkRead(id: string) {
    setErrorMsg(null)
    setBusyId(id)
    try {
      await markNotificationRead(id)
      await invalidateNotifications()
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to mark notification read.'
      )
    } finally {
      setBusyId(null)
    }
  }

  async function handleMarkAllRead() {
    if (!user) return
    setErrorMsg(null)
    setMarkingAll(true)
    try {
      await markAllNotificationsRead(user.id)
      await invalidateNotifications()
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to mark all notifications read.'
      )
    } finally {
      setMarkingAll(false)
    }
  }

  return (
    <AppShell
      title="Notifications"
      primaryAction={
        unreadCount > 0 ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={markingAll}
            onClick={() => void handleMarkAllRead()}
          >
            <CheckCheck className="h-4 w-4" strokeWidth={1.75} />
            {markingAll ? 'Marking...' : 'Mark All Read'}
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {errorMsg ? (
          <ErrorState title="Update failed" message={errorMsg} />
        ) : null}

        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <CardTitle>In-App Alerts</CardTitle>
            <CardDescription>
              Loan confirmations, reservation pickup notices, and fine status
              updates (<span className="tabular-mono">{unreadCount}</span>{' '}
              unread)
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {notificationsQuery.isLoading ? (
              <div className="p-5">
                <DashboardSkeleton />
              </div>
            ) : notificationsQuery.isError ? (
              <div className="p-5">
                <ErrorState
                  message={
                    notificationsQuery.error instanceof Error
                      ? notificationsQuery.error.message
                      : 'Unable to load notifications.'
                  }
                  onRetry={() => void notificationsQuery.refetch()}
                />
              </div>
            ) : items.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Bell}
                  title="No notifications yet"
                  description="Circulation receipts, ready holds, and fine alerts appear here automatically."
                />
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {items.map((item) => {
                  const isUnread = !item.read_at
                  const isBreachWarning = item.type === 'seat_breach_warning'
                  return (
                    <div
                      key={item.id}
                      className={
                        isBreachWarning
                          ? 'flex flex-col gap-3 border-l-2 border-l-[#991B1B] bg-[#FEF2F2] px-5 py-4 sm:flex-row sm:items-center sm:justify-between'
                          : isUnread
                            ? 'flex flex-col gap-3 bg-[#FAF9F6] px-5 py-4 sm:flex-row sm:items-center sm:justify-between'
                            : 'flex flex-col gap-3 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between'
                      }
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-[#111827]">
                            {item.title}
                          </span>
                          {isBreachWarning ? (
                            <StatusBadge tone="overdue" label="Warning" />
                          ) : null}
                          {isUnread ? (
                            <StatusBadge tone="reserved" label="Unread" />
                          ) : (
                            <StatusBadge tone="maintenance" label="Read" />
                          )}
                        </div>
                        <p className="text-xs leading-relaxed text-[#4B5563]">
                          {item.message}
                        </p>
                        <p className="tabular-mono text-[11px] text-[#6B7280]">
                          {formatLibraryDateTime(item.created_at)}
                        </p>
                      </div>

                      {isUnread ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyId === item.id}
                          onClick={() => void handleMarkRead(item.id)}
                        >
                          {busyId === item.id ? 'Saving...' : 'Mark read'}
                        </Button>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
