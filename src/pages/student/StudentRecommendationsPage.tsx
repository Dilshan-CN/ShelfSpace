import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { CheckCircle2, Compass, Info, RefreshCw, X } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { useAuth } from '@/features/auth/AuthContext'
import { fetchCategories } from '@/services/catalogueService'
import {
  fetchStudentRecommendations,
  updateStudentInterests,
} from '@/services/recommendationService'

export function StudentRecommendationsPage() {
  const { user, profile, refreshProfile } = useAuth()
  const queryClient = useQueryClient()

  const [selectedInterests, setSelectedInterests] = useState<string[]>([])
  const [dismissedIds, setDismissedIds] = useState<string[]>([])
  const [savingInterests, setSavingInterests] = useState(false)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    setSelectedInterests(profile?.interest_category_ids ?? [])
  }, [profile?.interest_category_ids])

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
  })

  const recommendationsQuery = useQuery({
    queryKey: ['student-recommendations', user?.id, 9],
    queryFn: () => fetchStudentRecommendations(9),
    enabled: Boolean(user?.id),
  })

  function toggleCategory(catId: string) {
    setSelectedInterests((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    )
  }

  async function handleSaveInterests() {
    if (!user) return
    setSavingInterests(true)
    setSavedNotice(null)
    setSaveError(null)
    try {
      await updateStudentInterests(user.id, selectedInterests)
      await refreshProfile()
      await queryClient.invalidateQueries({
        queryKey: ['student-recommendations'],
      })
      setSavedNotice('Saved your interest categories and refreshed recommendations.')
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save interests.'
      )
    } finally {
      setSavingInterests(false)
    }
  }

  async function handleRefresh() {
    setDismissedIds([])
    await recommendationsQuery.refetch()
  }

  const visibleItems = (recommendationsQuery.data ?? []).filter(
    (rec) => !dismissedIds.includes(rec.book_id)
  )

  return (
    <AppShell
      title="Recommendations"
      primaryAction={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleRefresh()}
        >
          <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
          Refresh
        </Button>
      }
    >
      <div className="space-y-6">
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-md border border-[#E5E7EB] bg-white p-4 text-xs text-[#4B5563]"
        >
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]"
            strokeWidth={1.75}
          />
          <span>
            Explainable rule-based discovery: titles are ranked using your saved
            interest categories, reading list tags, your borrowing history, and
            overall catalogue popularity. No external AI service is used and no
            other student&apos;s activity is disclosed.
          </span>
        </div>

        {/* Saved Interest Categories Selector */}
        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <CardTitle>Saved Subject Interests</CardTitle>
            <CardDescription>
              Choose subjects to prioritize matching titles in your feed
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            {savedNotice ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  strokeWidth={1.75}
                />
                <span>{savedNotice}</span>
              </div>
            ) : null}

            {saveError ? (
              <ErrorState title="Unable to save" message={saveError} />
            ) : null}

            <div className="flex flex-wrap gap-2.5">
              {(categoriesQuery.data ?? []).map((cat) => {
                const checked = selectedInterests.includes(cat.id)
                return (
                  <label
                    key={cat.id}
                    className={
                      checked
                        ? 'flex cursor-pointer items-center gap-2 rounded-md border border-[#1E3A5F] bg-[#EFF6FF] px-3 py-1.5 text-xs font-medium text-[#1E3A5F]'
                        : 'flex cursor-pointer items-center gap-2 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] px-3 py-1.5 text-xs text-[#374151] hover:bg-white'
                    }
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategory(cat.id)}
                      className="h-3.5 w-3.5 rounded border-[#D1D5DB] accent-[#1E3A5F]"
                    />
                    <span>{cat.name}</span>
                  </label>
                )
              })}
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={savingInterests}
                onClick={() => void handleSaveInterests()}
              >
                {savingInterests ? 'Saving...' : 'Save Interests'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {recommendationsQuery.isLoading ? (
          <DashboardSkeleton />
        ) : recommendationsQuery.isError ? (
          <ErrorState
            message={
              recommendationsQuery.error instanceof Error
                ? recommendationsQuery.error.message
                : 'Unable to load recommendations.'
            }
            onRetry={() => void recommendationsQuery.refetch()}
          />
        ) : visibleItems.length === 0 ? (
          <EmptyState
            icon={Compass}
            title="No recommendations visible right now"
            description="Save subject interests above, add titles to your reading lists, or click Refresh to restore dismissed suggestions."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleRefresh()}
              >
                Refresh Recommendations
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleItems.map((rec) => (
              <Card key={rec.book_id} className="flex flex-col justify-between">
                <CardHeader className="space-y-2 pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-[#6B7280]">
                      {rec.category_name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDismissedIds((prev) => [...prev, rec.book_id])
                      }
                      aria-label={`Dismiss ${rec.title}`}
                      className="rounded p-1 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                  <h2 className="font-editorial text-lg font-semibold leading-snug text-[#111827]">
                    <Link
                      to={`/student/books/${rec.book_id}`}
                      className="hover:text-[#1E3A5F] hover:underline"
                    >
                      {rec.title}
                    </Link>
                  </h2>
                  <p className="text-xs text-[#4B5563]">
                    {rec.authors || 'Author not listed'}
                  </p>
                </CardHeader>

                <CardContent className="pt-1">
                  <div className="rounded-md border border-[#E5E7EB] bg-[#FAF9F6] px-3 py-2 text-xs text-[#374151]">
                    {rec.reason}
                  </div>
                </CardContent>

                <CardFooter className="justify-between bg-[#FAF9F6]/60 text-xs">
                  <StatusBadge
                    tone={rec.available_copies > 0 ? 'available' : 'on_loan'}
                    label={`${rec.available_copies}/${rec.total_copies} avail`}
                    mono
                  />
                  <Link
                    to={`/student/books/${rec.book_id}`}
                    className="font-medium text-[#1E3A5F] hover:underline"
                  >
                    Open Title
                  </Link>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  )
}
