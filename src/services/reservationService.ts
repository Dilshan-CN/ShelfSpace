import { getSupabaseClient } from '@/lib/supabase'
import type { MyReservationPosition, ReservationDetail } from '@/types/database'

export async function fetchMyReservationPositions(): Promise<
  MyReservationPosition[]
> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('get_my_reservation_positions')

  if (error) {
    throw new Error(
      error.message || 'Unable to load your active reservation queue.'
    )
  }

  return (data ?? []) as MyReservationPosition[]
}

export async function fetchMyReservationHistory(
  userId: string
): Promise<ReservationDetail[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('reservations')
    .select(
      '*, book:books(id, title, isbn13), allocated_copy:book_copies(id, accession_number, status)'
    )
    .eq('requester_id', userId)
    .not('status', 'in', '("queued","ready")')
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    throw new Error('Unable to load past reservation history.')
  }

  return (data ?? []) as unknown as ReservationDetail[]
}

export async function fetchStaffReservations(
  statusFilter: 'active' | 'all' = 'active'
): Promise<ReservationDetail[]> {
  const supabase = getSupabaseClient()
  let query = supabase
    .from('reservations')
    .select(
      '*, book:books(id, title, isbn13), requester:profiles!requester_id(id, full_name, member_code, email), allocated_copy:book_copies(id, accession_number, status)'
    )
    .order('created_at', { ascending: true })
    .limit(150)

  if (statusFilter === 'active') {
    query = query.in('status', ['queued', 'ready'])
  }

  const { data, error } = await query

  if (error) {
    throw new Error('Unable to load reservation queue from database.')
  }

  return (data ?? []) as unknown as ReservationDetail[]
}

export async function placeReservationRpc(bookId: string): Promise<{
  id: string
  book_id: string
  book_title: string
  status: string
  queue_position: number
}> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('place_reservation', {
    p_book_id: bookId,
  })

  if (error) {
    throw new Error(error.message || 'Unable to place reservation.')
  }

  return data as {
    id: string
    book_id: string
    book_title: string
    status: string
    queue_position: number
  }
}

export async function cancelReservationRpc(
  reservationId: string
): Promise<{
  id: string
  status: string
  reallocated_reservation_id: string | null
  copy_status: string | null
}> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('cancel_reservation', {
    p_reservation_id: reservationId,
  })

  if (error) {
    throw new Error(error.message || 'Unable to cancel reservation.')
  }

  return data as {
    id: string
    status: string
    reallocated_reservation_id: string | null
    copy_status: string | null
  }
}

export async function expireReservationsRpc(bookId?: string): Promise<number> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('expire_reservations', {
    p_book_id: bookId ?? null,
  })

  if (error) {
    throw new Error(error.message || 'Unable to expire overdue holds.')
  }

  return Number(data ?? 0)
}
