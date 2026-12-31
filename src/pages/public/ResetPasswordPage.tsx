import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/features/auth/AuthContext'
import { getSupabaseClient } from '@/lib/supabase'

export function ResetPasswordPage() {
  const { isConfigured, isPasswordRecovery, session, clearPasswordRecovery } =
    useAuth()

  const [email, setEmail] = useState('')
  const [requestSubmitting, setRequestSubmitting] = useState(false)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [requestSuccess, setRequestSuccess] = useState<string | null>(null)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [updateSubmitting, setUpdateSubmitting] = useState(false)
  const [updateError, setUpdateError] = useState<string | null>(null)
  const [updateSuccess, setUpdateSuccess] = useState<string | null>(null)

  const showRecoveryForm = Boolean(isPasswordRecovery && session)

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault()
    setRequestError(null)
    setRequestSuccess(null)

    const trimmed = email.trim()
    if (!trimmed || !trimmed.includes('@')) {
      setRequestError('Enter a valid institutional email address.')
      return
    }

    if (!isConfigured) {
      setRequestError('Supabase connection is not configured.')
      return
    }

    setRequestSubmitting(true)
    try {
      const supabase = getSupabaseClient()
      const redirectTo = `${window.location.origin}/reset-password`
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo,
      })

      if (error) {
        setRequestError(
          error.message || 'Unable to send password reset email right now.'
        )
        return
      }

      setRequestSuccess(
        'If an account exists for that email address, a password reset link has been sent.'
      )
      setEmail('')
    } catch {
      setRequestError('Unable to reach authentication service. Try again shortly.')
    } finally {
      setRequestSubmitting(false)
    }
  }

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault()
    setUpdateError(null)
    setUpdateSuccess(null)

    if (newPassword.length < 8) {
      setUpdateError('New password must be at least 8 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setUpdateError('Password confirmation does not match.')
      return
    }

    setUpdateSubmitting(true)
    try {
      const supabase = getSupabaseClient()
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      })

      if (error) {
        setUpdateError(error.message || 'Unable to update password.')
        return
      }

      clearPasswordRecovery()
      setUpdateSuccess(
        'Your password has been updated. You can now sign in with your new password.'
      )
      setNewPassword('')
      setConfirmPassword('')
    } catch {
      setUpdateError('Unable to update password right now.')
    } finally {
      setUpdateSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#FAF9F6] px-4 py-8 sm:px-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <img src="/logo.svg" alt="ShelfSpace" className="h-7 w-7 rounded" />
          <span className="font-editorial text-lg font-semibold text-[#111827]">
            ShelfSpace
          </span>
        </Link>
        <Button asChild variant="outline" size="sm">
          <Link to="/sign-in">
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            Back to Sign In
          </Link>
        </Button>
      </header>

      <main className="mx-auto my-8 w-full max-w-md">
        <Card className="border-[#E5E7EB] bg-white">
          <CardHeader className="space-y-1.5 border-b border-[#E5E7EB] pb-4">
            <h1 className="font-editorial text-2xl font-semibold text-[#111827]">
              {showRecoveryForm ? 'Set a new password' : 'Reset your password'}
            </h1>
            <CardDescription className="text-xs leading-relaxed text-[#4B5563]">
              {showRecoveryForm
                ? 'Choose a new password for your ShelfSpace library account.'
                : 'Enter your institutional email address to receive a recovery link.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pt-5">
            {showRecoveryForm ? (
              <>
                {updateError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>{updateError}</span>
                  </div>
                ) : null}

                {updateSuccess ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>{updateSuccess}</span>
                  </div>
                ) : null}

                <form
                  onSubmit={(e) => void handleUpdatePassword(e)}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="recovery-password">New Password</Label>
                    <div className="relative">
                      <KeyRound
                        className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]"
                        strokeWidth={1.75}
                      />
                      <Input
                        id="recovery-password"
                        type="password"
                        autoComplete="new-password"
                        className="pl-9"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="recovery-password-confirm">
                      Confirm Password
                    </Label>
                    <Input
                      id="recovery-password-confirm"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                    />
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={updateSubmitting}
                  >
                    {updateSubmitting ? 'Updating Password...' : 'Update Password'}
                  </Button>
                </form>
              </>
            ) : (
              <>
                {requestError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>{requestError}</span>
                  </div>
                ) : null}

                {requestSuccess ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>{requestSuccess}</span>
                  </div>
                ) : null}

                <form
                  onSubmit={(e) => void handleRequestReset(e)}
                  className="space-y-4"
                  noValidate
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="reset-email">Institutional Email</Label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]"
                        strokeWidth={1.75}
                      />
                      <Input
                        id="reset-email"
                        type="email"
                        autoComplete="email"
                        className="pl-9"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="student.demo@shelfspace.local"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={requestSubmitting || !isConfigured}
                  >
                    {requestSubmitting ? 'Sending Link...' : 'Send Reset Link'}
                  </Button>
                </form>
              </>
            )}
          </CardContent>

          <CardFooter className="bg-[#FAF9F6]/60 text-xs text-[#6B7280]">
            <span>
              Remembered your password?{' '}
              <Link
                to="/sign-in"
                className="font-medium text-[#1E3A5F] underline-offset-2 hover:underline"
              >
                Sign in here
              </Link>
              .
            </span>
          </CardFooter>
        </Card>
      </main>

      <footer className="mx-auto flex w-full max-w-5xl items-center justify-between border-t border-[#E5E7EB] pt-4 text-xs text-[#6B7280]">
        <span>ShelfSpace Academic Archive</span>
        <span className="tabular-mono">Password Recovery</span>
      </footer>
    </div>
  )
}
