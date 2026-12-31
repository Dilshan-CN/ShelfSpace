-- ShelfSpace Phase 5: Library Intelligence Analytics & Explainable Recommendations
-- Implements:
-- - public.get_library_analytics(p_days integer DEFAULT 90)
-- - public.get_student_recommendations(p_limit integer DEFAULT 6)

-- ============================================================================
-- 1. get_library_analytics: Staff-only SQL aggregation (zero PII exposed)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_library_analytics(
  p_days integer DEFAULT 90
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tz text := 'Asia/Kolkata';
  v_since timestamptz;
  v_summary jsonb;
  v_most_borrowed jsonb;
  v_least_circulated jsonb;
  v_monthly_trend jsonb;
  v_category_demand jsonb;
  v_high_demand_ratios jsonb;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Permission denied: active librarian or admin privileges required'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(timezone, 'Asia/Kolkata')
  INTO v_tz
  FROM public.library_settings
  WHERE singleton_key = true;

  v_since := CASE
    WHEN p_days IS NOT NULL AND p_days > 0 THEN now() - make_interval(days => p_days)
    ELSE NULL
  END;

  -- Summary KPI counts (live persisted state)
  SELECT jsonb_build_object(
    'total_titles', (SELECT COUNT(*)::bigint FROM public.books WHERE archived_at IS NULL),
    'total_copies', (SELECT COUNT(*)::bigint FROM public.book_copies),
    'available_copies', (SELECT COUNT(*)::bigint FROM public.book_copies WHERE status = 'available'),
    'on_loan_copies', (SELECT COUNT(*)::bigint FROM public.book_copies WHERE status = 'on_loan'),
    'reserved_copies', (SELECT COUNT(*)::bigint FROM public.book_copies WHERE status = 'reserved'),
    'maintenance_copies', (SELECT COUNT(*)::bigint FROM public.book_copies WHERE status = 'maintenance'),
    'lost_copies', (SELECT COUNT(*)::bigint FROM public.book_copies WHERE status = 'lost'),
    'withdrawn_copies', (SELECT COUNT(*)::bigint FROM public.book_copies WHERE status = 'withdrawn'),
    'active_loans', (SELECT COUNT(*)::bigint FROM public.loans WHERE status = 'active'),
    'overdue_loans', (SELECT COUNT(*)::bigint FROM public.loans WHERE status = 'active' AND due_at < now()),
    'active_holds', (SELECT COUNT(*)::bigint FROM public.reservations WHERE status IN ('queued', 'ready')),
    'unpaid_fines_paise', (SELECT COALESCE(SUM(amount_paise), 0)::bigint FROM public.fines WHERE status = 'unpaid'),
    'collected_fines_paise', (SELECT COALESCE(SUM(amount_paise), 0)::bigint FROM public.fines WHERE status = 'paid'),
    'active_members', (SELECT COUNT(*)::bigint FROM public.profiles WHERE status = 'active')
  )
  INTO v_summary;

  -- Most borrowed titles in window
  WITH book_loans AS (
    SELECT
      bc.book_id,
      COUNT(l.id)::bigint AS borrow_count
    FROM public.loans l
    JOIN public.book_copies bc ON bc.id = l.copy_id
    WHERE l.status <> 'cancelled'
      AND (v_since IS NULL OR l.issued_at >= v_since)
    GROUP BY bc.book_id
  ),
  book_holds AS (
    SELECT
      r.book_id,
      COUNT(*)::bigint AS active_holds
    FROM public.reservations r
    WHERE r.status IN ('queued', 'ready')
    GROUP BY r.book_id
  ),
  book_avail AS (
    SELECT
      bc.book_id,
      COUNT(*) FILTER (WHERE bc.status = 'available')::bigint AS available_copies
    FROM public.book_copies bc
    GROUP BY bc.book_id
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'book_id', t.book_id,
        'title', t.title,
        'category_name', t.category_name,
        'borrow_count', t.borrow_count,
        'active_holds', t.active_holds,
        'available_copies', t.available_copies
      )
      ORDER BY t.borrow_count DESC, t.active_holds DESC, t.title ASC
    ),
    '[]'::jsonb
  )
  INTO v_most_borrowed
  FROM (
    SELECT
      b.id AS book_id,
      b.title,
      COALESCE(c.name, 'Uncategorized') AS category_name,
      COALESCE(bl.borrow_count, 0)::bigint AS borrow_count,
      COALESCE(bh.active_holds, 0)::bigint AS active_holds,
      COALESCE(ba.available_copies, 0)::bigint AS available_copies
    FROM public.books b
    LEFT JOIN public.categories c ON c.id = b.category_id
    LEFT JOIN book_loans bl ON bl.book_id = b.id
    LEFT JOIN book_holds bh ON bh.book_id = b.id
    LEFT JOIN book_avail ba ON ba.book_id = b.id
    WHERE b.archived_at IS NULL
      AND COALESCE(bl.borrow_count, 0) > 0
    ORDER BY COALESCE(bl.borrow_count, 0) DESC, COALESCE(bh.active_holds, 0) DESC, b.title ASC
    LIMIT 8
  ) t;

  -- Least-circulated non-archived titles in window
  WITH book_loans AS (
    SELECT
      bc.book_id,
      COUNT(l.id)::bigint AS borrow_count
    FROM public.loans l
    JOIN public.book_copies bc ON bc.id = l.copy_id
    WHERE l.status <> 'cancelled'
      AND (v_since IS NULL OR l.issued_at >= v_since)
    GROUP BY bc.book_id
  ),
  book_copy_counts AS (
    SELECT
      bc.book_id,
      COUNT(*)::bigint AS total_copies,
      COUNT(*) FILTER (WHERE bc.status = 'available')::bigint AS available_copies
    FROM public.book_copies bc
    GROUP BY bc.book_id
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'book_id', t.book_id,
        'title', t.title,
        'category_name', t.category_name,
        'borrow_count', t.borrow_count,
        'total_copies', t.total_copies,
        'available_copies', t.available_copies
      )
      ORDER BY t.borrow_count ASC, t.total_copies DESC, t.title ASC
    ),
    '[]'::jsonb
  )
  INTO v_least_circulated
  FROM (
    SELECT
      b.id AS book_id,
      b.title,
      COALESCE(c.name, 'Uncategorized') AS category_name,
      COALESCE(bl.borrow_count, 0)::bigint AS borrow_count,
      COALESCE(bcc.total_copies, 0)::bigint AS total_copies,
      COALESCE(bcc.available_copies, 0)::bigint AS available_copies
    FROM public.books b
    LEFT JOIN public.categories c ON c.id = b.category_id
    LEFT JOIN book_loans bl ON bl.book_id = b.id
    LEFT JOIN book_copy_counts bcc ON bcc.book_id = b.id
    WHERE b.archived_at IS NULL
    ORDER BY COALESCE(bl.borrow_count, 0) ASC, COALESCE(bcc.total_copies, 0) DESC, b.title ASC
    LIMIT 8
  ) t;

  -- Last 6 calendar months issue / return / overdue trend
  WITH months AS (
    SELECT generate_series(
      date_trunc('month', now() AT TIME ZONE v_tz) - interval '5 months',
      date_trunc('month', now() AT TIME ZONE v_tz),
      interval '1 month'
    ) AS month_start
  ),
  issued_agg AS (
    SELECT
      date_trunc('month', l.issued_at AT TIME ZONE v_tz) AS month_start,
      COUNT(*)::bigint AS issued_count
    FROM public.loans l
    WHERE l.status <> 'cancelled'
    GROUP BY 1
  ),
  returned_agg AS (
    SELECT
      date_trunc('month', l.returned_at AT TIME ZONE v_tz) AS month_start,
      COUNT(*)::bigint AS returned_count
    FROM public.loans l
    WHERE l.returned_at IS NOT NULL
    GROUP BY 1
  ),
  overdue_agg AS (
    SELECT
      date_trunc('month', l.due_at AT TIME ZONE v_tz) AS month_start,
      COUNT(*)::bigint AS overdue_count
    FROM public.loans l
    WHERE l.status <> 'cancelled'
      AND (
        (l.status = 'active' AND l.due_at < now())
        OR (l.returned_at IS NOT NULL AND l.returned_at > l.due_at)
      )
    GROUP BY 1
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'month_label', to_char(m.month_start, 'YYYY-MM'),
        'issued_count', COALESCE(ia.issued_count, 0)::bigint,
        'returned_count', COALESCE(ra.returned_count, 0)::bigint,
        'overdue_count', COALESCE(oa.overdue_count, 0)::bigint
      )
      ORDER BY m.month_start ASC
    ),
    '[]'::jsonb
  )
  INTO v_monthly_trend
  FROM months m
  LEFT JOIN issued_agg ia ON ia.month_start = m.month_start
  LEFT JOIN returned_agg ra ON ra.month_start = m.month_start
  LEFT JOIN overdue_agg oa ON oa.month_start = m.month_start;

  -- Category-wise demand (loans, reservations, and copy stock)
  WITH cat_loans AS (
    SELECT
      b.category_id,
      COUNT(l.id)::bigint AS loan_count
    FROM public.loans l
    JOIN public.book_copies bc ON bc.id = l.copy_id
    JOIN public.books b ON b.id = bc.book_id
    WHERE l.status <> 'cancelled'
      AND (v_since IS NULL OR l.issued_at >= v_since)
    GROUP BY b.category_id
  ),
  cat_res AS (
    SELECT
      b.category_id,
      COUNT(r.id)::bigint AS reservation_count
    FROM public.reservations r
    JOIN public.books b ON b.id = r.book_id
    WHERE (v_since IS NULL OR r.created_at >= v_since)
    GROUP BY b.category_id
  ),
  cat_copies AS (
    SELECT
      b.category_id,
      COUNT(bc.id)::bigint AS copy_count
    FROM public.book_copies bc
    JOIN public.books b ON b.id = bc.book_id
    WHERE b.archived_at IS NULL
    GROUP BY b.category_id
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'category_name', c.name,
        'loan_count', COALESCE(cl.loan_count, 0)::bigint,
        'reservation_count', COALESCE(cr.reservation_count, 0)::bigint,
        'copy_count', COALESCE(cc.copy_count, 0)::bigint
      )
      ORDER BY COALESCE(cl.loan_count, 0) DESC, COALESCE(cr.reservation_count, 0) DESC, c.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_category_demand
  FROM public.categories c
  LEFT JOIN cat_loans cl ON cl.category_id = c.id
  LEFT JOIN cat_res cr ON cr.category_id = c.id
  LEFT JOIN cat_copies cc ON cc.category_id = c.id;

  -- Reservation-to-available-copy ratio for stock planning
  WITH hold_counts AS (
    SELECT
      r.book_id,
      COUNT(*)::bigint AS active_holds
    FROM public.reservations r
    WHERE r.status IN ('queued', 'ready')
    GROUP BY r.book_id
  ),
  copy_counts AS (
    SELECT
      bc.book_id,
      COUNT(*)::bigint AS total_copies,
      COUNT(*) FILTER (WHERE bc.status = 'available')::bigint AS available_copies,
      COUNT(*) FILTER (WHERE bc.status = 'on_loan')::bigint AS on_loan_copies
    FROM public.book_copies bc
    GROUP BY bc.book_id
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'book_id', t.book_id,
        'title', t.title,
        'active_holds', t.active_holds,
        'available_copies', t.available_copies,
        'total_copies', t.total_copies,
        'demand_ratio', t.demand_ratio
      )
      ORDER BY t.zero_avail_priority DESC, t.demand_ratio DESC, t.active_holds DESC, t.title ASC
    ),
    '[]'::jsonb
  )
  INTO v_high_demand_ratios
  FROM (
    SELECT
      b.id AS book_id,
      b.title,
      COALESCE(hc.active_holds, 0)::bigint AS active_holds,
      COALESCE(cc.available_copies, 0)::bigint AS available_copies,
      COALESCE(cc.total_copies, 0)::bigint AS total_copies,
      CASE
        WHEN COALESCE(cc.available_copies, 0) = 0 AND COALESCE(hc.active_holds, 0) > 0 THEN 1
        ELSE 0
      END AS zero_avail_priority,
      CASE
        WHEN COALESCE(cc.available_copies, 0) = 0 THEN COALESCE(hc.active_holds, 0)::numeric
        ELSE ROUND(COALESCE(hc.active_holds, 0)::numeric / cc.available_copies::numeric, 2)
      END AS demand_ratio
    FROM public.books b
    LEFT JOIN hold_counts hc ON hc.book_id = b.id
    LEFT JOIN copy_counts cc ON cc.book_id = b.id
    WHERE b.archived_at IS NULL
      AND (COALESCE(hc.active_holds, 0) > 0 OR COALESCE(cc.on_loan_copies, 0) > 0)
    ORDER BY zero_avail_priority DESC, demand_ratio DESC, COALESCE(hc.active_holds, 0) DESC, b.title ASC
    LIMIT 10
  ) t;

  RETURN jsonb_build_object(
    'window_days', p_days,
    'summary', v_summary,
    'most_borrowed', v_most_borrowed,
    'least_circulated', v_least_circulated,
    'monthly_trend', v_monthly_trend,
    'category_demand', v_category_demand,
    'high_demand_ratios', v_high_demand_ratios
  );
END;
$$;

-- ============================================================================
-- 2. get_student_recommendations: Transparent rule-based recommendation engine
-- Uses ONLY the caller's own interests, own reading lists, own loan history,
-- and aggregate popularity. Never exposes any other student's activity.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_student_recommendations(
  p_limit integer DEFAULT 6
)
RETURNS TABLE (
  book_id uuid,
  title text,
  subtitle text,
  category_name text,
  authors text,
  available_copies bigint,
  total_copies bigint,
  score integer,
  reason text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_user_id uuid;
  v_interest_categories uuid[];
  v_limit integer;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL OR public.current_user_status() <> 'active' THEN
    RAISE EXCEPTION 'Active member authentication required'
      USING ERRCODE = '42501';
  END IF;

  v_limit := GREATEST(1, LEAST(COALESCE(p_limit, 6), 24));

  SELECT COALESCE(p.interest_category_ids, '{}'::uuid[])
  INTO v_interest_categories
  FROM public.profiles p
  WHERE p.id = v_user_id;

  RETURN QUERY
  WITH saved_list_books AS (
    SELECT DISTINCT
      rli.book_id,
      rli.status,
      b.category_id,
      b.tags
    FROM public.reading_list_items rli
    JOIN public.reading_lists rl ON rl.id = rli.reading_list_id
    LEFT JOIN public.books b ON b.id = rli.book_id
    WHERE rl.owner_id = v_user_id
  ),
  saved_categories AS (
    SELECT DISTINCT category_id
    FROM saved_list_books
    WHERE category_id IS NOT NULL
    UNION
    SELECT DISTINCT dr.category_id
    FROM public.reading_list_items rli
    JOIN public.reading_lists rl ON rl.id = rli.reading_list_id
    JOIN public.digital_resources dr ON dr.id = rli.digital_resource_id
    WHERE rl.owner_id = v_user_id
      AND dr.category_id IS NOT NULL
  ),
  saved_tags AS (
    SELECT DISTINCT unnest(tags) AS tag
    FROM saved_list_books
    WHERE tags IS NOT NULL
  ),
  own_loan_history AS (
    SELECT DISTINCT
      bc.book_id,
      b.category_id,
      b.tags,
      (l.status = 'active') AS is_currently_borrowed
    FROM public.loans l
    JOIN public.book_copies bc ON bc.id = l.copy_id
    JOIN public.books b ON b.id = bc.book_id
    WHERE l.borrower_id = v_user_id
      AND l.status <> 'cancelled'
  ),
  loan_categories AS (
    SELECT DISTINCT category_id
    FROM own_loan_history
    WHERE category_id IS NOT NULL
  ),
  loan_tags AS (
    SELECT DISTINCT unnest(tags) AS tag
    FROM own_loan_history
    WHERE tags IS NOT NULL
  ),
  excluded_books AS (
    SELECT olh.book_id FROM own_loan_history olh WHERE olh.is_currently_borrowed = true
    UNION
    SELECT slb.book_id FROM saved_list_books slb WHERE slb.book_id IS NOT NULL AND slb.status = 'completed'
  ),
  popularity AS (
    SELECT
      bc.book_id,
      COUNT(l.id)::integer AS loan_count
    FROM public.loans l
    JOIN public.book_copies bc ON bc.id = l.copy_id
    WHERE l.status <> 'cancelled'
    GROUP BY bc.book_id
  ),
  scored AS (
    SELECT
      bcs.id AS book_id,
      bcs.title,
      bcs.subtitle,
      COALESCE(bcs.category_name, 'General') AS category_name,
      bcs.author_names_text AS authors,
      bcs.available_copies,
      bcs.total_copies,
      (
        CASE WHEN bcs.category_id IS NOT NULL AND bcs.category_id = ANY(v_interest_categories) THEN 40 ELSE 0 END
        + CASE WHEN bcs.category_id IN (SELECT category_id FROM saved_categories) THEN 25 ELSE 0 END
        + COALESCE((
            SELECT COUNT(*)::integer * 10
            FROM unnest(bcs.tags) t
            WHERE t IN (SELECT tag FROM saved_tags)
          ), 0)
        + CASE WHEN bcs.category_id IN (SELECT category_id FROM loan_categories) THEN 20 ELSE 0 END
        + COALESCE((
            SELECT COUNT(*)::integer * 8
            FROM unnest(bcs.tags) t
            WHERE t IN (SELECT tag FROM loan_tags)
          ), 0)
        + LEAST(COALESCE(pop.loan_count, 0), 10)
      )::integer AS score,
      CASE
        WHEN bcs.category_id IS NOT NULL AND bcs.category_id = ANY(v_interest_categories) THEN
          format('Matches your saved interest in %s', COALESCE(bcs.category_name, 'this subject'))
        WHEN EXISTS (
          SELECT 1 FROM unnest(bcs.tags) t WHERE t IN (SELECT tag FROM saved_tags)
        ) THEN
          'Shares subject tags with items in your reading lists'
        WHEN bcs.category_id IN (SELECT category_id FROM saved_categories) THEN
          format('Related to %s in your reading lists', COALESCE(bcs.category_name, 'your saved subjects'))
        WHEN bcs.category_id IN (SELECT category_id FROM loan_categories) THEN
          format('Similar to books you borrowed in %s', COALESCE(bcs.category_name, 'this subject'))
        WHEN EXISTS (
          SELECT 1 FROM unnest(bcs.tags) t WHERE t IN (SELECT tag FROM loan_tags)
        ) THEN
          'Shares subject tags with titles you previously borrowed'
        WHEN COALESCE(pop.loan_count, 0) > 0 THEN
          format('Frequently borrowed title in %s', COALESCE(bcs.category_name, 'the catalogue'))
        ELSE
          format('Available in %s', COALESCE(bcs.category_name, 'the campus catalogue'))
      END AS reason
    FROM public.book_catalogue_summary bcs
    LEFT JOIN popularity pop ON pop.book_id = bcs.id
    WHERE bcs.archived_at IS NULL
      AND NOT EXISTS (
        SELECT 1
        FROM excluded_books eb
        WHERE eb.book_id = bcs.id
      )
  )
  SELECT
    s.book_id,
    s.title,
    s.subtitle,
    s.category_name,
    s.authors,
    s.available_copies,
    s.total_copies,
    s.score,
    s.reason
  FROM scored s
  ORDER BY s.score DESC, s.available_copies DESC, s.title ASC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.get_library_analytics(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_student_recommendations(integer) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_library_analytics(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_recommendations(integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
