import { getSupabaseClient } from '@/lib/supabase'
import type {
  AuditLog,
  Category,
  Department,
  LibrarySettings,
  Loan,
  Notification,
  Profile,
  Reservation,
  Shelf,
} from '@/types/database'

export interface StudentDashboardSummary {
  activeLoansCount: number
  activeReservationsCount: number
  unpaidFinePaise: number
  unreadNotificationsCount: number
  catalogueTitlesCount: number
  digitalResourcesCount: number
  recentLoans: Loan[]
  recentReservations: Reservation[]
  recentNotifications: Notification[]
  categories: Category[]
}

export interface LibrarianDashboardSummary {
  titlesCount: number
  totalCopiesCount: number
  availableCopiesCount: number
  onLoanCopiesCount: number
  reservedCopiesCount: number
  maintenanceCopiesCount: number
  activeLoansCount: number
  overdueLoansCount: number
  activeReservationsCount: number
  unpaidFineTotalPaise: number
  shelvesCount: number
  categories: Category[]
  shelves: Shelf[]
  recentLoans: Loan[]
}

export interface AdminDashboardSummary {
  totalMembersCount: number
  studentsCount: number
  librariansCount: number
  adminsCount: number
  suspendedCount: number
  departments: Department[]
  shelves: Shelf[]
  settings: LibrarySettings | null
  titlesCount: number
  copiesCount: number
  activeLoansCount: number
  recentAuditLogs: AuditLog[]
  members: Profile[]
}

export async function fetchStudentDashboardSummary(
  userId: string
): Promise<StudentDashboardSummary> {
  const supabase = getSupabaseClient()

  const [
    loansRes,
    reservationsRes,
    finesRes,
    notificationsRes,
    booksRes,
    digitalRes,
    categoriesRes,
  ] = await Promise.all([
    supabase
      .from('loans')
      .select('*', { count: 'exact' })
      .eq('borrower_id', userId)
      .eq('status', 'active')
      .order('due_at', { ascending: true })
      .limit(5),
    supabase
      .from('reservations')
      .select('*', { count: 'exact' })
      .eq('requester_id', userId)
      .in('status', ['queued', 'ready'])
      .order('created_at', { ascending: true })
      .limit(5),
    supabase
      .from('fines')
      .select('amount_paise')
      .eq('member_id', userId)
      .eq('status', 'unpaid'),
    supabase
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('recipient_id', userId)
      .is('read_at', null)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('books')
      .select('*', { count: 'exact', head: true })
      .is('archived_at', null),
    supabase
      .from('digital_resources')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active'),
    supabase.from('categories').select('*').order('name', { ascending: true }),
  ])

  const firstError =
    loansRes.error ||
    reservationsRes.error ||
    finesRes.error ||
    notificationsRes.error ||
    booksRes.error ||
    digitalRes.error ||
    categoriesRes.error

  if (firstError) {
    throw new Error('Unable to load your library summary from the database.')
  }

  const unpaidFinePaise = (finesRes.data ?? []).reduce(
    (sum, row) => sum + Number(row.amount_paise ?? 0),
    0
  )

  return {
    activeLoansCount: loansRes.count ?? 0,
    activeReservationsCount: reservationsRes.count ?? 0,
    unpaidFinePaise,
    unreadNotificationsCount: notificationsRes.count ?? 0,
    catalogueTitlesCount: booksRes.count ?? 0,
    digitalResourcesCount: digitalRes.count ?? 0,
    recentLoans: (loansRes.data ?? []) as Loan[],
    recentReservations: (reservationsRes.data ?? []) as Reservation[],
    recentNotifications: (notificationsRes.data ?? []) as Notification[],
    categories: (categoriesRes.data ?? []) as Category[],
  }
}

export async function fetchLibrarianDashboardSummary(): Promise<LibrarianDashboardSummary> {
  const supabase = getSupabaseClient()
  const nowIso = new Date().toISOString()

  const [
    booksRes,
    copiesTotalRes,
    copiesAvailableRes,
    copiesOnLoanRes,
    copiesReservedRes,
    copiesMaintenanceRes,
    activeLoansRes,
    overdueLoansRes,
    activeReservationsRes,
    unpaidFinesRes,
    categoriesRes,
    shelvesRes,
    recentLoansRes,
  ] = await Promise.all([
    supabase
      .from('books')
      .select('*', { count: 'exact', head: true })
      .is('archived_at', null),
    supabase.from('book_copies').select('*', { count: 'exact', head: true }),
    supabase
      .from('book_copies')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'available'),
    supabase
      .from('book_copies')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'on_loan'),
    supabase
      .from('book_copies')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'reserved'),
    supabase
      .from('book_copies')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'maintenance'),
    supabase
      .from('loans')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active'),
    supabase
      .from('loans')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active')
      .lt('due_at', nowIso),
    supabase
      .from('reservations')
      .select('*', { count: 'exact', head: true })
      .in('status', ['queued', 'ready']),
    supabase.from('fines').select('amount_paise').eq('status', 'unpaid'),
    supabase.from('categories').select('*').order('name', { ascending: true }),
    supabase
      .from('shelves')
      .select('*', { count: 'exact' })
      .eq('active', true)
      .order('floor_label', { ascending: true })
      .order('display_label', { ascending: true }),
    supabase
      .from('loans')
      .select('*')
      .eq('status', 'active')
      .order('issued_at', { ascending: false })
      .limit(5),
  ])

  const firstError =
    booksRes.error ||
    copiesTotalRes.error ||
    copiesAvailableRes.error ||
    copiesOnLoanRes.error ||
    copiesReservedRes.error ||
    copiesMaintenanceRes.error ||
    activeLoansRes.error ||
    overdueLoansRes.error ||
    activeReservationsRes.error ||
    unpaidFinesRes.error ||
    categoriesRes.error ||
    shelvesRes.error ||
    recentLoansRes.error

  if (firstError) {
    throw new Error('Unable to load circulation desk metrics from the database.')
  }

  const unpaidFineTotalPaise = (unpaidFinesRes.data ?? []).reduce(
    (sum, row) => sum + Number(row.amount_paise ?? 0),
    0
  )

  return {
    titlesCount: booksRes.count ?? 0,
    totalCopiesCount: copiesTotalRes.count ?? 0,
    availableCopiesCount: copiesAvailableRes.count ?? 0,
    onLoanCopiesCount: copiesOnLoanRes.count ?? 0,
    reservedCopiesCount: copiesReservedRes.count ?? 0,
    maintenanceCopiesCount: copiesMaintenanceRes.count ?? 0,
    activeLoansCount: activeLoansRes.count ?? 0,
    overdueLoansCount: overdueLoansRes.count ?? 0,
    activeReservationsCount: activeReservationsRes.count ?? 0,
    unpaidFineTotalPaise,
    shelvesCount: shelvesRes.count ?? 0,
    categories: (categoriesRes.data ?? []) as Category[],
    shelves: (shelvesRes.data ?? []) as Shelf[],
    recentLoans: (recentLoansRes.data ?? []) as Loan[],
  }
}

export async function fetchAdminDashboardSummary(): Promise<AdminDashboardSummary> {
  const supabase = getSupabaseClient()

  const [
    profilesRes,
    departmentsRes,
    shelvesRes,
    settingsRes,
    booksRes,
    copiesRes,
    loansRes,
    auditRes,
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase.from('departments').select('*').order('name', { ascending: true }),
    supabase
      .from('shelves')
      .select('*')
      .order('floor_label', { ascending: true })
      .order('display_label', { ascending: true }),
    supabase
      .from('library_settings')
      .select('*')
      .eq('singleton_key', true)
      .maybeSingle(),
    supabase
      .from('books')
      .select('*', { count: 'exact', head: true })
      .is('archived_at', null),
    supabase.from('book_copies').select('*', { count: 'exact', head: true }),
    supabase
      .from('loans')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active'),
    supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(8),
  ])

  const firstError =
    profilesRes.error ||
    departmentsRes.error ||
    shelvesRes.error ||
    settingsRes.error ||
    booksRes.error ||
    copiesRes.error ||
    loansRes.error ||
    auditRes.error

  if (firstError) {
    throw new Error('Unable to load system overview data from the database.')
  }

  const members = (profilesRes.data ?? []) as Profile[]

  return {
    totalMembersCount: members.length,
    studentsCount: members.filter((m) => m.role === 'student').length,
    librariansCount: members.filter((m) => m.role === 'librarian').length,
    adminsCount: members.filter((m) => m.role === 'admin').length,
    suspendedCount: members.filter((m) => m.status !== 'active').length,
    departments: (departmentsRes.data ?? []) as Department[],
    shelves: (shelvesRes.data ?? []) as Shelf[],
    settings: (settingsRes.data as LibrarySettings | null) ?? null,
    titlesCount: booksRes.count ?? 0,
    copiesCount: copiesRes.count ?? 0,
    activeLoansCount: loansRes.count ?? 0,
    recentAuditLogs: (auditRes.data ?? []) as AuditLog[],
    members,
  }
}
