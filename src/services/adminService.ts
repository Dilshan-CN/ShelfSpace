import { getSupabaseClient } from '@/lib/supabase'
import type {
  AuditLogDetail,
  Category,
  Department,
  LibrarySettings,
  Profile,
  ProfileWithDepartment,
  Shelf,
  UserRole,
  UserStatus,
} from '@/types/database'

export interface AdminUpdateMemberInput {
  profileId: string
  role: UserRole
  status: UserStatus
  memberCode: string | null
  departmentId: string | null
}

export interface AdminUpdateSettingsInput {
  timezone: string
  max_active_loans: number
  loan_duration_days: number
  max_renewals: number
  renewal_extension_days: number
  grace_period_days: number
  fine_per_day_paise: number
  fine_cap_paise: number | null
  max_unpaid_fine_paise: number
  reservation_pickup_hours: number
  reservation_enabled: boolean
  seat_booking_enabled: boolean
}

export interface ShelfUpsertInput {
  id?: string
  site_name: string
  floor_label: string
  section_code: string
  section_name: string
  rack_code: string
  shelf_code: string
  display_label: string
  map_floor_id: string | null
  map_x: number | null
  map_y: number | null
  active: boolean
}

export async function fetchMembersDirectory(): Promise<ProfileWithDepartment[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('*, department:departments(id, name, code)')
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(error.message || 'Unable to load member directory.')
  }

  return (data ?? []) as unknown as ProfileWithDepartment[]
}

export async function adminUpdateMemberAccount(
  input: AdminUpdateMemberInput
): Promise<Profile> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('admin_update_member_account', {
    p_profile_id: input.profileId,
    p_role: input.role,
    p_status: input.status,
    p_member_code: input.memberCode?.trim() || null,
    p_department_id: input.departmentId || null,
  })

  if (error || !data) {
    throw new Error(error?.message || 'Unable to update member account.')
  }

  return data as Profile
}

export async function fetchLibraryPolicySettings(): Promise<LibrarySettings | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('library_settings')
    .select('*')
    .eq('singleton_key', true)
    .maybeSingle()

  if (error) {
    throw new Error(error.message || 'Unable to load library policy settings.')
  }

  return (data as LibrarySettings | null) ?? null
}

export async function adminUpdateLibrarySettings(
  input: AdminUpdateSettingsInput
): Promise<LibrarySettings> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('admin_update_library_settings', {
    p_timezone: input.timezone.trim(),
    p_max_active_loans: input.max_active_loans,
    p_loan_duration_days: input.loan_duration_days,
    p_max_renewals: input.max_renewals,
    p_renewal_extension_days: input.renewal_extension_days,
    p_grace_period_days: input.grace_period_days,
    p_fine_per_day_paise: input.fine_per_day_paise,
    p_fine_cap_paise: input.fine_cap_paise,
    p_max_unpaid_fine_paise: input.max_unpaid_fine_paise,
    p_reservation_pickup_hours: input.reservation_pickup_hours,
    p_reservation_enabled: input.reservation_enabled,
    p_seat_booking_enabled: input.seat_booking_enabled,
  })

  if (error || !data) {
    throw new Error(error?.message || 'Unable to save library policy settings.')
  }

  return data as LibrarySettings
}

export async function fetchAllDepartments(): Promise<Department[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('departments')
    .select('*')
    .order('name', { ascending: true })

  if (error) {
    throw new Error(error.message || 'Unable to load departments.')
  }

  return (data ?? []) as Department[]
}

export async function upsertDepartment(input: {
  id?: string
  name: string
  code?: string | null
}): Promise<void> {
  const supabase = getSupabaseClient()
  const payload = {
    name: input.name.trim(),
    code: input.code?.trim().toUpperCase() || null,
  }

  const { error } = input.id
    ? await supabase.from('departments').update(payload).eq('id', input.id)
    : await supabase.from('departments').insert(payload)

  if (error) {
    if (error.code === '23505') {
      throw new Error('A department with this name or code already exists.')
    }
    throw new Error(error.message || 'Unable to save department.')
  }
}

export async function deleteDepartment(departmentId: string): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('departments')
    .delete()
    .eq('id', departmentId)

  if (error) {
    if (error.code === '23503') {
      throw new Error(
        'Cannot delete this department because profiles or resources still reference it.'
      )
    }
    throw new Error(error.message || 'Unable to delete department.')
  }
}

export async function fetchAllCategories(): Promise<Category[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('name', { ascending: true })

  if (error) {
    throw new Error(error.message || 'Unable to load categories.')
  }

  return (data ?? []) as Category[]
}

export async function upsertCategory(input: {
  id?: string
  name: string
  description?: string | null
}): Promise<void> {
  const supabase = getSupabaseClient()
  const payload = {
    name: input.name.trim(),
    description: input.description?.trim() || null,
  }

  const { error } = input.id
    ? await supabase.from('categories').update(payload).eq('id', input.id)
    : await supabase.from('categories').insert(payload)

  if (error) {
    if (error.code === '23505') {
      throw new Error('A category with this name already exists.')
    }
    throw new Error(error.message || 'Unable to save category.')
  }
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('categories')
    .delete()
    .eq('id', categoryId)

  if (error) {
    if (error.code === '23503') {
      throw new Error(
        'Cannot delete this category because books or resources still reference it.'
      )
    }
    throw new Error(error.message || 'Unable to delete category.')
  }
}

export async function fetchAllShelves(): Promise<Shelf[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('shelves')
    .select('*')
    .order('floor_label', { ascending: true })
    .order('display_label', { ascending: true })

  if (error) {
    throw new Error(error.message || 'Unable to load shelves.')
  }

  return (data ?? []) as Shelf[]
}

export async function upsertShelf(input: ShelfUpsertInput): Promise<void> {
  const supabase = getSupabaseClient()
  const payload = {
    site_name: input.site_name.trim(),
    floor_label: input.floor_label.trim(),
    section_code: input.section_code.trim().toUpperCase(),
    section_name: input.section_name.trim(),
    rack_code: input.rack_code.trim().toUpperCase(),
    shelf_code: input.shelf_code.trim().toUpperCase(),
    display_label: input.display_label.trim(),
    map_floor_id: input.map_floor_id?.trim() || null,
    map_x: input.map_x,
    map_y: input.map_y,
    active: input.active,
  }

  const { error } = input.id
    ? await supabase.from('shelves').update(payload).eq('id', input.id)
    : await supabase.from('shelves').insert(payload)

  if (error) {
    if (error.code === '23505') {
      throw new Error(
        'A shelf with the same site, floor, section, rack, and shelf code already exists.'
      )
    }
    throw new Error(error.message || 'Unable to save shelf location.')
  }
}

export async function toggleShelfActive(
  shelfId: string,
  active: boolean
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('shelves')
    .update({ active })
    .eq('id', shelfId)

  if (error) {
    throw new Error(error.message || 'Unable to update shelf active state.')
  }
}

export async function fetchAuditLogs(params: {
  entityType?: string
  action?: string
  limit?: number
}): Promise<AuditLogDetail[]> {
  const supabase = getSupabaseClient()
  let query = supabase
    .from('audit_logs')
    .select(
      '*, actor:profiles(id, full_name, member_code, role, email)'
    )
    .order('created_at', { ascending: false })
    .limit(params.limit ?? 200)

  if (params.entityType && params.entityType !== 'all') {
    query = query.eq('entity_type', params.entityType)
  }

  if (params.action && params.action !== 'all') {
    query = query.eq('action', params.action)
  }

  const { data, error } = await query

  if (error) {
    throw new Error(error.message || 'Unable to load audit trail.')
  }

  return (data ?? []) as unknown as AuditLogDetail[]
}
