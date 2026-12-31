import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Skeleton } from '@/components/ui/skeleton'
import { getDefaultDashboardPath, useAuth } from '@/features/auth/AuthContext'
import type { UserRole } from '@/types/database'

function AuthLoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] px-4">
      <div className="w-full max-w-sm rounded-md border border-[#E5E7EB] bg-white p-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-8 w-8 rounded" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-44" />
          </div>
        </div>
        <div className="mt-6 space-y-2.5">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-3/4" />
        </div>
      </div>
    </div>
  )
}

interface ProtectedRouteProps {
  allowedRoles?: UserRole[]
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, profile, loading, profileError, refreshProfile, signOut } =
    useAuth()
  const location = useLocation()

  if (loading) {
    return <AuthLoadingScreen />
  }

  if (!user) {
    return <Navigate to="/sign-in" state={{ from: location }} replace />
  }

  if (profileError || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] px-4">
        <div className="w-full max-w-lg space-y-4">
          <ErrorState
            title="Profile unavailable"
            message={
              profileError ??
              'Unable to verify your library account permissions.'
            }
            onRetry={() => void refreshProfile()}
          />
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (profile.status !== 'active') {
    return (
      <Navigate
        to={`/access-denied?reason=${profile.status}`}
        state={{ from: location }}
        replace
      />
    )
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    return (
      <Navigate
        to="/access-denied?reason=role"
        state={{ from: location }}
        replace
      />
    )
  }

  return <Outlet />
}

export function PublicOnlyRoute() {
  const { user, profile, loading } = useAuth()

  if (loading) {
    return <AuthLoadingScreen />
  }

  if (user && profile) {
    if (profile.status !== 'active') {
      return <Navigate to={`/access-denied?reason=${profile.status}`} replace />
    }
    return <Navigate to={getDefaultDashboardPath(profile.role)} replace />
  }

  return <Outlet />
}

export function RoleRedirectIndex() {
  const { user, profile, loading } = useAuth()

  if (loading) {
    return <AuthLoadingScreen />
  }

  if (!user || !profile) {
    return <Navigate to="/sign-in" replace />
  }

  if (profile.status !== 'active') {
    return <Navigate to={`/access-denied?reason=${profile.status}`} replace />
  }

  return <Navigate to={getDefaultDashboardPath(profile.role)} replace />
}
