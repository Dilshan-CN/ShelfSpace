-- ShelfSpace Phase 4: Reservations Queue, Fines Settlement, and Realtime Notifications
-- Implements:
-- - Internal FIFO allocation helper public._allocate_copy_to_next_hold(p_copy_id uuid)
-- - public.expire_reservations(p_book_id uuid DEFAULT NULL)
-- - public.place_reservation(p_book_id uuid)
-- - public.cancel_reservation(p_reservation_id uuid)
-- - public.get_my_reservation_positions()
-- - Upgraded public.return_copy(...) with automatic FIFO queue allocation
-- - Upgraded public.issue_copy(...) with lazy expiry + matching ready reservation fulfillment
-- - public.mark_fine_paid(p_fine_id uuid, p_note text DEFAULT NULL)
-- - public.waive_fine(p_fine_id uuid, p_reason text)
-- - Realtime publication registration for public.notifications

-- ============================================================================
-- 0. Internal FIFO Allocation Helper (revoked from client roles)
-- Caller MUST already hold a FOR UPDATE lock on public.book_copies(id = p_copy_id).
-- ============================================================================
CREATE OR REPLACE FUNCTION public._allocate_copy_to_next_hold(
  p_copy_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_copy public.book_copies%ROWTYPE;
  v_book public.books%ROWTYPE;
  v_settings public.library_settings%ROWTYPE;
  v_next_res public.reservations%ROWTYPE;
  v_ready_at timestamptz;
  v_pickup_deadline timestamptz;
BEGIN
  SELECT *
  INTO v_copy
  FROM public.book_copies
  WHERE id = p_copy_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT *
  INTO v_book
  FROM public.books
  WHERE id = v_copy.book_id;

  SELECT *
  INTO v_settings
  FROM public.library_settings
  WHERE singleton_key = true;

  IF NOT FOUND
     OR v_book.archived_at IS NOT NULL
     OR NOT v_settings.reservation_enabled
     OR v_copy.condition IN ('damaged', 'unusable') THEN
    UPDATE public.book_copies
    SET status = CASE
      WHEN v_copy.condition IN ('damaged', 'unusable') THEN 'maintenance'
      ELSE 'available'
    END
    WHERE id = p_copy_id;
    RETURN NULL;
  END IF;

  -- Select earliest eligible queued reservation (active borrower, FIFO order)
  SELECT r.*
  INTO v_next_res
  FROM public.reservations r
  JOIN public.profiles p ON p.id = r.requester_id
  WHERE r.book_id = v_copy.book_id
    AND r.status = 'queued'
    AND p.status = 'active'
  ORDER BY r.created_at ASC, r.id ASC
  LIMIT 1
  FOR UPDATE OF r SKIP LOCKED;

  IF NOT FOUND THEN
    UPDATE public.book_copies
    SET status = 'available'
    WHERE id = p_copy_id;
    RETURN NULL;
  END IF;

  v_ready_at := now();
  v_pickup_deadline := v_ready_at + make_interval(hours => v_settings.reservation_pickup_hours);

  UPDATE public.reservations
  SET status = 'ready',
      allocated_copy_id = p_copy_id,
      ready_at = v_ready_at,
      pickup_deadline = v_pickup_deadline
  WHERE id = v_next_res.id;

  UPDATE public.book_copies
  SET status = 'reserved'
  WHERE id = p_copy_id;

  INSERT INTO public.notifications (
    recipient_id,
    type,
    title,
    message,
    related_entity_type,
    related_entity_id
  )
  VALUES (
    v_next_res.requester_id,
    'reservation_ready',
    'Reserved book ready for pickup',
    format(
      'Copy %s of "%s" is reserved for you. Pick it up before %s.',
      v_copy.accession_number,
      v_book.title,
      to_char(v_pickup_deadline AT TIME ZONE v_settings.timezone, 'DD Mon YYYY HH12:MI AM')
    ),
    'reservation',
    v_next_res.id
  );

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    auth.uid(),
    'reservation.allocated',
    'reservation',
    v_next_res.id,
    jsonb_build_object(
      'book_id', v_book.id,
      'copy_id', p_copy_id,
      'accession_number', v_copy.accession_number,
      'requester_id', v_next_res.requester_id,
      'pickup_deadline', v_pickup_deadline
    )
  );

  RETURN v_next_res.id;
END;
$$;

REVOKE ALL ON FUNCTION public._allocate_copy_to_next_hold(uuid) FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 1. expire_reservations: Lazy/staff expiry of unclaimed ready holds
-- ============================================================================
CREATE OR REPLACE FUNCTION public.expire_reservations(
  p_book_id uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_res public.reservations%ROWTYPE;
  v_copy public.book_copies%ROWTYPE;
  v_book_title text;
  v_expired_count integer := 0;
BEGIN
  IF auth.uid() IS NULL OR public.current_user_status() <> 'active' THEN
    RAISE EXCEPTION 'Authentication with an active account is required'
      USING ERRCODE = '42501';
  END IF;

  FOR v_res IN
    SELECT r.*
    FROM public.reservations r
    WHERE r.status = 'ready'
      AND r.pickup_deadline IS NOT NULL
      AND r.pickup_deadline < now()
      AND (p_book_id IS NULL OR r.book_id = p_book_id)
    ORDER BY r.pickup_deadline ASC, r.id ASC
    FOR UPDATE OF r SKIP LOCKED
  LOOP
    -- Mark expired first so idx_reservations_one_ready_per_copy frees allocated_copy_id
    UPDATE public.reservations
    SET status = 'expired'
    WHERE id = v_res.id;

    SELECT title INTO v_book_title
    FROM public.books
    WHERE id = v_res.book_id;

    INSERT INTO public.notifications (
      recipient_id,
      type,
      title,
      message,
      related_entity_type,
      related_entity_id
    )
    VALUES (
      v_res.requester_id,
      'reservation_expired',
      'Reservation pickup window expired',
      format(
        'Your hold on "%s" expired because it was not collected before the pickup deadline.',
        COALESCE(v_book_title, 'this title')
      ),
      'reservation',
      v_res.id
    );

    INSERT INTO public.audit_logs (
      actor_id,
      action,
      entity_type,
      entity_id,
      metadata
    )
    VALUES (
      auth.uid(),
      'reservation.expired',
      'reservation',
      v_res.id,
      jsonb_build_object(
        'book_id', v_res.book_id,
        'requester_id', v_res.requester_id,
        'allocated_copy_id', v_res.allocated_copy_id,
        'pickup_deadline', v_res.pickup_deadline
      )
    );

    IF v_res.allocated_copy_id IS NOT NULL THEN
      SELECT *
      INTO v_copy
      FROM public.book_copies
      WHERE id = v_res.allocated_copy_id
      FOR UPDATE;

      IF FOUND AND v_copy.status = 'reserved' THEN
        PERFORM public._allocate_copy_to_next_hold(v_copy.id);
      END IF;
    END IF;

    v_expired_count := v_expired_count + 1;
  END LOOP;

  RETURN v_expired_count;
END;
$$;

-- ============================================================================
-- 2. place_reservation: FIFO queue placement when 0 available copies exist
-- ============================================================================
CREATE OR REPLACE FUNCTION public.place_reservation(
  p_book_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_settings public.library_settings%ROWTYPE;
  v_book public.books%ROWTYPE;
  v_available_count integer;
  v_circulable_count integer;
  v_reservation public.reservations%ROWTYPE;
  v_position integer;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL OR public.current_user_status() <> 'active' THEN
    RAISE EXCEPTION 'Only active library members can place reservations'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_settings
  FROM public.library_settings
  WHERE singleton_key = true;

  IF NOT FOUND OR NOT v_settings.reservation_enabled THEN
    RAISE EXCEPTION 'Reservations are currently disabled by library policy';
  END IF;

  -- Lock parent title row to serialize against concurrent copy availability changes
  SELECT *
  INTO v_book
  FROM public.books
  WHERE id = p_book_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Book title not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_book.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot reserve an archived book title';
  END IF;

  -- Run lazy expiry first so stale holds release before availability check
  PERFORM public.expire_reservations(p_book_id);

  SELECT
    COUNT(*) FILTER (WHERE status = 'available')::integer,
    COUNT(*) FILTER (WHERE status IN ('available', 'on_loan', 'reserved', 'maintenance'))::integer
  INTO v_available_count, v_circulable_count
  FROM public.book_copies
  WHERE book_id = p_book_id;

  IF v_circulable_count = 0 THEN
    RAISE EXCEPTION 'No physical copies are registered for "%"', v_book.title;
  END IF;

  IF v_available_count > 0 THEN
    RAISE EXCEPTION 'Copies of "%" are currently available on shelf (% available). Borrow at the circulation desk instead of reserving.',
      v_book.title, v_available_count;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.reservations
    WHERE book_id = p_book_id
      AND requester_id = v_user_id
      AND status IN ('queued', 'ready')
  ) THEN
    RAISE EXCEPTION 'You already have an active reservation for "%"', v_book.title;
  END IF;

  INSERT INTO public.reservations (
    book_id,
    requester_id,
    status
  )
  VALUES (
    p_book_id,
    v_user_id,
    'queued'
  )
  RETURNING * INTO v_reservation;

  SELECT COUNT(*)::integer
  INTO v_position
  FROM public.reservations
  WHERE book_id = p_book_id
    AND status = 'queued'
    AND (created_at, id) <= (v_reservation.created_at, v_reservation.id);

  INSERT INTO public.notifications (
    recipient_id,
    type,
    title,
    message,
    related_entity_type,
    related_entity_id
  )
  VALUES (
    v_user_id,
    'reservation_placed',
    'Reservation added to queue',
    format('You are #%s in the reservation queue for "%s".', v_position, v_book.title),
    'reservation',
    v_reservation.id
  );

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_user_id,
    'reservation.placed',
    'reservation',
    v_reservation.id,
    jsonb_build_object(
      'book_id', p_book_id,
      'requester_id', v_user_id,
      'queue_position', v_position
    )
  );

  RETURN jsonb_build_object(
    'id', v_reservation.id,
    'book_id', v_reservation.book_id,
    'book_title', v_book.title,
    'requester_id', v_reservation.requester_id,
    'status', v_reservation.status,
    'queue_position', v_position,
    'created_at', v_reservation.created_at
  );
END;
$$;

-- ============================================================================
-- 3. cancel_reservation: Requester or staff cancels & reallocates ready copy
-- ============================================================================
CREATE OR REPLACE FUNCTION public.cancel_reservation(
  p_reservation_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_res public.reservations%ROWTYPE;
  v_copy public.book_copies%ROWTYPE;
  v_book_title text;
  v_was_ready boolean;
  v_reallocated_to uuid := NULL;
  v_final_copy_status text := NULL;
BEGIN
  v_actor_id := auth.uid();

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_res
  FROM public.reservations
  WHERE id = p_reservation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation record not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    public.is_active_staff()
    OR (v_res.requester_id = v_actor_id AND public.current_user_status() = 'active')
  ) THEN
    RAISE EXCEPTION 'Permission denied: cannot cancel this reservation'
      USING ERRCODE = '42501';
  END IF;

  IF v_res.status NOT IN ('queued', 'ready') THEN
    RAISE EXCEPTION 'Reservation is already % and cannot be cancelled', v_res.status;
  END IF;

  v_was_ready := (v_res.status = 'ready');

  UPDATE public.reservations
  SET status = 'cancelled',
      cancelled_at = now()
  WHERE id = v_res.id;

  SELECT title INTO v_book_title
  FROM public.books
  WHERE id = v_res.book_id;

  IF v_was_ready AND v_res.allocated_copy_id IS NOT NULL THEN
    SELECT *
    INTO v_copy
    FROM public.book_copies
    WHERE id = v_res.allocated_copy_id
    FOR UPDATE;

    IF FOUND AND v_copy.status = 'reserved' THEN
      v_reallocated_to := public._allocate_copy_to_next_hold(v_copy.id);
      SELECT status INTO v_final_copy_status
      FROM public.book_copies
      WHERE id = v_copy.id;
    END IF;
  END IF;

  INSERT INTO public.notifications (
    recipient_id,
    type,
    title,
    message,
    related_entity_type,
    related_entity_id
  )
  VALUES (
    v_res.requester_id,
    'reservation_cancelled',
    'Reservation cancelled',
    format('Your reservation for "%s" has been cancelled.', COALESCE(v_book_title, 'this title')),
    'reservation',
    v_res.id
  );

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_actor_id,
    'reservation.cancelled',
    'reservation',
    v_res.id,
    jsonb_build_object(
      'book_id', v_res.book_id,
      'was_ready', v_was_ready,
      'allocated_copy_id', v_res.allocated_copy_id,
      'reallocated_reservation_id', v_reallocated_to
    )
  );

  RETURN jsonb_build_object(
    'id', v_res.id,
    'status', 'cancelled',
    'reallocated_reservation_id', v_reallocated_to,
    'copy_status', v_final_copy_status
  );
END;
$$;

-- ============================================================================
-- 4. get_my_reservation_positions: Privacy-preserving student FIFO queue view
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_my_reservation_positions()
RETURNS TABLE (
  id uuid,
  book_id uuid,
  book_title text,
  status text,
  queue_position integer,
  allocated_copy_id uuid,
  allocated_accession_number text,
  created_at timestamptz,
  ready_at timestamptz,
  pickup_deadline timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH queued_ranks AS (
    SELECT
      r.id,
      ROW_NUMBER() OVER (
        PARTITION BY r.book_id
        ORDER BY r.created_at ASC, r.id ASC
      )::integer AS queue_position
    FROM public.reservations r
    WHERE r.status = 'queued'
  )
  SELECT
    r.id,
    r.book_id,
    b.title AS book_title,
    r.status,
    qr.queue_position,
    r.allocated_copy_id,
    bc.accession_number AS allocated_accession_number,
    r.created_at,
    r.ready_at,
    r.pickup_deadline
  FROM public.reservations r
  JOIN public.books b ON b.id = r.book_id
  LEFT JOIN queued_ranks qr ON qr.id = r.id
  LEFT JOIN public.book_copies bc ON bc.id = r.allocated_copy_id
  WHERE r.requester_id = auth.uid()
    AND r.status IN ('queued', 'ready')
  ORDER BY r.created_at DESC;
$$;

-- ============================================================================
-- 5. Upgrade issue_copy & return_copy to integrate reservation queue lifecycle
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

  SELECT *
  INTO v_copy
  FROM public.book_copies
  WHERE id = p_copy_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Book copy not found'
      USING ERRCODE = 'P0002';
  END IF;

  -- Expire any lapsed ready holds for this book before checking availability
  PERFORM public.expire_reservations(v_copy.book_id);

  -- Re-read copy state after lazy expiry
  SELECT *
  INTO v_copy
  FROM public.book_copies
  WHERE id = p_copy_id
  FOR UPDATE;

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

  SELECT COUNT(*)::integer
  INTO v_active_loan_count
  FROM public.loans
  WHERE borrower_id = p_borrower_id
    AND status = 'active';

  IF v_active_loan_count >= v_settings.max_active_loans THEN
    RAISE EXCEPTION 'Borrowing limit reached: member already has % active loan(s) (maximum %)',
      v_active_loan_count, v_settings.max_active_loans;
  END IF;

  SELECT COALESCE(SUM(amount_paise), 0)::bigint
  INTO v_unpaid_fine_paise
  FROM public.fines
  WHERE member_id = p_borrower_id
    AND status = 'unpaid';

  IF v_settings.max_unpaid_fine_paise > 0
     AND v_unpaid_fine_paise > v_settings.max_unpaid_fine_paise THEN
    RAISE EXCEPTION 'Borrower has unpaid fines exceeding the allowed threshold';
  END IF;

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
      'due_at', v_due_at,
      'fulfilled_reservation_id', v_reservation.id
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
  v_allocated_res_id uuid := NULL;
BEGIN
  v_actor_id := auth.uid();

  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Permission denied: active librarian or admin privileges required'
      USING ERRCODE = '42501';
  END IF;

  IF p_condition IS NULL OR p_condition NOT IN ('new', 'good', 'worn', 'damaged', 'unusable') THEN
    RAISE EXCEPTION 'Invalid return condition: %', COALESCE(p_condition, 'null');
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

  -- Update condition first so _allocate_copy_to_next_hold sees the inspected state
  UPDATE public.book_copies
  SET condition = p_condition
  WHERE id = v_copy.id;

  IF p_condition IN ('damaged', 'unusable') THEN
    v_next_copy_status := 'maintenance';
    UPDATE public.book_copies
    SET status = 'maintenance'
    WHERE id = v_copy.id;
  ELSE
    PERFORM public.expire_reservations(v_copy.book_id);
    v_allocated_res_id := public._allocate_copy_to_next_hold(v_copy.id);
    SELECT status INTO v_next_copy_status
    FROM public.book_copies
    WHERE id = v_copy.id;
  END IF;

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
      'allocated_reservation_id', v_allocated_res_id,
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
    'allocated_reservation_id', v_allocated_res_id,
    'overdue_days', v_days_late,
    'billable_days', v_billable_days,
    'assessed_fine_paise', v_assessed_fine_paise
  );
END;
$$;

-- ============================================================================
-- 6. Fines Management RPCs (Staff-Only Audited Payment & Waiver)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.mark_fine_paid(
  p_fine_id uuid,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_fine public.fines%ROWTYPE;
  v_settled_at timestamptz;
  v_reason text;
BEGIN
  v_actor_id := auth.uid();

  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Permission denied: active librarian or admin privileges required'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_fine
  FROM public.fines
  WHERE id = p_fine_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fine record not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_fine.status <> 'unpaid' THEN
    RAISE EXCEPTION 'Fine is already % and cannot be marked paid', v_fine.status;
  END IF;

  v_settled_at := now();
  v_reason := COALESCE(NULLIF(btrim(p_note), ''), 'Offline payment recorded at circulation desk');

  UPDATE public.fines
  SET status = 'paid',
      settled_at = v_settled_at,
      adjusted_by = v_actor_id,
      adjustment_reason = v_reason
  WHERE id = v_fine.id;

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_actor_id,
    'fine.paid',
    'fine',
    v_fine.id,
    jsonb_build_object(
      'member_id', v_fine.member_id,
      'loan_id', v_fine.loan_id,
      'amount_paise', v_fine.amount_paise,
      'note', v_reason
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
    v_fine.member_id,
    'fine_paid',
    'Fine payment recorded',
    format('Offline payment of INR %s was recorded by library staff.',
      to_char((v_fine.amount_paise::numeric / 100.0), 'FM999999990.00')
    ),
    'fine',
    v_fine.id
  );

  RETURN jsonb_build_object(
    'id', v_fine.id,
    'status', 'paid',
    'settled_at', v_settled_at,
    'adjusted_by', v_actor_id,
    'adjustment_reason', v_reason
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.waive_fine(
  p_fine_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_fine public.fines%ROWTYPE;
  v_settled_at timestamptz;
  v_clean_reason text;
BEGIN
  v_actor_id := auth.uid();

  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Permission denied: active librarian or admin privileges required'
      USING ERRCODE = '42501';
  END IF;

  v_clean_reason := NULLIF(btrim(p_reason), '');
  IF v_clean_reason IS NULL THEN
    RAISE EXCEPTION 'A waiver reason is required';
  END IF;

  SELECT *
  INTO v_fine
  FROM public.fines
  WHERE id = p_fine_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fine record not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_fine.status <> 'unpaid' THEN
    RAISE EXCEPTION 'Fine is already % and cannot be waived', v_fine.status;
  END IF;

  v_settled_at := now();

  UPDATE public.fines
  SET status = 'waived',
      settled_at = v_settled_at,
      adjusted_by = v_actor_id,
      adjustment_reason = v_clean_reason
  WHERE id = v_fine.id;

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_actor_id,
    'fine.waived',
    'fine',
    v_fine.id,
    jsonb_build_object(
      'member_id', v_fine.member_id,
      'loan_id', v_fine.loan_id,
      'amount_paise', v_fine.amount_paise,
      'reason', v_clean_reason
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
    v_fine.member_id,
    'fine_waived',
    'Fine waived',
    format('Your fine of INR %s has been waived (%s).',
      to_char((v_fine.amount_paise::numeric / 100.0), 'FM999999990.00'),
      v_clean_reason
    ),
    'fine',
    v_fine.id
  );

  RETURN jsonb_build_object(
    'id', v_fine.id,
    'status', 'waived',
    'settled_at', v_settled_at,
    'adjusted_by', v_actor_id,
    'adjustment_reason', v_clean_reason
  );
END;
$$;

-- ============================================================================
-- 7. Explicit RPC Grants & Realtime Publication
-- ============================================================================
REVOKE ALL ON FUNCTION public.expire_reservations(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.place_reservation(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cancel_reservation(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_reservation_positions() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_fine_paid(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waive_fine(uuid, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.expire_reservations(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.place_reservation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_reservation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_reservation_positions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_fine_paid(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.waive_fine(uuid, text) TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
