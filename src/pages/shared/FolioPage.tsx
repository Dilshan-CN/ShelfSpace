import { AppShell } from '@/components/layout/AppShell'
import { FolioChatPanel } from '@/components/assistant/FolioChatPanel'
import { useAuth } from '@/features/auth/AuthContext'

export function FolioPage() {
  const { profile } = useAuth()
  const portal: 'student' | 'librarian' =
    profile?.role === 'student' ? 'student' : 'librarian'

  return (
    <AppShell title="Folio AI">
      <div className="mx-auto w-full max-w-3xl">
        <FolioChatPanel portal={portal} variant="page" />
      </div>
    </AppShell>
  )
}
