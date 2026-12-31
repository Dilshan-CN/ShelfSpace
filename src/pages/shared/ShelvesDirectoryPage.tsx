import { useQuery } from '@tanstack/react-query'
import { MapPin } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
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
import { getSupabaseClient } from '@/lib/supabase'
import type { Department, Shelf } from '@/types/database'

async function fetchLocations() {
  const supabase = getSupabaseClient()
  const [shelvesRes, departmentsRes] = await Promise.all([
    supabase
      .from('shelves')
      .select('*')
      .order('floor_label', { ascending: true })
      .order('display_label', { ascending: true }),
    supabase.from('departments').select('*').order('name', { ascending: true }),
  ])

  if (shelvesRes.error || departmentsRes.error) {
    throw new Error('Unable to load shelves and departments from database.')
  }

  return {
    shelves: (shelvesRes.data ?? []) as Shelf[],
    departments: (departmentsRes.data ?? []) as Department[],
  }
}

export function ShelvesDirectoryPage({
  showDepartments = false,
}: {
  showDepartments?: boolean
}) {
  const query = useQuery({
    queryKey: ['locations-directory'],
    queryFn: fetchLocations,
  })

  return (
    <AppShell title={showDepartments ? 'Departments & Shelves' : 'Shelf Directory'}>
      {query.isLoading ? (
        <DashboardSkeleton />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof Error
              ? query.error.message
              : 'Unable to load locations.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : query.data ? (
        <div className="space-y-6">
          {showDepartments ? (
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Academic Departments</CardTitle>
                <CardDescription>
                  Registered campus departments ({query.data.departments.length})
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                    <tr>
                      <th className="px-5 py-2.5">Name</th>
                      <th className="px-5 py-2.5 text-right">Code</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {query.data.departments.map((dept) => (
                      <tr key={dept.id}>
                        <td className="px-5 py-3 font-medium text-[#111827]">
                          {dept.name}
                        </td>
                        <td className="tabular-mono px-5 py-3 text-right text-xs text-[#374151]">
                          {dept.code ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="border-b border-[#E5E7EB]">
              <CardTitle>Physical Shelf Hierarchy</CardTitle>
              <CardDescription>
                Site, floor, section, rack, and shelf definitions ({query.data.shelves.length})
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {query.data.shelves.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    icon={MapPin}
                    title="No shelves configured"
                    description="Apply supabase/seed.sql to load demo shelf locations."
                  />
                </div>
              ) : (
                <>
                  <div className="hidden md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                        <tr>
                          <th className="px-5 py-2.5">Shelf Path</th>
                          <th className="px-5 py-2.5">Site &amp; Floor</th>
                          <th className="px-5 py-2.5">Section</th>
                          <th className="px-5 py-2.5">Rack / Shelf</th>
                          <th className="px-5 py-2.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {query.data.shelves.map((shelf) => (
                          <tr key={shelf.id}>
                            <td className="tabular-mono px-5 py-3 text-xs font-medium text-[#111827]">
                              {shelf.display_label}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#4B5563]">
                              {shelf.site_name} · {shelf.floor_label}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#4B5563]">
                              {shelf.section_name} ({shelf.section_code})
                            </td>
                            <td className="tabular-mono px-5 py-3 text-xs text-[#374151]">
                              {shelf.rack_code} / {shelf.shelf_code}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <StatusBadge
                                tone={shelf.active ? 'available' : 'maintenance'}
                                label={shelf.active ? 'Active' : 'Inactive'}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="divide-y divide-[#E5E7EB] md:hidden">
                    {query.data.shelves.map((shelf) => (
                      <div key={shelf.id} className="space-y-1.5 px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="tabular-mono text-xs font-medium text-[#111827]">
                            {shelf.display_label}
                          </span>
                          <StatusBadge
                            tone={shelf.active ? 'available' : 'maintenance'}
                            label={shelf.active ? 'Active' : 'Inactive'}
                          />
                        </div>
                        <p className="text-xs text-[#4B5563]">
                          {shelf.site_name} · {shelf.floor_label} · {shelf.section_name}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </AppShell>
  )
}
