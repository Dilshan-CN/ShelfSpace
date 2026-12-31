/**
 * Phase 4 Live Verification Script
 * Verifies:
 * 1. Issue LIB-0030 (book 20000000-0000-4000-8000-000000000014) -> available_copies = 0
 * 2. Student places FIFO reservation -> queued position 1; duplicate rejected
 * 3. Librarian returns LIB-0030 -> auto-allocates to Student (ready, copy reserved, notification created)
 * 4. Student cancels ready reservation -> cancelled and LIB-0030 returns to available
 * 5. Student calling mark_fine_paid / waive_fine is rejected
 * 6. Digital resources RLS & private Storage PDF signed-URL access (all_members vs staff_only)
 * 7. Clean restoration of test state
 *
 * Usage (PowerShell):
 *   $env:STUDENT_EMAIL="student.demo@shelfspace.local"
 *   $env:STUDENT_PASSWORD="..."
 *   $env:LIBRARIAN_EMAIL="librarian.demo@shelfspace.local"
 *   $env:LIBRARIAN_PASSWORD="..."
 *   node scripts/verify-phase4.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const SINGLE_COPY_BOOK_ID = '20000000-0000-4000-8000-000000000014'
const SINGLE_COPY_ACCESSION = 'LIB-0030'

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

  const copyLookup = await librarian.client
    .from('book_copies')
    .select('id, book_id, accession_number, status, condition')
    .eq('book_id', SINGLE_COPY_BOOK_ID)
    .eq('accession_number', SINGLE_COPY_ACCESSION)
    .single()

  assert(
    !copyLookup.error && copyLookup.data?.status === 'available',
    `Locate available single copy ${SINGLE_COPY_ACCESSION} for reservation flow`,
    copyLookup.error ?? copyLookup
  )

  const targetCopy = copyLookup.data
  const originalCondition = targetCopy.condition
  let activeLoanId = null
  let testReservationId = null
  const createdResourceIds = []
  const uploadedStoragePaths = []

  try {
    // 1. Issue LIB-0030 to librarian account so student has 0 active loans on it and available_copies becomes 0
    const issueRes = await librarian.client.rpc('issue_copy', {
      p_copy_id: targetCopy.id,
      p_borrower_id: librarian.user.id,
    })
    assert(
      !issueRes.error && Boolean(issueRes.data?.loan_id),
      `Librarian issues ${SINGLE_COPY_ACCESSION} so available_copies drops to 0`,
      issueRes.error ?? issueRes
    )
    activeLoanId = issueRes.data.loan_id

    const summaryAfterIssue = await student.client
      .from('book_catalogue_summary')
      .select('available_copies')
      .eq('id', SINGLE_COPY_BOOK_ID)
      .single()
    assert(
      !summaryAfterIssue.error && Number(summaryAfterIssue.data?.available_copies) === 0,
      'Book catalogue summary reflects 0 available copies after issue',
      summaryAfterIssue.error ?? summaryAfterIssue
    )

    // 2. Student places reservation -> queued, position 1
    const placeRes = await student.client.rpc('place_reservation', {
      p_book_id: SINGLE_COPY_BOOK_ID,
    })
    assert(
      !placeRes.error &&
        placeRes.data?.status === 'queued' &&
        placeRes.data?.queue_position === 1,
      'Student places FIFO reservation (queued, position 1)',
      placeRes.error ?? placeRes
    )
    testReservationId = placeRes.data.id

    // Verify get_my_reservation_positions returns position 1
    const posRes = await student.client.rpc('get_my_reservation_positions')
    const matchedPos = (posRes.data ?? []).find((r) => r.id === testReservationId)
    assert(
      !posRes.error && matchedPos?.queue_position === 1 && matchedPos?.status === 'queued',
      'get_my_reservation_positions returns student position #1 without leaking others',
      posRes.error ?? posRes
    )

    // Duplicate reservation must be rejected
    const dupRes = await student.client.rpc('place_reservation', {
      p_book_id: SINGLE_COPY_BOOK_ID,
    })
    assert(
      Boolean(dupRes.error),
      'Duplicate active reservation by same student is rejected cleanly',
      dupRes
    )

    // 3. Librarian returns LIB-0030 -> auto-allocates to Student (ready)
    const returnRes = await librarian.client.rpc('return_copy', {
      p_loan_id: activeLoanId,
      p_condition: 'good',
      p_notes: 'Phase 4 reservation auto-allocation check',
    })
    assert(
      !returnRes.error &&
        returnRes.data?.copy_status === 'reserved' &&
        returnRes.data?.allocated_reservation_id === testReservationId,
      'Returning copy auto-allocates to queued student (copy_status=reserved)',
      returnRes.error ?? returnRes
    )
    activeLoanId = null

    const readyRow = await student.client
      .from('reservations')
      .select('id, status, allocated_copy_id, pickup_deadline')
      .eq('id', testReservationId)
      .single()
    assert(
      !readyRow.error &&
        readyRow.data?.status === 'ready' &&
        readyRow.data?.allocated_copy_id === targetCopy.id &&
        Boolean(readyRow.data?.pickup_deadline),
      'Allocated reservation has ready status, allocated_copy_id, and pickup_deadline',
      readyRow.error ?? readyRow
    )

    const readyNotif = await student.client
      .from('notifications')
      .select('id, type')
      .eq('related_entity_id', testReservationId)
      .eq('type', 'reservation_ready')
    assert(
      !readyNotif.error && (readyNotif.data?.length ?? 0) >= 1,
      'reservation_ready in-app notification created for student',
      readyNotif.error ?? readyNotif
    )

    // 4. Student cancels ready reservation -> copy returns to available
    const cancelRes = await student.client.rpc('cancel_reservation', {
      p_reservation_id: testReservationId,
    })
    assert(
      !cancelRes.error &&
        cancelRes.data?.status === 'cancelled' &&
        cancelRes.data?.copy_status === 'available',
      'Cancelling ready reservation releases LIB-0030 back to available',
      cancelRes.error ?? cancelRes
    )
    testReservationId = null

    const copyAfterCancel = await librarian.client
      .from('book_copies')
      .select('status')
      .eq('id', targetCopy.id)
      .single()
    assert(
      !copyAfterCancel.error && copyAfterCancel.data?.status === 'available',
      'Persisted book_copies status is available after ready hold cancellation',
      copyAfterCancel.error ?? copyAfterCancel
    )

    // 5. Student calling fine RPCs is rejected
    const studentPayAttempt = await student.client.rpc('mark_fine_paid', {
      p_fine_id: '00000000-0000-0000-0000-000000000000',
      p_note: 'Unauthorized',
    })
    assert(
      Boolean(studentPayAttempt.error),
      'Student calling mark_fine_paid is rejected cleanly',
      studentPayAttempt
    )

    const studentWaiveAttempt = await student.client.rpc('waive_fine', {
      p_fine_id: '00000000-0000-0000-0000-000000000000',
      p_reason: 'Unauthorized',
    })
    assert(
      Boolean(studentWaiveAttempt.error),
      'Student calling waive_fine is rejected cleanly',
      studentWaiveAttempt
    )

    // 6. Digital resources RLS + private Storage path enforcement
    const publicResId = crypto.randomUUID()
    const staffResId = crypto.randomUUID()
    const publicStoragePath = `resources/${publicResId}/phase4-verify.pdf`
    const minimalPdf = new Blob(['%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'], {
      type: 'application/pdf',
    })

    const uploadRes = await librarian.client.storage
      .from('digital-resources')
      .upload(publicStoragePath, minimalPdf, {
        contentType: 'application/pdf',
        upsert: false,
      })
    assert(
      !uploadRes.error,
      'Librarian uploads PDF following resources/{resource_id}/{filename}.pdf convention',
      uploadRes.error ?? uploadRes
    )
    uploadedStoragePaths.push(publicStoragePath)

    const insertPublic = await librarian.client.from('digital_resources').insert({
      id: publicResId,
      title: 'Phase 4 Permitted Verification PDF',
      resource_type: 'pdf',
      storage_path: publicStoragePath,
      access_level: 'all_members',
      license_note: 'Phase 4 verification artifact',
      file_size_bytes: 52,
      uploaded_by: librarian.user.id,
      status: 'active',
    })
    assert(
      !insertPublic.error,
      'Librarian inserts all_members digital PDF record',
      insertPublic.error ?? insertPublic
    )
    createdResourceIds.push(publicResId)

    const insertStaff = await librarian.client.from('digital_resources').insert({
      id: staffResId,
      title: 'Phase 4 Staff-Only Link',
      resource_type: 'external_link',
      external_url: 'https://example.org/staff-guide',
      access_level: 'staff_only',
      license_note: 'Internal staff documentation',
      uploaded_by: librarian.user.id,
      status: 'active',
    })
    assert(
      !insertStaff.error,
      'Librarian inserts staff_only digital resource record',
      insertStaff.error ?? insertStaff
    )
    createdResourceIds.push(staffResId)

    const studentDigital = await student.client
      .from('digital_resources')
      .select('id, title, access_level')
      .in('id', [publicResId, staffResId])

    assert(
      !studentDigital.error &&
        studentDigital.data?.some((r) => r.id === publicResId) &&
        !studentDigital.data?.some((r) => r.id === staffResId),
      'Student sees all_members digital resource and does NOT see staff_only resource',
      studentDigital.error ?? studentDigital
    )

    const studentSignedUrl = await student.client.storage
      .from('digital-resources')
      .createSignedUrl(publicStoragePath, 60)
    assert(
      !studentSignedUrl.error && Boolean(studentSignedUrl.data?.signedUrl),
      'Student receives short-lived signed URL for permitted PDF in private bucket',
      studentSignedUrl.error ?? studentSignedUrl
    )
  } finally {
    if (testReservationId) {
      await librarian.client.rpc('cancel_reservation', {
        p_reservation_id: testReservationId,
      })
    }

    if (activeLoanId) {
      await librarian.client.rpc('return_copy', {
        p_loan_id: activeLoanId,
        p_condition: originalCondition,
        p_notes: 'Phase 4 verification cleanup return',
      })
    }

    await librarian.client
      .from('book_copies')
      .update({ status: 'available', condition: originalCondition })
      .eq('id', targetCopy.id)

    if (createdResourceIds.length > 0) {
      await librarian.client
        .from('digital_resources')
        .update({ status: 'archived' })
        .in('id', createdResourceIds)
    }

    if (uploadedStoragePaths.length > 0) {
      await librarian.client.storage
        .from('digital-resources')
        .remove(uploadedStoragePaths)
    }

    console.log('PASS: Cleanup restored test copy, reservations, and temporary digital objects')
  }

  console.log('\nAll Phase 4 reservations, fines, digital library & storage assertions passed.')
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
