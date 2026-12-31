-- ShelfSpace Phase 3: Smart Shelf Coordinates & QR Circulation Lookup RPC
-- Implements:
-- 1. Idempotent backfill of map_floor_id, map_x, and map_y for seeded shelves
-- 2. public.resolve_copy_by_token(p_identifier text) for staff QR & manual lookups

-- ============================================================================
-- 1. Ensure all 8 seeded shelves have floor map coordinates
-- ============================================================================
UPDATE public.shelves AS s
SET
  map_floor_id = COALESCE(s.map_floor_id, v.map_floor_id),
  map_x = COALESCE(s.map_x, v.map_x),
  map_y = COALESCE(s.map_y, v.map_y)
FROM (
  VALUES
    ('F1 · LIT · R01 · S01', 'floor-1', 120::numeric, 140::numeric),
    ('F1 · LIT · R01 · S02', 'floor-1', 120::numeric, 180::numeric),
    ('F1 · GEN · R02 · S01', 'floor-1', 260::numeric, 140::numeric),
    ('F1 · MAT · R03 · S01', 'floor-1', 400::numeric, 160::numeric),
    ('F2 · CS · R01 · S01',  'floor-2', 140::numeric, 120::numeric),
    ('F2 · CS · R04 · S03',  'floor-2', 280::numeric, 190::numeric),
    ('F2 · CLD · R02 · S01', 'floor-2', 420::numeric, 140::numeric),
    ('F2 · CLD · R02 · S02', 'floor-2', 420::numeric, 180::numeric)
) AS v(display_label, map_floor_id, map_x, map_y)
WHERE s.display_label = v.display_label
  AND (s.map_floor_id IS NULL OR s.map_x IS NULL OR s.map_y IS NULL);

-- ============================================================================
-- 2. resolve_copy_by_token: Staff-only lookup by opaque qr_token or accession
-- ============================================================================
CREATE OR REPLACE FUNCTION public.resolve_copy_by_token(
  p_identifier text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text;
  v_copy public.book_copies%ROWTYPE;
  v_book public.books%ROWTYPE;
  v_shelf public.shelves%ROWTYPE;
  v_loan public.loans%ROWTYPE;
  v_borrower public.profiles%ROWTYPE;
  v_active_loan_json jsonb := NULL;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Permission denied: active librarian or admin privileges required'
      USING ERRCODE = '42501';
  END IF;

  v_clean := NULLIF(btrim(p_identifier), '');
  IF v_clean IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT bc.*
  INTO v_copy
  FROM public.book_copies bc
  WHERE bc.qr_token = v_clean
     OR upper(btrim(bc.accession_number)) = upper(v_clean)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT b.*
  INTO v_book
  FROM public.books b
  WHERE b.id = v_copy.book_id;

  IF v_copy.shelf_id IS NOT NULL THEN
    SELECT sh.*
    INTO v_shelf
    FROM public.shelves sh
    WHERE sh.id = v_copy.shelf_id;
  END IF;

  IF v_copy.status = 'on_loan' THEN
    SELECT l.*
    INTO v_loan
    FROM public.loans l
    WHERE l.copy_id = v_copy.id
      AND l.status = 'active'
    LIMIT 1;

    IF FOUND THEN
      SELECT p.*
      INTO v_borrower
      FROM public.profiles p
      WHERE p.id = v_loan.borrower_id;

      v_active_loan_json := jsonb_build_object(
        'loan_id', v_loan.id,
        'issued_at', v_loan.issued_at,
        'due_at', v_loan.due_at,
        'renewal_count', v_loan.renewal_count,
        'borrower', CASE
          WHEN v_borrower.id IS NOT NULL THEN jsonb_build_object(
            'id', v_borrower.id,
            'full_name', v_borrower.full_name,
            'member_code', v_borrower.member_code,
            'email', v_borrower.email
          )
          ELSE NULL
        END
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'copy', jsonb_build_object(
      'id', v_copy.id,
      'accession_number', v_copy.accession_number,
      'qr_token', v_copy.qr_token,
      'status', v_copy.status,
      'condition', v_copy.condition,
      'shelf_id', v_copy.shelf_id
    ),
    'book', jsonb_build_object(
      'id', v_book.id,
      'title', v_book.title,
      'isbn13', v_book.isbn13,
      'archived_at', v_book.archived_at
    ),
    'shelf', CASE
      WHEN v_shelf.id IS NOT NULL THEN jsonb_build_object(
        'id', v_shelf.id,
        'display_label', v_shelf.display_label,
        'floor_label', v_shelf.floor_label,
        'section_name', v_shelf.section_name,
        'rack_code', v_shelf.rack_code,
        'shelf_code', v_shelf.shelf_code
      )
      ELSE NULL
    END,
    'active_loan', v_active_loan_json
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_copy_by_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_copy_by_token(text) TO authenticated;

NOTIFY pgrst, 'reload schema';
