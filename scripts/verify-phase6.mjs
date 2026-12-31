/**
 * Phase 6 Live Verification Script
 * Verifies:
 * 1. Admin calls admin_update_library_settings -> updates persisted settings and writes settings.updated audit log
 * 2. Librarian calling admin_update_library_settings or admin_update_member_account -> rejected cleanly
 * 3. Student calling admin_update_library_settings or admin_update_member_account -> rejected cleanly
 * 4. Admin attempting to self-demote (role = 'student') -> rejected cleanly by self-lockout guard
 * 5. Admin calls admin_update_member_account on student profile -> succeeds and logs profile.updated_by_admin
 * 6. Admin reads audit_logs; Student cannot read audit_logs (0 rows via RLS)
 * 7. Cleanup restores baseline library_settings and student profile cleanly
 *
 * Usage (PowerShell):
 *   $env:STUDENT_EMAIL="student.demo@shelfspace.local"
 *   $env:STUDENT_PASSWORD="..."
 *   $env:LIBRARIAN_EMAIL="librarian.demo@shelfspace.local"
 *   $env:LIBRARIAN_PASSWORD="..."
 *   $env:ADMIN_EMAIL="admin.demo@shelfspace.local"
 *   $env:ADMIN_PASSWORD="..."
 *   node scripts/verify-phase6.mjs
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
const adminEmail = process.env.ADMIN_EMAIL
const adminPassword = process.env.ADMIN_PASSWORD

if (
  !studentEmail ||
  !studentPassword ||
  !librarianEmail ||
  !librarianPassword ||
  !adminEmail ||
  !adminPassword
) {
  console.error(
    'BLOCKER: Provide STUDENT_EMAIL, STUDENT_PASSWORD, LIBRARIAN_EMAIL, LIBRARIAN_PASSWORD, ADMIN_EMAIL, and ADMIN_PASSWORD env vars.'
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
  const admin = await signInAs(adminEmail, adminPassword)

  const baselineSettingsRes = await admin.client
    .from('library_settings')
    .select('*')
    .eq('singleton_key', true)
    .single()

  assert(
    !baselineSettingsRes.error && Boolean(baselineSettingsRes.data?.id),
    'Read baseline library_settings as Admin',
    baselineSettingsRes.error ?? baselineSettingsRes
  )
  const origSettings = baselineSettingsRes.data

  const baselineStudentRes = await admin.client
    .from('profiles')
    .select('id, role, status, member_code, department_id')
    .eq('id', student.user.id)
    .single()

  assert(
    !baselineStudentRes.error && Boolean(baselineStudentRes.data?.id),
    'Read baseline Student profile as Admin',
    baselineStudentRes.error ?? baselineStudentRes
  )
  const origStudent = baselineStudentRes.data

  try {
    // 1. Admin updates library settings cleanly and logs settings.updated
    const newGraceDays = Number(origSettings.grace_period_days) + 1
    const newFinePaise = Number(origSettings.fine_per_day_paise) + 100

    const updateSettingsRes = await admin.client.rpc(
      'admin_update_library_settings',
      {
        p_timezone: origSettings.timezone,
        p_max_active_loans: origSettings.max_active_loans,
        p_loan_duration_days: origSettings.loan_duration_days,
        p_max_renewals: origSettings.max_renewals,
        p_renewal_extension_days: origSettings.renewal_extension_days,
        p_grace_period_days: newGraceDays,
        p_fine_per_day_paise: newFinePaise,
        p_fine_cap_paise: origSettings.fine_cap_paise,
        p_max_unpaid_fine_paise: origSettings.max_unpaid_fine_paise,
        p_reservation_pickup_hours: origSettings.reservation_pickup_hours,
        p_reservation_enabled: origSettings.reservation_enabled,
        p_seat_booking_enabled: origSettings.seat_booking_enabled,
      }
    )

    assert(
      !updateSettingsRes.error &&
        Number(updateSettingsRes.data?.grace_period_days) === newGraceDays &&
        Number(updateSettingsRes.data?.fine_per_day_paise) === newFinePaise,
      'Admin calls admin_update_library_settings -> persisted updated values',
      updateSettingsRes.error ?? updateSettingsRes
    )

    // Verify settings.updated entry exists in audit_logs
    const settingsAuditRes = await admin.client
      .from('audit_logs')
      .select('id, action, entity_type, entity_id')
      .eq('action', 'settings.updated')
      .order('created_at', { ascending: false })
      .limit(1)

    assert(
      !settingsAuditRes.error &&
        (settingsAuditRes.data?.length ?? 0) === 1 &&
        settingsAuditRes.data[0].entity_type === 'library_settings',
      'settings.updated audit entry written to audit_logs',
      settingsAuditRes.error ?? settingsAuditRes
    )

    // 2. Librarian rejected from admin_update_library_settings and admin_update_member_account
    const libSettingsAttempt = await librarian.client.rpc(
      'admin_update_library_settings',
      {
        p_timezone: origSettings.timezone,
        p_max_active_loans: origSettings.max_active_loans,
        p_loan_duration_days: origSettings.loan_duration_days,
        p_max_renewals: origSettings.max_renewals,
        p_renewal_extension_days: origSettings.renewal_extension_days,
        p_grace_period_days: origSettings.grace_period_days,
        p_fine_per_day_paise: origSettings.fine_per_day_paise,
        p_fine_cap_paise: origSettings.fine_cap_paise,
        p_max_unpaid_fine_paise: origSettings.max_unpaid_fine_paise,
        p_reservation_pickup_hours: origSettings.reservation_pickup_hours,
        p_reservation_enabled: origSettings.reservation_enabled,
        p_seat_booking_enabled: origSettings.seat_booking_enabled,
      }
    )
    assert(
      Boolean(libSettingsAttempt.error),
      'Librarian calling admin_update_library_settings is rejected cleanly',
      libSettingsAttempt
    )

    const libMemberAttempt = await librarian.client.rpc(
      'admin_update_member_account',
      {
        p_profile_id: student.user.id,
        p_role: 'student',
        p_status: 'active',
        p_member_code: origStudent.member_code,
        p_department_id: origStudent.department_id,
      }
    )
    assert(
      Boolean(libMemberAttempt.error),
      'Librarian calling admin_update_member_account is rejected cleanly',
      libMemberAttempt
    )

    // 3. Student rejected from admin_update_library_settings and admin_update_member_account
    const stuSettingsAttempt = await student.client.rpc(
      'admin_update_library_settings',
      {
        p_timezone: origSettings.timezone,
        p_max_active_loans: origSettings.max_active_loans,
        p_loan_duration_days: origSettings.loan_duration_days,
        p_max_renewals: origSettings.max_renewals,
        p_renewal_extension_days: origSettings.renewal_extension_days,
        p_grace_period_days: origSettings.grace_period_days,
        p_fine_per_day_paise: origSettings.fine_per_day_paise,
        p_fine_cap_paise: origSettings.fine_cap_paise,
        p_max_unpaid_fine_paise: origSettings.max_unpaid_fine_paise,
        p_reservation_pickup_hours: origSettings.reservation_pickup_hours,
        p_reservation_enabled: origSettings.reservation_enabled,
        p_seat_booking_enabled: origSettings.seat_booking_enabled,
      }
    )
    assert(
      Boolean(stuSettingsAttempt.error),
      'Student calling admin_update_library_settings is rejected cleanly',
      stuSettingsAttempt
    )

    const stuMemberAttempt = await student.client.rpc(
      'admin_update_member_account',
      {
        p_profile_id: student.user.id,
        p_role: 'admin',
        p_status: 'active',
        p_member_code: origStudent.member_code,
        p_department_id: origStudent.department_id,
      }
    )
    assert(
      Boolean(stuMemberAttempt.error),
      'Student calling admin_update_member_account is rejected cleanly',
      stuMemberAttempt
    )

    // 4. Admin attempting self-demotion is rejected by self-lockout guard
    const selfDemoteRes = await admin.client.rpc('admin_update_member_account', {
      p_profile_id: admin.user.id,
      p_role: 'student',
      p_status: 'active',
      p_member_code: null,
      p_department_id: null,
    })
    assert(
      Boolean(selfDemoteRes.error),
      'Admin attempting to self-demote (role=student) is rejected by self-lockout guard',
      selfDemoteRes
    )

    // 5. Admin updates Student member_code via admin_update_member_account -> audited
    const tempCode = `VER6-${student.user.id.slice(0, 8).toUpperCase()}`
    const memberUpdateRes = await admin.client.rpc(
      'admin_update_member_account',
      {
        p_profile_id: student.user.id,
        p_role: origStudent.role,
        p_status: origStudent.status,
        p_member_code: tempCode,
        p_department_id: origStudent.department_id,
      }
    )
    assert(
      !memberUpdateRes.error && memberUpdateRes.data?.member_code === tempCode,
      'Admin updates target member account cleanly via admin_update_member_account',
      memberUpdateRes.error ?? memberUpdateRes
    )

    // 6. Admin reads audit_logs; Student cannot read audit_logs
    const adminAuditRead = await admin.client
      .from('audit_logs')
      .select('id, action')
      .eq('entity_id', student.user.id)
      .eq('action', 'profile.updated_by_admin')
      .limit(1)
    assert(
      !adminAuditRead.error && (adminAuditRead.data?.length ?? 0) === 1,
      'Admin reads profile.updated_by_admin entry from audit_logs',
      adminAuditRead.error ?? adminAuditRead
    )

    const studentAuditRead = await student.client
      .from('audit_logs')
      .select('id')
      .limit(5)
    assert(
      !studentAuditRead.error && (studentAuditRead.data?.length ?? 0) === 0,
      'Student cannot read audit_logs (RLS returns 0 rows)',
      studentAuditRead
    )
  } finally {
    const restoreSettings = await admin.client.rpc(
      'admin_update_library_settings',
      {
        p_timezone: origSettings.timezone,
        p_max_active_loans: origSettings.max_active_loans,
        p_loan_duration_days: origSettings.loan_duration_days,
        p_max_renewals: origSettings.max_renewals,
        p_renewal_extension_days: origSettings.renewal_extension_days,
        p_grace_period_days: origSettings.grace_period_days,
        p_fine_per_day_paise: origSettings.fine_per_day_paise,
        p_fine_cap_paise: origSettings.fine_cap_paise,
        p_max_unpaid_fine_paise: origSettings.max_unpaid_fine_paise,
        p_reservation_pickup_hours: origSettings.reservation_pickup_hours,
        p_reservation_enabled: origSettings.reservation_enabled,
        p_seat_booking_enabled: origSettings.seat_booking_enabled,
      }
    )

    const restoreStudent = await admin.client.rpc(
      'admin_update_member_account',
      {
        p_profile_id: student.user.id,
        p_role: origStudent.role,
        p_status: origStudent.status,
        p_member_code: origStudent.member_code,
        p_department_id: origStudent.department_id,
      }
    )

    assert(
      !restoreSettings.error && !restoreStudent.error,
      'Cleanup restored baseline library_settings and student profile cleanly',
      {
        restoreSettingsError: restoreSettings.error ?? null,
        restoreStudentError: restoreStudent.error ?? null,
      }
    )
  }

  console.log('\nAll Phase 6 admin controls, self-lockout, and audit RLS assertions passed.')
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
