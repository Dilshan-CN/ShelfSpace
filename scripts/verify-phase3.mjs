/**
 * Phase 3 Live Verification Script
 * Verifies:
 * 1. All seeded shelves have valid map_floor_id, map_x, and map_y coordinates
 * 2. Librarian resolve_copy_by_token RPC works with qr_token AND accession_number
 * 3. Unknown identifier returns null safely without stack traces
 * 4. Student calling resolve_copy_by_token is rejected by permission guard
 *
 * Usage (PowerShell):
 *   $env:STUDENT_EMAIL="student.demo@shelfspace.local"
 *   $env:STUDENT_PASSWORD="..."
 *   $env:LIBRARIAN_EMAIL="librarian.demo@shelfspace.local"
 *   $env:LIBRARIAN_PASSWORD="..."
 *   node scripts/verify-phase3.mjs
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

  // 1. All seeded shelves have valid map_floor_id, map_x, and map_y
  const shelvesRes = await student.client
    .from('shelves')
    .select('id, display_label, map_floor_id, map_x, map_y')
    .eq('active', true)

  assert(
    !shelvesRes.error && (shelvesRes.data?.length ?? 0) >= 8,
    'Active shelves are readable and seeded',
    shelvesRes.error ?? shelvesRes
  )

  const missingCoords = (shelvesRes.data ?? []).filter(
    (s) => !s.map_floor_id || s.map_x === null || s.map_y === null
  )
  assert(
    missingCoords.length === 0,
    'All seeded active shelves have valid map_floor_id, map_x, and map_y',
    { missingCoords }
  )

  // 2. Fetch a real physical copy with shelf assignment
  const copyRes = await librarian.client
    .from('book_copies')
    .select('id, accession_number, qr_token, shelf_id')
    .not('shelf_id', 'is', null)
    .order('accession_number', { ascending: true })
    .limit(1)
    .single()

  assert(
    !copyRes.error && Boolean(copyRes.data),
    'Librarian reads a physical copy with qr_token and shelf_id',
    copyRes.error ?? copyRes
  )

  const sampleCopy = copyRes.data

  // 3. Librarian resolves copy by opaque qr_token
  const byToken = await librarian.client.rpc('resolve_copy_by_token', {
    p_identifier: sampleCopy.qr_token,
  })
  assert(
    !byToken.error &&
      byToken.data?.copy?.id === sampleCopy.id &&
      byToken.data?.copy?.accession_number === sampleCopy.accession_number &&
      Boolean(byToken.data?.book?.title) &&
      Boolean(byToken.data?.shelf?.display_label),
    'Librarian resolves copy + book + shelf via opaque qr_token',
    byToken.error ?? byToken
  )

  // 4. Librarian resolves same copy by lowercase accession_number
  const byAccession = await librarian.client.rpc('resolve_copy_by_token', {
    p_identifier: sampleCopy.accession_number.toLowerCase(),
  })
  assert(
    !byAccession.error &&
      byAccession.data?.copy?.id === sampleCopy.id &&
      byAccession.data?.copy?.qr_token === sampleCopy.qr_token,
    'Librarian resolves copy via normalized accession_number',
    byAccession.error ?? byAccession
  )

  // 5. Unknown token returns null safely without error
  const unknownRes = await librarian.client.rpc('resolve_copy_by_token', {
    p_identifier: 'NON-EXISTENT-QR-TOKEN-99999',
  })
  assert(
    !unknownRes.error && unknownRes.data === null,
    'Unknown token returns null cleanly with no database error',
    unknownRes.error ?? unknownRes
  )

  // 6. Student calling resolve_copy_by_token is rejected
  const studentAttempt = await student.client.rpc('resolve_copy_by_token', {
    p_identifier: sampleCopy.qr_token,
  })
  assert(
    Boolean(studentAttempt.error),
    'Student calling resolve_copy_by_token is rejected cleanly',
    studentAttempt
  )

  console.log('\nAll Phase 3 Smart Shelf & QR circulation assertions passed.')
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
