-- ShelfSpace Phase 6: Admin Controls, Audited Policy Updates & Hardening
-- Implements admin-only audited RPCs:
-- - public.admin_update_member_account(...)
-- - public.admin_update_library_settings(...)

-- ============================================================================
-- 1. admin_update_member_account: Role, status, member_code & department
-- Includes strict self-lockout prevention and append-only audit_logs entry
-- ============================================================================
CREATE OR REPLACE FUNCTION public.admin_update_member_account(
  p_profile_id uuid,
  p_role text,
  p_status text,
  p_member_code text DEFAULT NULL,
  p_department_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_target public.profiles%ROWTYPE;
  v_updated public.profiles%ROWTYPE;
  v_member_code text;
BEGIN
  v_actor_id := auth.uid();

  IF NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Permission denied: active admin privileges required'
      USING ERRCODE = '42501';
  END IF;

  IF p_profile_id IS NULL THEN
    RAISE EXCEPTION 'Target profile ID is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_role IS NULL OR p_role NOT IN ('student', 'librarian', 'admin') THEN
    RAISE EXCEPTION 'Invalid role: must be student, librarian, or admin'
      USING ERRCODE = '22023';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('active', 'suspended', 'pending') THEN
    RAISE EXCEPTION 'Invalid status: must be active, suspended, or pending'
      USING ERRCODE = '22023';
  END IF;

  -- Self-lockout guard: prevent active admin from removing own admin access
  IF p_profile_id = v_actor_id AND (p_role <> 'admin' OR p_status <> 'active') THEN
    RAISE EXCEPTION 'Self-lockout guard: cannot demote or suspend your own admin account'
      USING ERRCODE = '42501';
  END IF;

  v_member_code := NULLIF(btrim(p_member_code), '');

  IF p_department_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.departments d WHERE d.id = p_department_id
  ) THEN
    RAISE EXCEPTION 'Selected department does not exist'
      USING ERRCODE = '23503';
  END IF;

  SELECT *
  INTO v_target
  FROM public.profiles
  WHERE id = p_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_member_code IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.member_code = v_member_code
      AND p.id <> v_target.id
  ) THEN
    RAISE EXCEPTION 'Member code "%" is already assigned to another member', v_member_code
      USING ERRCODE = '23505';
  END IF;

  UPDATE public.profiles
  SET role = p_role,
      status = p_status,
      member_code = v_member_code,
      department_id = p_department_id
  WHERE id = v_target.id
  RETURNING * INTO v_updated;

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_actor_id,
    'profile.updated_by_admin',
    'profile',
    v_target.id,
    jsonb_build_object(
      'target_email', v_target.email,
      'target_name', v_target.full_name,
      'old_role', v_target.role,
      'new_role', v_updated.role,
      'old_status', v_target.status,
      'new_status', v_updated.status,
      'old_member_code', v_target.member_code,
      'new_member_code', v_updated.member_code,
      'old_department_id', v_target.department_id,
      'new_department_id', v_updated.department_id
    )
  );

  RETURN to_jsonb(v_updated);
END;
$$;

-- ============================================================================
-- 2. admin_update_library_settings: Singleton operational policy update
-- Validates bounds and writes append-only settings.updated audit entry
-- ============================================================================
CREATE OR REPLACE FUNCTION public.admin_update_library_settings(
  p_timezone text,
  p_max_active_loans integer,
  p_loan_duration_days integer,
  p_max_renewals integer,
  p_renewal_extension_days integer,
  p_grace_period_days integer,
  p_fine_per_day_paise bigint,
  p_fine_cap_paise bigint,
  p_max_unpaid_fine_paise bigint,
  p_reservation_pickup_hours integer,
  p_reservation_enabled boolean,
  p_seat_booking_enabled boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_tz text;
  v_before public.library_settings%ROWTYPE;
  v_updated public.library_settings%ROWTYPE;
BEGIN
  v_actor_id := auth.uid();

  IF NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Permission denied: active admin privileges required'
      USING ERRCODE = '42501';
  END IF;

  v_tz := NULLIF(btrim(p_timezone), '');
  IF v_tz IS NULL OR NOT EXISTS (
    SELECT 1 FROM pg_timezone_names WHERE name = v_tz
  ) THEN
    RAISE EXCEPTION 'Invalid timezone identifier'
      USING ERRCODE = '22023';
  END IF;

  IF p_max_active_loans IS NULL OR p_max_active_loans < 1 THEN
    RAISE EXCEPTION 'max_active_loans must be at least 1'
      USING ERRCODE = '22023';
  END IF;

  IF p_loan_duration_days IS NULL OR p_loan_duration_days < 1 THEN
    RAISE EXCEPTION 'loan_duration_days must be at least 1'
      USING ERRCODE = '22023';
  END IF;

  IF p_max_renewals IS NULL OR p_max_renewals < 0 THEN
    RAISE EXCEPTION 'max_renewals cannot be negative'
      USING ERRCODE = '22023';
  END IF;

  IF p_renewal_extension_days IS NULL OR p_renewal_extension_days < 1 THEN
    RAISE EXCEPTION 'renewal_extension_days must be at least 1'
      USING ERRCODE = '22023';
  END IF;

  IF p_grace_period_days IS NULL OR p_grace_period_days < 0 THEN
    RAISE EXCEPTION 'grace_period_days cannot be negative'
      USING ERRCODE = '22023';
  END IF;

  IF p_fine_per_day_paise IS NULL OR p_fine_per_day_paise < 0 THEN
    RAISE EXCEPTION 'fine_per_day_paise cannot be negative'
      USING ERRCODE = '22023';
  END IF;

  IF p_fine_cap_paise IS NOT NULL AND p_fine_cap_paise < 0 THEN
    RAISE EXCEPTION 'fine_cap_paise cannot be negative'
      USING ERRCODE = '22023';
  END IF;

  IF p_max_unpaid_fine_paise IS NULL OR p_max_unpaid_fine_paise < 0 THEN
    RAISE EXCEPTION 'max_unpaid_fine_paise cannot be negative'
      USING ERRCODE = '22023';
  END IF;

  IF p_reservation_pickup_hours IS NULL OR p_reservation_pickup_hours < 1 THEN
    RAISE EXCEPTION 'reservation_pickup_hours must be at least 1'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO v_before
  FROM public.library_settings
  WHERE singleton_key = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Library settings singleton row is not initialized'
      USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.library_settings
  SET timezone = v_tz,
      max_active_loans = p_max_active_loans,
      loan_duration_days = p_loan_duration_days,
      max_renewals = p_max_renewals,
      renewal_extension_days = p_renewal_extension_days,
      grace_period_days = p_grace_period_days,
      fine_per_day_paise = p_fine_per_day_paise,
      fine_cap_paise = p_fine_cap_paise,
      max_unpaid_fine_paise = p_max_unpaid_fine_paise,
      reservation_pickup_hours = p_reservation_pickup_hours,
      reservation_enabled = COALESCE(p_reservation_enabled, reservation_enabled),
      seat_booking_enabled = COALESCE(p_seat_booking_enabled, seat_booking_enabled),
      updated_by = v_actor_id
  WHERE id = v_before.id
  RETURNING * INTO v_updated;

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_actor_id,
    'settings.updated',
    'library_settings',
    v_updated.id,
    jsonb_build_object(
      'old', jsonb_build_object(
        'timezone', v_before.timezone,
        'max_active_loans', v_before.max_active_loans,
        'loan_duration_days', v_before.loan_duration_days,
        'max_renewals', v_before.max_renewals,
        'renewal_extension_days', v_before.renewal_extension_days,
        'grace_period_days', v_before.grace_period_days,
        'fine_per_day_paise', v_before.fine_per_day_paise,
        'fine_cap_paise', v_before.fine_cap_paise,
        'max_unpaid_fine_paise', v_before.max_unpaid_fine_paise,
        'reservation_pickup_hours', v_before.reservation_pickup_hours,
        'reservation_enabled', v_before.reservation_enabled,
        'seat_booking_enabled', v_before.seat_booking_enabled
      ),
      'new', jsonb_build_object(
        'timezone', v_updated.timezone,
        'max_active_loans', v_updated.max_active_loans,
        'loan_duration_days', v_updated.loan_duration_days,
        'max_renewals', v_updated.max_renewals,
        'renewal_extension_days', v_updated.renewal_extension_days,
        'grace_period_days', v_updated.grace_period_days,
        'fine_per_day_paise', v_updated.fine_per_day_paise,
        'fine_cap_paise', v_updated.fine_cap_paise,
        'max_unpaid_fine_paise', v_updated.max_unpaid_fine_paise,
        'reservation_pickup_hours', v_updated.reservation_pickup_hours,
        'reservation_enabled', v_updated.reservation_enabled,
        'seat_booking_enabled', v_updated.seat_booking_enabled
      )
    )
  );

  RETURN to_jsonb(v_updated);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_member_account(uuid, text, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_update_library_settings(text, integer, integer, integer, integer, integer, bigint, bigint, bigint, integer, boolean, boolean) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.admin_update_member_account(uuid, text, text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_library_settings(text, integer, integer, integer, integer, integer, bigint, bigint, bigint, integer, boolean, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';
