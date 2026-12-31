/**
 * Phase 5 Live Verification Script
 * Verifies:
 * 1. Librarian calls get_library_analytics(90) -> summary.total_titles >= 14, total_copies >= 30, valid arrays
 * 2. Student calling get_library_analytics(90) -> rejected cleanly
 * 3. Student creates a reading list, adds a book, marks completed with a note -> persists;
 *    Librarian JWT cannot read Student's private reading list (RLS isolation confirmed)
 * 4. Student saves Cloud Computing in profiles.interest_category_ids ->
 *    get_student_recommendations returns Cloud Computing book(s) with matching reason
 * 5. Cleanup deletes test reading list and restores interest_category_ids cleanly
 *
 * Usage (PowerShell):
 *   $env:STUDENT_EMAIL="student.demo@shelfspace.local"
 *   $env:STUDENT_PASSWORD="..."
 *   $env:LIBRARIAN_EMAIL="librarian.demo@shelfspace.local"
 *   $env:LIBRARIAN_PASSWORD="..."
 *   node scripts/verify-phase5.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

const SAMPLE_BOOK_ID = '20000000-0000-4000-8000-000000000001'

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

  const profileBefore = await student.client
    .from('profiles')
    .select('interest_category_ids')
    .eq('id', student.user.id)
    .single()

  assert(
    !profileBefore.error,
    'Read student baseline interest_category_ids',
    profileBefore.error ?? profileBefore
  )
  const originalInterests = profileBefore.data.interest_category_ids ?? []
  let createdListId = null

  try {
    // 1. Librarian calls get_library_analytics(90)
    const analyticsRes = await librarian.client.rpc('get_library_analytics', {
      p_days: 90,
    })
    assert(
      !analyticsRes.error &&
        Number(analyticsRes.data?.summary?.total_titles ?? 0) >= 14 &&
        Number(analyticsRes.data?.summary?.total_copies ?? 0) >= 30 &&
        Array.isArray(analyticsRes.data?.monthly_trend) &&
        Array.isArray(analyticsRes.data?.category_demand) &&
        Array.isArray(analyticsRes.data?.least_circulated) &&
        Array.isArray(analyticsRes.data?.most_borrowed) &&
        Array.isArray(analyticsRes.data?.high_demand_ratios),
      'Librarian calls get_library_analytics(90) returning real >=14 titles, >=30 copies, and valid arrays',
      analyticsRes.error ?? analyticsRes
    )

    // 2. Student calling get_library_analytics(90) is rejected cleanly
    const studentAnalytics = await student.client.rpc('get_library_analytics', {
      p_days: 90,
    })
    assert(
      Boolean(studentAnalytics.error),
      'Student calling get_library_analytics is rejected cleanly',
      studentAnalytics
    )

    // 3. Student creates reading list, adds book, marks completed with note -> persists
    const listRes = await student.client
      .from('reading_lists')
      .insert({
        owner_id: student.user.id,
        name: 'Phase 5 Verification Reading List',
        description: 'Temporary verification list',
      })
      .select('id, name')
      .single()

    assert(
      !listRes.error && Boolean(listRes.data?.id),
      'Student creates private reading list',
      listRes.error ?? listRes
    )
    createdListId = listRes.data.id

    const addItemRes = await student.client
      .from('reading_list_items')
      .insert({
        reading_list_id: createdListId,
        book_id: SAMPLE_BOOK_ID,
        status: 'completed',
        progress_value: 100,
        progress_unit: 'percent',
        notes: 'Completed during Phase 5 verification',
      })
      .select('id, status, notes')
      .single()

    assert(
      !addItemRes.error &&
        addItemRes.data?.status === 'completed' &&
        addItemRes.data?.notes === 'Completed during Phase 5 verification',
      'Student adds book and marks completed with notes',
      addItemRes.error ?? addItemRes
    )

    // Verify persistence on re-query
    const reQueryList = await student.client
      .from('reading_list_items')
      .select('id, status, progress_value, notes')
      .eq('reading_list_id', createdListId)
      .single()
    assert(
      !reQueryList.error && reQueryList.data?.status === 'completed',
      'Saved reading list item persists on re-query',
      reQueryList.error ?? reQueryList
    )

    // Librarian JWT must NOT read Student's private reading list
    const libReadList = await librarian.client
      .from('reading_lists')
      .select('id')
      .eq('id', createdListId)
    assert(
      !libReadList.error && (libReadList.data?.length ?? 0) === 0,
      'Librarian JWT cannot read Student private reading list (RLS isolation)',
      libReadList
    )

    // 4. Student saves Cloud Computing in profiles.interest_category_ids -> recommendations match
    const cloudCat = await student.client
      .from('categories')
      .select('id, name')
      .eq('name', 'Cloud Computing')
      .single()

    assert(
      !cloudCat.error && Boolean(cloudCat.data?.id),
      'Locate Cloud Computing category',
      cloudCat.error ?? cloudCat
    )

    const updateInterestRes = await student.client
      .from('profiles')
      .update({ interest_category_ids: [cloudCat.data.id] })
      .eq('id', student.user.id)
      .select('interest_category_ids')
      .single()

    assert(
      !updateInterestRes.error &&
        updateInterestRes.data?.interest_category_ids?.includes(cloudCat.data.id),
      'Student saves Cloud Computing in profiles.interest_category_ids',
      updateInterestRes.error ?? updateInterestRes
    )

    const recsRes = await student.client.rpc('get_student_recommendations', {
      p_limit: 6,
    })

    const cloudMatch = (recsRes.data ?? []).find(
      (r) =>
        r.category_name === 'Cloud Computing' &&
        typeof r.reason === 'string' &&
        r.reason.includes('Cloud Computing')
    )
    assert(
      !recsRes.error && Boolean(cloudMatch),
      'get_student_recommendations returns Cloud Computing book(s) with matching rule-based reason',
      recsRes.error ?? recsRes
    )
  } finally {
    if (createdListId) {
      await student.client
        .from('reading_lists')
        .delete()
        .eq('id', createdListId)
    }

    const restoreProfile = await student.client
      .from('profiles')
      .update({ interest_category_ids: originalInterests })
      .eq('id', student.user.id)

    assert(
      !restoreProfile.error,
      'Cleanup deleted test reading list and restored interest_category_ids cleanly',
      restoreProfile.error
    )
  }

  console.log('\nAll Phase 5 analytics, research workspace & recommendations assertions passed.')
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
