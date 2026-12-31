-- ShelfSpace Phase 1: Row Level Security (RLS) Policies & Least-Privilege Grants
-- Enabled on all 17 core tables. Zero direct client mutations on loans,
-- reservations, fines, and audit_logs (those transition via Phase 2 RPCs).

-- Explicit schema & least-privilege table grants so PostgREST authenticated
-- requests do not depend on implicit ALTER DEFAULT PRIVILEGES.
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.departments,
  public.categories,
  public.books,
  public.authors,
  public.book_authors,
  public.shelves,
  public.book_copies,
  public.digital_resources,
  public.reading_lists,
  public.reading_list_items
TO authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE
  public.profiles,
  public.library_settings
TO authenticated;

GRANT SELECT, UPDATE ON TABLE
  public.notifications
TO authenticated;

GRANT SELECT ON TABLE
  public.loans,
  public.reservations,
  public.fines,
  public.audit_logs
TO authenticated;

REVOKE ALL ON TABLE
  public.profiles,
  public.library_settings,
  public.loans,
  public.reservations,
  public.fines,
  public.digital_resources,
  public.reading_lists,
  public.reading_list_items,
  public.notifications,
  public.audit_logs
FROM anon;

ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_authors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shelves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_copies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.library_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- departments
-- ============================================================================
DROP POLICY IF EXISTS "Authenticated users can view departments" ON public.departments;
CREATE POLICY "Authenticated users can view departments"
  ON public.departments FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can manage departments" ON public.departments;
CREATE POLICY "Admins can manage departments"
  ON public.departments FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- ============================================================================
-- categories
-- ============================================================================
DROP POLICY IF EXISTS "Authenticated users can view categories" ON public.categories;
CREATE POLICY "Authenticated users can view categories"
  ON public.categories FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Staff can insert categories" ON public.categories;
CREATE POLICY "Staff can insert categories"
  ON public.categories FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Staff can update categories" ON public.categories;
CREATE POLICY "Staff can update categories"
  ON public.categories FOR UPDATE
  TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can delete categories" ON public.categories;
CREATE POLICY "Admins can delete categories"
  ON public.categories FOR DELETE
  TO authenticated
  USING (public.is_active_admin());

-- ============================================================================
-- profiles (non-recursive via SECURITY DEFINER helpers)
-- ============================================================================
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS "Active staff can view member profiles" ON public.profiles;
CREATE POLICY "Active staff can view member profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can insert profiles" ON public.profiles;
CREATE POLICY "Admins can insert profiles"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active users can update own permitted profile fields" ON public.profiles;
CREATE POLICY "Active users can update own permitted profile fields"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() AND status = 'active')
  WITH CHECK (id = auth.uid() AND status = 'active');

DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
CREATE POLICY "Admins can update any profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- ============================================================================
-- books, authors, book_authors
-- ============================================================================
DROP POLICY IF EXISTS "Authenticated users can view books" ON public.books;
CREATE POLICY "Authenticated users can view books"
  ON public.books FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Staff can insert books" ON public.books;
CREATE POLICY "Staff can insert books"
  ON public.books FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Staff can update books" ON public.books;
CREATE POLICY "Staff can update books"
  ON public.books FOR UPDATE
  TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can delete books" ON public.books;
CREATE POLICY "Admins can delete books"
  ON public.books FOR DELETE
  TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "Authenticated users can view authors" ON public.authors;
CREATE POLICY "Authenticated users can view authors"
  ON public.authors FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Staff can insert authors" ON public.authors;
CREATE POLICY "Staff can insert authors"
  ON public.authors FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Staff can update authors" ON public.authors;
CREATE POLICY "Staff can update authors"
  ON public.authors FOR UPDATE
  TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Authenticated users can view book_authors" ON public.book_authors;
CREATE POLICY "Authenticated users can view book_authors"
  ON public.book_authors FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Staff can manage book_authors" ON public.book_authors;
CREATE POLICY "Staff can manage book_authors"
  ON public.book_authors FOR ALL
  TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

-- ============================================================================
-- shelves
-- ============================================================================
DROP POLICY IF EXISTS "Authenticated users can view shelves" ON public.shelves;
CREATE POLICY "Authenticated users can view shelves"
  ON public.shelves FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Staff can insert shelves" ON public.shelves;
CREATE POLICY "Staff can insert shelves"
  ON public.shelves FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Staff can update shelves" ON public.shelves;
CREATE POLICY "Staff can update shelves"
  ON public.shelves FOR UPDATE
  TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can delete shelves" ON public.shelves;
CREATE POLICY "Admins can delete shelves"
  ON public.shelves FOR DELETE
  TO authenticated
  USING (public.is_active_admin());

-- ============================================================================
-- book_copies
-- ============================================================================
DROP POLICY IF EXISTS "Authenticated users can view book copies" ON public.book_copies;
CREATE POLICY "Authenticated users can view book copies"
  ON public.book_copies FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Staff can insert book copies" ON public.book_copies;
CREATE POLICY "Staff can insert book copies"
  ON public.book_copies FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Staff can update book copies" ON public.book_copies;
CREATE POLICY "Staff can update book copies"
  ON public.book_copies FOR UPDATE
  TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can delete book copies" ON public.book_copies;
CREATE POLICY "Admins can delete book copies"
  ON public.book_copies FOR DELETE
  TO authenticated
  USING (public.is_active_admin());

-- ============================================================================
-- library_settings
-- ============================================================================
DROP POLICY IF EXISTS "Authenticated users can view library settings" ON public.library_settings;
CREATE POLICY "Authenticated users can view library settings"
  ON public.library_settings FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can update library settings" ON public.library_settings;
CREATE POLICY "Admins can update library settings"
  ON public.library_settings FOR UPDATE
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Admins can insert library settings" ON public.library_settings;
CREATE POLICY "Admins can insert library settings"
  ON public.library_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin());

-- ============================================================================
-- loans (read-only for clients; mutations via transactional RPCs only)
-- ============================================================================
DROP POLICY IF EXISTS "Borrowers can view own loans" ON public.loans;
CREATE POLICY "Borrowers can view own loans"
  ON public.loans FOR SELECT
  TO authenticated
  USING (borrower_id = auth.uid());

DROP POLICY IF EXISTS "Active staff can view all loans" ON public.loans;
CREATE POLICY "Active staff can view all loans"
  ON public.loans FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

-- ============================================================================
-- reservations (read-only for clients; mutations via transactional RPCs only)
-- ============================================================================
DROP POLICY IF EXISTS "Requesters can view own reservations" ON public.reservations;
CREATE POLICY "Requesters can view own reservations"
  ON public.reservations FOR SELECT
  TO authenticated
  USING (requester_id = auth.uid());

DROP POLICY IF EXISTS "Active staff can view all reservations" ON public.reservations;
CREATE POLICY "Active staff can view all reservations"
  ON public.reservations FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

-- ============================================================================
-- fines (read-only for clients; mutations via transactional RPCs only)
-- ============================================================================
DROP POLICY IF EXISTS "Members can view own fines" ON public.fines;
CREATE POLICY "Members can view own fines"
  ON public.fines FOR SELECT
  TO authenticated
  USING (member_id = auth.uid());

DROP POLICY IF EXISTS "Active staff can view all fines" ON public.fines;
CREATE POLICY "Active staff can view all fines"
  ON public.fines FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

-- ============================================================================
-- digital_resources
-- ============================================================================
DROP POLICY IF EXISTS "Active staff can view all digital resources" ON public.digital_resources;
CREATE POLICY "Active staff can view all digital resources"
  ON public.digital_resources FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Active members can view permitted digital resources" ON public.digital_resources;
CREATE POLICY "Active members can view permitted digital resources"
  ON public.digital_resources FOR SELECT
  TO authenticated
  USING (
    public.current_user_status() = 'active'
    AND status = 'active'
    AND (
      access_level = 'all_members'
      OR (
        access_level = 'department'
        AND department_id IS NOT NULL
        AND department_id = public.current_user_department_id()
      )
    )
  );

DROP POLICY IF EXISTS "Staff can insert digital resources" ON public.digital_resources;
CREATE POLICY "Staff can insert digital resources"
  ON public.digital_resources FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Staff can update digital resources" ON public.digital_resources;
CREATE POLICY "Staff can update digital resources"
  ON public.digital_resources FOR UPDATE
  TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can delete digital resources" ON public.digital_resources;
CREATE POLICY "Admins can delete digital resources"
  ON public.digital_resources FOR DELETE
  TO authenticated
  USING (public.is_active_admin());

-- ============================================================================
-- reading_lists & reading_list_items (strictly private to student owner)
-- ============================================================================
DROP POLICY IF EXISTS "Owners can manage own reading lists" ON public.reading_lists;
CREATE POLICY "Owners can manage own reading lists"
  ON public.reading_lists FOR ALL
  TO authenticated
  USING (owner_id = auth.uid() AND public.current_user_status() = 'active')
  WITH CHECK (owner_id = auth.uid() AND public.current_user_status() = 'active');

DROP POLICY IF EXISTS "Owners can manage own reading list items" ON public.reading_list_items;
CREATE POLICY "Owners can manage own reading list items"
  ON public.reading_list_items FOR ALL
  TO authenticated
  USING (
    public.current_user_status() = 'active'
    AND EXISTS (
      SELECT 1
      FROM public.reading_lists rl
      WHERE rl.id = reading_list_id
        AND rl.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    public.current_user_status() = 'active'
    AND EXISTS (
      SELECT 1
      FROM public.reading_lists rl
      WHERE rl.id = reading_list_id
        AND rl.owner_id = auth.uid()
    )
  );

-- ============================================================================
-- notifications
-- ============================================================================
DROP POLICY IF EXISTS "Recipients can view own notifications" ON public.notifications;
CREATE POLICY "Recipients can view own notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (recipient_id = auth.uid());

DROP POLICY IF EXISTS "Recipients can mark own notifications read" ON public.notifications;
CREATE POLICY "Recipients can mark own notifications read"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (recipient_id = auth.uid() AND public.current_user_status() = 'active')
  WITH CHECK (recipient_id = auth.uid() AND public.current_user_status() = 'active');

-- ============================================================================
-- audit_logs (append-only; readable by active staff only)
-- ============================================================================
DROP POLICY IF EXISTS "Active staff can read audit logs" ON public.audit_logs;
CREATE POLICY "Active staff can read audit logs"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

NOTIFY pgrst, 'reload schema';
