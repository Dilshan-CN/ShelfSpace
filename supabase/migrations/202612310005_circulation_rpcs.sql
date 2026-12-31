-- ShelfSpace Phase 2: Transactional Circulation RPCs & Catalogue Summary View
-- Implements:
-- - public.issue_copy(p_copy_id uuid, p_borrower_id uuid)
-- - public.return_copy(p_loan_id uuid, p_condition text, p_notes text DEFAULT NULL)
-- - public.request_renewal(p_loan_id uuid)
-- - public.book_catalogue_summary view

-- ============================================================================
-- 1. issue_copy: Atomic librarian/admin copy issuance with row-level locks
-- ============================================================================
CREATE OR REPLACE FUNCTION public.issue_copy(
  p_copy_id uuid,
  p_borrower_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_copy public.book_copies%ROWTYPE;
  v_book public.books%ROWTYPE;
  v_borrower public.profiles%ROWTYPE;
  v_settings public.library_settings%ROWTYPE;
  v_reservation public.reservations%ROWTYPE;
  v_loan public.loans%ROWTYPE;
  v_active_loan_count integer;
  v_unpaid_fine_paise bigint;
  v_issued_at timestamptz;
  v_due_at timestamptz;
BEGIN
  v_actor_id := auth.uid();

  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Permission denied: active librarian or admin privileges required'
      USING ERRCODE = '42501';
  END IF;

  -- Lock target physical copy to serialize concurrent issue attempts
  SELECT *
  INTO v_copy
  FROM public.book_copies
  WHERE id = p_copy_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Book copy not found'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT *
  INTO v_book
  FROM public.books
  WHERE id = v_copy.book_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parent book record not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_book.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot issue copy % because the title "%" is archived',
      v_copy.accession_number, v_book.title;
  END IF;

  -- Lock borrower profile to serialize concurrent loan-limit checks
  SELECT *
  INTO v_borrower
  FROM public.profiles
  WHERE id = p_borrower_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Borrower account not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_borrower.status <> 'active' THEN
    RAISE EXCEPTION 'Borrower account is not active (current status: %)', v_borrower.status;
  END IF;

  SELECT *
  INTO v_settings
  FROM public.library_settings
  WHERE singleton_key = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Library policy settings are not configured';
  END IF;

  -- Enforce active loan cap
  SELECT COUNT(*)::integer
  INTO v_active_loan_count
  FROM public.loans
  WHERE borrower_id = p_borrower_id
    AND status = 'active';

  IF v_active_loan_count >= v_settings.max_active_loans THEN
    RAISE EXCEPTION 'Borrowing limit reached: member already has % active loan(s) (maximum %)',
      v_active_loan_count, v_settings.max_active_loans;
  END IF;

  -- Enforce unpaid fine threshold when configured (> 0)
  SELECT COALESCE(SUM(amount_paise), 0)::bigint
  INTO v_unpaid_fine_paise
  FROM public.fines
  WHERE member_id = p_borrower_id
    AND status = 'unpaid';

  IF v_settings.max_unpaid_fine_paise > 0
     AND v_unpaid_fine_paise > v_settings.max_unpaid_fine_paise THEN
    RAISE EXCEPTION 'Borrower has unpaid fines exceeding the allowed threshold';
  END IF;

  -- Verify copy availability or matching ready reservation for this borrower
  IF v_copy.status = 'available' THEN
    NULL;
  ELSIF v_copy.status = 'reserved' THEN
    SELECT *
    INTO v_reservation
    FROM public.reservations
    WHERE allocated_copy_id = v_copy.id
      AND requester_id = p_borrower_id
      AND status = 'ready'
      AND (pickup_deadline IS NULL OR pickup_deadline >= now())
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Copy % is reserved for another borrower', v_copy.accession_number;
    END IF;

    UPDATE public.reservations
    SET status = 'fulfilled',
        fulfilled_at = now()
    WHERE id = v_reservation.id;
  ELSE
    RAISE EXCEPTION 'Copy % is not available for issue (current status: %)',
      v_copy.accession_number, v_copy.status;
  END IF;

  v_issued_at := now();
  v_due_at := v_issued_at + make_interval(days => v_settings.loan_duration_days);

  INSERT INTO public.loans (
    copy_id,
    borrower_id,
    issued_by,
    issued_at,
    due_at,
    status,
    renewal_count
  )
  VALUES (
    v_copy.id,
    p_borrower_id,
    v_actor_id,
    v_issued_at,
    v_due_at,
    'active',
    0
  )
  RETURNING * INTO v_loan;

  UPDATE public.book_copies
  SET status = 'on_loan'
  WHERE id = v_copy.id;

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_actor_id,
    'loan.issued',
    'loan',
    v_loan.id,
    jsonb_build_object(
      'copy_id', v_copy.id,
      'accession_number', v_copy.accession_number,
      'book_id', v_book.id,
      'borrower_id', p_borrower_id,
      'due_at', v_due_at
    )
  );

  INSERT INTO public.notifications (
    recipient_id,
    type,
    title,
    message,
    related_entity_type,
    related_entity_id
  )
  VALUES (
    p_borrower_id,
    'loan_issued',
    'Book issued',
    format('Copy %s of "%s" has been issued to your account. Due date: %s.',
      v_copy.accession_number,
      v_book.title,
      to_char(v_due_at AT TIME ZONE v_settings.timezone, 'DD Mon YYYY')
    ),
    'loan',
    v_loan.id
  );

  RETURN jsonb_build_object(
    'loan_id', v_loan.id,
    'copy_id', v_copy.id,
    'accession_number', v_copy.accession_number,
    'book_id', v_book.id,
    'book_title', v_book.title,
    'borrower_id', v_borrower.id,
    'borrower_name', v_borrower.full_name,
    'borrower_code', v_borrower.member_code,
    'issued_at', v_loan.issued_at,
    'due_at', v_loan.due_at,
    'status', v_loan.status
  );
END;
$$;

-- ============================================================================
-- 2. return_copy: Atomic return, fine assessment, and copy state transition
-- ============================================================================
CREATE OR REPLACE FUNCTION public.return_copy(
  p_loan_id uuid,
  p_condition text,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_loan public.loans%ROWTYPE;
  v_copy public.book_copies%ROWTYPE;
  v_book public.books%ROWTYPE;
  v_settings public.library_settings%ROWTYPE;
  v_returned_at timestamptz;
  v_days_late integer;
  v_billable_days integer;
  v_assessed_fine_paise bigint := 0;
  v_next_copy_status text;
BEGIN
  v_actor_id := auth.uid();

  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Permission denied: active librarian or admin privileges required'
      USING ERRCODE = '42501';
  END IF;

  IF p_condition IS NULL OR p_condition NOT IN ('new', 'good', 'worn', 'damaged', 'unusable') THEN
    RAISE EXCEPTION 'Invalid return condition: %', COALESCE(p_condition, 'null');
  END IF;

  -- Lock loan row to reject concurrent double-returns cleanly
  SELECT *
  INTO v_loan
  FROM public.loans
  WHERE id = p_loan_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan record not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_loan.status <> 'active' THEN
    RAISE EXCEPTION 'Loan is already % and cannot be returned again', v_loan.status;
  END IF;

  SELECT *
  INTO v_copy
  FROM public.book_copies
  WHERE id = v_loan.copy_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Associated book copy not found'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT *
  INTO v_book
  FROM public.books
  WHERE id = v_copy.book_id;

  SELECT *
  INTO v_settings
  FROM public.library_settings
  WHERE singleton_key = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Library policy settings are not configured';
  END IF;

  v_returned_at := now();

  UPDATE public.loans
  SET returned_at = v_returned_at,
      returned_by = v_actor_id,
      return_condition = p_condition,
      notes = COALESCE(NULLIF(btrim(p_notes), ''), notes),
      status = 'returned'
  WHERE id = v_loan.id;

  -- Calculate overdue fine in integer paise using configured library timezone
  v_days_late := GREATEST(
    0,
    (
      (v_returned_at AT TIME ZONE v_settings.timezone)::date
      - (v_loan.due_at AT TIME ZONE v_settings.timezone)::date
    )
  );
  v_billable_days := GREATEST(0, v_days_late - v_settings.grace_period_days);
  v_assessed_fine_paise := v_billable_days::bigint * v_settings.fine_per_day_paise;

  IF v_settings.fine_cap_paise IS NOT NULL AND v_assessed_fine_paise > v_settings.fine_cap_paise THEN
    v_assessed_fine_paise := v_settings.fine_cap_paise;
  END IF;

  IF v_assessed_fine_paise > 0 THEN
    INSERT INTO public.fines (
      loan_id,
      member_id,
      amount_paise,
      reason,
      status,
      assessed_at
    )
    VALUES (
      v_loan.id,
      v_loan.borrower_id,
      v_assessed_fine_paise,
      format('Overdue return: %s billable day(s) after %s-day grace period',
        v_billable_days, v_settings.grace_period_days
      ),
      'unpaid',
      v_returned_at
    );
  END IF;

  IF p_condition IN ('damaged', 'unusable') THEN
    v_next_copy_status := 'maintenance';
  ELSE
    -- Phase 4 reservation queue allocation hook:
    -- When reservation queue auto-allocation is enabled in Phase 4, inspect
    -- earliest eligible 'queued' reservation for v_copy.book_id here and
    -- allocate copy with status = 'reserved' before falling back to 'available'.
    v_next_copy_status := 'available';
  END IF;

  UPDATE public.book_copies
  SET status = v_next_copy_status,
      condition = p_condition
  WHERE id = v_copy.id;

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_actor_id,
    'loan.returned',
    'loan',
    v_loan.id,
    jsonb_build_object(
      'copy_id', v_copy.id,
      'accession_number', v_copy.accession_number,
      'return_condition', p_condition,
      'next_copy_status', v_next_copy_status,
      'days_late', v_days_late,
      'billable_days', v_billable_days,
      'assessed_fine_paise', v_assessed_fine_paise
    )
  );

  INSERT INTO public.notifications (
    recipient_id,
    type,
    title,
    message,
    related_entity_type,
    related_entity_id
  )
  VALUES (
    v_loan.borrower_id,
    'loan_returned',
    'Book returned',
    CASE
      WHEN v_assessed_fine_paise > 0 THEN
        format('Copy %s of "%s" was returned. Overdue fine assessed: INR %s.',
          v_copy.accession_number,
          v_book.title,
          to_char((v_assessed_fine_paise::numeric / 100.0), 'FM999999990.00')
        )
      ELSE
        format('Copy %s of "%s" has been returned cleanly.',
          v_copy.accession_number,
          v_book.title
        )
    END,
    'loan',
    v_loan.id
  );

  RETURN jsonb_build_object(
    'loan_id', v_loan.id,
    'copy_id', v_copy.id,
    'accession_number', v_copy.accession_number,
    'book_id', v_book.id,
    'book_title', v_book.title,
    'borrower_id', v_loan.borrower_id,
    'returned_at', v_returned_at,
    'return_condition', p_condition,
    'copy_status', v_next_copy_status,
    'overdue_days', v_days_late,
    'billable_days', v_billable_days,
    'assessed_fine_paise', v_assessed_fine_paise
  );
END;
$$;

-- ============================================================================
-- 3. request_renewal: Borrower or staff loan renewal with policy & hold checks
-- ============================================================================
CREATE OR REPLACE FUNCTION public.request_renewal(
  p_loan_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_loan public.loans%ROWTYPE;
  v_copy public.book_copies%ROWTYPE;
  v_book public.books%ROWTYPE;
  v_settings public.library_settings%ROWTYPE;
  v_has_blocking_hold boolean;
  v_new_due_at timestamptz;
  v_new_renewal_count integer;
BEGIN
  v_actor_id := auth.uid();

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_loan
  FROM public.loans
  WHERE id = p_loan_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan record not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    public.is_active_staff()
    OR (v_loan.borrower_id = v_actor_id AND public.current_user_status() = 'active')
  ) THEN
    RAISE EXCEPTION 'Permission denied: you are not authorized to renew this loan'
      USING ERRCODE = '42501';
  END IF;

  IF v_loan.status <> 'active' THEN
    RAISE EXCEPTION 'Only active loans can be renewed (current status: %)', v_loan.status;
  END IF;

  IF v_loan.due_at < now() THEN
    RAISE EXCEPTION 'Overdue loans cannot be renewed. Please return the copy to the circulation desk.';
  END IF;

  SELECT *
  INTO v_settings
  FROM public.library_settings
  WHERE singleton_key = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Library policy settings are not configured';
  END IF;

  IF v_loan.renewal_count >= v_settings.max_renewals THEN
    RAISE EXCEPTION 'Renewal limit reached (maximum % renewal(s) allowed)', v_settings.max_renewals;
  END IF;

  SELECT *
  INTO v_copy
  FROM public.book_copies
  WHERE id = v_loan.copy_id;

  SELECT *
  INTO v_book
  FROM public.books
  WHERE id = v_copy.book_id;

  SELECT EXISTS (
    SELECT 1
    FROM public.reservations
    WHERE book_id = v_copy.book_id
      AND status IN ('queued', 'ready')
  )
  INTO v_has_blocking_hold;

  IF v_has_blocking_hold THEN
    RAISE EXCEPTION 'Renewal blocked: another member has an active reservation for "%"', v_book.title;
  END IF;

  v_new_due_at := v_loan.due_at + make_interval(days => v_settings.renewal_extension_days);
  v_new_renewal_count := v_loan.renewal_count + 1;

  UPDATE public.loans
  SET due_at = v_new_due_at,
      renewal_count = v_new_renewal_count
  WHERE id = v_loan.id;

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_actor_id,
    'loan.renewed',
    'loan',
    v_loan.id,
    jsonb_build_object(
      'copy_id', v_copy.id,
      'accession_number', v_copy.accession_number,
      'previous_due_at', v_loan.due_at,
      'new_due_at', v_new_due_at,
      'renewal_count', v_new_renewal_count
    )
  );

  INSERT INTO public.notifications (
    recipient_id,
    type,
    title,
    message,
    related_entity_type,
    related_entity_id
  )
  VALUES (
    v_loan.borrower_id,
    'loan_renewed',
    'Loan renewed',
    format('Loan for "%s" (%s) was renewed. New due date: %s.',
      v_book.title,
      v_copy.accession_number,
      to_char(v_new_due_at AT TIME ZONE v_settings.timezone, 'DD Mon YYYY')
    ),
    'loan',
    v_loan.id
  );

  RETURN jsonb_build_object(
    'loan_id', v_loan.id,
    'copy_id', v_copy.id,
    'accession_number', v_copy.accession_number,
    'book_title', v_book.title,
    'due_at', v_new_due_at,
    'renewal_count', v_new_renewal_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.issue_copy(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.return_copy(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.request_renewal(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.issue_copy(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.return_copy(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_renewal(uuid) TO authenticated;

-- ============================================================================
-- 4. book_catalogue_summary view (pre-aggregated to avoid join multiplication)
-- ============================================================================
CREATE OR REPLACE VIEW public.book_catalogue_summary AS
WITH author_agg AS (
  SELECT
    ba.book_id,
    array_agg(a.name ORDER BY a.name) AS author_names,
    string_agg(a.name, ', ' ORDER BY a.name) AS author_names_text
  FROM public.book_authors ba
  JOIN public.authors a ON a.id = ba.author_id
  GROUP BY ba.book_id
),
copy_agg AS (
  SELECT
    bc.book_id,
    COUNT(*)::bigint AS total_copies,
    COUNT(*) FILTER (WHERE bc.status = 'available')::bigint AS available_copies,
    COUNT(*) FILTER (WHERE bc.status = 'on_loan')::bigint AS on_loan_copies,
    COUNT(*) FILTER (WHERE bc.status = 'reserved')::bigint AS reserved_copies,
    COUNT(*) FILTER (WHERE bc.status = 'maintenance')::bigint AS maintenance_copies
  FROM public.book_copies bc
  GROUP BY bc.book_id
),
hold_agg AS (
  SELECT
    r.book_id,
    COUNT(*)::bigint AS active_holds_count
  FROM public.reservations r
  WHERE r.status IN ('queued', 'ready')
  GROUP BY r.book_id
)
SELECT
  b.id,
  b.title,
  b.subtitle,
  b.description,
  b.isbn10,
  b.isbn13,
  b.publisher,
  b.publication_year,
  b.edition,
  b.language,
  b.category_id,
  c.name AS category_name,
  b.tags,
  b.cover_image_url,
  b.metadata_source,
  b.archived_at,
  b.created_at,
  b.updated_at,
  COALESCE(aa.author_names, '{}'::text[]) AS author_names,
  COALESCE(aa.author_names_text, '') AS author_names_text,
  COALESCE(ca.total_copies, 0)::bigint AS total_copies,
  COALESCE(ca.available_copies, 0)::bigint AS available_copies,
  COALESCE(ca.on_loan_copies, 0)::bigint AS on_loan_copies,
  COALESCE(ca.reserved_copies, 0)::bigint AS reserved_copies,
  COALESCE(ca.maintenance_copies, 0)::bigint AS maintenance_copies,
  COALESCE(ha.active_holds_count, 0)::bigint AS active_holds_count
FROM public.books b
LEFT JOIN public.categories c ON c.id = b.category_id
LEFT JOIN author_agg aa ON aa.book_id = b.id
LEFT JOIN copy_agg ca ON ca.book_id = b.id
LEFT JOIN hold_agg ha ON ha.book_id = b.id;

REVOKE ALL ON public.book_catalogue_summary FROM PUBLIC, anon;
GRANT SELECT ON public.book_catalogue_summary TO authenticated;

NOTIFY pgrst, 'reload schema';
