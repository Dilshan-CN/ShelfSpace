-- ShelfSpace Phase 1: Private Storage Bucket & Storage RLS
-- Mandatory Technical Patch #3:
-- Path convention enforced: resources/{resource_id}/{filename}.pdf

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'digital-resources',
  'digital-resources',
  false,
  52428800,
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Active staff may read, upload, update, and delete objects strictly matching resources/{resource_id}/{filename}.pdf
DROP POLICY IF EXISTS "Staff can read digital resource files" ON storage.objects;
CREATE POLICY "Staff can read digital resource files"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'digital-resources'
    AND public.is_active_staff()
    AND name ~ '^resources/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+\.[pP][dD][fF]$'
  );

DROP POLICY IF EXISTS "Staff can upload digital resource files" ON storage.objects;
CREATE POLICY "Staff can upload digital resource files"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'digital-resources'
    AND public.is_active_staff()
    AND name ~ '^resources/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+\.[pP][dD][fF]$'
  );

DROP POLICY IF EXISTS "Staff can update digital resource files" ON storage.objects;
CREATE POLICY "Staff can update digital resource files"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'digital-resources'
    AND public.is_active_staff()
  )
  WITH CHECK (
    bucket_id = 'digital-resources'
    AND public.is_active_staff()
    AND name ~ '^resources/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+\.[pP][dD][fF]$'
  );

DROP POLICY IF EXISTS "Staff can delete digital resource files" ON storage.objects;
CREATE POLICY "Staff can delete digital resource files"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'digital-resources'
    AND public.is_active_staff()
  );

-- Active members may read objects only when joined to an active, permitted digital_resources record
DROP POLICY IF EXISTS "Members can read permitted digital resource files" ON storage.objects;
CREATE POLICY "Members can read permitted digital resource files"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'digital-resources'
    AND public.current_user_status() = 'active'
    AND name ~ '^resources/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+\.[pP][dD][fF]$'
    AND EXISTS (
      SELECT 1
      FROM public.digital_resources dr
      WHERE dr.id = split_part(name, '/', 2)::uuid
        AND dr.storage_path = name
        AND dr.status = 'active'
        AND (
          dr.access_level = 'all_members'
          OR (
            dr.access_level = 'department'
            AND dr.department_id IS NOT NULL
            AND dr.department_id = public.current_user_department_id()
          )
        )
    )
  );
