import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Copy, Download, Printer } from 'lucide-react'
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
import type { SeatWithArea } from '@/types/database'

interface TableQrLabelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  seat: SeatWithArea | null
}

async function buildTableLabelPng(
  qrDataUrl: string,
  seatCode: string,
  floorLabel: string,
  modeLabel: string
): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = 520
  canvas.height = 640
  const ctx = canvas.getContext('2d')
  if (!ctx) return qrDataUrl

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.strokeStyle = '#E5E7EB'
  ctx.lineWidth = 4
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24)

  ctx.fillStyle = '#1E3A5F'
  ctx.fillRect(12, 12, canvas.width - 24, 54)

  ctx.fillStyle = '#FFFFFF'
  ctx.font = '600 19px Inter, sans-serif'
  ctx.fillText('SHELFSPACE STUDY TABLE CHECK-IN', 32, 46)

  const qrImg = new Image()
  await new Promise<void>((resolve, reject) => {
    qrImg.onload = () => resolve()
    qrImg.onerror = () => reject(new Error('Failed to render table QR bitmap'))
    qrImg.src = qrDataUrl
  })

  ctx.drawImage(qrImg, 100, 90, 320, 320)

  ctx.fillStyle = '#111827'
  ctx.font = '700 34px "JetBrains Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText(seatCode, canvas.width / 2, 466)

  ctx.fillStyle = '#1E3A5F'
  ctx.font = '600 18px Inter, sans-serif'
  ctx.fillText(modeLabel, canvas.width / 2, 512)

  ctx.fillStyle = '#4B5563'
  ctx.font = '500 16px Inter, sans-serif'
  ctx.fillText(floorLabel, canvas.width / 2, 548)

  ctx.fillStyle = '#6B7280'
  ctx.font = '400 13px Inter, sans-serif'
  ctx.fillText(
    'Scan at table within 15 minutes of reservation start time',
    canvas.width / 2,
    598
  )

  return canvas.toDataURL('image/png')
}

export function TableQrLabelDialog({
  open,
  onOpenChange,
  seat,
}: TableQrLabelDialogProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [labelPngUrl, setLabelPngUrl] = useState<string | null>(null)
  const [genError, setGenError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const floorLabel = seat?.area?.floor_label ?? 'Main Library'
  const modeLabel =
    seat?.table_mode === 'reservable_academic'
      ? 'Project · Research · Hackathon'
      : 'Open Walk-In Quiet Study'

  useEffect(() => {
    if (!open || !seat) return
    let cancelled = false
    setGenError(null)
    setQrDataUrl(null)
    setLabelPngUrl(null)
    setCopied(false)

    async function generate() {
      if (!seat) return
      try {
        const qrUrl = await QRCode.toDataURL(seat.qr_token, {
          width: 320,
          margin: 2,
          color: { dark: '#111827', light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        })
        if (cancelled) return
        setQrDataUrl(qrUrl)

        const composite = await buildTableLabelPng(
          qrUrl,
          seat.seat_code,
          floorLabel,
          modeLabel
        )
        if (!cancelled) {
          setLabelPngUrl(composite)
        }
      } catch {
        if (!cancelled) {
          setGenError('Unable to generate table QR label.')
        }
      }
    }

    void generate()
    return () => {
      cancelled = true
    }
  }, [open, seat, floorLabel, modeLabel])

  function handlePrint() {
    if (!seat || !qrDataUrl) return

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
    doc.write(`<!doctype html>
<html>
  <head>
    <title>Table QR Label — ${seat.seat_code}</title>
    <style>
      body { font-family: Inter, system-ui, sans-serif; margin: 24px; color: #111827; }
      .label { width: 320px; border: 1px solid #E5E7EB; border-radius: 6px; padding: 18px; text-align: center; }
      .hdr { background: #1E3A5F; color: #fff; font-size: 11px; font-weight: 600; letter-spacing: 0.05em; padding: 6px 10px; border-radius: 4px; margin-bottom: 14px; }
      .code { font-family: "JetBrains Mono", monospace; font-size: 22px; font-weight: 700; margin-top: 8px; }
      .mode { font-size: 12px; color: #1E3A5F; font-weight: 600; margin-top: 4px; }
      .floor { font-size: 11px; color: #4B5563; margin-top: 3px; }
    </style>
  </head>
  <body>
    <div class="label">
      <div class="hdr">SHELFSPACE TABLE CHECK-IN</div>
      <img src="${qrDataUrl}" width="210" height="210" alt="Table QR Code" />
      <div class="code">${seat.seat_code}</div>
      <div class="mode">${modeLabel}</div>
      <div class="floor">${floorLabel}</div>
    </div>
  </body>
</html>`)
    doc.close()

    win.focus()
    win.print()
    setTimeout(() => {
      if (iframe.parentNode) document.body.removeChild(iframe)
    }, 1000)
  }

  async function handleCopyToken() {
    if (!seat) return
    try {
      await navigator.clipboard.writeText(seat.qr_token)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Study Table QR Label</DialogTitle>
          <DialogDescription>
            Encodes only the opaque check-in token for table {seat?.seat_code ?? '—'}.
          </DialogDescription>
        </DialogHeader>

        {genError ? (
          <ErrorState message={genError} />
        ) : seat && qrDataUrl ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-5 text-center">
              <div className="rounded border border-[#E5E7EB] bg-white p-2.5">
                <img
                  src={qrDataUrl}
                  alt={`QR label for ${seat.seat_code}`}
                  className="h-44 w-44"
                />
              </div>
              <p className="tabular-mono mt-3 text-base font-semibold text-[#111827]">
                {seat.seat_code}
              </p>
              <p className="text-xs font-medium text-[#1E3A5F]">{modeLabel}</p>
              <p className="mt-0.5 text-xs text-[#6B7280]">{floorLabel}</p>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-xs">
              <code className="truncate font-mono text-[11px] text-[#374151]">
                {seat.qr_token}
              </code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyToken()}
                className="h-7 shrink-0 px-2 text-xs"
              >
                <Copy className="h-3 w-3" strokeWidth={1.75} />
                {copied ? 'Copied' : 'Copy Token'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-[#6B7280]">
            Generating QR label...
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!qrDataUrl}
            onClick={handlePrint}
          >
            <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
            Print Label
          </Button>
          <Button asChild disabled={!labelPngUrl}>
            <a
              href={labelPngUrl ?? '#'}
              download={`${seat?.seat_code ?? 'table'}-qr.png`}
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
              Download PNG
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
