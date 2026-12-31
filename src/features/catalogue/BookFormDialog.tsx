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
import { upsertBook } from '@/services/catalogueService'
import type { BookCatalogueSummary, Category } from '@/types/database'

const bookSchema = z.object({
  title: z.string().trim().min(1, 'Book title is required'),
  subtitle: z.string().trim().optional(),
  authorsInput: z.string().trim().min(1, 'Enter at least one author'),
  category_id: z.string().optional(),
  tagsInput: z.string().optional(),
  isbn10: z.string().trim().max(20, 'Invalid ISBN-10 length').optional(),
  isbn13: z.string().trim().max(20, 'Invalid ISBN-13 length').optional(),
  publisher: z.string().trim().optional(),
  publication_year: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => {
        if (!val) return true
        const n = Number(val)
        return Number.isInteger(n) && n >= 1000 && n <= 2100
      },
      { message: 'Year must be between 1000 and 2100' }
    ),
  edition: z.string().trim().optional(),
  language: z.string().trim().min(1, 'Language is required'),
  description: z.string().trim().optional(),
})

type BookFormValues = z.infer<typeof bookSchema>

interface BookFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: Category[]
  initialBook?: BookCatalogueSummary | null
  onSaved: (bookId: string) => void
}

export function BookFormDialog({
  open,
  onOpenChange,
  categories,
  initialBook,
  onSaved,
}: BookFormDialogProps) {
  const [submitError, setSubmitError] = useState<string | null>(null)
  const isEditing = Boolean(initialBook)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<BookFormValues>({
    resolver: zodResolver(bookSchema),
    defaultValues: {
      title: '',
      subtitle: '',
      authorsInput: '',
      category_id: '',
      tagsInput: '',
      isbn10: '',
      isbn13: '',
      publisher: '',
      publication_year: '',
      edition: '',
      language: 'English',
      description: '',
    },
  })

  useEffect(() => {
    if (!open) return
    setSubmitError(null)
    if (initialBook) {
      reset({
        title: initialBook.title,
        subtitle: initialBook.subtitle ?? '',
        authorsInput: initialBook.author_names.join(', '),
        category_id: initialBook.category_id ?? '',
        tagsInput: initialBook.tags.join(', '),
        isbn10: initialBook.isbn10 ?? '',
        isbn13: initialBook.isbn13 ?? '',
        publisher: initialBook.publisher ?? '',
        publication_year: initialBook.publication_year
          ? String(initialBook.publication_year)
          : '',
        edition: initialBook.edition ?? '',
        language: initialBook.language || 'English',
        description: initialBook.description ?? '',
      })
    } else {
      reset({
        title: '',
        subtitle: '',
        authorsInput: '',
        category_id: '',
        tagsInput: '',
        isbn10: '',
        isbn13: '',
        publisher: '',
        publication_year: '',
        edition: '',
        language: 'English',
        description: '',
      })
    }
  }, [open, initialBook, reset])

  async function onSubmit(values: BookFormValues) {
    setSubmitError(null)
    try {
      const authors = values.authorsInput
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean)

      if (authors.length === 0) {
        setSubmitError('Enter at least one valid author name.')
        return
      }

      const tags = (values.tagsInput ?? '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)

      const bookId = await upsertBook({
        id: initialBook?.id,
        title: values.title,
        subtitle: values.subtitle || null,
        description: values.description || null,
        isbn10: values.isbn10 || null,
        isbn13: values.isbn13 || null,
        publisher: values.publisher || null,
        publication_year: values.publication_year
          ? Number(values.publication_year)
          : null,
        edition: values.edition || null,
        language: values.language,
        category_id: values.category_id || null,
        tags,
        authors,
      })

      onSaved(bookId)
      onOpenChange(false)
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save book record.'
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Bibliographic Record' : 'Register New Book Title'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update title-level metadata, authors, category, and subject tags.'
              : 'Create a title-level catalogue entry. Physical copies are added separately on the title inventory panel.'}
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
              <Label htmlFor="book-title">Title</Label>
              <Input
                id="book-title"
                placeholder="Foundations of Relational Systems"
                {...register('title')}
              />
              {errors.title ? (
                <p className="text-xs text-[#991B1B]">{errors.title.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="book-subtitle">Subtitle</Label>
              <Input
                id="book-subtitle"
                placeholder="Transactions, Indexing, and Storage Engines"
                {...register('subtitle')}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="book-authors">
                Authors (comma-separated for multiple)
              </Label>
              <Input
                id="book-authors"
                placeholder="Ananya Deshmukh, Rohan Kulkarni"
                {...register('authorsInput')}
              />
              {errors.authorsInput ? (
                <p className="text-xs text-[#991B1B]">
                  {errors.authorsInput.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="book-category">Category</Label>
              <Select id="book-category" {...register('category_id')}>
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="book-language">Language</Label>
              <Input id="book-language" {...register('language')} />
              {errors.language ? (
                <p className="text-xs text-[#991B1B]">
                  {errors.language.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="book-isbn13">ISBN-13</Label>
              <Input
                id="book-isbn13"
                className="font-mono"
                placeholder="9788190123402"
                {...register('isbn13')}
              />
              {errors.isbn13 ? (
                <p className="text-xs text-[#991B1B]">{errors.isbn13.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="book-isbn10">ISBN-10</Label>
              <Input
                id="book-isbn10"
                className="font-mono"
                placeholder="8190123401"
                {...register('isbn10')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="book-publisher">Publisher</Label>
              <Input
                id="book-publisher"
                placeholder="Deccan Academic Press"
                {...register('publisher')}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="book-year">Year</Label>
                <Input
                  id="book-year"
                  className="font-mono"
                  placeholder="2025"
                  {...register('publication_year')}
                />
                {errors.publication_year ? (
                  <p className="text-xs text-[#991B1B]">
                    {errors.publication_year.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="book-edition">Edition</Label>
                <Input
                  id="book-edition"
                  placeholder="3rd Edition"
                  {...register('edition')}
                />
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="book-tags">Subject Tags (comma-separated)</Label>
              <Input
                id="book-tags"
                placeholder="databases, postgres, indexing"
                {...register('tagsInput')}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="book-description">Synopsis / Notes</Label>
              <Textarea
                id="book-description"
                rows={3}
                placeholder="Concise academic summary of the title..."
                {...register('description')}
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
                  ? 'Save Changes'
                  : 'Create Title'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
