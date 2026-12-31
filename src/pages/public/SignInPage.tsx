import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle, BookOpen, Lock, Mail } from 'lucide-react'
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

const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

type SignInFormValues = z.infer<typeof signInSchema>

export function SignInPage() {
  const { signIn, isConfigured } = useAuth()
  const [submitError, setSubmitError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInFormValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  })

  async function onSubmit(values: SignInFormValues) {
    setSubmitError(null)
    const result = await signIn(values.email, values.password)
    if (result.error) {
      setSubmitError(result.error)
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#FAF9F6] px-4 py-8 sm:px-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <img
            src="/logo.svg"
            alt="ShelfSpace"
            className="h-7 w-7 rounded"
          />
          <span className="font-editorial text-lg font-semibold text-[#111827]">
            ShelfSpace
          </span>
        </Link>
        <span className="tabular-mono text-xs text-[#6B7280]">
          Campus Library System
        </span>
      </header>

      <main className="mx-auto my-8 w-full max-w-md">
        <Card className="border-[#E5E7EB] bg-white">
          <CardHeader className="space-y-1.5 border-b border-[#E5E7EB] pb-4">
            <h1 className="font-editorial text-2xl font-semibold text-[#111827]">
              Sign in to ShelfSpace
            </h1>
            <CardDescription className="text-xs leading-relaxed text-[#4B5563]">
              Access your student library account, librarian circulation desk,
              or system administration portal.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pt-5">
            {!isConfigured ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs leading-relaxed text-[#92400E]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  strokeWidth={1.75}
                />
                <div>
                  <p className="font-medium">Supabase connection required</p>
                  <p className="mt-0.5">
                    Configure{' '}
                    <code className="font-mono text-[11px]">
                      VITE_SUPABASE_URL
                    </code>{' '}
                    and{' '}
                    <code className="font-mono text-[11px]">
                      VITE_SUPABASE_ANON_KEY
                    </code>{' '}
                    in <code className="font-mono text-[11px]">.env.local</code>{' '}
                    to enable live authentication.
                  </p>
                </div>
              </div>
            ) : null}

            {submitError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs leading-relaxed text-[#991B1B]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  strokeWidth={1.75}
                />
                <span>{submitError}</span>
              </div>
            ) : null}

            <form
              onSubmit={(e) => void handleSubmit(onSubmit)(e)}
              className="space-y-4"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="email">Institutional Email</Label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]"
                    strokeWidth={1.75}
                  />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="student.demo@shelfspace.local"
                    className="pl-9"
                    aria-invalid={Boolean(errors.email)}
                    {...register('email')}
                  />
                </div>
                {errors.email ? (
                  <p className="text-xs text-[#991B1B]">
                    {errors.email.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="password">Password</Label>
                  <Link
                    to="/reset-password"
                    className="text-xs font-medium text-[#1E3A5F] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6B7280]"
                    strokeWidth={1.75}
                  />
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="pl-9"
                    aria-invalid={Boolean(errors.password)}
                    {...register('password')}
                  />
                </div>
                {errors.password ? (
                  <p className="text-xs text-[#991B1B]">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={isSubmitting || !isConfigured}
              >
                {isSubmitting ? 'Signing in...' : 'Sign in'}
              </Button>
            </form>
          </CardContent>

          <CardFooter className="flex-col items-start gap-2 bg-[#FAF9F6]/60 text-xs text-[#6B7280]">
            <div className="flex items-center gap-2 text-[#4B5563]">
              <BookOpen className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>
                One library. Physical shelves. Digital knowledge.
              </span>
            </div>
            <p className="leading-relaxed">
              Accounts are issued by library administration. Role-based routing
              directs students, librarians, and administrators to their
              authorized portal upon sign-in.
            </p>
          </CardFooter>
        </Card>
      </main>

      <footer className="mx-auto flex w-full max-w-5xl items-center justify-between border-t border-[#E5E7EB] pt-4 text-xs text-[#6B7280]">
        <span>ShelfSpace Academic Archive</span>
        <span className="tabular-mono">RLS &amp; Role-Guarded Access</span>
      </footer>
    </div>
  )
}
