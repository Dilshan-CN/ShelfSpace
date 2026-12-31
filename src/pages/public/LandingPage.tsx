import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, Compass, Layers, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { getDefaultDashboardPath, getPortalLabel, useAuth } from '@/features/auth/AuthContext'

export function LandingPage() {
  const { user, profile } = useAuth()
  const isSignedIn = Boolean(user && profile && profile.status === 'active')
  const portalHref = profile ? getDefaultDashboardPath(profile.role) : '/sign-in'
  const portalLabel = profile ? getPortalLabel(profile.role) : 'Sign In'

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#FAF9F6] text-[#111827]">
      <header className="border-b border-[#E5E7EB] bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="ShelfSpace" className="h-7 w-7 rounded" />
            <span className="font-editorial text-lg font-semibold text-[#111827]">
              ShelfSpace
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              to="/reset-password"
              className="hidden text-xs font-medium text-[#4B5563] hover:text-[#111827] sm:inline"
            >
              Reset Password
            </Link>
            <Button asChild size="sm">
              <Link to={isSignedIn ? portalHref : '/sign-in'}>
                {isSignedIn ? `Open ${portalLabel}` : 'Sign In'}
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <section className="max-w-3xl space-y-5">
          <p className="tabular-mono text-xs font-medium uppercase tracking-wide text-[#4B5563]">
            Academic Library Operations
          </p>
          <h1 className="font-editorial text-4xl font-semibold leading-tight tracking-tight text-[#111827] sm:text-5xl">
            One library. Physical shelves. Digital knowledge.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-[#4B5563]">
            ShelfSpace coordinates campus circulation, copy-level inventory,
            architectural shelf wayfinding, hold queues, and private student reading
            lists inside a calm, role-isolated workspace.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button asChild>
              <Link to={isSignedIn ? portalHref : '/sign-in'}>
                {isSignedIn ? `Continue to ${portalLabel}` : 'Sign In'}
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/reset-password">Reset Account Password</Link>
            </Button>
          </div>
        </section>

        <section
          aria-label="Core capabilities"
          className="mt-14 grid gap-5 md:grid-cols-3"
        >
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2 text-[#1E3A5F]">
                <Compass className="h-4 w-4" strokeWidth={1.75} />
                <CardTitle className="text-base">
                  Circulation &amp; Shelf Wayfinding
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="text-xs leading-relaxed text-[#4B5563]">
              Transactional copy-level issue, return, and renewal backed by
              QR-assisted desk workflows and floor-plan rack directions for every
              available copy.
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2 text-[#1E3A5F]">
                <Layers className="h-4 w-4" strokeWidth={1.75} />
                <CardTitle className="text-base">
                  Hold Queues &amp; Digital Library
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="text-xs leading-relaxed text-[#4B5563]">
              FIFO reservation queues auto-allocate returned copies cleanly, paired
              with audited offline fine settlement and private signed-URL access to
              authorized academic PDFs.
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2 text-[#1E3A5F]">
                <BookOpen className="h-4 w-4" strokeWidth={1.75} />
                <CardTitle className="text-base">
                  Research Lists &amp; Library Insights
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="text-xs leading-relaxed text-[#4B5563]">
              Private reading lists with progress tracking and honest APA/MLA
              citation formatting for students, alongside aggregated stock-demand
              analytics for staff.
            </CardContent>
          </Card>
        </section>

        <section className="mt-10 rounded-md border border-[#E5E7EB] bg-white p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]"
                strokeWidth={1.75}
              />
              <div>
                <p className="text-sm font-medium text-[#111827]">
                  Institutional Account Access
                </p>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Student, librarian, and administrator accounts are provisioned by
                  library administration and enforced via PostgreSQL Row Level
                  Security.
                </p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <Link to="/sign-in">Member Sign In</Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E5E7EB] bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-[#6B7280] sm:px-6">
          <span>ShelfSpace Campus Library System</span>
          <span className="tabular-mono">Role-Guarded Institutional Portal</span>
        </div>
      </footer>
    </div>
  )
}
