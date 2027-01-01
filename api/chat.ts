import type { IncomingMessage, ServerResponse } from 'node:http'
import { createClient } from '@supabase/supabase-js'

type ChatRole = 'user' | 'model'
type PortalKind = 'student' | 'librarian'

interface ChatMessageInput {
  role: ChatRole
  text: string
}

interface NodeRequestWithBody extends IncomingMessage {
  body?: unknown
}

type HeadersLike =
  | IncomingMessage['headers']
  | { get?: (name: string) => string | null }

let cachedWorkingGeminiModel: string | null = null

function readHeaderValue(
  headers: HeadersLike | undefined,
  headerName: string
): string {
  if (!headers) return ''
  const maybeWebHeaders = headers as { get?: (name: string) => string | null }
  if (typeof maybeWebHeaders.get === 'function') {
    return (maybeWebHeaders.get(headerName) ?? '').trim()
  }

  const record = headers as Record<string, string | string[] | undefined>
  const targetLower = headerName.toLowerCase()
  for (const [key, val] of Object.entries(record)) {
    if (key.toLowerCase() === targetLower && val !== undefined) {
      const first = Array.isArray(val) ? val[0] : val
      return typeof first === 'string' ? first.trim() : ''
    }
  }
  return ''
}

function extractBearerToken(headers: HeadersLike | undefined): string {
  const raw =
    readHeaderValue(headers, 'authorization') ||
    readHeaderValue(headers, 'x-supabase-auth')
  if (!raw) return ''
  const stripped = raw.replace(/^Bearer\s+/i, '').trim()
  if (
    !stripped ||
    stripped.toLowerCase() === 'null' ||
    stripped.toLowerCase() === 'undefined'
  ) {
    return ''
  }
  return stripped
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: Record<string, unknown>
) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req: NodeRequestWithBody): Promise<unknown> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      return JSON.parse(req.body)
    }
    return req.body
  }

  const chunks: Buffer[] = []
  let totalBytes = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    totalBytes += buf.length
    if (totalBytes > 128 * 1024) {
      throw new Error('Request payload too large')
    }
    chunks.push(buf)
  }

  if (chunks.length === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function sanitizeMessages(raw: unknown): ChatMessageInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null
  const recent = raw.slice(-12)
  const cleaned: ChatMessageInput[] = []

  for (const item of recent) {
    if (!item || typeof item !== 'object') return null
    const role = (item as { role?: unknown }).role
    const text = (item as { text?: unknown }).text
    if (role !== 'user' && role !== 'model') return null
    if (typeof text !== 'string') return null
    const trimmed = text.trim()
    if (!trimmed) return null
    cleaned.push({ role, text: trimmed.slice(0, 4000) })
  }

  if (cleaned.length === 0 || cleaned[cleaned.length - 1].role !== 'user') {
    return null
  }
  return cleaned
}

export default async function handler(
  req: NodeRequestWithBody,
  res: ServerResponse
) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    sendJson(res, 405, { error: 'Method not allowed. Use POST.' })
    return
  }

  const geminiApiKey = process.env.GEMINI_API_KEY?.trim()
  if (!geminiApiKey) {
    sendJson(res, 503, {
      error:
        'Folio AI assistant is not configured on the server. Set GEMINI_API_KEY in Vercel environment variables.',
    })
    return
  }

  const supabaseUrl = (
    process.env.VITE_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    ''
  ).replace(/\/+$/, '')
  const supabaseAnonKey =
    process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    ''

  if (!supabaseUrl || !supabaseAnonKey) {
    sendJson(res, 503, {
      error: 'Supabase environment configuration is incomplete on the server.',
    })
    return
  }

  const token = extractBearerToken(req.headers as unknown as HeadersLike)

  if (!token) {
    console.error('[api/chat] Missing Bearer token')
    sendJson(res, 401, {
      error: 'Missing authentication token. Please sign in again.',
    })
    return
  }

  let parsedBody: unknown
  try {
    parsedBody = await readJsonBody(req)
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON request body.' })
    return
  }

  if (!parsedBody || typeof parsedBody !== 'object') {
    sendJson(res, 400, { error: 'Request body must be a JSON object.' })
    return
  }

  const rawPortal = (parsedBody as { portal?: unknown }).portal
  if (rawPortal !== 'student' && rawPortal !== 'librarian') {
    sendJson(res, 400, { error: 'Invalid portal. Expected student or librarian.' })
    return
  }
  const portal: PortalKind = rawPortal

  const messages = sanitizeMessages(
    (parsedBody as { messages?: unknown }).messages
  )
  if (!messages) {
    sendJson(res, 400, {
      error: 'Messages must be a non-empty conversation ending with a user turn.',
    })
    return
  }

  // Create strictly user-scoped Supabase client enforcing PostgreSQL RLS
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  })

  const { data: userData, error: userErr } = await supabase.auth.getUser(token)
  if (userErr || !userData.user) {
    console.error(
      '[api/chat] Supabase auth.getUser failed:',
      userErr?.message ?? 'No user returned for Bearer token'
    )
    sendJson(res, 401, { error: 'Invalid or expired authentication session.' })
    return
  }

  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select('id, full_name, member_code, role, status')
    .eq('id', userData.user.id)
    .maybeSingle()

  if (profileErr || !profile) {
    sendJson(res, 403, { error: 'Unable to verify member library profile.' })
    return
  }

  if (profile.status !== 'active') {
    sendJson(res, 403, {
      error: `Account is currently ${profile.status}. Active library status required.`,
    })
    return
  }

  const userRole = String(profile.role)
  if (
    portal === 'librarian' &&
    userRole !== 'librarian' &&
    userRole !== 'admin'
  ) {
    sendJson(res, 403, {
      error: 'Permission denied: staff assistant requires librarian or admin role.',
    })
    return
  }

  // Build strictly scoped grounded context via caller's RLS permissions
  let groundedContext: Record<string, unknown>

  try {
    if (portal === 'student') {
      const [
        catalogueRes,
        shelvesRes,
        settingsRes,
        loansRes,
        reservationsRes,
        finesRes,
        seatsRes,
        seatBookingsRes,
      ] = await Promise.all([
        supabase
          .from('book_catalogue_summary')
          .select(
            'title, author_names_text, category_name, available_copies, total_copies, tags'
          )
          .is('archived_at', null)
          .order('title', { ascending: true })
          .limit(80),
        supabase
          .from('shelves')
          .select('display_label, floor_label, section_name, rack_code, shelf_code')
          .eq('active', true)
          .order('display_label', { ascending: true }),
        supabase
          .from('library_settings')
          .select(
            'library_name, timezone, max_active_loans, loan_duration_days, max_renewals, renewal_extension_days, grace_period_days, fine_per_day_paise, fine_cap_paise, max_unpaid_fine_paise, reservation_pickup_hours, reservation_enabled, seat_booking_enabled'
          )
          .eq('singleton_key', true)
          .maybeSingle(),
        supabase
          .from('loans')
          .select(
            'issued_at, due_at, renewal_count, status, copy:book_copies(accession_number, book:books(title))'
          )
          .eq('borrower_id', profile.id)
          .eq('status', 'active')
          .order('due_at', { ascending: true }),
        supabase.rpc('get_my_reservation_positions'),
        supabase
          .from('fines')
          .select('amount_paise, reason, status, assessed_at')
          .eq('member_id', profile.id)
          .eq('status', 'unpaid'),
        supabase
          .from('seats')
          .select(
            'seat_code, table_mode, capacity, status, area:seat_areas(floor_label, name)'
          )
          .order('seat_code', { ascending: true }),
        supabase
          .from('seat_bookings')
          .select(
            'starts_at, ends_at, purpose_category, purpose_details, status, breach_reason, seat:seats(seat_code)'
          )
          .eq('student_id', profile.id)
          .in('status', ['reserved', 'checked_in', 'breached'])
          .order('starts_at', { ascending: false })
          .limit(10),
      ])

      const firstErr =
        catalogueRes.error ||
        shelvesRes.error ||
        settingsRes.error ||
        loansRes.error ||
        reservationsRes.error ||
        finesRes.error ||
        seatsRes.error ||
        seatBookingsRes.error

      if (firstErr) {
        sendJson(res, 500, {
          error: 'Unable to query student library context from Supabase.',
        })
        return
      }

      groundedContext = {
        current_timestamp_utc: new Date().toISOString(),
        student: {
          full_name: profile.full_name,
          member_code: profile.member_code,
        },
        library_settings: settingsRes.data,
        study_table_policy: {
          reservable_tables: 'F1-T01, F1-T02, F2-T01, F2-T02 (strictly for Project, Research, or Hackathon work)',
          walk_in_tables: 'F1-T03, F1-T04, F2-T03, F2-T04 (open walk-in quiet study only, not reservable)',
          rules:
            'Must select Project/Research/Hackathon purpose, state topic/team, and accept disclaimer warning that fake bookings or misuse incur formal warning and/or monetary fine. Bookings last 30 mins to 4 hours and require QR check-in within 15 mins of start.',
          tables: seatsRes.data ?? [],
        },
        catalogue_books: catalogueRes.data ?? [],
        active_shelves: shelvesRes.data ?? [],
        my_active_loans: loansRes.data ?? [],
        my_active_reservations: reservationsRes.data ?? [],
        my_unpaid_fines: finesRes.data ?? [],
        my_study_table_bookings: seatBookingsRes.data ?? [],
      }
    } else {
      const nowIso = new Date().toISOString()
      const [
        analyticsRes,
        settingsRes,
        activeHoldsRes,
        overdueLoansRes,
        activeSeatBookingsRes,
        breachedSeatBookingsRes,
      ] = await Promise.all([
        supabase.rpc('get_library_analytics', { p_days: 90 }),
        supabase
          .from('library_settings')
          .select(
            'library_name, timezone, max_active_loans, loan_duration_days, max_renewals, renewal_extension_days, grace_period_days, fine_per_day_paise, fine_cap_paise, max_unpaid_fine_paise, reservation_pickup_hours, reservation_enabled, seat_booking_enabled'
          )
          .eq('singleton_key', true)
          .maybeSingle(),
        supabase
          .from('reservations')
          .select('*', { count: 'exact', head: true })
          .in('status', ['queued', 'ready']),
        supabase
          .from('loans')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'active')
          .lt('due_at', nowIso),
        supabase
          .from('seat_bookings')
          .select('*', { count: 'exact', head: true })
          .in('status', ['reserved', 'checked_in']),
        supabase
          .from('seat_bookings')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'breached'),
      ])

      const firstErr =
        analyticsRes.error ||
        settingsRes.error ||
        activeHoldsRes.error ||
        overdueLoansRes.error ||
        activeSeatBookingsRes.error ||
        breachedSeatBookingsRes.error

      if (firstErr) {
        sendJson(res, 500, {
          error: 'Unable to load librarian analytics context from Supabase.',
        })
        return
      }

      groundedContext = {
        current_timestamp_utc: nowIso,
        staff_role: userRole,
        library_settings: settingsRes.data,
        analytics_90d: analyticsRes.data,
        operational_counts: {
          active_holds_count: activeHoldsRes.count ?? 0,
          overdue_loans_count: overdueLoansRes.count ?? 0,
          active_study_table_bookings: activeSeatBookingsRes.count ?? 0,
          breached_study_table_bookings: breachedSeatBookingsRes.count ?? 0,
        },
        study_table_policy: {
          reservable_tables: 'T01 and T02 per floor (Project, Research, Hackathon only)',
          walk_in_tables: 'T03 and T04 per floor (open walk-in only)',
          enforcement:
            'Staff can check in teams, expire no-shows past 15 mins, or flag fake bookings with formal warning and INR fine.',
        },
      }
    }
  } catch {
    sendJson(res, 500, {
      error: 'Unexpected server error while gathering library records.',
    })
    return
  }

  const systemPrompt = [
    'You are Folio, the grounded campus library assistant for ShelfSpace.',
    `Active Portal: ${portal === 'student' ? 'Student Portal' : 'Librarian & Staff Portal'}.`,
    'STRICT GROUNDING RULES:',
    '1. Answer strictly from the LIVE_LIBRARY_DATA JSON supplied below. NEVER invent book titles, authors, ISBNs, accession numbers, shelf labels, copy counts, dates, or policy rules.',
    '2. If a requested book, count, or fact does not appear in LIVE_LIBRARY_DATA, state clearly that it is not found in the current records.',
    '3. Keep answers concise, clear, practical, and free of emojis or promotional fluff.',
    '4. Format monetary values cleanly in INR (convert integer paise by dividing by 100, e.g., 500 paise = INR 5.00). Preserve exact monospace shelf labels (e.g., F2 · CS · R01 · S01) and table codes (e.g., F2-T01) when citing them.',
    portal === 'student'
      ? '5. Focus on helping the signed-in student discover available books, understand shelf locations, review their own active loans/holds/fines, plan reading lists, and follow library and study-table rules. Never fabricate or speculate on other students.'
      : '5. Focus on helping active library staff analyze stock planning & high-demand ratios, inspect circulation/overdue/breach counts, interpret policy settings, and draft polite institutional notices (using placeholders like [Member Name] and [Title] when drafting templates). Never expose individual student PII.',
    '',
    'LIVE_LIBRARY_DATA (JSON):',
    JSON.stringify(groundedContext),
  ].join('\n')

  const configuredModel = process.env.GEMINI_MODEL?.trim()
  const candidateModels = Array.from(
    new Set(
      [
        cachedWorkingGeminiModel,
        configuredModel,
        'gemini-2.5-flash',
        'gemini-3.5-flash-lite',
        'gemini-flash-latest',
      ].filter((model): model is string => Boolean(model))
    )
  )

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 20000)

  try {
    let geminiRes: Response | null = null
    let usedModel = candidateModels[0]

    for (let i = 0; i < candidateModels.length; i++) {
      usedModel = candidateModels[i]
      const resCandidate = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(usedModel)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiApiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemPrompt }],
            },
            contents: messages.map((m) => ({
              role: m.role,
              parts: [{ text: m.text }],
            })),
            generationConfig: {
              temperature: 0.25,
              maxOutputTokens: 900,
            },
          }),
          signal: controller.signal,
        }
      )

      geminiRes = resCandidate
      if (resCandidate.status === 404 && i < candidateModels.length - 1) {
        continue
      }
      break
    }

    if (!geminiRes) {
      sendJson(res, 502, {
        error: 'Unable to reach Folio AI service right now. Please try again shortly.',
      })
      return
    }

    if (geminiRes.status === 429) {
      sendJson(res, 429, {
        error: 'Folio rate limit reached. Please wait a few seconds and try again.',
      })
      return
    }

    if (!geminiRes.ok) {
      sendJson(res, geminiRes.status >= 500 ? 502 : 400, {
        error: `Folio AI upstream returned HTTP ${geminiRes.status}. Please try again shortly.`,
      })
      return
    }

    cachedWorkingGeminiModel = usedModel

    const geminiJson = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> }
        finishReason?: string
      }>
      promptFeedback?: { blockReason?: string }
    }

    const parts = geminiJson.candidates?.[0]?.content?.parts ?? []
    const reply = parts
      .map((p) => (typeof p.text === 'string' ? p.text : ''))
      .join('')
      .trim()

    if (!reply) {
      const reason =
        geminiJson.promptFeedback?.blockReason ??
        geminiJson.candidates?.[0]?.finishReason ??
        'empty response'
      sendJson(res, 502, {
        error: `Folio could not generate an answer (${reason}). Rephrase your question and try again.`,
      })
      return
    }

    sendJson(res, 200, { reply })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      sendJson(res, 504, {
        error: 'Folio request timed out. Please try a shorter question.',
      })
      return
    }
    sendJson(res, 502, {
      error: 'Unable to reach Folio AI service right now. Please try again shortly.',
    })
  } finally {
    clearTimeout(timeoutId)
  }
}
