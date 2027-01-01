-- ShelfSpace Phase 7 (P2 Stretch): Study Table Reservations for Projects, Research & Hackathons
-- Policy:
-- - Floor 1: F1-T01, F1-T02 reservable_academic; F1-T03, F1-T04 open_walkin
-- - Floor 2: F2-T01, F2-T02 reservable_academic; F2-T03, F2-T04 open_walkin
-- - Mandatory purpose_category, purpose_details, and academic use disclaimer acceptance
-- - Database-level GIST overlap exclusion on tstzrange(starts_at, ends_at, '[)')
-- - Policy breach / fake booking flagging with Warning notification + fine integration

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ============================================================================
-- 1. Core Study Space Tables
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.seat_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  floor_label text NOT NULL,
  map_floor_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.seats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  area_id uuid NOT NULL REFERENCES public.seat_areas(id) ON DELETE RESTRICT,
  seat_code text NOT NULL UNIQUE,
  table_mode text NOT NULL CHECK (table_mode IN ('reservable_academic', 'open_walkin')),
  capacity integer NOT NULL DEFAULT 4 CHECK (capacity >= 1),
  qr_token text NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'disabled')),
  map_x numeric,
  map_y numeric,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.seat_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seat_id uuid NOT NULL REFERENCES public.seats(id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  purpose_category text NOT NULL CHECK (purpose_category IN ('project', 'research', 'hackathon')),
  purpose_details text NOT NULL CHECK (length(btrim(purpose_details)) > 0),
  disclaimer_accepted_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'checked_in', 'completed', 'cancelled', 'expired', 'no_show', 'breached')),
  checked_in_at timestamptz,
  breach_reason text,
  flagged_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_seat_bookings_window CHECK (ends_at > starts_at),
  CONSTRAINT excl_seat_bookings_no_overlap
    EXCLUDE USING gist (
      seat_id WITH =,
      tstzrange(starts_at, ends_at, '[)') WITH &&
    )
    WHERE (status IN ('reserved', 'checked_in'))
);

CREATE INDEX IF NOT EXISTS idx_seats_area_mode
  ON public.seats (area_id, table_mode, status);

CREATE INDEX IF NOT EXISTS idx_seat_bookings_student_created
  ON public.seat_bookings (student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_seat_bookings_seat_window
  ON public.seat_bookings (seat_id, starts_at, ends_at)
  WHERE status IN ('reserved', 'checked_in');

-- ============================================================================
-- 2. Extend public.fines cleanly for Policy-Breach Fines
-- ============================================================================
ALTER TABLE public.fines
  ALTER COLUMN loan_id DROP NOT NULL;

ALTER TABLE public.fines
  ADD COLUMN IF NOT EXISTS seat_booking_id uuid REFERENCES public.seat_bookings(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_fines_source'
      AND conrelid = 'public.fines'::regclass
  ) THEN
    ALTER TABLE public.fines
      ADD CONSTRAINT chk_fines_source
      CHECK (loan_id IS NOT NULL OR seat_booking_id IS NOT NULL);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_fines_seat_booking
  ON public.fines (seat_booking_id)
  WHERE seat_booking_id IS NOT NULL;

-- ============================================================================
-- 3. RLS Policies & Explicit Grants
-- ============================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.seat_areas,
  public.seats
TO authenticated;

GRANT SELECT ON TABLE public.seat_bookings TO authenticated;

REVOKE ALL ON TABLE
  public.seat_areas,
  public.seats,
  public.seat_bookings
FROM anon;

ALTER TABLE public.seat_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seat_bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view seat areas" ON public.seat_areas;
CREATE POLICY "Authenticated users can view seat areas"
  ON public.seat_areas FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Active staff can manage seat areas" ON public.seat_areas;
CREATE POLICY "Active staff can manage seat areas"
  ON public.seat_areas FOR ALL
  TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Authenticated users can view seats" ON public.seats;
CREATE POLICY "Authenticated users can view seats"
  ON public.seats FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Active staff can manage seats" ON public.seats;
CREATE POLICY "Active staff can manage seats"
  ON public.seats FOR ALL
  TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Students can view own seat bookings" ON public.seat_bookings;
CREATE POLICY "Students can view own seat bookings"
  ON public.seat_bookings FOR SELECT
  TO authenticated
  USING (student_id = auth.uid());

DROP POLICY IF EXISTS "Active staff can view all seat bookings" ON public.seat_bookings;
CREATE POLICY "Active staff can view all seat bookings"
  ON public.seat_bookings FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

-- ============================================================================
-- 4. Seed Floor 1 & Floor 2 Areas + All 8 Study Tables + Enable Flag
-- ============================================================================
INSERT INTO public.seat_areas (name, floor_label, map_floor_id)
VALUES
  ('Quiet & Project Study — Floor 1', 'Floor 1', 'floor-1'),
  ('Quiet & Project Study — Floor 2', 'Floor 2', 'floor-2')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.seats (
  area_id,
  seat_code,
  table_mode,
  capacity,
  status,
  map_x,
  map_y
)
VALUES
  (
    (SELECT id FROM public.seat_areas WHERE map_floor_id = 'floor-1' LIMIT 1),
    'F1-T01', 'reservable_academic', 4, 'active', 490, 100
  ),
  (
    (SELECT id FROM public.seat_areas WHERE map_floor_id = 'floor-1' LIMIT 1),
    'F1-T02', 'reservable_academic', 4, 'active', 490, 167.5
  ),
  (
    (SELECT id FROM public.seat_areas WHERE map_floor_id = 'floor-1' LIMIT 1),
    'F1-T03', 'open_walkin', 4, 'active', 392.5, 242.5
  ),
  (
    (SELECT id FROM public.seat_areas WHERE map_floor_id = 'floor-1' LIMIT 1),
    'F1-T04', 'open_walkin', 4, 'active', 480, 242.5
  ),
  (
    (SELECT id FROM public.seat_areas WHERE map_floor_id = 'floor-2' LIMIT 1),
    'F2-T01', 'reservable_academic', 4, 'active', 215, 243
  ),
  (
    (SELECT id FROM public.seat_areas WHERE map_floor_id = 'floor-2' LIMIT 1),
    'F2-T02', 'reservable_academic', 4, 'active', 305, 243
  ),
  (
    (SELECT id FROM public.seat_areas WHERE map_floor_id = 'floor-2' LIMIT 1),
    'F2-T03', 'open_walkin', 4, 'active', 395, 243
  ),
  (
    (SELECT id FROM public.seat_areas WHERE map_floor_id = 'floor-2' LIMIT 1),
    'F2-T04', 'open_walkin', 4, 'active', 485, 243
  )
ON CONFLICT (seat_code) DO NOTHING;

UPDATE public.library_settings
SET seat_booking_enabled = true
WHERE singleton_key = true;

-- ============================================================================
-- 5. Privacy-Safe Seat Availability Query RPC (no other student PII exposed)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_seat_availability(
  p_date date
)
RETURNS TABLE (
  seat_id uuid,
  seat_code text,
  area_name text,
  floor_label text,
  map_floor_id text,
  table_mode text,
  capacity integer,
  seat_status text,
  map_x numeric,
  map_y numeric,
  booked_slots jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_tz text := 'Asia/Kolkata';
  v_day_start timestamptz;
  v_day_end timestamptz;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(timezone, 'Asia/Kolkata')
  INTO v_tz
  FROM public.library_settings
  WHERE singleton_key = true;

  v_day_start := (p_date::timestamp AT TIME ZONE v_tz);
  v_day_end := ((p_date + 1)::timestamp AT TIME ZONE v_tz);

  RETURN QUERY
  SELECT
    s.id AS seat_id,
    s.seat_code,
    sa.name AS area_name,
    sa.floor_label,
    sa.map_floor_id,
    s.table_mode,
    s.capacity,
    s.status AS seat_status,
    s.map_x,
    s.map_y,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'booking_id', sb.id,
            'starts_at', sb.starts_at,
            'ends_at', sb.ends_at,
            'status', sb.status,
            'purpose_category', sb.purpose_category,
            'is_mine', (sb.student_id = v_user_id)
          )
          ORDER BY sb.starts_at ASC
        )
        FROM public.seat_bookings sb
        WHERE sb.seat_id = s.id
          AND sb.status IN ('reserved', 'checked_in')
          AND tstzrange(sb.starts_at, sb.ends_at, '[)') && tstzrange(v_day_start, v_day_end, '[)')
      ),
      '[]'::jsonb
    ) AS booked_slots
  FROM public.seats s
  JOIN public.seat_areas sa ON sa.id = s.area_id
  ORDER BY sa.map_floor_id ASC, s.seat_code ASC;
END;
$$;

-- ============================================================================
-- 6. Transactional Study Table Booking, Check-In, Expiry & Breach RPCs
-- ============================================================================
CREATE OR REPLACE FUNCTION public._expire_no_show_bookings_internal()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row record;
  v_count integer := 0;
BEGIN
  FOR v_row IN
    SELECT
      sb.id,
      sb.student_id,
      sb.starts_at,
      s.seat_code
    FROM public.seat_bookings sb
    JOIN public.seats s ON s.id = sb.seat_id
    WHERE sb.status = 'reserved'
      AND sb.starts_at + interval '15 minutes' < now()
    FOR UPDATE OF sb SKIP LOCKED
  LOOP
    UPDATE public.seat_bookings
    SET status = 'no_show'
    WHERE id = v_row.id;

    INSERT INTO public.notifications (
      recipient_id,
      type,
      title,
      message,
      related_entity_type,
      related_entity_id
    )
    VALUES (
      v_row.student_id,
      'seat_booking_no_show',
      'Study table booking released (No-Show)',
      format('Your reservation for table %s was marked no-show after the 15-minute check-in window.', v_row.seat_code),
      'seat_booking',
      v_row.id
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
      'seat_booking.no_show',
      'seat_booking',
      v_row.id,
      jsonb_build_object(
        'seat_code', v_row.seat_code,
        'student_id', v_row.student_id,
        'starts_at', v_row.starts_at
      )
    );

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.expire_no_show_bookings()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Permission denied: active librarian or admin privileges required'
      USING ERRCODE = '42501';
  END IF;

  RETURN public._expire_no_show_bookings_internal();
END;
$$;

CREATE OR REPLACE FUNCTION public.book_study_table(
  p_seat_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_purpose_category text,
  p_purpose_details text,
  p_disclaimer_accepted boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_settings public.library_settings%ROWTYPE;
  v_seat public.seats%ROWTYPE;
  v_booking public.seat_bookings%ROWTYPE;
  v_clean_details text;
  v_duration_sec numeric;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL OR public.current_user_status() <> 'active' THEN
    RAISE EXCEPTION 'Active member authentication required'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_settings
  FROM public.library_settings
  WHERE singleton_key = true;

  IF NOT FOUND OR NOT v_settings.seat_booking_enabled THEN
    RAISE EXCEPTION 'Study table booking is currently disabled in library policy';
  END IF;

  IF p_disclaimer_accepted IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'You must accept the Academic Use Policy Disclaimer before reserving a table';
  END IF;

  IF p_purpose_category IS NULL OR p_purpose_category NOT IN ('project', 'research', 'hackathon') THEN
    RAISE EXCEPTION 'Invalid purpose: select project, research, or hackathon';
  END IF;

  v_clean_details := NULLIF(btrim(p_purpose_details), '');
  IF v_clean_details IS NULL THEN
    RAISE EXCEPTION 'Enter a short topic or team description for your reservation';
  END IF;

  IF p_starts_at IS NULL OR p_ends_at IS NULL OR p_ends_at <= p_starts_at THEN
    RAISE EXCEPTION 'End time must be after start time';
  END IF;

  IF p_ends_at <= now() THEN
    RAISE EXCEPTION 'Cannot reserve a study slot that has already ended';
  END IF;

  v_duration_sec := EXTRACT(EPOCH FROM (p_ends_at - p_starts_at));
  IF v_duration_sec < 1800 OR v_duration_sec > 14400 THEN
    RAISE EXCEPTION 'Study table bookings must be between 30 minutes and 4 hours';
  END IF;

  -- Release stale no-shows before checking availability
  PERFORM public._expire_no_show_bookings_internal();

  SELECT *
  INTO v_seat
  FROM public.seats
  WHERE id = p_seat_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Study table not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_seat.status <> 'active' THEN
    RAISE EXCEPTION 'Table % is currently % and unavailable for booking', v_seat.seat_code, v_seat.status;
  END IF;

  IF v_seat.table_mode <> 'reservable_academic' THEN
    RAISE EXCEPTION 'Table % is an open walk-in quiet study table and cannot be reserved', v_seat.seat_code;
  END IF;

  BEGIN
    INSERT INTO public.seat_bookings (
      seat_id,
      student_id,
      starts_at,
      ends_at,
      purpose_category,
      purpose_details,
      disclaimer_accepted_at,
      status
    )
    VALUES (
      v_seat.id,
      v_user_id,
      p_starts_at,
      p_ends_at,
      p_purpose_category,
      v_clean_details,
      now(),
      'reserved'
    )
    RETURNING * INTO v_booking;
  EXCEPTION
    WHEN exclusion_violation THEN
      RAISE EXCEPTION 'Table % is already reserved during that time window', v_seat.seat_code
        USING ERRCODE = '23P01';
  END;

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
    'seat_booking_confirmed',
    'Study table reserved',
    format('Table %s reserved for %s (%s). Please check in via table QR within 15 minutes of start.',
      v_seat.seat_code,
      p_purpose_category,
      to_char(p_starts_at AT TIME ZONE v_settings.timezone, 'DD Mon HH12:MI AM')
    ),
    'seat_booking',
    v_booking.id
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
    'seat_booking.created',
    'seat_booking',
    v_booking.id,
    jsonb_build_object(
      'seat_id', v_seat.id,
      'seat_code', v_seat.seat_code,
      'purpose_category', p_purpose_category,
      'starts_at', p_starts_at,
      'ends_at', p_ends_at
    )
  );

  RETURN to_jsonb(v_booking);
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_study_booking(
  p_booking_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_booking public.seat_bookings%ROWTYPE;
  v_seat_code text;
BEGIN
  v_actor_id := auth.uid();

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_booking
  FROM public.seat_bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_booking.student_id <> v_actor_id AND NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Permission denied: only booking owner or active staff can cancel'
      USING ERRCODE = '42501';
  END IF;

  IF v_booking.status <> 'reserved' THEN
    RAISE EXCEPTION 'Booking is currently % and cannot be cancelled', v_booking.status;
  END IF;

  SELECT seat_code INTO v_seat_code FROM public.seats WHERE id = v_booking.seat_id;

  UPDATE public.seat_bookings
  SET status = 'cancelled'
  WHERE id = v_booking.id;

  INSERT INTO public.notifications (
    recipient_id,
    type,
    title,
    message,
    related_entity_type,
    related_entity_id
  )
  VALUES (
    v_booking.student_id,
    'seat_booking_cancelled',
    'Study table booking cancelled',
    format('Your reservation for table %s has been cancelled.', COALESCE(v_seat_code, 'Study Table')),
    'seat_booking',
    v_booking.id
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
    'seat_booking.cancelled',
    'seat_booking',
    v_booking.id,
    jsonb_build_object('seat_code', v_seat_code, 'student_id', v_booking.student_id)
  );

  RETURN jsonb_build_object('id', v_booking.id, 'status', 'cancelled');
END;
$$;

CREATE OR REPLACE FUNCTION public.check_in_study_table(
  p_booking_id uuid,
  p_qr_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_is_staff boolean;
  v_booking public.seat_bookings%ROWTYPE;
  v_seat public.seats%ROWTYPE;
  v_checked_at timestamptz;
BEGIN
  v_actor_id := auth.uid();
  v_is_staff := public.is_active_staff();

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_booking
  FROM public.seat_bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_is_staff THEN
    IF v_booking.student_id <> v_actor_id OR public.current_user_status() <> 'active' THEN
      RAISE EXCEPTION 'Permission denied: only booking owner or staff may check in'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT *
  INTO v_seat
  FROM public.seats
  WHERE id = v_booking.seat_id;

  IF NOT v_is_staff THEN
    IF NULLIF(btrim(p_qr_token), '') IS NULL OR btrim(p_qr_token) <> v_seat.qr_token THEN
      RAISE EXCEPTION 'Invalid table QR token for %', v_seat.seat_code;
    END IF;
  END IF;

  IF v_booking.status <> 'reserved' THEN
    RAISE EXCEPTION 'Booking is currently % and cannot be checked in', v_booking.status;
  END IF;

  IF now() < v_booking.starts_at - interval '15 minutes' THEN
    RAISE EXCEPTION 'Check-in opens 15 minutes before the scheduled start time';
  END IF;

  IF now() > v_booking.ends_at THEN
    RAISE EXCEPTION 'Cannot check in because the booking window has ended';
  END IF;

  v_checked_at := now();

  UPDATE public.seat_bookings
  SET status = 'checked_in',
      checked_in_at = v_checked_at
  WHERE id = v_booking.id;

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_actor_id,
    'seat_booking.checked_in',
    'seat_booking',
    v_booking.id,
    jsonb_build_object(
      'seat_code', v_seat.seat_code,
      'student_id', v_booking.student_id,
      'checked_in_by_staff', v_is_staff
    )
  );

  RETURN jsonb_build_object(
    'id', v_booking.id,
    'status', 'checked_in',
    'checked_in_at', v_checked_at,
    'seat_code', v_seat.seat_code
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.flag_seat_booking_breach(
  p_booking_id uuid,
  p_reason text,
  p_fine_paise bigint DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_booking public.seat_bookings%ROWTYPE;
  v_seat public.seats%ROWTYPE;
  v_clean_reason text;
  v_fine_id uuid := NULL;
  v_fine_amount bigint := COALESCE(p_fine_paise, 0);
BEGIN
  v_actor_id := auth.uid();

  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Permission denied: active librarian or admin privileges required'
      USING ERRCODE = '42501';
  END IF;

  v_clean_reason := NULLIF(btrim(p_reason), '');
  IF v_clean_reason IS NULL THEN
    RAISE EXCEPTION 'A breach reason is required';
  END IF;

  IF v_fine_amount < 0 THEN
    RAISE EXCEPTION 'Fine amount cannot be negative';
  END IF;

  SELECT *
  INTO v_booking
  FROM public.seat_bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_booking.status = 'breached' THEN
    RAISE EXCEPTION 'Booking is already flagged as a policy breach';
  END IF;

  SELECT *
  INTO v_seat
  FROM public.seats
  WHERE id = v_booking.seat_id;

  UPDATE public.seat_bookings
  SET status = 'breached',
      breach_reason = v_clean_reason,
      flagged_by = v_actor_id
  WHERE id = v_booking.id;

  IF v_fine_amount > 0 THEN
    INSERT INTO public.fines (
      loan_id,
      seat_booking_id,
      member_id,
      amount_paise,
      reason,
      status,
      assessed_at
    )
    VALUES (
      NULL,
      v_booking.id,
      v_booking.student_id,
      v_fine_amount,
      format('Policy breach (Table %s): %s', v_seat.seat_code, v_clean_reason),
      'unpaid',
      now()
    )
    RETURNING id INTO v_fine_id;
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
    v_booking.student_id,
    'seat_breach_warning',
    'Policy breach warning: Study table reservation',
    CASE
      WHEN v_fine_amount > 0 THEN
        format('Formal warning for table %s reservation breach (%s). A fine of INR %s has been assessed to your account.',
          v_seat.seat_code,
          v_clean_reason,
          to_char((v_fine_amount::numeric / 100.0), 'FM999999990.00')
        )
      ELSE
        format('Formal warning recorded for table %s reservation breach (%s). Future breaches may incur monetary fines.',
          v_seat.seat_code,
          v_clean_reason
        )
    END,
    'seat_booking',
    v_booking.id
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
    'seat_booking.breached',
    'seat_booking',
    v_booking.id,
    jsonb_build_object(
      'seat_code', v_seat.seat_code,
      'student_id', v_booking.student_id,
      'reason', v_clean_reason,
      'fine_id', v_fine_id,
      'fine_paise', v_fine_amount
    )
  );

  RETURN jsonb_build_object(
    'booking_id', v_booking.id,
    'status', 'breached',
    'seat_code', v_seat.seat_code,
    'fine_id', v_fine_id,
    'fine_paise', v_fine_amount
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_seat_availability(date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public._expire_no_show_bookings_internal() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.expire_no_show_bookings() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.book_study_table(uuid, timestamptz, timestamptz, text, text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cancel_study_booking(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.check_in_study_table(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.flag_seat_booking_breach(uuid, text, bigint) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_seat_availability(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.expire_no_show_bookings() TO authenticated;
GRANT EXECUTE ON FUNCTION public.book_study_table(uuid, timestamptz, timestamptz, text, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_study_booking(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_in_study_table(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.flag_seat_booking_breach(uuid, text, bigint) TO authenticated;

NOTIFY pgrst, 'reload schema';
