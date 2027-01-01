import { useEffect } from 'react'
import { FolioChatPanel } from '@/components/assistant/FolioChatPanel'

interface FolioDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  portal: 'student' | 'librarian'
}

export function FolioDrawer({ open, onOpenChange, portal }: FolioDrawerProps) {
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onOpenChange(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onOpenChange])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Folio Library Assistant"
    >
      <div
        className="fixed inset-0 bg-[#111827]/35"
        onClick={() => onOpenChange(false)}
      />

      <aside className="relative z-10 flex h-full w-full max-w-[420px] flex-col border-l border-[#E5E7EB] bg-white">
        <FolioChatPanel
          portal={portal}
          variant="drawer"
          isOpen={open}
          onClose={() => onOpenChange(false)}
        />
      </aside>
    </div>
  )
}
