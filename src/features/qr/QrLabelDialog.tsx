import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Download, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ErrorState } from '@/components/feedback/ErrorState'
import type { BookCopyWithShelf } from '@/types/database'

interface QrLabelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  copy: BookCopyWithShelf | null
  bookTitle: string
}

async function buildCompositeLabelPng(
  qrDataUrl: string,
  accessionNumber: string,
  bookTitle: string,
  shelfLabel: string
): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = 520
  canvas.height = 660
  const ctx = canvas.getContext('2d')
  if (!ctx) return qrDataUrl

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.strokeStyle = '#E5E7EB'
  ctx.lineWidth = 4
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24)

  ctx.fillStyle = '#1E3A5F'
  ctx.fillRect(12, 12, canvas.width - 24, 52)

  ctx.fillStyle = '#FFFFFF'
  ctx.font = '600 20px Inter, sans-serif'
  ctx.fillText('SHELFSPACE LIBRARY COPY', 34, 45)

  const qrImg = new Image()
  await new Promise<void>((resolve, reject) => {
    qrImg.onload = () => resolve()
    qrImg.onerror = () => reject(new Error('Failed to render QR bitmap'))
    qrImg.src = qrDataUrl
  })

  ctx.drawImage(qrImg, 100, 90, 320, 320)

  ctx.fillStyle = '#111827'
  ctx.font = '700 30px "JetBrains Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText(accessionNumber, canvas.width / 2, 462)

  ctx.fillStyle = '#374151'
  ctx.font = '500 18px Inter, sans-serif'
  const truncatedTitle =
    bookTitle.length > 42 ? `${bookTitle.slice(0, 39)}...` : bookTitle
  ctx.fillText(truncatedTitle, canvas.width / 2, 512)

  ctx.fillStyle = '#1E3A5F'
  ctx.font = '600 18px "JetBrains Mono", monospace'
  ctx.fillText(shelfLabel, canvas.width / 2, 558)

  ctx.fillStyle = '#6B7280'
  ctx.font = '400 13px Inter, sans-serif'
  ctx.fillText('Opaque copy identifier only — verify at circulation desk', canvas.width / 2, 614)

  return canvas.toDataURL('image/png')
}

export function QrLabelDialog({
  open,
  onOpenChange,
  copy,
  bookTitle,
}: QrLabelDialogProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [labelPngUrl, setLabelPngUrl] = useState<string | null>(null)
  const [genError, setGenError] = useState<string | null>(null)

  const shelfLabel = copy?.shelf?.display_label ?? 'Location not configured'

  useEffect(() => {
    if (!open || !copy) return
    let cancelled = false
    setGenError(null)
    setQrDataUrl(null)
    setLabelPngUrl(null)

    async function generate() {
      if (!copy) return
      try {
        // Encode ONLY the opaque qr_token (never borrower info or sequential DB IDs)
        const qrUrl = await QRCode.toDataURL(copy.qr_token, {
          width: 320,
          margin: 2,
          color: { dark: '#111827', light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        })
        if (cancelled) return
        setQrDataUrl(qrUrl)

        const composite = await buildCompositeLabelPng(
          qrUrl,
          copy.accession_number,
          bookTitle,
          shelfLabel
        )
        if (!cancelled) {
          setLabelPngUrl(composite)
        }
      } catch {
        if (!cancelled) {
          setGenError('Unable to generate QR label image.')
        }
      }
    }

    void generate()
    return () => {
      cancelled = true
    }
  }, [open, copy, bookTitle, shelfLabel])

  function handlePrint() {
    if (!copy || !qrDataUrl) return

    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    document.body.appendChild(iframe)

    const doc = iframe.contentDocument
    const win = iframe.contentWindow
    if (!doc || !win) {
      document.body.removeChild(iframe)
      return
    }

    doc.open()
    doc.close()

    const style = doc.createElement('style')
    style.textContent = `
      body { font-family: Inter, system-ui, sans-serif; margin: 24px; color: #111827; }
      .label-card { width: 280px; border: 1px solid #111827; padding: 16px; text-align: center; }
      .header { font-size: 10px; font-weight: 600; letter-spacing: 0.08em; color: #1E3A5F; margin-bottom: 8px; }
      .qr { width: 180px; height: 180px; display: block; margin: 0 auto 10px; }
      .acc { font-family: "JetBrains Mono", monospace; font-size: 18px; font-weight: 700; margin-bottom: 4px; }
      .title { font-size: 12px; color: #374151; margin-bottom: 6px; }
      .shelf { font-family: "JetBrains Mono", monospace; font-size: 11px; color: #1E3A5F; }
    `
    doc.head.appendChild(style)

    const card = doc.createElement('div')
    card.className = 'label-card'

    const header = doc.createElement('div')
    header.className = 'header'
    header.textContent = 'SHELFSPACE LIBRARY COPY'

    const img = doc.createElement('img')
    img.className = 'qr'
    img.src = qrDataUrl
    img.alt = `QR code for ${copy.accession_number}`

    const acc = doc.createElement('div')
    acc.className = 'acc'
    acc.textContent = copy.accession_number

    const titleEl = doc.createElement('div')
    titleEl.className = 'title'
    titleEl.textContent = bookTitle

    const shelfEl = doc.createElement('div')
    shelfEl.className = 'shelf'
    shelfEl.textContent = shelfLabel

    card.append(header, img, acc, titleEl, shelfEl)
    doc.body.appendChild(card)

    win.focus()
    win.print()
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe)
      }
    }, 1000)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Copy QR Label</DialogTitle>
          <DialogDescription>
            Encodes only the opaque copy token for circulation verification.
          </DialogDescription>
        </DialogHeader>

        {genError ? (
          <ErrorState title="QR generation error" message={genError} />
        ) : copy ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center rounded-md border border-[#E5E7EB] bg-white p-5 text-center">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-[#1E3A5F]">
                ShelfSpace Library Copy
              </span>
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR label for ${copy.accession_number}`}
                  className="my-3 h-44 w-44 rounded border border-[#E5E7EB] bg-white p-1"
                />
              ) : (
                <div className="my-3 h-44 w-44 animate-pulse rounded bg-[#E5E7EB]" />
              )}
              <p className="tabular-mono text-lg font-bold text-[#111827]">
                {copy.accession_number}
              </p>
              <p className="mt-1 line-clamp-2 text-xs text-[#4B5563]">
                {bookTitle}
              </p>
              <p className="tabular-mono mt-1.5 text-xs font-medium text-[#1E3A5F]">
                {shelfLabel}
              </p>
            </div>

            <div className="rounded-md border border-[#E5E7EB] bg-[#FAF9F6] px-3 py-2 text-[11px] text-[#6B7280]">
              Token:{' '}
              <span className="tabular-mono text-[#374151]">
                {copy.qr_token}
              </span>
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={handlePrint}
            disabled={!qrDataUrl}
          >
            <Printer className="h-4 w-4" strokeWidth={1.75} />
            Print Label
          </Button>
          {labelPngUrl && copy ? (
            <Button asChild>
              <a
                href={labelPngUrl}
                download={`shelfspace-label-${copy.accession_number}.png`}
              >
                <Download className="h-4 w-4" strokeWidth={1.75} />
                Download PNG
              </a>
            </Button>
          ) : (
            <Button type="button" disabled>
              <Download className="h-4 w-4" strokeWidth={1.75} />
              Download PNG
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
