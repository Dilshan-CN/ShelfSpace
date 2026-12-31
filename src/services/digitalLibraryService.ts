import { getSupabaseClient } from '@/lib/supabase'
import type {
  Book,
  Department,
  DigitalAccessLevel,
  DigitalResourceDetail,
} from '@/types/database'

const MAX_PDF_BYTES = 50 * 1024 * 1024

export interface UploadPdfResourceInput {
  title: string
  description?: string | null
  book_id?: string | null
  category_id?: string | null
  department_id?: string | null
  access_level: DigitalAccessLevel
  license_note: string
  file: File
  uploaded_by: string
}

export interface CreateExternalLinkInput {
  title: string
  description?: string | null
  book_id?: string | null
  category_id?: string | null
  department_id?: string | null
  access_level: DigitalAccessLevel
  license_note: string
  external_url: string
  uploaded_by: string
}

function sanitizePdfFilename(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? 'resource.pdf'
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_')
  if (cleaned.toLowerCase().endsWith('.pdf')) {
    return cleaned
  }
  return `${cleaned}.pdf`
}

export async function fetchDigitalResources(
  includeArchived = false
): Promise<DigitalResourceDetail[]> {
  const supabase = getSupabaseClient()
  let query = supabase
    .from('digital_resources')
    .select(
      '*, category:categories(id, name), department:departments(id, name, code), book:books(id, title)'
    )
    .order('created_at', { ascending: false })
    .limit(150)

  if (!includeArchived) {
    query = query.eq('status', 'active')
  }

  const { data, error } = await query

  if (error) {
    throw new Error('Unable to load digital library resources.')
  }

  return (data ?? []) as unknown as DigitalResourceDetail[]
}

export async function fetchDepartments(): Promise<Department[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('departments')
    .select('*')
    .order('name', { ascending: true })

  if (error) {
    throw new Error('Unable to load departments.')
  }

  return (data ?? []) as Department[]
}

export async function fetchActiveBooksSimple(): Promise<
  Pick<Book, 'id' | 'title'>[]
> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('books')
    .select('id, title')
    .is('archived_at', null)
    .order('title', { ascending: true })
    .limit(200)

  if (error) {
    throw new Error('Unable to load book titles.')
  }

  return (data ?? []) as Pick<Book, 'id' | 'title'>[]
}

export async function uploadPdfDigitalResource(
  input: UploadPdfResourceInput
): Promise<void> {
  const { file } = input
  const isPdfExtension = file.name.toLowerCase().endsWith('.pdf')
  const isValidMime = !file.type || file.type === 'application/pdf'

  if (!isPdfExtension || !isValidMime) {
    throw new Error('Only PDF files (.pdf) are permitted for upload.')
  }

  if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
    throw new Error('PDF file size must be between 1 byte and 50 MB.')
  }

  if (input.access_level === 'department' && !input.department_id) {
    throw new Error(
      'Select a target department when restricting access to a department.'
    )
  }

  const supabase = getSupabaseClient()
  const resourceId = crypto.randomUUID()
  const safeFilename = sanitizePdfFilename(file.name)
  // Enforced Storage path convention: resources/{resource_id}/{filename}.pdf
  const storagePath = `resources/${resourceId}/${safeFilename}`

  const { error: uploadError } = await supabase.storage
    .from('digital-resources')
    .upload(storagePath, file, {
      contentType: 'application/pdf',
      upsert: false,
    })

  if (uploadError) {
    throw new Error(uploadError.message || 'Unable to upload PDF file.')
  }

  const { error: insertError } = await supabase
    .from('digital_resources')
    .insert({
      id: resourceId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      book_id: input.book_id || null,
      category_id: input.category_id || null,
      department_id:
        input.access_level === 'department' ? input.department_id || null : null,
      resource_type: 'pdf',
      storage_path: storagePath,
      external_url: null,
      access_level: input.access_level,
      license_note: input.license_note.trim(),
      file_size_bytes: file.size,
      uploaded_by: input.uploaded_by,
      status: 'active',
    })

  if (insertError) {
    // Roll back uploaded file so no orphaned Storage object remains
    await supabase.storage.from('digital-resources').remove([storagePath])
    throw new Error(
      insertError.message || 'Unable to save digital resource metadata.'
    )
  }
}

export async function createExternalLinkResource(
  input: CreateExternalLinkInput
): Promise<void> {
  if (input.access_level === 'department' && !input.department_id) {
    throw new Error(
      'Select a target department when restricting access to a department.'
    )
  }

  const supabase = getSupabaseClient()
  const { error } = await supabase.from('digital_resources').insert({
    title: input.title.trim(),
    description: input.description?.trim() || null,
    book_id: input.book_id || null,
    category_id: input.category_id || null,
    department_id:
      input.access_level === 'department' ? input.department_id || null : null,
    resource_type: 'external_link',
    storage_path: null,
    external_url: input.external_url.trim(),
    access_level: input.access_level,
    license_note: input.license_note.trim(),
    file_size_bytes: null,
    uploaded_by: input.uploaded_by,
    status: 'active',
  })

  if (error) {
    throw new Error(error.message || 'Unable to register external resource link.')
  }
}

export async function setDigitalResourceArchived(
  resourceId: string,
  archived: boolean
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase
    .from('digital_resources')
    .update({ status: archived ? 'archived' : 'active' })
    .eq('id', resourceId)

  if (error) {
    throw new Error('Unable to update digital resource status.')
  }
}

export async function createDigitalSignedUrl(
  storagePath: string
): Promise<string> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.storage
    .from('digital-resources')
    .createSignedUrl(storagePath, 300)

  if (error || !data?.signedUrl) {
    throw new Error(
      'Access denied or unable to generate a temporary viewing link for this PDF.'
    )
  }

  return data.signedUrl
}
