import { getSupabaseClient } from '@/lib/supabase'
import type { StudentRecommendation } from '@/types/database'

export async function fetchStudentRecommendations(
  limit = 6
): Promise<StudentRecommendation[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('get_student_recommendations', {
    p_limit: limit,
  })

  if (error) {
    throw new Error(error.message || 'Unable to load recommendations.')
  }

  return (data ?? []) as StudentRecommendation[]
}

export async function updateStudentInterests(
  userId: string,
  categoryIds: string[]
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('profiles')
    .update({ interest_category_ids: categoryIds })
    .eq('id', userId)

  if (error) {
    throw new Error(error.message || 'Unable to save interest categories.')
  }
}
