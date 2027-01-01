import React, { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  BookOpenText,
  Loader2,
  RotateCcw,
  Send,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase'
import { cn } from '@/lib/utils'

export interface FolioMessage {
  id: string
  role: 'user' | 'model'
  text: string
}

export interface FolioChatPanelProps {
  portal: 'student' | 'librarian'
  variant?: 'drawer' | 'page'
  onClose?: () => void
  isOpen?: boolean
}

interface StarterPromptSpec {
  label: string
  prompt: string
}

const STARTER_PROMPTS: Record<'student' | 'librarian', StarterPromptSpec[]> = {
  student: [
    {
      label: 'Catalogue Availability',
      prompt: 'Which Cloud Computing books are available right now?',
    },
    {
      label: 'Account Summary',
      prompt: 'Summarize my active loans, holds, and fines',
    },
    {
      label: 'Study Table Policy',
      prompt: 'Explain the Project/Hackathon study table rules',
    },
  ],
  librarian: [
    {
      label: 'Stock Planning',
      prompt: 'Which titles have the highest demand and need more copies?',
    },
    {
      label: 'Inventory & Overdue',
      prompt: 'Summarize our current inventory and overdue status',
    },
    {
      label: 'Member Notice Draft',
      prompt: 'Draft a polite overdue reminder notice',
    },
  ],
}

const INLINE_CODE_CLASS =
  'rounded border border-[#E5E7EB] bg-[#FAF9F6] px-1 py-0.5 font-mono text-[11px] tabular-nums text-[#111827]'

function renderCodeHighlightedText(
  text: string,
  keyPrefix: string
): React.ReactNode[] {
  const codePattern =
    /(\bLIB-\d{3,6}\b|\bF\d+-T\d{2}\b|\bF\d+\s*·\s*[A-Z0-9]+\s*·\s*R\d+\s*·\s*S\d+\b|\b97[89]\d{10}\b)/g
  const nodes: React.ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = codePattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }
    nodes.push(
      <code key={`${keyPrefix}-${match.index}`} className={INLINE_CODE_CLASS}>
        {match[0]}
      </code>
    )
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }
  return nodes
}

function renderInlineSpans(line: string): React.ReactNode[] {
  const parts: React.ReactNode[] = []
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*)/g
  let lastIdx = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      parts.push(
        ...renderCodeHighlightedText(
          line.slice(lastIdx, match.index),
          `plain-${match.index}`
        )
      )
    }
    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={`${match.index}-code`} className={INLINE_CODE_CLASS}>
          {token.slice(1, -1)}
        </code>
      )
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong
          key={`${match.index}-bold`}
          className="font-semibold text-[#111827]"
        >
          {renderCodeHighlightedText(
            token.slice(2, -2),
            `bold-${match.index}`
          )}
        </strong>
      )
    }
    lastIdx = match.index + token.length
  }

  if (lastIdx < line.length) {
    parts.push(...renderCodeHighlightedText(line.slice(lastIdx), `tail-${lastIdx}`))
  }
  return parts
}

function FormattedFolioMessage({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-[#111827] sm:text-[13px]">
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim()
        if (!trimmed) {
          return <div key={idx} className="h-1" />
        }
        const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/)
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#1E3A5F]" />
              <span>{renderInlineSpans(bulletMatch[1])}</span>
            </div>
          )
        }
        return <p key={idx}>{renderInlineSpans(rawLine)}</p>
      })}
    </div>
  )
}

export function FolioChatPanel({
  portal,
  variant = 'drawer',
  onClose,
  isOpen = true,
}: FolioChatPanelProps) {
  const [messages, setMessages] = useState<FolioMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [sending, setSending] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null)

  const isPage = variant === 'page'
  const starters = STARTER_PROMPTS[portal]

  useEffect(() => {
    if (!isOpen) return
    if (messages.length === 0 && !sending && !errorMsg) return
    scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [errorMsg, isOpen, messages, sending])

  async function postFolioChat(
    accessToken: string,
    conversation: FolioMessage[]
  ): Promise<Response> {
    return fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'x-supabase-auth': accessToken,
      },
      body: JSON.stringify({
        portal,
        messages: conversation.map((m) => ({ role: m.role, text: m.text })),
      }),
    })
  }

  async function sendQuestion(promptText: string) {
    const cleanText = promptText.trim()
    if (!cleanText || sending) return

    if (!isSupabaseConfigured) {
      setErrorMsg('Supabase connection is not configured.')
      return
    }

    const supabase = getSupabaseClient()
    setErrorMsg(null)
    setSending(true)

    try {
      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession()

      const nowSec = Math.floor(Date.now() / 1000)
      const expiresSoon =
        typeof currentSession?.expires_at === 'number' &&
        currentSession.expires_at - nowSec <= 60

      let activeSession = currentSession
      let didRefresh = false

      if (!activeSession?.access_token || expiresSoon) {
        const { data: refreshed } = await supabase.auth.refreshSession()
        didRefresh = true
        if (refreshed.session?.access_token) {
          activeSession = refreshed.session
        }
      }

      if (!activeSession?.access_token) {
        setErrorMsg('You must be signed in to ask Folio.')
        return
      }

      const userMsg: FolioMessage = {
        id: `${Date.now()}-user`,
        role: 'user',
        text: cleanText,
      }

      const nextMessages = [...messages, userMsg]
      setMessages(nextMessages)
      setInputValue('')

      let response = await postFolioChat(
        activeSession.access_token,
        nextMessages
      )

      if (response.status === 401) {
        const { data: refreshed } = await supabase.auth.refreshSession()
        if (
          refreshed.session?.access_token &&
          (!didRefresh ||
            refreshed.session.access_token !== activeSession.access_token)
        ) {
          response = await postFolioChat(
            refreshed.session.access_token,
            nextMessages
          )
        }
      }

      const contentType = response.headers.get('content-type') ?? ''
      if (!contentType.includes('application/json')) {
        throw new Error(
          response.status === 404
            ? 'Folio API endpoint (/api/chat) is unavailable in static dev mode. Run with Vercel CLI or deployed hosting.'
            : `Unexpected server response (HTTP ${response.status}).`
        )
      }

      const payload = (await response.json()) as {
        reply?: string
        error?: string
      }

      if (!response.ok || !payload.reply) {
        throw new Error(
          payload.error || `Folio request failed (HTTP ${response.status}).`
        )
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-model`,
          role: 'model',
          text: payload.reply!,
        },
      ])
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to reach Folio right now. Try again shortly.'
      )
    } finally {
      setSending(false)
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault()
    void sendQuestion(inputValue)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void sendQuestion(inputValue)
    }
  }

  function handleClearConversation() {
    setMessages([])
    setErrorMsg(null)
  }

  return (
    <div
      className={cn(
        'flex flex-col bg-white',
        isPage
          ? 'overflow-hidden rounded-md border border-[#E5E7EB]'
          : 'h-full'
      )}
    >
      {/* Clean Editorial Header */}
      <div
        className={cn(
          'flex shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-white',
          isPage ? 'px-5 py-4' : 'h-14 px-4'
        )}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <BookOpenText
              className="h-4 w-4 shrink-0 text-[#1E3A5F]"
              strokeWidth={1.75}
            />
            {isPage ? (
              <h2 className="font-editorial text-2xl font-semibold text-[#111827]">
                Folio
              </h2>
            ) : (
              <span className="font-editorial text-lg font-semibold text-[#111827]">
                Folio
              </span>
            )}
            <span className="rounded border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-medium text-[#374151]">
              {portal === 'student' ? 'Student' : 'Staff'}
            </span>
          </div>
          {isPage ? (
            <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">
              {portal === 'student'
                ? 'Grounded in live ShelfSpace catalogue holdings, physical shelf codes, your active loans, holds, fines, and study table policy.'
                : 'Grounded in live 90-day library analytics, high-hold stock ratios, overdue/breach counts, and configured circulation policy.'}
            </p>
          ) : null}
        </div>

        <div className="ml-3 flex shrink-0 items-center gap-1.5">
          {messages.length > 0 ? (
            <Button
              type="button"
              variant={isPage ? 'outline' : 'ghost'}
              size="sm"
              onClick={handleClearConversation}
              disabled={sending}
              className="h-8 px-2.5 text-xs text-[#4B5563]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              Clear Conversation
            </Button>
          ) : null}
          {onClose ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close Folio drawer"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </Button>
          ) : null}
        </div>
      </div>

      {/* Chat Body (#FAF9F6 editorial reading surface) */}
      <div
        className={cn(
          'flex-1 space-y-3 overflow-y-auto bg-[#FAF9F6]',
          isPage
            ? 'min-h-[400px] max-h-[60vh] p-5 sm:p-6'
            : 'p-4'
        )}
      >
        {messages.length === 0 ? (
          <div className={cn('space-y-4', isPage ? 'mx-auto max-w-2xl py-2' : '')}>
            <div className="rounded-md border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs font-medium text-[#111827] sm:text-sm">
                ShelfSpace Grounded Assistant
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">
                {portal === 'student'
                  ? 'Ask about real-time catalogue availability, shelf locations, your active loans, holds, fines, or study table rules.'
                  : 'Ask about 90-day circulation demand, high-hold stock gaps, overdue/breach counts, or draft member reminder templates.'}
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[#6B7280]">
                Suggested Prompts
              </p>
              <div
                className={cn(
                  'grid gap-2.5',
                  isPage ? 'sm:grid-cols-3' : 'grid-cols-1'
                )}
              >
                {starters.map((item) => (
                  <button
                    key={item.prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendQuestion(item.prompt)}
                    className={cn(
                      'rounded-md border border-[#E5E7EB] bg-white text-left transition-colors hover:border-[#1E3A5F] hover:bg-[#FFFFFF]',
                      isPage ? 'flex flex-col justify-between p-3.5' : 'w-full px-3.5 py-2.5'
                    )}
                  >
                    {isPage ? (
                      <span className="tabular-mono text-[10px] font-medium uppercase tracking-wider text-[#1E3A5F]">
                        {item.label}
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        'text-xs leading-relaxed text-[#111827]',
                        isPage ? 'mt-1.5 font-medium' : ''
                      )}
                    >
                      {item.prompt}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) =>
            msg.role === 'user' ? (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-md bg-[#1E3A5F] px-3.5 py-2.5 text-xs leading-relaxed text-white sm:text-[13px]">
                  {msg.text}
                </div>
              </div>
            ) : (
              <div key={msg.id} className="flex justify-start">
                <div className="max-w-[92%] rounded-md border border-[#E5E7EB] bg-white px-4 py-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280]">
                    <BookOpenText
                      className="h-3 w-3 text-[#1E3A5F]"
                      strokeWidth={1.75}
                    />
                    <span>Folio</span>
                  </div>
                  <FormattedFolioMessage text={msg.text} />
                </div>
              </div>
            )
          )
        )}

        {sending ? (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs text-[#4B5563]">
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-[#1E3A5F]"
                strokeWidth={1.75}
              />
              <span>Reviewing live ShelfSpace records...</span>
            </div>
          </div>
        ) : null}

        {errorMsg ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              strokeWidth={1.75}
            />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <div ref={scrollAnchorRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleFormSubmit}
        className={cn(
          'shrink-0 border-t border-[#E5E7EB] bg-white',
          isPage ? 'px-5 py-4' : 'p-3'
        )}
      >
        <div className="flex items-end gap-2">
          <Textarea
            rows={2}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              portal === 'student'
                ? 'Ask about books, shelves, loans, or study tables...'
                : 'Ask about demand ratios, inventory, or member notices...'
            }
            disabled={sending}
            className="min-h-[56px] resize-none text-xs sm:text-[13px]"
          />
          <Button
            type="submit"
            size="icon"
            disabled={sending || !inputValue.trim()}
            aria-label="Send message to Folio"
            className="h-10 w-10 shrink-0"
          >
            <Send className="h-4 w-4" strokeWidth={1.75} />
          </Button>
        </div>
        {isPage ? (
          <p className="mt-2 text-[11px] text-[#6B7280]">
            Answers are strictly grounded in current ShelfSpace database records. Press{' '}
            <code className={INLINE_CODE_CLASS}>Enter</code> to send or{' '}
            <code className={INLINE_CODE_CLASS}>Shift+Enter</code> for a new line.
          </p>
        ) : null}
      </form>
    </div>
  )
}
