import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  BookMarked,
  CheckCircle2,
  Pencil,
  Plus,
  Quote,
  Trash2,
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
import { StatusBadge, type StatusTone } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { useAuth } from '@/features/auth/AuthContext'
import { CitationExportDialog } from '@/features/research/CitationExportDialog'
import {
  createReadingList,
  deleteReadingList,
  fetchMyReadingLists,
  fetchReadingListItems,
  removeReadingListItem,
  renameReadingList,
  updateReadingListItem,
} from '@/services/researchService'
import { cn } from '@/lib/utils'
import type {
  ReadingList,
  ReadingListItemDetail,
  ReadingProgressStatus,
} from '@/types/database'

function getProgressTone(status: ReadingProgressStatus): StatusTone {
  switch (status) {
    case 'completed':
      return 'available'
    case 'reading':
      return 'reserved'
    case 'want_to_read':
    default:
      return 'maintenance'
  }
}

function getProgressLabel(status: ReadingProgressStatus): string {
  switch (status) {
    case 'want_to_read':
      return 'Want to Read'
    case 'reading':
      return 'Reading'
    case 'completed':
      return 'Completed'
  }
}

function ReadingListItemRow({
  item,
  onSave,
  onRemove,
}: {
  item: ReadingListItemDetail
  onSave: (
    itemId: string,
    patch: {
      status: ReadingProgressStatus
      progress_value: number | null
      progress_unit: 'percent' | 'pages' | null
      notes: string | null
    }
  ) => Promise<void>
  onRemove: (itemId: string) => Promise<void>
}) {
  const [status, setStatus] = useState<ReadingProgressStatus>(item.status)
  const [progressVal, setProgressVal] = useState<string>(
    item.progress_value !== null ? String(item.progress_value) : ''
  )
  const [progressUnit, setProgressUnit] = useState<'percent' | 'pages'>(
    item.progress_unit ?? 'percent'
  )
  const [notes, setNotes] = useState<string>(item.notes ?? '')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setStatus(item.status)
    setProgressVal(
      item.progress_value !== null ? String(item.progress_value) : ''
    )
    setProgressUnit(item.progress_unit ?? 'percent')
    setNotes(item.notes ?? '')
  }, [item])

  const title = item.book?.title ?? item.digital_resource?.title ?? 'Resource'
  const isDirty =
    status !== item.status ||
    progressVal !==
      (item.progress_value !== null ? String(item.progress_value) : '') ||
    progressUnit !== (item.progress_unit ?? 'percent') ||
    notes !== (item.notes ?? '')

  async function handleSave() {
    setSaving(true)
    const parsed =
      progressVal.trim() === '' ? null : Math.max(0, Math.round(Number(progressVal)))
    await onSave(item.id, {
      status,
      progress_value: Number.isNaN(parsed) ? null : parsed,
      progress_unit: parsed !== null ? progressUnit : null,
      notes: notes || null,
    })
    setSaving(false)
  }

  return (
    <div className="space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {item.book ? (
            <Link
              to={`/student/books/${item.book.id}`}
              className="font-editorial text-base font-semibold text-[#1E3A5F] hover:underline"
            >
              {title}
            </Link>
          ) : (
            <p className="font-editorial text-base font-semibold text-[#111827]">
              {title}
            </p>
          )}
          <p className="mt-0.5 text-xs text-[#6B7280]">
            {item.book
              ? `${item.book.author_names.join(', ') || 'Author not listed'}${item.book.publication_year ? ` · ${item.book.publication_year}` : ''}`
              : `Digital resource (${item.digital_resource?.resource_type ?? 'pdf'})`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge
            tone={getProgressTone(status)}
            label={getProgressLabel(status)}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Remove ${title}`}
            onClick={() => void onRemove(item.id)}
          >
            <Trash2 className="h-3.5 w-3.5 text-[#991B1B]" strokeWidth={1.75} />
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-12">
        <div className="space-y-1 sm:col-span-3">
          <Label htmlFor={`status-${item.id}`}>Reading Status</Label>
          <Select
            id={`status-${item.id}`}
            value={status}
            onChange={(e) =>
              setStatus(e.target.value as ReadingProgressStatus)
            }
          >
            <option value="want_to_read">Want to Read</option>
            <option value="reading">Reading</option>
            <option value="completed">Completed</option>
          </Select>
        </div>

        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor={`prog-${item.id}`}>Progress</Label>
          <Input
            id={`prog-${item.id}`}
            type="number"
            min={0}
            className="font-mono"
            placeholder="0"
            value={progressVal}
            onChange={(e) => setProgressVal(e.target.value)}
          />
        </div>

        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor={`unit-${item.id}`}>Unit</Label>
          <Select
            id={`unit-${item.id}`}
            value={progressUnit}
            onChange={(e) =>
              setProgressUnit(e.target.value as 'percent' | 'pages')
            }
          >
            <option value="percent">%</option>
            <option value="pages">Pages</option>
          </Select>
        </div>

        <div className="space-y-1 sm:col-span-5">
          <Label htmlFor={`notes-${item.id}`}>Personal Notes</Label>
          <Input
            id={`notes-${item.id}`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Chapter 4 summary, key theorem..."
          />
        </div>
      </div>

      {isDirty ? (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            {saving ? 'Saving...' : 'Save Progress & Notes'}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export function StudentResearchPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [selectedListId, setSelectedListId] = useState<string | null>(null)
  const [listDialogOpen, setListDialogOpen] = useState(false)
  const [editingList, setEditingList] = useState<ReadingList | null>(null)
  const [listNameInput, setListNameInput] = useState('')
  const [listDescInput, setListDescInput] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<ReadingList | null>(null)
  const [citationOpen, setCitationOpen] = useState(false)

  const [busy, setBusy] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const listsQuery = useQuery({
    queryKey: ['reading-lists', user?.id],
    queryFn: () => fetchMyReadingLists(user!.id),
    enabled: Boolean(user?.id),
  })

  const lists = listsQuery.data ?? []

  useEffect(() => {
    if (lists.length === 0) {
      setSelectedListId(null)
      return
    }
    if (!selectedListId || !lists.some((l) => l.id === selectedListId)) {
      setSelectedListId(lists[0].id)
    }
  }, [lists, selectedListId])

  const activeList = lists.find((l) => l.id === selectedListId) ?? null

  const itemsQuery = useQuery({
    queryKey: ['reading-list-items', activeList?.id],
    queryFn: () => fetchReadingListItems(activeList!.id),
    enabled: Boolean(activeList?.id),
  })

  const items = itemsQuery.data ?? []

  function openNewListDialog() {
    setEditingList(null)
    setListNameInput('')
    setListDescInput('')
    setListDialogOpen(true)
  }

  function openRenameListDialog(list: ReadingList) {
    setEditingList(list)
    setListNameInput(list.name)
    setListDescInput(list.description ?? '')
    setListDialogOpen(true)
  }

  async function handleSaveList(e: React.FormEvent) {
    e.preventDefault()
    if (!user || !listNameInput.trim()) return
    setBusy(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      if (editingList) {
        await renameReadingList(editingList.id, listNameInput, listDescInput)
        setSuccessMsg(`Updated reading list "${listNameInput.trim()}".`)
      } else {
        const created = await createReadingList(
          user.id,
          listNameInput,
          listDescInput
        )
        setSelectedListId(created.id)
        setSuccessMsg(`Created reading list "${created.name}".`)
      }
      setListDialogOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['reading-lists', user.id] })
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save reading list.'
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmDeleteList() {
    if (!deleteTarget || !user) return
    setBusy(true)
    setErrorMsg(null)
    try {
      await deleteReadingList(deleteTarget.id)
      setSuccessMsg(`Deleted reading list "${deleteTarget.name}".`)
      setDeleteTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['reading-lists', user.id] })
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete reading list.'
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleUpdateItem(
    itemId: string,
    patch: {
      status: ReadingProgressStatus
      progress_value: number | null
      progress_unit: 'percent' | 'pages' | null
      notes: string | null
    }
  ) {
    setErrorMsg(null)
    try {
      await updateReadingListItem(itemId, patch)
      setSuccessMsg('Updated reading progress and notes.')
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['reading-list-items', activeList?.id],
        }),
        queryClient.invalidateQueries({ queryKey: ['student-recommendations'] }),
      ])
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update item.'
      )
    }
  }

  async function handleRemoveItem(itemId: string) {
    setErrorMsg(null)
    try {
      await removeReadingListItem(itemId)
      setSuccessMsg('Removed item from reading list.')
      await queryClient.invalidateQueries({
        queryKey: ['reading-list-items', activeList?.id],
      })
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to remove item.'
      )
    }
  }

  return (
    <AppShell
      title="My Research"
      primaryAction={
        <Button size="sm" onClick={openNewListDialog}>
          <Plus className="h-4 w-4" strokeWidth={1.75} />
          New Reading List
        </Button>
      }
    >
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
          <ErrorState title="Workspace error" message={errorMsg} />
        ) : null}

        {listsQuery.isLoading ? (
          <DashboardSkeleton />
        ) : listsQuery.isError ? (
          <ErrorState
            message={
              listsQuery.error instanceof Error
                ? listsQuery.error.message
                : 'Unable to load reading lists.'
            }
            onRetry={() => void listsQuery.refetch()}
          />
        ) : lists.length === 0 ? (
          <EmptyState
            icon={BookMarked}
            title="Create your first reading list"
            description="Organize books and permitted digital resources by course, assignment, or project, track progress, and format APA/MLA references."
            action={
              <Button size="sm" onClick={openNewListDialog}>
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                Create Reading List
              </Button>
            }
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Reading Lists Selector */}
            <Card className="lg:col-span-4">
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Private Reading Lists</CardTitle>
                <CardDescription>
                  Visible only to your account
                </CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-[#E5E7EB] p-0">
                {lists.map((list) => {
                  const isActive = list.id === activeList?.id
                  return (
                    <div
                      key={list.id}
                      className={cn(
                        'flex items-center justify-between gap-2 px-4 py-3',
                        isActive
                          ? 'bg-[#EFF6FF] shadow-[inset_3px_0_0_#1E3A5F]'
                          : 'bg-white hover:bg-[#FAF9F6]'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedListId(list.id)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="truncate text-sm font-medium text-[#111827]">
                          {list.name}
                        </p>
                        {list.description ? (
                          <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                            {list.description}
                          </p>
                        ) : null}
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Rename ${list.name}`}
                          onClick={() => openRenameListDialog(list)}
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${list.name}`}
                          onClick={() => setDeleteTarget(list)}
                        >
                          <Trash2
                            className="h-3.5 w-3.5 text-[#991B1B]"
                            strokeWidth={1.75}
                          />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </CardContent>
            </Card>

            {/* Active Reading List Items */}
            <Card className="lg:col-span-8">
              <CardHeader className="border-b border-[#E5E7EB]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle>{activeList?.name ?? 'Reading List'}</CardTitle>
                    <CardDescription>
                      {activeList?.description ||
                        'Save books from the catalogue or digital resources to track notes and citations.'}
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={items.length === 0}
                    onClick={() => setCitationOpen(true)}
                  >
                    <Quote className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Export Citations
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="p-0">
                {itemsQuery.isLoading ? (
                  <div className="p-5">
                    <DashboardSkeleton />
                  </div>
                ) : items.length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon={BookMarked}
                      title="No saved items in this list"
                      description="Open any book in the catalogue or PDF in the digital library and click Save to Reading List."
                      action={
                        <Button asChild variant="outline" size="sm">
                          <Link to="/student/catalogue">Explore Catalogue</Link>
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E7EB]">
                    {items.map((item) => (
                      <ReadingListItemRow
                        key={item.id}
                        item={item}
                        onSave={handleUpdateItem}
                        onRemove={handleRemoveItem}
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Create / Rename List Dialog */}
      <Dialog open={listDialogOpen} onOpenChange={setListDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingList ? 'Edit Reading List' : 'Create Reading List'}
            </DialogTitle>
            <DialogDescription>
              Organize reading by subject, semester project, or research topic.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveList(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rl-name">List Name</Label>
              <Input
                id="rl-name"
                required
                value={listNameInput}
                onChange={(e) => setListNameInput(e.target.value)}
                placeholder="Cloud Computing Semester Project"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rl-desc">Description (optional)</Label>
              <Textarea
                id="rl-desc"
                rows={2}
                value={listDescInput}
                onChange={(e) => setListDescInput(e.target.value)}
                placeholder="Core distributed consensus and security references..."
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setListDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !listNameInput.trim()}>
                {busy
                  ? 'Saving...'
                  : editingList
                    ? 'Save Changes'
                    : 'Create List'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete List Confirm */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Reading List</DialogTitle>
            <DialogDescription>
              Deleting "{deleteTarget?.name}" removes all saved items and
              personal notes inside this list.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => void handleConfirmDeleteList()}
            >
              {busy ? 'Deleting...' : 'Delete List'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {activeList ? (
        <CitationExportDialog
          open={citationOpen}
          onOpenChange={setCitationOpen}
          listName={activeList.name}
          items={items}
        />
      ) : null}
    </AppShell>
  )
}
