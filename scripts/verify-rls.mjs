/**
 * Phase 1 Live RLS Verification Script
 * Verifies RLS isolation using real authenticated Supabase JWTs
 * (student JWT vs librarian JWT vs admin JWT) instead of the SQL Editor.
 *
 * Usage (PowerShell):
 *   $env:STUDENT_EMAIL="student.demo@shelfspace.local"
 *   $env:STUDENT_PASSWORD="..."
 *   $env:LIBRARIAN_EMAIL="librarian.demo@shelfspace.local"
 *   $env:LIBRARIAN_PASSWORD="..."
 *   $env:ADMIN_EMAIL="admin.demo@shelfspace.local"
 *   $env:ADMIN_PASSWORD="..."
 *   node scripts/verify-rls.mjs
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
  console.error('BLOCKER: Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in environment or .env.local')
  process.exit(2)
}

const studentEmail = process.env.STUDENT_EMAIL
const studentPassword = process.env.STUDENT_PASSWORD
const librarianEmail = process.env.LIBRARIAN_EMAIL
const librarianPassword = process.env.LIBRARIAN_PASSWORD
const adminEmail = process.env.ADMIN_EMAIL
const adminPassword = process.env.ADMIN_PASSWORD

if (!studentEmail || !studentPassword || !librarianEmail || !librarianPassword) {
  console.error('BLOCKER: Provide STUDENT_EMAIL, STUDENT_PASSWORD, LIBRARIAN_EMAIL, and LIBRARIAN_PASSWORD env vars.')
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
  const anon = makeClient()
  const student = await signInAs(studentEmail, studentPassword)
  const librarian = await signInAs(librarianEmail, librarianPassword)
  const admin =
    adminEmail && adminPassword ? await signInAs(adminEmail, adminPassword) : null

  // 1. Anon cannot read profiles or audit_logs
  const anonProfiles = await anon.from('profiles').select('id')
  assert(
    Boolean(anonProfiles.error) || (anonProfiles.data?.length ?? 0) === 0,
    'Unauthenticated client cannot list profiles',
    anonProfiles
  )

  // 2. Student reads own profile only (no recursion error!)
  const studentProfiles = await student.client.from('profiles').select('id, role, status')
  assert(
    !studentProfiles.error,
    'Student can read own profile without RLS recursion',
    studentProfiles.error
  )
  assert(
    (studentProfiles.data?.length ?? 0) === 1 &&
      studentProfiles.data[0].id === student.user.id,
    'Student sees strictly their own profile row',
    { data: studentProfiles.data, expectedUserId: student.user.id }
  )

  // 3. Student cannot escalate role
  const roleEscalation = await student.client
    .from('profiles')
    .update({ role: 'admin' })
    .eq('id', student.user.id)
    .select('id, role')
  assert(
    Boolean(roleEscalation.error),
    'Student attempt to update own role is rejected by trigger/RLS',
    roleEscalation
  )

  // 4. Student cannot read audit_logs or insert books
  const studentAudit = await student.client.from('audit_logs').select('id')
  assert(
    Boolean(studentAudit.error) || (studentAudit.data?.length ?? 0) === 0,
    'Student cannot read audit_logs',
    studentAudit
  )

  const studentInsertBook = await student.client
    .from('books')
    .insert({ title: 'Unauthorized Insert Test' })
    .select('id')
  assert(
    Boolean(studentInsertBook.error),
    'Student cannot insert into books',
    studentInsertBook
  )

  // 5. Student cannot read another user's reading lists or loans
  const studentReadingLists = await student.client.from('reading_lists').select('id, owner_id')
  assert(
    !studentReadingLists.error &&
      (studentReadingLists.data ?? []).every((r) => r.owner_id === student.user.id),
    'Student sees only own reading_lists',
    studentReadingLists.error ?? { data: studentReadingLists.data }
  )

  // 6. Librarian can view profiles & shelves & categories
  const libProfiles = await librarian.client.from('profiles').select('id, role')
  assert(
    !libProfiles.error && (libProfiles.data?.length ?? 0) >= 2,
    'Librarian JWT can read member profiles for circulation',
    libProfiles.error ?? { rowCount: libProfiles.data?.length ?? 0, data: libProfiles.data }
  )

  const libShelves = await librarian.client.from('shelves').select('id, display_label')
  assert(
    !libShelves.error,
    'Librarian JWT can read shelves',
    libShelves.error
  )

  // 7. Librarian cannot escalate own role or alter library_settings
  const libRoleEscalation = await librarian.client
    .from('profiles')
    .update({ role: 'admin' })
    .eq('id', librarian.user.id)
    .select('id, role')
  assert(
    Boolean(libRoleEscalation.error),
    'Librarian cannot self-promote to admin',
    libRoleEscalation
  )

  const libUpdateSettings = await librarian.client
    .from('library_settings')
    .update({ max_active_loans: 99 })
    .eq('singleton_key', true)
    .select('id')
  assert(
    Boolean(libUpdateSettings.error) || (libUpdateSettings.data?.length ?? 0) === 0,
    'Librarian cannot update library_settings (admin-only)',
    libUpdateSettings
  )

  // 8. Admin check if credentials supplied
  if (admin) {
    const adminSettings = await admin.client
      .from('library_settings')
      .select('id, grace_period_days, max_unpaid_fine_paise')
      .eq('singleton_key', true)
      .single()
    assert(
      !adminSettings.error &&
        adminSettings.data.grace_period_days !== undefined &&
        adminSettings.data.max_unpaid_fine_paise !== undefined,
      'Admin JWT reads library_settings with Phase 1 patch columns',
      adminSettings.error ?? { data: adminSettings.data }
    )
  }

  console.log('\nAll Phase 1 RLS assertions passed.')
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
