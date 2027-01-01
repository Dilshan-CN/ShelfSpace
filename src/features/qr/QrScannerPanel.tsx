import { useCallback, useEffect, useRef, useState } from 'react'
import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser'
import { Camera, CameraOff, QrCode, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ErrorState } from '@/components/feedback/ErrorState'

interface QrScannerPanelProps {
  onResolveIdentifier: (identifier: string) => Promise<void>
  resolving: boolean
  inputLabel?: string
  placeholder?: string
  submitLabel?: string
  scannerPrompt?: string
}

function mapCameraError(err: unknown): string {
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name: unknown }).name)
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'Camera permission was denied. Grant camera access in your browser settings or use the manual accession/token lookup.'
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'No camera device was detected on this browser. Use the manual accession/token lookup instead.'
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'Camera is currently in use by another application. Close other camera apps or use manual lookup.'
    }
  }
  return 'Unable to start browser camera scanner. Use manual accession/token lookup.'
}

export function QrScannerPanel({
  onResolveIdentifier,
  resolving,
  inputLabel = 'Quick QR Token or Accession Lookup',
  placeholder = 'Scan QR or enter LIB-0001 / copy token...',
  submitLabel = 'Resolve Copy',
  scannerPrompt = 'Point camera at a ShelfSpace copy QR label',
}: QrScannerPanelProps) {
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [manualIdentifier, setManualIdentifier] = useState('')

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const controlsRef = useRef<IScannerControls | null>(null)
  const handledScanRef = useRef(false)

  const stopCamera = useCallback(() => {
    try {
      controlsRef.current?.stop()
    } catch {
      // Ignore cleanup errors from stopped tracks
    }
    controlsRef.current = null

    if (videoRef.current) {
      const stream = videoRef.current.srcObject as MediaStream | null
      if (stream) {
        stream.getTracks().forEach((track) => track.stop())
      }
      BrowserQRCodeReader.cleanVideoSource(videoRef.current)
    }

    try {
      BrowserQRCodeReader.releaseAllStreams()
    } catch {
      // Ignore release errors when no active streams exist
    }
  }, [])

  useEffect(() => {
    if (!cameraOpen) {
      stopCamera()
      return
    }

    let cancelled = false
    handledScanRef.current = false
    setCameraError(null)

    async function startScanner() {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'Browser camera API is unavailable (requires HTTPS or localhost). Use manual accession/token lookup.'
        )
        setCameraOpen(false)
        return
      }

      const videoEl = videoRef.current
      if (!videoEl) return

      const reader = new BrowserQRCodeReader()
      try {
        const controls = await reader.decodeFromVideoDevice(
          undefined,
          videoEl,
          (result) => {
            if (cancelled || handledScanRef.current || !result) return
            const text = result.getText().trim()
            if (!text) return
            handledScanRef.current = true
            setManualIdentifier(text)
            stopCamera()
            setCameraOpen(false)
            void onResolveIdentifier(text)
          }
        )

        if (cancelled) {
          controls.stop()
          return
        }
        controlsRef.current = controls
      } catch (err) {
        if (!cancelled) {
          setCameraError(mapCameraError(err))
          setCameraOpen(false)
        }
      }
    }

    void startScanner()

    return () => {
      cancelled = true
      stopCamera()
    }
  }, [cameraOpen, onResolveIdentifier, stopCamera])

  return (
    <div className="space-y-4 rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!manualIdentifier.trim()) return
            void onResolveIdentifier(manualIdentifier)
          }}
          className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="qr-manual-lookup">{inputLabel}</Label>
            <div className="relative">
              <QrCode
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]"
                strokeWidth={1.75}
              />
              <Input
                id="qr-manual-lookup"
                value={manualIdentifier}
                onChange={(e) => setManualIdentifier(e.target.value)}
                placeholder={placeholder}
                className="pl-9 font-mono"
              />
            </div>
          </div>
          <Button
            type="submit"
            disabled={resolving || !manualIdentifier.trim()}
          >
            <Search className="h-4 w-4" strokeWidth={1.75} />
            {resolving ? 'Resolving...' : submitLabel}
          </Button>
        </form>

        <Button
          type="button"
          variant={cameraOpen ? 'outline' : 'secondary'}
          onClick={() => setCameraOpen((open) => !open)}
        >
          {cameraOpen ? (
            <>
              <CameraOff className="h-4 w-4" strokeWidth={1.75} />
              Stop Camera
            </>
          ) : (
            <>
              <Camera className="h-4 w-4" strokeWidth={1.75} />
              Scan QR
            </>
          )}
        </Button>
      </div>

      {cameraError ? (
        <ErrorState title="Camera scanner unavailable" message={cameraError} />
      ) : null}

      {cameraOpen ? (
        <div className="space-y-2 rounded-md border border-[#E5E7EB] bg-white p-3">
          <div className="flex items-center justify-between text-xs text-[#4B5563]">
            <span>{scannerPrompt}</span>
            <span className="tabular-mono text-[11px] text-[#6B7280]">
              Camera active
            </span>
          </div>
          <div className="mx-auto max-w-sm overflow-hidden rounded border border-[#E5E7EB] bg-[#111827]">
            <video
              ref={videoRef}
              muted
              playsInline
              className="aspect-video w-full object-cover"
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
