import { getSupabaseClient } from '@/lib/supabase'
import type { Notification } from '@/types/database'

export async function fetchNotifications(
  recipientId: string
): Promise<Notification[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('recipient_id', recipientId)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    throw new Error('Unable to load notifications.')
  }

  return (data ?? []) as Notification[]
}

export async function fetchUnreadNotificationsCount(
  recipientId: string
): Promise<number> {
  const supabase = getSupabaseClient()
  const { count, error } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('recipient_id', recipientId)
    .is('read_at', null)

  if (error) {
    throw new Error('Unable to load unread notification count.')
  }

  return count ?? 0
}

export async function markNotificationRead(
  notificationId: string
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .is('read_at', null)

  if (error) {
    throw new Error('Unable to mark notification as read.')
  }
}

export async function markAllNotificationsRead(
  recipientId: string
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('recipient_id', recipientId)
    .is('read_at', null)

  if (error) {
    throw new Error('Unable to mark notifications as read.')
  }
}
