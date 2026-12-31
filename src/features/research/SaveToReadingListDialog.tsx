import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BookmarkPlus, CheckCircle2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
import { ErrorState } from '@/components/feedback/ErrorState'
import { useAuth } from '@/features/auth/AuthContext'
import {
  addBookToReadingList,
  addDigitalResourceToReadingList,
  createReadingList,
  fetchMyReadingLists,
} from '@/services/researchService'

interface SaveToReadingListDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  target:
    | { kind: 'book'; id: string; title: string }
    | { kind: 'digital'; id: string; title: string }
    | null
}

export function SaveToReadingListDialog({
  open,
  onOpenChange,
  target,
}: SaveToReadingListDialogProps) {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [selectedListId, setSelectedListId] = useState('')
  const [newListName, setNewListName] = useState('')
  const [creatingNew, setCreatingNew] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [savedListName, setSavedListName] = useState<string | null>(null)

  const listsQuery = useQuery({
    queryKey: ['reading-lists', user?.id],
    queryFn: () => fetchMyReadingLists(user!.id),
    enabled: Boolean(user?.id && open),
  })

  const lists = listsQuery.data ?? []
  const effectiveListId =
    selectedListId && lists.some((l) => l.id === selectedListId)
      ? selectedListId
      : (lists[0]?.id ?? '')

  async function handleSave() {
    if (!user || !target) return
    setErrorMsg(null)
    setSavedListName(null)
    setSaving(true)

    try {
      let targetListId = effectiveListId
      let targetListName =
        lists.find((l) => l.id === targetListId)?.name ?? 'Reading List'

      if (creatingNew || lists.length === 0) {
        if (!newListName.trim()) {
          setErrorMsg('Enter a name for the new reading list.')
          setSaving(false)
          return
        }
        const created = await createReadingList(user.id, newListName)
        targetListId = created.id
        targetListName = created.name
      }

      if (!targetListId) {
        setErrorMsg('Select or create a reading list first.')
        setSaving(false)
        return
      }

      if (target.kind === 'book') {
        await addBookToReadingList(targetListId, target.id)
      } else {
        await addDigitalResourceToReadingList(targetListId, target.id)
      }

      setSavedListName(targetListName)
      setNewListName('')
      setCreatingNew(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['reading-lists', user.id] }),
        queryClient.invalidateQueries({ queryKey: ['reading-list-items'] }),
      ])
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save to reading list.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setErrorMsg(null)
          setSavedListName(null)
        }
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Save to Reading List</DialogTitle>
          <DialogDescription>
            {target
              ? `Organize "${target.title}" inside your personal research workspace.`
              : ''}
          </DialogDescription>
        </DialogHeader>

        {savedListName ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              strokeWidth={1.75}
            />
            <span>Saved to "{savedListName}".</span>
          </div>
        ) : null}

        {errorMsg ? (
          <ErrorState title="Could not save item" message={errorMsg} />
        ) : null}

        <div className="space-y-4">
          {lists.length > 0 && !creatingNew ? (
            <div className="space-y-2">
              <Label htmlFor="save-list-select">Select Reading List</Label>
              <Select
                id="save-list-select"
                value={effectiveListId}
                onChange={(e) => setSelectedListId(e.target.value)}
              >
                {lists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.name}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="px-0 text-[#1E3A5F]"
                onClick={() => setCreatingNew(true)}
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                Create new reading list instead
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="save-new-list">New Reading List Name</Label>
              <Input
                id="save-new-list"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="Cloud Computing Semester Project"
              />
              {lists.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="px-0 text-[#4B5563]"
                  onClick={() => setCreatingNew(false)}
                >
                  Choose an existing list
                </Button>
              ) : null}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Close
          </Button>
          <Button
            type="button"
            disabled={saving || listsQuery.isLoading}
            onClick={() => void handleSave()}
          >
            <BookmarkPlus className="h-4 w-4" strokeWidth={1.75} />
            {saving ? 'Saving...' : 'Save Item'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
