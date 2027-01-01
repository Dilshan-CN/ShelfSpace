import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertCircle, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  message: string | null
}

/**
 * Prevents uncaught React render errors from leaving an unrecoverable blank viewport.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: null,
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected interface error occurred.',
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ShelfSpace UI ErrorBoundary caught error:', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] px-4 py-8 text-[#111827]">
          <div className="w-full max-w-md rounded-md border border-[#E5E7EB] bg-white p-6">
            <div className="flex items-center gap-2 text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className="text-xs font-medium uppercase tracking-wider">
                Interface Recovery
              </span>
            </div>
            <h1 className="mt-2 font-editorial text-2xl font-semibold text-[#111827]">
              Unable to render this view
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#4B5563]">
              {this.state.message ??
                'A rendering error interrupted this screen. Reloading restores the current workspace.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                size="sm"
                onClick={() => window.location.reload()}
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                Reload Page
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  window.location.href = '/'
                }}
              >
                Return Home
              </Button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
