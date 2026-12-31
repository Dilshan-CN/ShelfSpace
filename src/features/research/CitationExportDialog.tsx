import { useMemo, useState } from 'react'
import { AlertTriangle, Check, Copy, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import {
  formatReadingListItemCitation,
  type CitationStyle,
} from '@/features/research/citations'
import { cn } from '@/lib/utils'
import type { ReadingListItemDetail } from '@/types/database'

interface CitationExportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  listName: string
  items: ReadingListItemDetail[]
}

export function CitationExportDialog({
  open,
  onOpenChange,
  listName,
  items,
}: CitationExportDialogProps) {
  const [style, setStyle] = useState<CitationStyle>('apa')
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null)
  const [copied, setCopied] = useState(false)

  const activeIds = useMemo(() => {
    if (selectedIds === null) {
      return new Set(items.map((item) => item.id))
    }
    return new Set(selectedIds)
  }, [items, selectedIds])

  const formattedList = useMemo(() => {
    return items
      .filter((item) => activeIds.has(item.id))
      .map((item) => formatReadingListItemCitation(item, style))
  }, [activeIds, items, style])

  function toggleItem(id: string) {
    const next = new Set(activeIds)
    if (next.has(id)) {
      next.delete(id)
    } else {
      next.add(id)
    }
    setSelectedIds(Array.from(next))
  }

  function buildPlainText(): string {
    const header = `${listName} — ${style.toUpperCase()} References\nGenerated from persisted ShelfSpace catalogue metadata\n\n`
    const body = formattedList
      .map((entry, idx) => {
        const missingNote =
          entry.missingFields.length > 0
            ? `\n   [Manual check needed — missing: ${entry.missingFields.join(', ')}]`
            : ''
        return `${idx + 1}. ${entry.citationText}${missingNote}`
      })
      .join('\n\n')
    return `${header}${body}\n`
  }

  function buildMarkdown(): string {
    const header = `# ${listName} (${style.toUpperCase()} References)\n\n> Formatting aid built strictly from persisted ShelfSpace metadata. Complete any flagged missing fields manually.\n\n`
    const body = formattedList
      .map((entry) => {
        const missingNote =
          entry.missingFields.length > 0
            ? ` *(Missing fields: ${entry.missingFields.join(', ')})*`
            : ''
        return `- ${entry.citationText}${missingNote}`
      })
      .join('\n')
    return `${header}${body}\n`
  }

  async function handleCopy() {
    if (formattedList.length === 0) return
    await navigator.clipboard.writeText(buildPlainText())
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function downloadFile(content: string, ext: 'txt' | 'md') {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const slug = listName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    a.href = url
    a.download = `${slug || 'reading-list'}-${style}.${ext}`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Export Bibliography ({style.toUpperCase()})</DialogTitle>
          <DialogDescription>
            Generated strictly from saved ShelfSpace catalogue metadata. Missing
            fields are flagged for manual completion and are never fabricated.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-0.5">
              <button
                type="button"
                onClick={() => setStyle('apa')}
                className={cn(
                  'rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  style === 'apa'
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                )}
              >
                APA Style
              </button>
              <button
                type="button"
                onClick={() => setStyle('mla')}
                className={cn(
                  'rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  style === 'mla'
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                )}
              >
                MLA Style
              </button>
            </div>

            <span className="tabular-mono text-xs text-[#6B7280]">
              {formattedList.length} of {items.length} selected
            </span>
          </div>

          {/* Item selector */}
          <div className="max-h-36 divide-y divide-[#E5E7EB] overflow-y-auto rounded-md border border-[#E5E7EB]">
            {items.map((item) => {
              const label =
                item.book?.title ?? item.digital_resource?.title ?? 'Item'
              return (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs hover:bg-[#FAF9F6]"
                >
                  <input
                    type="checkbox"
                    checked={activeIds.has(item.id)}
                    onChange={() => toggleItem(item.id)}
                    className="h-3.5 w-3.5 rounded border-[#D1D5DB] accent-[#1E3A5F]"
                  />
                  <span className="truncate font-medium text-[#111827]">
                    {label}
                  </span>
                </label>
              )
            })}
          </div>

          {/* Formatted preview */}
          <div className="max-h-60 space-y-3 overflow-y-auto rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-4">
            {formattedList.length === 0 ? (
              <p className="text-xs text-[#6B7280]">
                Select at least one resource above to format references.
              </p>
            ) : (
              formattedList.map((entry) => (
                <div
                  key={entry.itemId}
                  className="space-y-1.5 rounded border border-[#E5E7EB] bg-white p-3"
                >
                  <p className="text-xs leading-relaxed text-[#111827]">
                    {entry.citationText}
                  </p>
                  {entry.missingFields.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#92400E]">
                      <AlertTriangle
                        className="h-3.5 w-3.5 shrink-0"
                        strokeWidth={1.75}
                      />
                      <span>Missing for manual completion:</span>
                      <StatusBadge
                        tone="on_loan"
                        label={entry.missingFields.join(' · ')}
                      />
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-[#6B7280]">
            Disclaimer: Citation output is a formatting aid, not a guarantee of
            institutional style-guide compliance. Verify punctuation and any
            flagged missing fields before submission.
          </p>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={formattedList.length === 0}
            onClick={() => void handleCopy()}
          >
            {copied ? (
              <Check className="h-4 w-4 text-[#065F46]" strokeWidth={1.75} />
            ) : (
              <Copy className="h-4 w-4" strokeWidth={1.75} />
            )}
            {copied ? 'Copied' : 'Copy Text'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={formattedList.length === 0}
            onClick={() => downloadFile(buildPlainText(), 'txt')}
          >
            <Download className="h-4 w-4" strokeWidth={1.75} />
            Download .txt
          </Button>
          <Button
            type="button"
            disabled={formattedList.length === 0}
            onClick={() => downloadFile(buildMarkdown(), 'md')}
          >
            <Download className="h-4 w-4" strokeWidth={1.75} />
            Download .md
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
