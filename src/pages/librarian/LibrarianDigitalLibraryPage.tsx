import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  ExternalLink,
  FileText,
  Plus,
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
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { useAuth } from '@/features/auth/AuthContext'
import { fetchCategories } from '@/services/catalogueService'
import {
  createDigitalSignedUrl,
  createExternalLinkResource,
  fetchActiveBooksSimple,
  fetchDepartments,
  fetchDigitalResources,
  setDigitalResourceArchived,
  uploadPdfDigitalResource,
} from '@/services/digitalLibraryService'
import { cn } from '@/lib/utils'
import type {
  DigitalAccessLevel,
  DigitalResourceDetail,
  DigitalResourceType,
} from '@/types/database'

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function LibrarianDigitalLibraryPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [includeArchived, setIncludeArchived] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [resourceType, setResourceType] =
    useState<Extract<DigitalResourceType, 'pdf' | 'external_link'>>('pdf')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [bookId, setBookId] = useState('')
  const [accessLevel, setAccessLevel] =
    useState<DigitalAccessLevel>('all_members')
  const [departmentId, setDepartmentId] = useState('')
  const [licenseNote, setLicenseNote] = useState('')
  const [externalUrl, setExternalUrl] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const resourcesQuery = useQuery({
    queryKey: ['librarian-digital-resources', includeArchived],
    queryFn: () => fetchDigitalResources(includeArchived),
  })

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
  })

  const departmentsQuery = useQuery({
    queryKey: ['departments-list'],
    queryFn: fetchDepartments,
  })

  const booksQuery = useQuery({
    queryKey: ['books-simple-list'],
    queryFn: fetchActiveBooksSimple,
  })

  function resetForm() {
    setResourceType('pdf')
    setTitle('')
    setDescription('')
    setCategoryId('')
    setBookId('')
    setAccessLevel('all_members')
    setDepartmentId('')
    setLicenseNote('')
    setExternalUrl('')
    setSelectedFile(null)
    setFormError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!user) return
    setFormError(null)

    if (!title.trim()) {
      setFormError('Resource title is required.')
      return
    }
    if (!licenseNote.trim()) {
      setFormError(
        'License or permission note is required to verify distribution rights.'
      )
      return
    }
    if (accessLevel === 'department' && !departmentId) {
      setFormError('Select a target department for department-scoped access.')
      return
    }

    setSubmitting(true)
    try {
      if (resourceType === 'pdf') {
        if (!selectedFile) {
          setFormError('Select a PDF file (.pdf, max 50 MB) to upload.')
          setSubmitting(false)
          return
        }
        await uploadPdfDigitalResource({
          title,
          description: description || null,
          book_id: bookId || null,
          category_id: categoryId || null,
          department_id: accessLevel === 'department' ? departmentId : null,
          access_level: accessLevel,
          license_note: licenseNote,
          file: selectedFile,
          uploaded_by: user.id,
        })
      } else {
        if (!/^https?:\/\/.+/i.test(externalUrl.trim())) {
          setFormError('Enter a valid http:// or https:// external URL.')
          setSubmitting(false)
          return
        }
        await createExternalLinkResource({
          title,
          description: description || null,
          book_id: bookId || null,
          category_id: categoryId || null,
          department_id: accessLevel === 'department' ? departmentId : null,
          access_level: accessLevel,
          license_note: licenseNote,
          external_url: externalUrl,
          uploaded_by: user.id,
        })
      }

      setSuccessMsg(`Added "${title.trim()}" to Digital Library.`)
      setCreateOpen(false)
      resetForm()
      await queryClient.invalidateQueries({
        queryKey: ['librarian-digital-resources'],
      })
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save digital resource.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleArchiveToggle(res: DigitalResourceDetail) {
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const nextArchived = res.status !== 'archived'
      await setDigitalResourceArchived(res.id, nextArchived)
      setSuccessMsg(
        nextArchived
          ? `Archived "${res.title}" (audit history preserved).`
          : `Restored "${res.title}" to active digital library.`
      )
      await queryClient.invalidateQueries({
        queryKey: ['librarian-digital-resources'],
      })
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update resource status.'
      )
    }
  }

  async function handlePreviewPdf(res: DigitalResourceDetail) {
    if (!res.storage_path) return
    setErrorMsg(null)
    try {
      const url = await createDigitalSignedUrl(res.storage_path)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to open PDF preview.'
      )
    }
  }

  const rows = resourcesQuery.data ?? []

  return (
    <AppShell
      title="Digital Library Administration"
      primaryAction={
        <Button
          size="sm"
          onClick={() => {
            resetForm()
            setCreateOpen(true)
          }}
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} />
          Add Resource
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
          <ErrorState title="Digital library error" message={errorMsg} />
        ) : null}

        <Card>
          <CardHeader className="border-b border-[#E5E7EB]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Digital Collection &amp; Access Rules</CardTitle>
                <CardDescription>
                  Private bucket uploads follow{' '}
                  <code className="font-mono text-[11px]">
                    resources/&#123;resource_id&#125;/&#123;filename&#125;.pdf
                  </code>
                </CardDescription>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#4B5563]">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => setIncludeArchived(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#D1D5DB] accent-[#1E3A5F]"
                />
                Show archived
              </label>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {resourcesQuery.isLoading ? (
              <div className="p-5">
                <DashboardSkeleton />
              </div>
            ) : resourcesQuery.isError ? (
              <div className="p-5">
                <ErrorState
                  message={
                    resourcesQuery.error instanceof Error
                      ? resourcesQuery.error.message
                      : 'Unable to load digital resources.'
                  }
                  onRetry={() => void resourcesQuery.refetch()}
                />
              </div>
            ) : rows.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={FileText}
                  title="No digital resources uploaded"
                  description="Upload authorized institutional PDFs or register open-access learning links."
                  action={
                    <Button
                      size="sm"
                      onClick={() => {
                        resetForm()
                        setCreateOpen(true)
                      }}
                    >
                      Add Resource
                    </Button>
                  }
                />
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                      <tr>
                        <th className="px-5 py-2.5">Title &amp; License</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5">Access</th>
                        <th className="px-4 py-2.5 text-right">Size</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-5 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {rows.map((res) => (
                        <tr key={res.id}>
                          <td className="px-5 py-3 text-xs">
                            <div className="font-medium text-[#111827]">
                              {res.title}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#6B7280]">
                              {res.license_note ?? 'No license note'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              tone={
                                res.resource_type === 'pdf'
                                  ? 'reserved'
                                  : 'available'
                              }
                              label={res.resource_type}
                              mono
                            />
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4B5563]">
                            {res.access_level}
                            {res.department?.code
                              ? ` (${res.department.code})`
                              : ''}
                          </td>
                          <td className="tabular-mono px-4 py-3 text-right text-xs text-[#6B7280]">
                            {res.resource_type === 'pdf'
                              ? formatBytes(res.file_size_bytes)
                              : 'Link'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              tone={
                                res.status === 'active'
                                  ? 'available'
                                  : 'maintenance'
                              }
                              label={res.status}
                            />
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {res.resource_type === 'pdf' ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => void handlePreviewPdf(res)}
                                >
                                  Preview
                                </Button>
                              ) : res.external_url ? (
                                <Button asChild variant="outline" size="sm">
                                  <a
                                    href={res.external_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <ExternalLink
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.75}
                                    />
                                    Open
                                  </a>
                                </Button>
                              ) : null}
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-label={
                                  res.status === 'archived'
                                    ? `Restore ${res.title}`
                                    : `Archive ${res.title}`
                                }
                                onClick={() => void handleArchiveToggle(res)}
                              >
                                {res.status === 'archived' ? (
                                  <ArchiveRestore
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.75}
                                  />
                                ) : (
                                  <Archive
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.75}
                                  />
                                )}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-[#E5E7EB] md:hidden">
                  {rows.map((res) => (
                    <div key={res.id} className="space-y-2 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#111827]">
                          {res.title}
                        </span>
                        <StatusBadge
                          tone={
                            res.status === 'active'
                              ? 'available'
                              : 'maintenance'
                          }
                          label={res.status}
                        />
                      </div>
                      <p className="text-[11px] text-[#6B7280]">
                        {res.access_level} · {res.license_note ?? ''}
                      </p>
                      <div className="flex gap-2">
                        {res.resource_type === 'pdf' ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handlePreviewPdf(res)}
                          >
                            Preview PDF
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleArchiveToggle(res)}
                        >
                          {res.status === 'archived' ? 'Restore' : 'Archive'}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Add Digital Resource Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Add Authorized Digital Resource</DialogTitle>
            <DialogDescription>
              Upload only college-owned, instructor-authorized, or open-license
              PDFs and links. Commercial copyright uploads are prohibited.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="inline-flex rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-0.5">
              <button
                type="button"
                onClick={() => setResourceType('pdf')}
                className={cn(
                  'rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  resourceType === 'pdf'
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-[#4B5563]'
                )}
              >
                Upload PDF (Private Bucket)
              </button>
              <button
                type="button"
                onClick={() => setResourceType('external_link')}
                className={cn(
                  'rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  resourceType === 'external_link'
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-[#4B5563]'
                )}
              >
                External Open-Access Link
              </button>
            </div>

            {formError ? (
              <ErrorState title="Validation error" message={formError} />
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="dr-title">Resource Title</Label>
                <Input
                  id="dr-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="CS-301 Relational Indexing Lecture Notes"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dr-access">Access Level</Label>
                <Select
                  id="dr-access"
                  value={accessLevel}
                  onChange={(e) =>
                    setAccessLevel(e.target.value as DigitalAccessLevel)
                  }
                >
                  <option value="all_members">All Active Members</option>
                  <option value="department">Specific Department Only</option>
                  <option value="staff_only">Staff Only</option>
                </Select>
              </div>

              {accessLevel === 'department' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="dr-dept">Target Department</Label>
                  <Select
                    id="dr-dept"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                  >
                    <option value="">Select department...</option>
                    {(departmentsQuery.data ?? []).map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="dr-category">Category (optional)</Label>
                  <Select
                    id="dr-category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    <option value="">Uncategorized</option>
                    {(categoriesQuery.data ?? []).map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="dr-book">
                  Related Catalogue Book (optional)
                </Label>
                <Select
                  id="dr-book"
                  value={bookId}
                  onChange={(e) => setBookId(e.target.value)}
                >
                  <option value="">None</option>
                  {(booksQuery.data ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </Select>
              </div>

              {resourceType === 'pdf' ? (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="dr-file">PDF File (.pdf, max 50 MB)</Label>
                  <Input
                    id="dr-file"
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) =>
                      setSelectedFile(e.target.files?.[0] ?? null)
                    }
                  />
                </div>
              ) : (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="dr-url">External URL (https://)</Label>
                  <Input
                    id="dr-url"
                    type="url"
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://ocw.mit.edu/..."
                  />
                </div>
              )}

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="dr-license">
                  License / Permission Note (required)
                </Label>
                <Input
                  id="dr-license"
                  value={licenseNote}
                  onChange={(e) => setLicenseNote(e.target.value)}
                  placeholder="Faculty-authored syllabus notes (CC BY 4.0)"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="dr-desc">Description (optional)</Label>
                <Textarea
                  id="dr-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief academic summary of the resource..."
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting
                  ? 'Saving...'
                  : resourceType === 'pdf'
                    ? 'Upload PDF'
                    : 'Save Link'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
