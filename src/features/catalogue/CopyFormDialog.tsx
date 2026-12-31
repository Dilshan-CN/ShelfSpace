import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle } from 'lucide-react'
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
import { Textarea } from '@/components/ui/textarea'
import { createBookCopy, updateBookCopy } from '@/services/catalogueService'
import type {
  BookCopyWithShelf,
  CopyCondition,
  CopyStatus,
  Shelf,
} from '@/types/database'

const copySchema = z.object({
  accession_number: z
    .string()
    .trim()
    .min(2, 'Accession number is required (e.g. LIB-0031)')
    .max(40, 'Accession number is too long'),
  shelf_id: z.string().optional(),
  status: z.enum([
    'available',
    'on_loan',
    'reserved',
    'maintenance',
    'lost',
    'withdrawn',
  ]),
  condition: z.enum(['new', 'good', 'worn', 'damaged', 'unusable']),
  acquired_at: z.string().optional(),
  notes: z.string().trim().optional(),
})

type CopyFormValues = z.infer<typeof copySchema>

interface CopyFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  bookId: string
  shelves: Shelf[]
  initialCopy?: BookCopyWithShelf | null
  onSaved: () => void
}

export function CopyFormDialog({
  open,
  onOpenChange,
  bookId,
  shelves,
  initialCopy,
  onSaved,
}: CopyFormDialogProps) {
  const [submitError, setSubmitError] = useState<string | null>(null)
  const isEditing = Boolean(initialCopy)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CopyFormValues>({
    resolver: zodResolver(copySchema),
    defaultValues: {
      accession_number: '',
      shelf_id: '',
      status: 'available',
      condition: 'good',
      acquired_at: '',
      notes: '',
    },
  })

  useEffect(() => {
    if (!open) return
    setSubmitError(null)
    if (initialCopy) {
      reset({
        accession_number: initialCopy.accession_number,
        shelf_id: initialCopy.shelf_id ?? '',
        status: initialCopy.status,
        condition: initialCopy.condition,
        acquired_at: initialCopy.acquired_at ?? '',
        notes: initialCopy.notes ?? '',
      })
    } else {
      reset({
        accession_number: '',
        shelf_id: '',
        status: 'available',
        condition: 'good',
        acquired_at: new Date().toISOString().slice(0, 10),
        notes: '',
      })
    }
  }, [open, initialCopy, reset])

  async function onSubmit(values: CopyFormValues) {
    setSubmitError(null)
    try {
      if (initialCopy) {
        await updateBookCopy(initialCopy.id, {
          accession_number: values.accession_number,
          shelf_id: values.shelf_id || null,
          status: values.status as CopyStatus,
          condition: values.condition as CopyCondition,
          acquired_at: values.acquired_at || null,
          notes: values.notes || null,
        })
      } else {
        await createBookCopy({
          book_id: bookId,
          accession_number: values.accession_number,
          shelf_id: values.shelf_id || null,
          status: values.status as CopyStatus,
          condition: values.condition as CopyCondition,
          acquired_at: values.acquired_at || null,
          notes: values.notes || null,
        })
      }

      onSaved()
      onOpenChange(false)
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save physical copy.'
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Physical Copy' : 'Register Physical Copy'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update shelf assignment, condition, or operational status.'
              : 'Assign a unique accession number and physical shelf. An opaque QR token is generated automatically by PostgreSQL.'}
          </DialogDescription>
        </DialogHeader>

        {submitError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{submitError}</span>
          </div>
        ) : null}

        <form
          onSubmit={(e) => void handleSubmit(onSubmit)(e)}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="copy-accession">Accession Number</Label>
              <Input
                id="copy-accession"
                className="font-mono uppercase"
                placeholder="LIB-0031"
                {...register('accession_number')}
              />
              {errors.accession_number ? (
                <p className="text-xs text-[#991B1B]">
                  {errors.accession_number.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="copy-shelf">Shelf Location</Label>
              <Select id="copy-shelf" {...register('shelf_id')}>
                <option value="">Location not configured</option>
                {shelves.map((shelf) => (
                  <option key={shelf.id} value={shelf.id}>
                    {shelf.display_label} — {shelf.section_name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="copy-condition">Physical Condition</Label>
              <Select id="copy-condition" {...register('condition')}>
                <option value="new">New</option>
                <option value="good">Good</option>
                <option value="worn">Worn</option>
                <option value="damaged">Damaged</option>
                <option value="unusable">Unusable</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="copy-status">Operational Status</Label>
              <Select
                id="copy-status"
                disabled={initialCopy?.status === 'on_loan'}
                {...register('status')}
              >
                <option value="available">Available</option>
                <option value="maintenance">Maintenance</option>
                <option value="lost">Lost</option>
                <option value="withdrawn">Withdrawn</option>
                {initialCopy?.status === 'on_loan' ? (
                  <option value="on_loan">On Loan (return via desk)</option>
                ) : null}
                {initialCopy?.status === 'reserved' ? (
                  <option value="reserved">Reserved</option>
                ) : null}
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="copy-acquired">Acquired Date</Label>
              <Input
                id="copy-acquired"
                type="date"
                className="font-mono"
                {...register('acquired_at')}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="copy-notes">Staff Notes (internal only)</Label>
              <Textarea
                id="copy-notes"
                rows={2}
                placeholder="Binding observations, donation source, or repair notes..."
                {...register('notes')}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Copy'
                  : 'Add Physical Copy'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
