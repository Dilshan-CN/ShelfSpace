import { getSupabaseClient } from '@/lib/supabase'
import type { FineDetail, FineStatus } from '@/types/database'

export async function fetchFines(options?: {
  memberId?: string
  status?: FineStatus | 'all'
}): Promise<FineDetail[]> {
  const supabase = getSupabaseClient()

  let query = supabase
    .from('fines')
    .select(
      '*, member:profiles!member_id(id, full_name, member_code, email), loan:loans(id, issued_at, due_at, returned_at, copy:book_copies(accession_number, book:books(id, title))), seat_booking:seat_bookings(id, purpose_category, purpose_details, starts_at, ends_at, seat:seats(seat_code))'
    )
    .order('assessed_at', { ascending: false })
    .limit(150)

  if (options?.memberId) {
    query = query.eq('member_id', options.memberId)
  }

  if (options?.status && options.status !== 'all') {
    query = query.eq('status', options.status)
  }

  const { data, error } = await query

  if (error) {
    throw new Error('Unable to load fine records.')
  }

  return (data ?? []) as unknown as FineDetail[]
}

export async function markFinePaidRpc(
  fineId: string,
  note?: string
): Promise<{ id: string; status: string }> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('mark_fine_paid', {
    p_fine_id: fineId,
    p_note: note?.trim() || null,
  })

  if (error) {
    throw new Error(error.message || 'Unable to record fine payment.')
  }

  return data as { id: string; status: string }
}

export async function waiveFineRpc(
  fineId: string,
  reason: string
): Promise<{ id: string; status: string }> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('waive_fine', {
    p_fine_id: fineId,
    p_reason: reason.trim(),
  })

  if (error) {
    throw new Error(error.message || 'Unable to waive fine.')
  }

  return data as { id: string; status: string }
}
