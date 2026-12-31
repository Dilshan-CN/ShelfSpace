import { Link, useSearchParams } from 'react-router-dom'
import { ShieldAlert, LogOut, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from '@/components/ui/card'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { getDefaultDashboardPath, useAuth } from '@/features/auth/AuthContext'

export function AccessDeniedPage() {
  const [searchParams] = useSearchParams()
  const { profile, user, signOut } = useAuth()
  const reason = searchParams.get('reason')

  const isDisabled = reason === 'suspended' || reason === 'pending'
  const title = isDisabled ? 'Account inactive' : 'Access denied'
  const description =
    reason === 'suspended'
      ? 'Your library account is currently suspended. Borrowing, reservations, and portal actions are disabled until cleared by staff.'
      : reason === 'pending'
        ? 'Your library account is pending activation by library administration.'
        : 'Your current role does not have permission to view the requested portal or route.'

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] px-4 py-8">
      <Card className="w-full max-w-md border-[#E5E7EB] bg-white">
        <CardHeader className="space-y-2 border-b border-[#E5E7EB] pb-4">
          <div className="flex items-center gap-2 text-[#991B1B]">
            <ShieldAlert className="h-[18px] w-[18px]" strokeWidth={1.75} />
            <span className="text-xs font-medium uppercase tracking-wider">
              Authorization Guard
            </span>
          </div>
          <h1 className="font-editorial text-2xl font-semibold text-[#111827]">
            {title}
          </h1>
          <CardDescription className="text-xs leading-relaxed text-[#4B5563]">
            {description}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3 pt-4">
          {profile ? (
            <div className="rounded-md border border-[#E5E7EB] bg-[#FAF9F6] p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Signed in as</span>
                <span className="font-medium text-[#111827]">
                  {profile.full_name}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Role</span>
                <StatusBadge
                  tone="maintenance"
                  label={profile.role}
                  mono
                />
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Account status</span>
                <StatusBadge
                  tone={profile.status === 'active' ? 'available' : 'overdue'}
                  label={profile.status}
                  mono
                />
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#6B7280]">
              {user
                ? 'Signed-in session detected without an active portal assignment.'
                : 'No active session found.'}
            </p>
          )}
        </CardContent>

        <CardFooter className="flex flex-wrap items-center justify-between gap-2">
          {profile && profile.status === 'active' ? (
            <Button asChild size="sm">
              <Link to={getDefaultDashboardPath(profile.role)}>
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                Return to my portal
              </Link>
            </Button>
          ) : (
            <Button asChild variant="outline" size="sm">
              <Link to="/sign-in">
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                Go to sign in
              </Link>
            </Button>
          )}

          {user ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void signOut()}
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
              Sign out
            </Button>
          ) : null}
        </CardFooter>
      </Card>
    </div>
  )
}
