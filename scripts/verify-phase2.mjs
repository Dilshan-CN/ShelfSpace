/**
 * Phase 2 Live Circulation & Catalogue Verification Script
 * Tests book_catalogue_summary + issue_copy, return_copy, and request_renewal
 * using real authenticated Supabase JWTs (student vs librarian).
 *
 * Usage (PowerShell):
 *   $env:STUDENT_EMAIL="student.demo@shelfspace.local"
 *   $env:STUDENT_PASSWORD="..."
 *   $env:LIBRARIAN_EMAIL="librarian.demo@shelfspace.local"
 *   $env:LIBRARIAN_PASSWORD="..."
 *   node scripts/verify-phase2.mjs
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

  // 0. Query book_catalogue_summary and find an available copy for testing
  const summaryRes = await student.client
    .from('book_catalogue_summary')
    .select('id, title, total_copies, available_copies')
    .gt('available_copies', 0)
    .limit(1)

  assert(
    !summaryRes.error && (summaryRes.data?.length ?? 0) > 0,
    'Student reads seeded book_catalogue_summary with available copies',
    summaryRes.error ?? summaryRes
  )

  const targetBook = summaryRes.data[0]
  const baselineAvailable = Number(targetBook.available_copies)

  const copyRes = await librarian.client
    .from('book_copies')
    .select('id, book_id, accession_number, status, condition')
    .eq('book_id', targetBook.id)
    .eq('status', 'available')
    .order('accession_number', { ascending: true })
    .limit(1)
    .single()

  assert(
    !copyRes.error && Boolean(copyRes.data),
    'Librarian locates an available physical copy',
    copyRes.error ?? copyRes
  )

  const targetCopy = copyRes.data
  const originalCondition = targetCopy.condition
  let activeLoanId = null

  try {
    // 1. Student calling issue_copy directly must be rejected
    const studentIssueAttempt = await student.client.rpc('issue_copy', {
      p_copy_id: targetCopy.id,
      p_borrower_id: student.user.id,
    })
    assert(
      Boolean(studentIssueAttempt.error),
      'Student calling issue_copy RPC directly is rejected',
      studentIssueAttempt
    )

    // 2. Librarian issues available copy -> succeeds, copy becomes on_loan
    const issueRes = await librarian.client.rpc('issue_copy', {
      p_copy_id: targetCopy.id,
      p_borrower_id: student.user.id,
    })
    assert(
      !issueRes.error && Boolean(issueRes.data?.loan_id),
      'Librarian issues available copy via issue_copy RPC',
      issueRes.error ?? issueRes
    )
    activeLoanId = issueRes.data.loan_id

    const copyAfterIssue = await librarian.client
      .from('book_copies')
      .select('status')
      .eq('id', targetCopy.id)
      .single()
    assert(
      !copyAfterIssue.error && copyAfterIssue.data?.status === 'on_loan',
      'Copy status transitions to on_loan after issue',
      copyAfterIssue.error ?? copyAfterIssue
    )

    // 3. Issuing same copy again -> rejected cleanly
    const duplicateIssue = await librarian.client.rpc('issue_copy', {
      p_copy_id: targetCopy.id,
      p_borrower_id: student.user.id,
    })
    assert(
      Boolean(duplicateIssue.error),
      'Duplicate issue of already-loaned copy is rejected cleanly',
      duplicateIssue
    )

    // 4. Student renews eligible loan -> due_at extends and renewal_count increments
    const renewRes = await student.client.rpc('request_renewal', {
      p_loan_id: activeLoanId,
    })
    assert(
      !renewRes.error &&
        renewRes.data?.renewal_count === 1 &&
        new Date(renewRes.data.due_at).getTime() >
          new Date(issueRes.data.due_at).getTime(),
      'Student renews eligible loan (due_at extends and renewal_count increments)',
      renewRes.error ?? renewRes
    )

    // 5. Librarian returns copy with damaged condition -> loan closes, copy becomes maintenance
    const returnRes = await librarian.client.rpc('return_copy', {
      p_loan_id: activeLoanId,
      p_condition: 'damaged',
      p_notes: 'Phase 2 verification return inspection',
    })
    assert(
      !returnRes.error && returnRes.data?.copy_status === 'maintenance',
      'Librarian returns copy with damaged condition -> copy transitions to maintenance',
      returnRes.error ?? returnRes
    )

    const summaryAfterMaintenance = await student.client
      .from('book_catalogue_summary')
      .select('available_copies, maintenance_copies')
      .eq('id', targetBook.id)
      .single()
    assert(
      !summaryAfterMaintenance.error &&
        Number(summaryAfterMaintenance.data.available_copies) ===
          baselineAvailable - 1,
      'Maintenance copy is excluded from available_copies count',
      summaryAfterMaintenance.error ?? summaryAfterMaintenance
    )

    // 6. Double return is rejected cleanly
    const doubleReturn = await librarian.client.rpc('return_copy', {
      p_loan_id: activeLoanId,
      p_condition: 'good',
      p_notes: null,
    })
    assert(
      Boolean(doubleReturn.error),
      'Double return of closed loan is rejected cleanly',
      doubleReturn
    )
  } finally {
    // 7. Cleanup: if loan stayed active due to an error, return it; then restore copy status & condition
    if (activeLoanId) {
      const loanState = await librarian.client
        .from('loans')
        .select('status')
        .eq('id', activeLoanId)
        .maybeSingle()

      if (loanState.data?.status === 'active') {
        await librarian.client.rpc('return_copy', {
          p_loan_id: activeLoanId,
          p_condition: originalCondition,
          p_notes: 'Cleanup return after verify-phase2 failure',
        })
      }
    }

    const restoreRes = await librarian.client
      .from('book_copies')
      .update({
        status: 'available',
        condition: originalCondition,
      })
      .eq('id', targetCopy.id)
      .select('id, status, condition')
      .single()

    assert(
      !restoreRes.error &&
        restoreRes.data?.status === 'available' &&
        restoreRes.data?.condition === originalCondition,
      'Cleanup restored test copy status and condition cleanly',
      restoreRes.error ?? restoreRes
    )
  }

  console.log('\nAll Phase 2 circulation & inventory assertions passed.')
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
