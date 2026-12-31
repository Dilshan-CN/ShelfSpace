import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BookmarkPlus,
  ExternalLink,
  FileText,
  Info,
  Search,
} from 'lucide-react'
import { SaveToReadingListDialog } from '@/features/research/SaveToReadingListDialog'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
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
import { Select } from '@/components/ui/select'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import { fetchCategories } from '@/services/catalogueService'
import {
  createDigitalSignedUrl,
  fetchDigitalResources,
} from '@/services/digitalLibraryService'
import type { DigitalResourceDetail } from '@/types/database'

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function getAccessLabel(resource: DigitalResourceDetail): string {
  if (resource.access_level === 'department') {
    return resource.department?.code
      ? `Dept: ${resource.department.code}`
      : 'Department Only'
  }
  if (resource.access_level === 'staff_only') {
    return 'Staff Only'
  }
  return 'All Members'
}

export function StudentDigitalLibraryPage() {
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('all')
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [viewerResource, setViewerResource] =
    useState<DigitalResourceDetail | null>(null)
  const [viewerUrl, setViewerUrl] = useState<string | null>(null)
  const [openError, setOpenError] = useState<string | null>(null)
  const [savingTarget, setSavingTarget] = useState<{
    kind: 'digital'
    id: string
    title: string
  } | null>(null)

  const resourcesQuery = useQuery({
    queryKey: ['student-digital-resources'],
    queryFn: () => fetchDigitalResources(false),
  })

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
  })

  async function handleOpenPdf(resource: DigitalResourceDetail) {
    if (!resource.storage_path) return
    setOpenError(null)
    setOpeningId(resource.id)
    try {
      const signedUrl = await createDigitalSignedUrl(resource.storage_path)
      setViewerResource(resource)
      setViewerUrl(signedUrl)
    } catch (err) {
      setOpenError(
        err instanceof Error
          ? err.message
          : 'Access denied or unable to open this PDF.'
      )
    } finally {
      setOpeningId(null)
    }
  }

  const normalizedSearch = search.trim().toLowerCase()
  const filtered = (resourcesQuery.data ?? []).filter((res) => {
    if (categoryId !== 'all' && res.category_id !== categoryId) return false
    if (!normalizedSearch) return true
    return (
      res.title.toLowerCase().includes(normalizedSearch) ||
      (res.description ?? '').toLowerCase().includes(normalizedSearch) ||
      (res.license_note ?? '').toLowerCase().includes(normalizedSearch)
    )
  })

  return (
    <AppShell title="Digital Library">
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
            Authorized institutional uploads and curated open-access links. PDF
            documents open via short-lived access-verified links.
          </span>
        </div>

        {openError ? (
          <ErrorState title="Unable to open document" message={openError} />
        ) : null}

        <Card>
          <CardContent className="p-4">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="relative md:col-span-8">
                <Search
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]"
                  strokeWidth={1.75}
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search digital resources, notes, or license terms..."
                  className="pl-9"
                />
              </div>
              <div className="md:col-span-4">
                <Select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  aria-label="Filter by category"
                >
                  <option value="all">All categories</option>
                  {(categoriesQuery.data ?? []).map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {resourcesQuery.isLoading ? (
          <DashboardSkeleton />
        ) : resourcesQuery.isError ? (
          <ErrorState
            message={
              resourcesQuery.error instanceof Error
                ? resourcesQuery.error.message
                : 'Unable to load digital library.'
            }
            onRetry={() => void resourcesQuery.refetch()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No permitted digital resources found"
            description="Authorized PDFs and open-access links shared with your account appear here."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((res) => (
              <Card key={res.id} className="flex flex-col justify-between">
                <CardHeader className="space-y-2 pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge
                      tone={res.resource_type === 'pdf' ? 'reserved' : 'available'}
                      label={
                        res.resource_type === 'pdf' ? 'PDF' : 'External Link'
                      }
                      mono
                    />
                    <span className="text-[11px] font-medium text-[#6B7280]">
                      {getAccessLabel(res)}
                    </span>
                  </div>
                  <h2 className="font-editorial text-lg font-semibold leading-snug text-[#111827]">
                    {res.title}
                  </h2>
                  {res.category?.name ? (
                    <CardDescription>{res.category.name}</CardDescription>
                  ) : null}
                </CardHeader>

                <CardContent className="space-y-2.5 pt-1 text-xs">
                  {res.description ? (
                    <p className="line-clamp-3 leading-relaxed text-[#4B5563]">
                      {res.description}
                    </p>
                  ) : null}
                  {res.book?.title ? (
                    <p className="text-[#6B7280]">
                      Related book:{' '}
                      <span className="font-medium text-[#111827]">
                        {res.book.title}
                      </span>
                    </p>
                  ) : null}
                  {res.license_note ? (
                    <p className="rounded border border-[#E5E7EB] bg-[#FAF9F6] px-2.5 py-1.5 text-[11px] text-[#4B5563]">
                      License: {res.license_note}
                    </p>
                  ) : null}
                </CardContent>

                <CardFooter className="justify-between gap-2 bg-[#FAF9F6]/60 text-xs">
                  <span className="tabular-mono text-[#6B7280]">
                    {res.resource_type === 'pdf'
                      ? formatBytes(res.file_size_bytes)
                      : 'External URL'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Save ${res.title} to reading list`}
                      onClick={() =>
                        setSavingTarget({
                          kind: 'digital',
                          id: res.id,
                          title: res.title,
                        })
                      }
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Button>
                    {res.resource_type === 'pdf' ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={openingId === res.id}
                        onClick={() => void handleOpenPdf(res)}
                      >
                        <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {openingId === res.id ? 'Authorizing...' : 'Open PDF'}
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
                          Open Link
                        </a>
                      </Button>
                    ) : null}
                  </div>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* In-app PDF Viewer Dialog with New Tab Fallback */}
      <Dialog
        open={Boolean(viewerResource && viewerUrl)}
        onOpenChange={(open) => {
          if (!open) {
            setViewerResource(null)
            setViewerUrl(null)
          }
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{viewerResource?.title ?? 'Document Viewer'}</DialogTitle>
            <DialogDescription>
              {viewerResource?.license_note
                ? `License: ${viewerResource.license_note}`
                : 'Authorized institutional PDF (short-lived signed session).'}
            </DialogDescription>
          </DialogHeader>
          {viewerUrl ? (
            <div className="h-[65vh] w-full overflow-hidden rounded-md border border-[#E5E7EB] bg-[#FAF9F6]">
              <iframe
                title={viewerResource?.title ?? 'Digital PDF Reader'}
                src={viewerUrl}
                className="h-full w-full border-0"
              />
            </div>
          ) : null}
          <DialogFooter>
            {viewerUrl ? (
              <Button asChild variant="outline">
                <a href={viewerUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
                  Open in New Tab
                </a>
              </Button>
            ) : null}
            <Button
              type="button"
              onClick={() => {
                setViewerResource(null)
                setViewerUrl(null)
              }}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <SaveToReadingListDialog
        open={Boolean(savingTarget)}
        onOpenChange={(open) => {
          if (!open) setSavingTarget(null)
        }}
        target={savingTarget}
      />
    </AppShell>
  )
}
