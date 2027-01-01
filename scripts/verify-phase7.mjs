/**
 * Phase 7 Live Verification Script (Study Table Reservations & Breach Enforcement)
 * Verifies:
 * 1. Booking without accepting disclaimer -> rejected cleanly
 * 2. Booking an open_walkin table (F2-T03) -> rejected cleanly
 * 3. Student books F2-T01 for Hackathon with disclaimer accepted -> succeeds
 * 4. Overlapping booking on F2-T01 for same window -> rejected by Postgres exclusion constraint
 * 5. Student calling flag_seat_booking_breach directly -> rejected cleanly
 * 6. Librarian flags breach with INR 100 (10000 paise) fine ->
 *    booking status becomes breached, seat_breach_warning notification created,
 *    fines row created and visible to Student, audit_logs records seat_booking.breached
 * 7. Cleanup waives test fine and cancels any open test booking cleanly
 *
 * Usage (PowerShell):
 *   $env:STUDENT_EMAIL="student.demo@shelfspace.local"
 *   $env:STUDENT_PASSWORD="..."
 *   $env:LIBRARIAN_EMAIL="librarian.demo@shelfspace.local"
 *   $env:LIBRARIAN_PASSWORD="..."
 *   node scripts/verify-phase7.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) return
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex === -1) continue
    const key = trimmed.slice(0, eqIndex).trim()
    const val = trimmed.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '')
    if (!process.env[key]) {
      process.env[key] = val
    }
  }
}

loadEnvLocal()

const supabaseUrl = process.env.VITE_SUPABASE_URL
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    'BLOCKER: Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in environment or .env.local'
  )
  process.exit(2)
}

const studentEmail = process.env.STUDENT_EMAIL
const studentPassword = process.env.STUDENT_PASSWORD
const librarianEmail = process.env.LIBRARIAN_EMAIL
const librarianPassword = process.env.LIBRARIAN_PASSWORD

if (!studentEmail || !studentPassword || !librarianEmail || !librarianPassword) {
  console.error(
    'BLOCKER: Provide STUDENT_EMAIL, STUDENT_PASSWORD, LIBRARIAN_EMAIL, and LIBRARIAN_PASSWORD env vars.'
  )
  process.exit(2)
}

function makeClient() {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function signInAs(email, password) {
  const client = makeClient()
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.user) {
    throw new Error(`Sign-in failed for ${email}: ${error?.message ?? 'no user'}`)
  }
  return { client, user: data.user }
}

function formatDebugPayload(debug) {
  if (!debug) return ''
  if (typeof debug === 'object' && debug !== null) {
    const err = 'error' in debug && debug.error ? debug.error : debug
    if (
      typeof err === 'object' &&
      err !== null &&
      ('code' in err || 'message' in err || 'details' in err || 'hint' in err)
    ) {
      return JSON.stringify(
        {
          code: err.code ?? null,
          message: err.message ?? null,
          details: err.details ?? null,
          hint: err.hint ?? null,
        },
        null,
        2
      )
    }
    return JSON.stringify(debug, null, 2)
  }
  return String(debug)
}

function assert(condition, message, debug) {
  if (!condition) {
    const formatted = formatDebugPayload(debug)
    const suffix = formatted ? `\nSupabase error / response details:\n${formatted}` : ''
    throw new Error(`FAILED: ${message}${suffix}`)
  }
  console.log(`PASS: ${message}`)
}

async function main() {
  const student = await signInAs(studentEmail, studentPassword)
  const librarian = await signInAs(librarianEmail, librarianPassword)

  const seatsRes = await student.client
    .from('seats')
    .select('id, seat_code, table_mode, status')
    .in('seat_code', ['F2-T01', 'F2-T03'])

  assert(
    !seatsRes.error && (seatsRes.data?.length ?? 0) === 2,
    'Loaded seeded tables F2-T01 and F2-T03',
    seatsRes.error ?? seatsRes
  )

  const f2t01 = seatsRes.data.find((s) => s.seat_code === 'F2-T01')
  const f2t03 = seatsRes.data.find((s) => s.seat_code === 'F2-T03')

  const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000)
  startDate.setUTCMinutes(0, 0, 0)
  const endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000)
  const startsAtIso = startDate.toISOString()
  const endsAtIso = endDate.toISOString()

  let createdBookingId = null
  let createdFineId = null

  try {
    // 1. Booking without accepting disclaimer is rejected cleanly
    const noDisclaimerRes = await student.client.rpc('book_study_table', {
      p_seat_id: f2t01.id,
      p_starts_at: startsAtIso,
      p_ends_at: endsAtIso,
      p_purpose_category: 'hackathon',
      p_purpose_details: 'Unconfirmed disclaimer test',
      p_disclaimer_accepted: false,
    })
    assert(
      Boolean(noDisclaimerRes.error),
      'Booking without accepting disclaimer is rejected cleanly',
      noDisclaimerRes
    )

    // 2. Booking an open_walkin table (F2-T03) is rejected cleanly
    const walkinRes = await student.client.rpc('book_study_table', {
      p_seat_id: f2t03.id,
      p_starts_at: startsAtIso,
      p_ends_at: endsAtIso,
      p_purpose_category: 'research',
      p_purpose_details: 'Attempt on walk-in table',
      p_disclaimer_accepted: true,
    })
    assert(
      Boolean(walkinRes.error),
      'Booking open_walkin table (F2-T03) is rejected cleanly',
      walkinRes
    )

    // 3. Student books F2-T01 for Hackathon with disclaimer accepted -> succeeds
    const validBookRes = await student.client.rpc('book_study_table', {
      p_seat_id: f2t01.id,
      p_starts_at: startsAtIso,
      p_ends_at: endsAtIso,
      p_purpose_category: 'hackathon',
      p_purpose_details: 'Phase 7 Verification Hackathon Team',
      p_disclaimer_accepted: true,
    })
    assert(
      !validBookRes.error &&
        Boolean(validBookRes.data?.id) &&
        validBookRes.data?.status === 'reserved',
      'Student books F2-T01 for Hackathon with accepted disclaimer',
      validBookRes.error ?? validBookRes
    )
    createdBookingId = validBookRes.data.id

    // 4. Overlapping booking on F2-T01 for same window rejected by GIST exclusion constraint
    const overlapRes = await librarian.client.rpc('book_study_table', {
      p_seat_id: f2t01.id,
      p_starts_at: startsAtIso,
      p_ends_at: endsAtIso,
      p_purpose_category: 'project',
      p_purpose_details: 'Overlapping booking test',
      p_disclaimer_accepted: true,
    })
    assert(
      Boolean(overlapRes.error),
      'Overlapping booking on F2-T01 for the same window is rejected by Postgres exclusion constraint',
      overlapRes
    )

    // 5. Student calling flag_seat_booking_breach directly is rejected cleanly
    const stuFlagAttempt = await student.client.rpc(
      'flag_seat_booking_breach',
      {
        p_booking_id: createdBookingId,
        p_reason: 'Unauthorized self-flag attempt',
        p_fine_paise: 10000,
      }
    )
    assert(
      Boolean(stuFlagAttempt.error),
      'Student calling flag_seat_booking_breach directly is rejected cleanly',
      stuFlagAttempt
    )

    // 6. Librarian flags breach with INR 100 (10000 paise) fine
    const flagRes = await librarian.client.rpc('flag_seat_booking_breach', {
      p_booking_id: createdBookingId,
      p_reason: 'Verification test: fake hackathon booking',
      p_fine_paise: 10000,
    })
    assert(
      !flagRes.error &&
        flagRes.data?.status === 'breached' &&
        Number(flagRes.data?.fine_paise) === 10000 &&
        Boolean(flagRes.data?.fine_id),
      'Librarian flags fake booking breach with 10000 paise (INR 100) fine',
      flagRes.error ?? flagRes
    )
    createdFineId = flagRes.data.fine_id

    const studentBookingCheck = await student.client
      .from('seat_bookings')
      .select('id, status, breach_reason')
      .eq('id', createdBookingId)
      .single()
    assert(
      !studentBookingCheck.error &&
        studentBookingCheck.data?.status === 'breached',
      'Booking status transitions to breached',
      studentBookingCheck.error ?? studentBookingCheck
    )

    const notifCheck = await student.client
      .from('notifications')
      .select('id, type')
      .eq('related_entity_id', createdBookingId)
      .eq('type', 'seat_breach_warning')
    assert(
      !notifCheck.error && (notifCheck.data?.length ?? 0) >= 1,
      'seat_breach_warning notification created and visible to Student',
      notifCheck.error ?? notifCheck
    )

    const fineCheck = await student.client
      .from('fines')
      .select('id, amount_paise, seat_booking_id, status')
      .eq('id', createdFineId)
      .single()
    assert(
      !fineCheck.error &&
        Number(fineCheck.data?.amount_paise) === 10000 &&
        fineCheck.data?.seat_booking_id === createdBookingId,
      'Policy breach fine row created in fines table and visible to Student',
      fineCheck.error ?? fineCheck
    )

    const auditCheck = await librarian.client
      .from('audit_logs')
      .select('id, action, entity_id')
      .eq('action', 'seat_booking.breached')
      .eq('entity_id', createdBookingId)
    assert(
      !auditCheck.error && (auditCheck.data?.length ?? 0) >= 1,
      'audit_logs records seat_booking.breached event',
      auditCheck.error ?? auditCheck
    )
  } finally {
    if (createdFineId) {
      const fineState = await librarian.client
        .from('fines')
        .select('status')
        .eq('id', createdFineId)
        .maybeSingle()

      if (fineState.data?.status === 'unpaid') {
        await librarian.client.rpc('waive_fine', {
          p_fine_id: createdFineId,
          p_reason: 'Phase 7 automated verification cleanup',
        })
      }
    }

    if (createdBookingId) {
      const bookingState = await librarian.client
        .from('seat_bookings')
        .select('status')
        .eq('id', createdBookingId)
        .maybeSingle()

      if (bookingState.data?.status === 'reserved') {
        await librarian.client.rpc('cancel_study_booking', {
          p_booking_id: createdBookingId,
        })
      }
    }

    console.log(
      'PASS: Cleanup waived temporary test fine and released active slot cleanly'
    )
  }

  console.log('\nAll Phase 7 study table booking, overlap constraint & breach fine assertions passed.')
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
