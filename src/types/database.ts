export type UserRole = 'student' | 'librarian' | 'admin'
export type UserStatus = 'active' | 'suspended' | 'pending'

export type CopyStatus =
  | 'available'
  | 'on_loan'
  | 'reserved'
  | 'maintenance'
  | 'lost'
  | 'withdrawn'

export type CopyCondition = 'new' | 'good' | 'worn' | 'damaged' | 'unusable'
export type LoanStatus = 'active' | 'returned' | 'lost' | 'cancelled'
export type ReservationStatus =
  | 'queued'
  | 'ready'
  | 'fulfilled'
  | 'cancelled'
  | 'expired'
  | 'skipped'

export type FineStatus = 'unpaid' | 'paid' | 'waived' | 'disputed'
export type DigitalResourceType = 'pdf' | 'external_link' | 'epub'
export type DigitalAccessLevel = 'all_members' | 'department' | 'staff_only'
export type DigitalResourceStatus = 'active' | 'archived'
export type ReadingProgressStatus = 'want_to_read' | 'reading' | 'completed'

export interface Department {
  id: string
  name: string
  code: string | null
  created_at: string
}

export interface Category {
  id: string
  name: string
  description: string | null
  parent_id: string | null
  created_at: string
}

export interface Profile {
  id: string
  full_name: string
  member_code: string | null
  email: string
  department_id: string | null
  course_name: string | null
  role: UserRole
  status: UserStatus
  interest_category_ids: string[]
  created_at: string
  updated_at: string
}

export interface Book {
  id: string
  title: string
  subtitle: string | null
  description: string | null
  isbn10: string | null
  isbn13: string | null
  publisher: string | null
  publication_year: number | null
  edition: string | null
  language: string
  category_id: string | null
  tags: string[]
  cover_image_url: string | null
  metadata_source: string
  archived_at: string | null
  created_at: string
  updated_at: string
}

export interface Author {
  id: string
  name: string
  created_at: string
}

export interface Shelf {
  id: string
  site_name: string
  floor_label: string
  section_code: string
  section_name: string
  rack_code: string
  shelf_code: string
  display_label: string
  map_x: number | null
  map_y: number | null
  map_floor_id: string | null
  active: boolean
  created_at: string
}

export interface BookCopy {
  id: string
  book_id: string
  accession_number: string
  qr_token: string
  shelf_id: string | null
  status: CopyStatus
  condition: CopyCondition
  acquired_at: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface LibrarySettings {
  id: string
  singleton_key: boolean
  library_name: string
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
  self_registration_enabled: boolean
  public_catalogue_enabled: boolean
  updated_at: string
  updated_by: string | null
}

export interface Loan {
  id: string
  copy_id: string
  borrower_id: string
  issued_by: string
  returned_by: string | null
  issued_at: string
  due_at: string
  returned_at: string | null
  status: LoanStatus
  renewal_count: number
  return_condition: CopyCondition | null
  notes: string | null
  created_at: string
}

export interface Reservation {
  id: string
  book_id: string
  requester_id: string
  status: ReservationStatus
  allocated_copy_id: string | null
  created_at: string
  ready_at: string | null
  pickup_deadline: string | null
  fulfilled_at: string | null
  cancelled_at: string | null
}

export interface Fine {
  id: string
  loan_id: string | null
  seat_booking_id?: string | null
  member_id: string
  amount_paise: number
  reason: string
  status: FineStatus
  assessed_at: string
  settled_at: string | null
  adjusted_by: string | null
  adjustment_reason: string | null
}

export interface DigitalResource {
  id: string
  title: string
  description: string | null
  book_id: string | null
  category_id: string | null
  department_id: string | null
  resource_type: DigitalResourceType
  storage_path: string | null
  external_url: string | null
  access_level: DigitalAccessLevel
  license_note: string | null
  file_size_bytes: number | null
  uploaded_by: string
  status: DigitalResourceStatus
  created_at: string
  updated_at: string
}

export interface ReadingList {
  id: string
  owner_id: string
  name: string
  description: string | null
  created_at: string
  updated_at: string
}

export interface ReadingListItem {
  id: string
  reading_list_id: string
  book_id: string | null
  digital_resource_id: string | null
  status: ReadingProgressStatus
  progress_value: number | null
  progress_unit: 'percent' | 'pages' | null
  notes: string | null
  added_at: string
}

export interface Notification {
  id: string
  recipient_id: string
  type: string
  title: string
  message: string
  related_entity_type: string | null
  related_entity_id: string | null
  read_at: string | null
  created_at: string
}

export interface AuditLog {
  id: string
  actor_id: string | null
  action: string
  entity_type: string
  entity_id: string | null
  metadata: Record<string, unknown>
  created_at: string
}

export interface BookCatalogueSummary {
  id: string
  title: string
  subtitle: string | null
  description: string | null
  isbn10: string | null
  isbn13: string | null
  publisher: string | null
  publication_year: number | null
  edition: string | null
  language: string
  category_id: string | null
  category_name: string | null
  tags: string[]
  cover_image_url: string | null
  metadata_source: string
  archived_at: string | null
  created_at: string
  updated_at: string
  author_names: string[]
  author_names_text: string
  total_copies: number
  available_copies: number
  on_loan_copies: number
  reserved_copies: number
  maintenance_copies: number
  active_holds_count: number
}

export interface BookCopyWithShelf extends BookCopy {
  shelf: Pick<
    Shelf,
    | 'id'
    | 'site_name'
    | 'floor_label'
    | 'section_code'
    | 'section_name'
    | 'rack_code'
    | 'shelf_code'
    | 'display_label'
    | 'map_x'
    | 'map_y'
    | 'map_floor_id'
  > | null
}

export interface CopyLookupItem extends BookCopyWithShelf {
  book: Pick<Book, 'id' | 'title' | 'isbn10' | 'isbn13' | 'archived_at'> | null
}

export interface CirculationLoanDetail extends Loan {
  copy: {
    id: string
    accession_number: string
    qr_token: string
    status: CopyStatus
    condition: CopyCondition
    book: Pick<Book, 'id' | 'title' | 'isbn13'> | null
    shelf: Pick<Shelf, 'id' | 'display_label'> | null
  } | null
  borrower: Pick<
    Profile,
    'id' | 'full_name' | 'member_code' | 'email' | 'status'
  > | null
}

export interface IssueCopyResult {
  loan_id: string
  copy_id: string
  accession_number: string
  book_id: string
  book_title: string
  borrower_id: string
  borrower_name: string
  borrower_code: string | null
  issued_at: string
  due_at: string
  status: LoanStatus
}

export interface ReturnCopyResult {
  loan_id: string
  copy_id: string
  accession_number: string
  book_id: string
  book_title: string
  borrower_id: string
  returned_at: string
  return_condition: CopyCondition
  copy_status: CopyStatus
  overdue_days: number
  billable_days: number
  assessed_fine_paise: number
}

export interface RenewLoanResult {
  loan_id: string
  copy_id: string
  accession_number: string
  book_title: string
  due_at: string
  renewal_count: number
}

export interface ResolvedCopyResult {
  copy: {
    id: string
    accession_number: string
    qr_token: string
    status: CopyStatus
    condition: CopyCondition
    shelf_id: string | null
  }
  book: {
    id: string
    title: string
    isbn13: string | null
    archived_at: string | null
  }
  shelf: {
    id: string
    display_label: string
    floor_label: string
    section_name: string
    rack_code: string
    shelf_code: string
  } | null
  active_loan: {
    loan_id: string
    issued_at: string
    due_at: string
    renewal_count: number
    borrower: {
      id: string
      full_name: string
      member_code: string | null
      email: string
    } | null
  } | null
}

export interface MyReservationPosition {
  id: string
  book_id: string
  book_title: string
  status: ReservationStatus
  queue_position: number | null
  allocated_copy_id: string | null
  allocated_accession_number: string | null
  created_at: string
  ready_at: string | null
  pickup_deadline: string | null
}

export interface ReservationDetail extends Reservation {
  book: Pick<Book, 'id' | 'title' | 'isbn13'> | null
  requester: Pick<
    Profile,
    'id' | 'full_name' | 'member_code' | 'email'
  > | null
  allocated_copy: Pick<BookCopy, 'id' | 'accession_number' | 'status'> | null
}

export interface FineDetail extends Fine {
  member: Pick<
    Profile,
    'id' | 'full_name' | 'member_code' | 'email'
  > | null
  loan: {
    id: string
    issued_at: string
    due_at: string
    returned_at: string | null
    copy: {
      accession_number: string
      book: Pick<Book, 'id' | 'title'> | null
    } | null
  } | null
  seat_booking: {
    id: string
    purpose_category: SeatPurposeCategory
    purpose_details: string
    starts_at: string
    ends_at: string
    seat: {
      seat_code: string
    } | null
  } | null
}

export interface DigitalResourceDetail extends DigitalResource {
  category: Pick<Category, 'id' | 'name'> | null
  department: Pick<Department, 'id' | 'name' | 'code'> | null
  book: Pick<Book, 'id' | 'title'> | null
}

export interface LibraryAnalyticsResponse {
  window_days: number | null
  summary: {
    total_titles: number
    total_copies: number
    available_copies: number
    on_loan_copies: number
    reserved_copies: number
    maintenance_copies: number
    lost_copies: number
    withdrawn_copies: number
    active_loans: number
    overdue_loans: number
    active_holds: number
    unpaid_fines_paise: number
    collected_fines_paise: number
    active_members: number
  }
  most_borrowed: Array<{
    book_id: string
    title: string
    category_name: string
    borrow_count: number
    active_holds: number
    available_copies: number
  }>
  least_circulated: Array<{
    book_id: string
    title: string
    category_name: string
    borrow_count: number
    total_copies: number
    available_copies: number
  }>
  monthly_trend: Array<{
    month_label: string
    issued_count: number
    returned_count: number
    overdue_count: number
  }>
  category_demand: Array<{
    category_name: string
    loan_count: number
    reservation_count: number
    copy_count: number
  }>
  high_demand_ratios: Array<{
    book_id: string
    title: string
    active_holds: number
    available_copies: number
    total_copies: number
    demand_ratio: number
  }>
}

export interface StudentRecommendation {
  book_id: string
  title: string
  subtitle: string | null
  category_name: string
  authors: string
  available_copies: number
  total_copies: number
  score: number
  reason: string
}

export interface ReadingListItemDetail extends ReadingListItem {
  book: {
    id: string
    title: string
    subtitle: string | null
    publisher: string | null
    publication_year: number | null
    edition: string | null
    isbn13: string | null
    author_names: string[]
    category_name: string | null
  } | null
  digital_resource: {
    id: string
    title: string
    resource_type: DigitalResourceType
    external_url: string | null
    license_note: string | null
    created_at: string
  } | null
}

export interface ProfileWithDepartment extends Profile {
  department: Pick<Department, 'id' | 'name' | 'code'> | null
}

export interface AuditLogDetail extends AuditLog {
  actor: Pick<Profile, 'id' | 'full_name' | 'member_code' | 'role' | 'email'> | null
}

export type SeatTableMode = 'reservable_academic' | 'open_walkin'
export type SeatStatus = 'active' | 'maintenance' | 'disabled'
export type SeatPurposeCategory = 'project' | 'research' | 'hackathon'
export type SeatBookingStatus =
  | 'reserved'
  | 'checked_in'
  | 'completed'
  | 'cancelled'
  | 'expired'
  | 'no_show'
  | 'breached'

export interface SeatArea {
  id: string
  name: string
  floor_label: string
  map_floor_id: string
  created_at: string
}

export interface Seat {
  id: string
  area_id: string
  seat_code: string
  table_mode: SeatTableMode
  capacity: number
  qr_token: string
  status: SeatStatus
  map_x: number | null
  map_y: number | null
  created_at: string
}

export interface SeatWithArea extends Seat {
  area: Pick<SeatArea, 'id' | 'name' | 'floor_label' | 'map_floor_id'> | null
}

export interface SeatSlotSummary {
  booking_id: string
  starts_at: string
  ends_at: string
  status: SeatBookingStatus
  purpose_category: SeatPurposeCategory
  is_mine: boolean
}

export interface SeatAvailabilityItem {
  seat_id: string
  seat_code: string
  area_name: string
  floor_label: string
  map_floor_id: string
  table_mode: SeatTableMode
  capacity: number
  seat_status: SeatStatus
  map_x: number | null
  map_y: number | null
  booked_slots: SeatSlotSummary[]
}

export interface SeatBooking {
  id: string
  seat_id: string
  student_id: string
  starts_at: string
  ends_at: string
  purpose_category: SeatPurposeCategory
  purpose_details: string
  disclaimer_accepted_at: string
  status: SeatBookingStatus
  checked_in_at: string | null
  breach_reason: string | null
  flagged_by: string | null
  created_at: string
}

export interface SeatBookingDetail extends SeatBooking {
  seat: {
    id: string
    seat_code: string
    table_mode: SeatTableMode
    qr_token?: string
    area: Pick<SeatArea, 'id' | 'name' | 'floor_label' | 'map_floor_id'> | null
  } | null
  student?: Pick<
    Profile,
    'id' | 'full_name' | 'member_code' | 'email'
  > | null
}
