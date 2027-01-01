import React, { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  BookOpenText,
  BookPlus,
  Building2,
  CalendarClock,
  Clock,
  Compass,
  FileText,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { FolioDrawer } from '@/components/assistant/FolioDrawer'
import { getPortalLabel, useAuth } from '@/features/auth/AuthContext'
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase'
import { fetchLibraryPolicySettings } from '@/services/adminService'
import { fetchUnreadNotificationsCount } from '@/services/notificationService'
import { cn } from '@/lib/utils'
import type { UserRole } from '@/types/database'

interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  end?: boolean
}

const ROLE_NAV_ITEMS: Record<UserRole, NavItem[]> = {
  student: [
    { label: 'Dashboard', to: '/student', icon: LayoutDashboard, end: true },
    { label: 'Folio AI', to: '/student/folio', icon: BookOpenText },
    { label: 'Explore Catalogue', to: '/student/catalogue', icon: BookOpen },
    { label: 'My Loans', to: '/student/loans', icon: ArrowLeftRight },
    { label: 'My Queue', to: '/student/reservations', icon: Clock },
    { label: 'My Fines', to: '/student/fines', icon: IndianRupee },
    { label: 'Digital Library', to: '/student/digital', icon: FileText },
    { label: 'My Research', to: '/student/research', icon: BookMarked },
    { label: 'Recommendations', to: '/student/recommendations', icon: Compass },
    { label: 'Notifications', to: '/student/notifications', icon: Bell },
  ],
  librarian: [
    { label: 'Dashboard', to: '/librarian', icon: LayoutDashboard, end: true },
    { label: 'Folio AI', to: '/librarian/folio', icon: BookOpenText },
    { label: 'Catalogue & Copies', to: '/librarian/catalogue', icon: BookPlus },
    { label: 'Issue & Return', to: '/librarian/circulation', icon: ArrowLeftRight },
    { label: 'Reservation Queue', to: '/librarian/reservations', icon: Clock },
    { label: 'Fines', to: '/librarian/fines', icon: IndianRupee },
    { label: 'Digital Library', to: '/librarian/digital', icon: FileText },
    { label: 'Study Tables', to: '/librarian/seats', icon: CalendarClock },
    { label: 'Library Insights', to: '/librarian/analytics', icon: BarChart3 },
    { label: 'Shelf Directory', to: '/librarian/shelves', icon: MapPin },
    { label: 'Audit Trail', to: '/librarian/audit', icon: ShieldCheck },
    { label: 'Notifications', to: '/librarian/notifications', icon: Bell },
  ],
  admin: [
    { label: 'System Overview', to: '/admin', icon: LayoutDashboard, end: true },
    { label: 'Member Directory', to: '/admin/users', icon: Users },
    { label: 'Departments & Shelves', to: '/admin/locations', icon: Building2 },
    { label: 'Library Policy', to: '/admin/settings', icon: Settings },
    { label: 'Library Insights', to: '/admin/analytics', icon: BarChart3 },
    { label: 'Audit Trail', to: '/admin/audit', icon: ShieldCheck },
  ],
}

interface AppShellProps {
  title: string
  primaryAction?: React.ReactNode
  children: React.ReactNode
}

export function AppShell({ title, primaryAction, children }: AppShellProps) {
  const { user, profile, signOut } = useAuth()
  const queryClient = useQueryClient()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [folioOpen, setFolioOpen] = useState(false)

  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  const unreadQuery = useQuery({
    queryKey: ['unread-notifications-count', user?.id],
    queryFn: () => fetchUnreadNotificationsCount(user!.id),
    enabled: Boolean(user?.id && isSupabaseConfigured),
  })

  const policyQuery = useQuery({
    queryKey: ['library-policy'],
    queryFn: fetchLibraryPolicySettings,
    enabled: Boolean(user?.id && isSupabaseConfigured),
  })

  // Scoped Realtime subscription for live unread notification badge
  useEffect(() => {
    if (!user?.id || !isSupabaseConfigured) return
    const supabase = getSupabaseClient()
    const channel = supabase
      .channel(`notifications-badge-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${user.id}`,
        },
        () => {
          void queryClient.invalidateQueries({
            queryKey: ['unread-notifications-count', user.id],
          })
          void queryClient.invalidateQueries({
            queryKey: ['notifications-list', user.id],
          })
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [queryClient, user?.id])

  const role: UserRole = profile?.role ?? 'student'
  const seatBookingEnabled = policyQuery.data?.seat_booking_enabled ?? false
  const navItems =
    role === 'student' && seatBookingEnabled
      ? [
          ...ROLE_NAV_ITEMS.student.slice(0, 6),
          {
            label: 'Study Spaces',
            to: '/student/seats',
            icon: CalendarClock,
          },
          ...ROLE_NAV_ITEMS.student.slice(6),
        ]
      : ROLE_NAV_ITEMS[role]
  const portalLabel = getPortalLabel(role)
  const notificationsPath =
    role === 'librarian'
      ? '/librarian/notifications'
      : role === 'student'
        ? '/student/notifications'
        : null
  const unreadCount = unreadQuery.data ?? 0
  const folioPortal: 'student' | 'librarian' =
    role === 'student' ? 'student' : 'librarian'
  const isFolioPage =
    location.pathname === '/student/folio' ||
    location.pathname === '/librarian/folio'
  const showFloatingFolioTrigger = !folioOpen && !isFolioPage

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-14 items-center justify-between border-b border-[#E5E7EB] px-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.svg"
            alt="ShelfSpace"
            className="h-7 w-7 shrink-0 rounded"
          />
          <div className="leading-tight">
            <span className="font-editorial block text-base font-semibold text-[#111827]">
              ShelfSpace
            </span>
            <span className="block text-[11px] font-medium text-[#6B7280]">
              {portalLabel}
            </span>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </Button>
      </div>

      <nav
        aria-label={`${portalLabel} navigation`}
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
      >
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors',
                  isActive
                    ? 'bg-[#F3F4F6] font-medium text-[#111827] shadow-[inset_2px_0_0_#1E3A5F]'
                    : 'text-[#4B5563] hover:bg-[#FAF9F6] hover:text-[#111827]'
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{item.label}</span>
            </NavLink>
          )
        })}
      </nav>

      <Separator />

      <div className="p-4">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#111827]">
                {profile?.full_name ?? 'Member'}
              </p>
              <p className="tabular-mono truncate text-xs text-[#6B7280]">
                {profile?.member_code ?? profile?.email ?? ''}
              </p>
            </div>
            <StatusBadge
              tone={role === 'admin' ? 'reserved' : role === 'librarian' ? 'on_loan' : 'available'}
              label={role.charAt(0).toUpperCase() + role.slice(1)}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2 text-[#4B5563]"
            onClick={() => void signOut()}
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
            Sign out
          </Button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111827]">
      {/* Desktop fixed 240px left sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-[#E5E7EB] bg-white lg:block">
        {sidebarContent}
      </aside>

      {/* Floating bottom-right Ask Folio trigger (hidden inside drawer & dedicated Folio pages) */}
      {showFloatingFolioTrigger ? (
        <button
          type="button"
          onClick={() => setFolioOpen(true)}
          aria-label="Ask Folio"
          style={{ bottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
          className="fixed bottom-5 right-5 z-40 inline-flex h-12 w-12 items-center justify-center gap-2 rounded-full bg-[#1E3A5F] text-white shadow-md transition-colors hover:bg-[#152943] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A5F] focus-visible:ring-offset-2 sm:h-auto sm:w-auto sm:px-4 sm:py-3"
        >
          <BookOpenText className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
          <span className="hidden text-xs font-medium sm:inline">Ask Folio</span>
        </button>
      ) : null}

      {/* Mobile slide-over drawer */}
      {drawerOpen ? (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#111827]/35"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-50 w-60 border-r border-[#E5E7EB] bg-white">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main area offset by 240px on desktop */}
      <div className="flex min-h-screen flex-col lg:pl-60">
        {/* Clean 56px top bar with page title and single primary action only */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#E5E7EB] bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </Button>
            <h1 className="font-editorial truncate text-xl font-semibold text-[#111827]">
              {title}
            </h1>
          </div>
          <div className="ml-4 flex shrink-0 items-center gap-2.5">
            {notificationsPath ? (
              <Link
                to={notificationsPath}
                aria-label={`Notifications (${unreadCount} unread)`}
                className="relative inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#374151] transition-colors hover:bg-[#FAF9F6] hover:text-[#111827]"
              >
                <Bell className="h-4 w-4" strokeWidth={1.75} />
                {unreadCount > 0 ? (
                  <span className="tabular-mono rounded bg-[#1E3A5F] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                    {unreadCount}
                  </span>
                ) : null}
              </Link>
            ) : null}
            {primaryAction ? <div>{primaryAction}</div> : null}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          {children}
        </main>
      </div>

      <FolioDrawer
        open={folioOpen}
        onOpenChange={setFolioOpen}
        portal={folioPortal}
      />
    </div>
  )
}
