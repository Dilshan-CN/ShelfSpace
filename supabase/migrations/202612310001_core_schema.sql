-- ShelfSpace Phase 1: Core Schema & Indexes
-- Covers all 17 core tables plus mandatory technical patches:
-- - library_settings.grace_period_days & library_settings.max_unpaid_fine_paise
-- - books.tags
-- - profiles.interest_category_ids
-- - digital_resources storage_path convention: resources/{resource_id}/{filename}.pdf
-- - partial unique indexes for concurrency (1 active loan/copy, 1 active reservation/borrower+book)

-- ============================================================================
-- Utility trigger function for updated_at columns
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. departments
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  code text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. categories
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  parent_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. profiles (linked 1:1 to auth.users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  member_code text UNIQUE,
  email text NOT NULL,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  course_name text,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'librarian', 'admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'pending')),
  interest_category_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. books (title-level bibliographic metadata)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text,
  description text,
  isbn10 text,
  isbn13 text,
  publisher text,
  publication_year integer CHECK (publication_year IS NULL OR (publication_year >= 1000 AND publication_year <= 2100)),
  edition text,
  language text NOT NULL DEFAULT 'English',
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  tags text[] NOT NULL DEFAULT '{}',
  cover_image_url text,
  metadata_source text NOT NULL DEFAULT 'manual',
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_books_updated_at ON public.books;
CREATE TRIGGER trg_books_updated_at
  BEFORE UPDATE ON public.books
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. authors & 6. book_authors
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.authors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.book_authors (
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.authors(id) ON DELETE CASCADE,
  PRIMARY KEY (book_id, author_id)
);

-- ============================================================================
-- 7. shelves (physical library hierarchy)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.shelves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_name text NOT NULL DEFAULT 'Main Library',
  floor_label text NOT NULL,
  section_code text NOT NULL,
  section_name text NOT NULL,
  rack_code text NOT NULL,
  shelf_code text NOT NULL,
  display_label text NOT NULL,
  map_x numeric,
  map_y numeric,
  map_floor_id text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (site_name, floor_label, section_code, rack_code, shelf_code)
);

-- ============================================================================
-- 8. book_copies (individual physical items)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.book_copies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  accession_number text NOT NULL UNIQUE,
  qr_token text NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
  shelf_id uuid REFERENCES public.shelves(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'on_loan', 'reserved', 'maintenance', 'lost', 'withdrawn')),
  condition text NOT NULL DEFAULT 'good'
    CHECK (condition IN ('new', 'good', 'worn', 'damaged', 'unusable')),
  acquired_at date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_book_copies_updated_at ON public.book_copies;
CREATE TRIGGER trg_book_copies_updated_at
  BEFORE UPDATE ON public.book_copies
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 9. library_settings (singleton operational policy configuration)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.library_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton_key boolean NOT NULL UNIQUE DEFAULT true CHECK (singleton_key = true),
  library_name text NOT NULL DEFAULT 'ShelfSpace Campus Library',
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  max_active_loans integer NOT NULL DEFAULT 5 CHECK (max_active_loans >= 1),
  loan_duration_days integer NOT NULL DEFAULT 14 CHECK (loan_duration_days >= 1),
  max_renewals integer NOT NULL DEFAULT 2 CHECK (max_renewals >= 0),
  renewal_extension_days integer NOT NULL DEFAULT 7 CHECK (renewal_extension_days >= 1),
  grace_period_days integer NOT NULL DEFAULT 0 CHECK (grace_period_days >= 0),
  fine_per_day_paise bigint NOT NULL DEFAULT 500 CHECK (fine_per_day_paise >= 0),
  fine_cap_paise bigint CHECK (fine_cap_paise IS NULL OR fine_cap_paise >= 0),
  max_unpaid_fine_paise bigint NOT NULL DEFAULT 0 CHECK (max_unpaid_fine_paise >= 0),
  reservation_pickup_hours integer NOT NULL DEFAULT 48 CHECK (reservation_pickup_hours >= 1),
  reservation_enabled boolean NOT NULL DEFAULT true,
  seat_booking_enabled boolean NOT NULL DEFAULT false,
  self_registration_enabled boolean NOT NULL DEFAULT false,
  public_catalogue_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

DROP TRIGGER IF EXISTS trg_library_settings_updated_at ON public.library_settings;
CREATE TRIGGER trg_library_settings_updated_at
  BEFORE UPDATE ON public.library_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 10. loans (circulation transactions)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  copy_id uuid NOT NULL REFERENCES public.book_copies(id) ON DELETE RESTRICT,
  borrower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  issued_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  returned_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  issued_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL,
  returned_at timestamptz,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'returned', 'lost', 'cancelled')),
  renewal_count integer NOT NULL DEFAULT 0 CHECK (renewal_count >= 0),
  return_condition text
    CHECK (return_condition IS NULL OR return_condition IN ('new', 'good', 'worn', 'damaged', 'unusable')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 11. reservations (FIFO hold queue)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  requester_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'ready', 'fulfilled', 'cancelled', 'expired', 'skipped')),
  allocated_copy_id uuid REFERENCES public.book_copies(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  ready_at timestamptz,
  pickup_deadline timestamptz,
  fulfilled_at timestamptz,
  cancelled_at timestamptz
);

-- ============================================================================
-- 12. fines (assessed in integer paise)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.fines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.loans(id) ON DELETE RESTRICT,
  member_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'unpaid'
    CHECK (status IN ('unpaid', 'paid', 'waived', 'disputed')),
  assessed_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  adjusted_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  adjustment_reason text
);

-- ============================================================================
-- 13. digital_resources (authorized digital files and open-access links)
-- Storage path convention for private 'digital-resources' bucket:
--   resources/{resource_id}/{filename}.pdf
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.digital_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  book_id uuid REFERENCES public.books(id) ON DELETE SET NULL,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  resource_type text NOT NULL DEFAULT 'pdf'
    CHECK (resource_type IN ('pdf', 'external_link', 'epub')),
  storage_path text,
  external_url text,
  access_level text NOT NULL DEFAULT 'all_members'
    CHECK (access_level IN ('all_members', 'department', 'staff_only')),
  license_note text,
  file_size_bytes bigint CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_digital_resources_pdf_path CHECK (
    resource_type <> 'pdf'
    OR (
      storage_path IS NOT NULL
      AND storage_path ~ ('^resources/' || id::text || '/[^/]+\.[pP][dD][fF]$')
    )
  ),
  CONSTRAINT chk_digital_resources_external_url CHECK (
    resource_type <> 'external_link'
    OR (
      external_url IS NOT NULL
      AND external_url ~* '^https?://'
    )
  )
);

DROP TRIGGER IF EXISTS trg_digital_resources_updated_at ON public.digital_resources;
CREATE TRIGGER trg_digital_resources_updated_at
  BEFORE UPDATE ON public.digital_resources
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 14. reading_lists & 15. reading_list_items (Personal Research Workspace)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.reading_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_reading_lists_updated_at ON public.reading_lists;
CREATE TRIGGER trg_reading_lists_updated_at
  BEFORE UPDATE ON public.reading_lists
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.reading_list_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reading_list_id uuid NOT NULL REFERENCES public.reading_lists(id) ON DELETE CASCADE,
  book_id uuid REFERENCES public.books(id) ON DELETE CASCADE,
  digital_resource_id uuid REFERENCES public.digital_resources(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'want_to_read'
    CHECK (status IN ('want_to_read', 'reading', 'completed')),
  progress_value integer CHECK (progress_value IS NULL OR progress_value >= 0),
  progress_unit text CHECK (progress_unit IS NULL OR progress_unit IN ('percent', 'pages')),
  notes text,
  added_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_reading_list_item_target CHECK (
    ((book_id IS NOT NULL)::integer + (digital_resource_id IS NOT NULL)::integer) = 1
  )
);

-- ============================================================================
-- 16. notifications
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  related_entity_type text,
  related_entity_id uuid,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 17. audit_logs (append-only operational trail)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- Performance & Concurrency Indexes
-- ============================================================================

-- Concurrency: at most 1 active loan per physical copy
CREATE UNIQUE INDEX IF NOT EXISTS idx_loans_one_active_per_copy
  ON public.loans (copy_id)
  WHERE status = 'active';

-- Concurrency: at most 1 active reservation per borrower + book
CREATE UNIQUE INDEX IF NOT EXISTS idx_reservations_one_active_per_borrower_book
  ON public.reservations (book_id, requester_id)
  WHERE status IN ('queued', 'ready');

-- Concurrency: at most 1 ready reservation per allocated physical copy
CREATE UNIQUE INDEX IF NOT EXISTS idx_reservations_one_ready_per_copy
  ON public.reservations (allocated_copy_id)
  WHERE status = 'ready' AND allocated_copy_id IS NOT NULL;

-- Unique normalized accession number
CREATE UNIQUE INDEX IF NOT EXISTS idx_book_copies_accession_norm
  ON public.book_copies (lower(btrim(accession_number)));

-- Reading list duplicate item guards
CREATE UNIQUE INDEX IF NOT EXISTS idx_reading_list_items_unique_book
  ON public.reading_list_items (reading_list_id, book_id)
  WHERE book_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reading_list_items_unique_resource
  ON public.reading_list_items (reading_list_id, digital_resource_id)
  WHERE digital_resource_id IS NOT NULL;

-- Operational lookup indexes
CREATE INDEX IF NOT EXISTS idx_profiles_role_status
  ON public.profiles (role, status);

CREATE INDEX IF NOT EXISTS idx_profiles_department
  ON public.profiles (department_id);

CREATE INDEX IF NOT EXISTS idx_books_isbn10
  ON public.books (isbn10)
  WHERE isbn10 IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_books_isbn13
  ON public.books (isbn13)
  WHERE isbn13 IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_books_category
  ON public.books (category_id);

CREATE INDEX IF NOT EXISTS idx_books_tags_gin
  ON public.books USING gin (tags);

CREATE INDEX IF NOT EXISTS idx_books_search_fts
  ON public.books USING gin (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(subtitle, ''))
  );

CREATE INDEX IF NOT EXISTS idx_book_authors_author
  ON public.book_authors (author_id);

CREATE INDEX IF NOT EXISTS idx_book_copies_book_status
  ON public.book_copies (book_id, status);

CREATE INDEX IF NOT EXISTS idx_book_copies_shelf
  ON public.book_copies (shelf_id);

CREATE INDEX IF NOT EXISTS idx_loans_borrower_status_due
  ON public.loans (borrower_id, status, due_at);

CREATE INDEX IF NOT EXISTS idx_loans_active_due
  ON public.loans (due_at)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_reservations_book_status_created
  ON public.reservations (book_id, status, created_at, id);

CREATE INDEX IF NOT EXISTS idx_reservations_requester_status
  ON public.reservations (requester_id, status);

CREATE INDEX IF NOT EXISTS idx_fines_member_status
  ON public.fines (member_id, status);

CREATE INDEX IF NOT EXISTS idx_fines_loan
  ON public.fines (loan_id);

CREATE INDEX IF NOT EXISTS idx_digital_resources_status_access_cat
  ON public.digital_resources (status, access_level, category_id);

CREATE INDEX IF NOT EXISTS idx_reading_lists_owner
  ON public.reading_lists (owner_id);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_read_created
  ON public.notifications (recipient_id, read_at, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_created
  ON public.audit_logs (entity_type, entity_id, created_at DESC);
