import { getSupabaseClient } from '@/lib/supabase'
import type {
  CirculationLoanDetail,
  CopyCondition,
  CopyLookupItem,
  IssueCopyResult,
  Profile,
  RenewLoanResult,
  ResolvedCopyResult,
  ReturnCopyResult,
} from '@/types/database'

function cleanFilter(raw: string): string {
  return raw.replace(/[,().%]/g, ' ').trim()
}

export async function searchCopiesByAccession(
  queryText: string,
  onlyAvailable = false
): Promise<CopyLookupItem[]> {
  const supabase = getSupabaseClient()
  const cleaned = cleanFilter(queryText)

  let query = supabase
    .from('book_copies')
    .select(
      'id, book_id, accession_number, qr_token, shelf_id, status, condition, acquired_at, notes, created_at, updated_at, book:books(id, title, isbn10, isbn13, archived_at), shelf:shelves(id, site_name, floor_label, section_code, section_name, rack_code, shelf_code, display_label)'
    )
    .order('accession_number', { ascending: true })
    .limit(12)

  if (onlyAvailable) {
    query = query.in('status', ['available', 'reserved'])
  }

  if (cleaned.length > 0) {
    query = query.ilike('accession_number', `%${cleaned}%`)
  }

  const { data, error } = await query

  if (error) {
    throw new Error('Unable to search physical copies by accession number.')
  }

  return (data ?? []) as unknown as CopyLookupItem[]
}

export async function searchActiveMembers(
  queryText: string
): Promise<Pick<Profile, 'id' | 'full_name' | 'member_code' | 'email' | 'role' | 'status'>[]> {
  const supabase = getSupabaseClient()
  const cleaned = cleanFilter(queryText)

  let query = supabase
    .from('profiles')
    .select('id, full_name, member_code, email, role, status')
    .eq('status', 'active')
    .order('full_name', { ascending: true })
    .limit(12)

  if (cleaned.length > 0) {
    const pattern = `%${cleaned}%`
    query = query.or(
      `full_name.ilike.${pattern},member_code.ilike.${pattern},email.ilike.${pattern}`
    )
  }

  const { data, error } = await query

  if (error) {
    throw new Error('Unable to search active library members.')
  }

  return (data ?? []) as Pick<
    Profile,
    'id' | 'full_name' | 'member_code' | 'email' | 'role' | 'status'
  >[]
}

export async function lookupActiveLoanByAccession(
  accessionNumber: string
): Promise<CirculationLoanDetail | null> {
  const supabase = getSupabaseClient()
  const normalized = accessionNumber.trim().toUpperCase()
  if (!normalized) return null

  const { data: copyRow, error: copyError } = await supabase
    .from('book_copies')
    .select('id')
    .ilike('accession_number', normalized)
    .maybeSingle()

  if (copyError) {
    throw new Error('Unable to look up accession number.')
  }
  if (!copyRow) return null

  const { data, error } = await supabase
    .from('loans')
    .select(
      '*, copy:book_copies(id, accession_number, qr_token, status, condition, book:books(id, title, isbn13), shelf:shelves(id, display_label)), borrower:profiles!borrower_id(id, full_name, member_code, email, status)'
    )
    .eq('copy_id', copyRow.id)
    .eq('status', 'active')
    .maybeSingle()

  if (error) {
    throw new Error('Unable to load active loan for that copy.')
  }

  return (data as unknown as CirculationLoanDetail | null) ?? null
}

export async function fetchCirculationLoans(options?: {
  status?: 'active' | 'all'
  borrowerId?: string
}): Promise<CirculationLoanDetail[]> {
  const supabase = getSupabaseClient()

  let query = supabase
    .from('loans')
    .select(
      '*, copy:book_copies(id, accession_number, qr_token, status, condition, book:books(id, title, isbn13), shelf:shelves(id, display_label)), borrower:profiles!borrower_id(id, full_name, member_code, email, status)'
    )
    .order('issued_at', { ascending: false })
    .limit(100)

  if (options?.status === 'active') {
    query = query.eq('status', 'active')
  }

  if (options?.borrowerId) {
    query = query.eq('borrower_id', options.borrowerId)
  }

  const { data, error } = await query

  if (error) {
    throw new Error('Unable to load circulation loans.')
  }

  return (data ?? []) as unknown as CirculationLoanDetail[]
}

export async function issueCopyRpc(
  copyId: string,
  borrowerId: string
): Promise<IssueCopyResult> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('issue_copy', {
    p_copy_id: copyId,
    p_borrower_id: borrowerId,
  })

  if (error) {
    throw new Error(error.message || 'Unable to issue copy.')
  }

  return data as IssueCopyResult
}

export async function returnCopyRpc(
  loanId: string,
  condition: CopyCondition,
  notes?: string
): Promise<ReturnCopyResult> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('return_copy', {
    p_loan_id: loanId,
    p_condition: condition,
    p_notes: notes?.trim() || null,
  })

  if (error) {
    throw new Error(error.message || 'Unable to return copy.')
  }

  return data as ReturnCopyResult
}

export async function requestRenewalRpc(
  loanId: string
): Promise<RenewLoanResult> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('request_renewal', {
    p_loan_id: loanId,
  })

  if (error) {
    throw new Error(error.message || 'Unable to renew loan.')
  }

  return data as RenewLoanResult
}

export async function resolveCopyByTokenRpc(
  identifier: string
): Promise<ResolvedCopyResult | null> {
  const supabase = getSupabaseClient()
  const cleaned = identifier.trim()
  if (!cleaned) return null

  const { data, error } = await supabase.rpc('resolve_copy_by_token', {
    p_identifier: cleaned,
  })

  if (error) {
    throw new Error(error.message || 'Unable to resolve copy identifier.')
  }

  return (data as ResolvedCopyResult | null) ?? null
}
