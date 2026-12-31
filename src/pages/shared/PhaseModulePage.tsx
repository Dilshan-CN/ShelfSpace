import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { getSupabaseClient } from '@/lib/supabase'
import { getDefaultDashboardPath, useAuth } from '@/features/auth/AuthContext'

type SupportedTable =
  | 'books'
  | 'loans'
  | 'reservations'
  | 'fines'
  | 'digital_resources'
  | 'notifications'
  | 'profiles'
  | 'audit_logs'

interface PhaseModulePageProps {
  title: string
  description: string
  table: SupportedTable
  icon: LucideIcon
  phaseLabel: string
}

export function PhaseModulePage({
  title,
  description,
  table,
  icon,
  phaseLabel,
}: PhaseModulePageProps) {
  const { profile } = useAuth()
  const dashboardPath = getDefaultDashboardPath(profile?.role ?? 'student')

  const countQuery = useQuery({
    queryKey: ['phase-module-count', table, profile?.id],
    queryFn: async () => {
      const supabase = getSupabaseClient()
      const { count, error } = await supabase
        .from(table)
        .select('*', { count: 'exact', head: true })

      if (error) {
        throw new Error(`Unable to query ${table} from the database.`)
      }
      return count ?? 0
    },
  })

  return (
    <AppShell
      title={title}
      primaryAction={
        <Button asChild variant="outline" size="sm">
          <Link to={dashboardPath}>Back to Dashboard</Link>
        </Button>
      }
    >
      {countQuery.isLoading ? (
        <DashboardSkeleton />
      ) : countQuery.isError ? (
        <ErrorState
          message={
            countQuery.error instanceof Error
              ? countQuery.error.message
              : 'Unable to load module status.'
          }
          onRetry={() => void countQuery.refetch()}
        />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader className="border-b border-[#E5E7EB]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>{title}</CardTitle>
                <span className="tabular-mono rounded border border-[#D1D5DB] bg-[#F3F4F6] px-2 py-0.5 text-xs font-medium text-[#374151]">
                  {phaseLabel}
                </span>
              </div>
              <CardDescription>{description}</CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              <EmptyState
                icon={icon}
                title={`${countQuery.data ?? 0} permitted record${countQuery.data === 1 ? '' : 's'} visible in ${table}`}
                description={`Database table and RLS policies for ${table} are active in Phase 1. Full interactive workflows for this module ship in ${phaseLabel}.`}
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link to={dashboardPath}>Return to portal dashboard</Link>
                  </Button>
                }
              />
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  )
}
