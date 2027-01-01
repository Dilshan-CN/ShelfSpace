import { getSupabaseClient } from '@/lib/supabase'
import type {
  SeatAvailabilityItem,
  SeatBooking,
  SeatBookingDetail,
  SeatBookingStatus,
  SeatPurposeCategory,
  SeatWithArea,
} from '@/types/database'

export async function fetchSeatAvailability(
  dateStr: string
): Promise<SeatAvailabilityItem[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('get_seat_availability', {
    p_date: dateStr,
  })

  if (error) {
    throw new Error(error.message || 'Unable to load study table availability.')
  }

  return ((data ?? []) as SeatAvailabilityItem[]).map((row) => ({
    ...row,
    booked_slots: Array.isArray(row.booked_slots) ? row.booked_slots : [],
  }))
}

export async function fetchMySeatBookings(
  studentId: string
): Promise<SeatBookingDetail[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('seat_bookings')
    .select(
      '*, seat:seats(id, seat_code, table_mode, area:seat_areas(id, name, floor_label, map_floor_id))'
    )
    .eq('student_id', studentId)
    .order('starts_at', { ascending: false })
    .limit(50)

  if (error) {
    throw new Error(error.message || 'Unable to load your study table bookings.')
  }

  return (data ?? []) as unknown as SeatBookingDetail[]
}

export async function fetchAllSeatBookings(
  statusFilter: SeatBookingStatus | 'all' = 'all'
): Promise<SeatBookingDetail[]> {
  const supabase = getSupabaseClient()
  let query = supabase
    .from('seat_bookings')
    .select(
      '*, seat:seats(id, seat_code, table_mode, qr_token, area:seat_areas(id, name, floor_label, map_floor_id)), student:profiles!student_id(id, full_name, member_code, email)'
    )
    .order('starts_at', { ascending: false })
    .limit(150)

  if (statusFilter !== 'all') {
    query = query.eq('status', statusFilter)
  }

  const { data, error } = await query

  if (error) {
    throw new Error(error.message || 'Unable to load study table bookings.')
  }

  return (data ?? []) as unknown as SeatBookingDetail[]
}

export async function fetchStaffSeats(): Promise<SeatWithArea[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('seats')
    .select('*, area:seat_areas(id, name, floor_label, map_floor_id)')
    .order('seat_code', { ascending: true })

  if (error) {
    throw new Error(error.message || 'Unable to load study tables.')
  }

  return (data ?? []) as unknown as SeatWithArea[]
}

export async function bookStudyTableRpc(input: {
  seatId: string
  startsAtIso: string
  endsAtIso: string
  purposeCategory: SeatPurposeCategory
  purposeDetails: string
  disclaimerAccepted: boolean
}): Promise<SeatBooking> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('book_study_table', {
    p_seat_id: input.seatId,
    p_starts_at: input.startsAtIso,
    p_ends_at: input.endsAtIso,
    p_purpose_category: input.purposeCategory,
    p_purpose_details: input.purposeDetails.trim(),
    p_disclaimer_accepted: input.disclaimerAccepted,
  })

  if (error || !data) {
    throw new Error(error?.message || 'Unable to reserve study table.')
  }

  return data as SeatBooking
}

export async function cancelStudyBookingRpc(bookingId: string): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase.rpc('cancel_study_booking', {
    p_booking_id: bookingId,
  })

  if (error) {
    throw new Error(error.message || 'Unable to cancel study table booking.')
  }
}

export async function checkInStudyTableRpc(
  bookingId: string,
  qrToken?: string
): Promise<{ id: string; status: string; checked_in_at: string; seat_code: string }> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('check_in_study_table', {
    p_booking_id: bookingId,
    p_qr_token: qrToken?.trim() || null,
  })

  if (error || !data) {
    throw new Error(error?.message || 'Unable to check in to study table.')
  }

  return data as {
    id: string
    status: string
    checked_in_at: string
    seat_code: string
  }
}

export async function expireNoShowBookingsRpc(): Promise<number> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('expire_no_show_bookings')

  if (error) {
    throw new Error(error.message || 'Unable to expire no-show bookings.')
  }

  return Number(data ?? 0)
}

export async function flagSeatBookingBreachRpc(input: {
  bookingId: string
  reason: string
  finePaise: number
}): Promise<{
  booking_id: string
  status: string
  seat_code: string
  fine_id: string | null
  fine_paise: number
}> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('flag_seat_booking_breach', {
    p_booking_id: input.bookingId,
    p_reason: input.reason.trim(),
    p_fine_paise: input.finePaise,
  })

  if (error || !data) {
    throw new Error(
      error?.message || 'Unable to flag booking breach.'
    )
  }

  return data as {
    booking_id: string
    status: string
    seat_code: string
    fine_id: string | null
    fine_paise: number
  }
}
