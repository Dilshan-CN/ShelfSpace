import { getSupabaseClient } from '@/lib/supabase'
import type { LibraryAnalyticsResponse } from '@/types/database'

export async function fetchLibraryAnalytics(
  days: number | null
): Promise<LibraryAnalyticsResponse> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('get_library_analytics', {
    p_days: days,
  })

  if (error) {
    throw new Error(error.message || 'Unable to load library analytics.')
  }

  return data as LibraryAnalyticsResponse
}
