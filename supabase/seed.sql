-- ShelfSpace Phase 1 & Phase 2: Seed Data (Fictional Demo Dataset Only)
-- Safe to re-run (uses ON CONFLICT DO NOTHING / singleton guard).
-- Does NOT store plaintext passwords or insert auth.users rows directly.

-- ============================================================================
-- 1. Library Settings (singleton row)
-- ============================================================================
INSERT INTO public.library_settings (
  singleton_key,
  library_name,
  timezone,
  max_active_loans,
  loan_duration_days,
  max_renewals,
  renewal_extension_days,
  grace_period_days,
  fine_per_day_paise,
  fine_cap_paise,
  max_unpaid_fine_paise,
  reservation_pickup_hours,
  reservation_enabled,
  seat_booking_enabled,
  self_registration_enabled,
  public_catalogue_enabled
)
VALUES (
  true,
  'ShelfSpace Campus Library',
  'Asia/Kolkata',
  5,
  14,
  2,
  7,
  1,
  500,    -- INR 5.00 / day
  25000,  -- INR 250.00 cap
  0,      -- INR 0.00 unpaid fine threshold (disabled when 0)
  48,
  true,
  false,
  false,
  false
)
ON CONFLICT (singleton_key) DO NOTHING;

-- ============================================================================
-- 2. Departments (Fictional Academic Departments)
-- ============================================================================
INSERT INTO public.departments (name, code)
VALUES
  ('Computer Science and Engineering', 'CSE'),
  ('Information Technology and Cloud Systems', 'IT'),
  ('Applied Mathematics and Statistics', 'MAT'),
  ('Humanities and English Literature', 'HUM'),
  ('Electronics and Instrumentation', 'ECE')
ON CONFLICT (name) DO NOTHING;

-- ============================================================================
-- 3. Categories (Subject Classification)
-- ============================================================================
INSERT INTO public.categories (name, description)
VALUES
  ('Computer Science', 'Algorithms, operating systems, databases, and software architecture'),
  ('Cloud Computing', 'Distributed systems, container orchestration, and cloud infrastructure'),
  ('Mathematics', 'Linear algebra, discrete mathematics, probability, and calculus'),
  ('Literature', 'Academic essays, modern fiction, literary criticism, and world literature'),
  ('General Studies', 'Research methodology, technical communication, and academic writing')
ON CONFLICT (name) DO NOTHING;

-- ============================================================================
-- 4. Shelves (Physical Location Hierarchy across 2 Floors)
-- ============================================================================
INSERT INTO public.shelves (
  site_name,
  floor_label,
  section_code,
  section_name,
  rack_code,
  shelf_code,
  display_label,
  map_x,
  map_y,
  map_floor_id,
  active
)
VALUES
  ('Main Library', 'Floor 1', 'LIT', 'Literature & Humanities', 'LIT-01', 'S01', 'F1 · LIT · R01 · S01', 120, 140, 'floor-1', true),
  ('Main Library', 'Floor 1', 'LIT', 'Literature & Humanities', 'LIT-01', 'S02', 'F1 · LIT · R01 · S02', 120, 180, 'floor-1', true),
  ('Main Library', 'Floor 1', 'GEN', 'General Studies & Reference', 'GEN-02', 'S01', 'F1 · GEN · R02 · S01', 260, 140, 'floor-1', true),
  ('Main Library', 'Floor 1', 'MAT', 'Mathematics Wing', 'MAT-03', 'S01', 'F1 · MAT · R03 · S01', 400, 160, 'floor-1', true),
  ('Main Library', 'Floor 2', 'CS', 'Computer Science Wing', 'CS-01', 'S01', 'F2 · CS · R01 · S01', 140, 120, 'floor-2', true),
  ('Main Library', 'Floor 2', 'CS', 'Computer Science Wing', 'CS-04', 'S03', 'F2 · CS · R04 · S03', 280, 190, 'floor-2', true),
  ('Main Library', 'Floor 2', 'CLD', 'Cloud & Distributed Systems', 'CLD-02', 'S01', 'F2 · CLD · R02 · S01', 420, 140, 'floor-2', true),
  ('Main Library', 'Floor 2', 'CLD', 'Cloud & Distributed Systems', 'CLD-02', 'S02', 'F2 · CLD · R02 · S02', 420, 180, 'floor-2', true)
ON CONFLICT (site_name, floor_label, section_code, rack_code, shelf_code) DO NOTHING;

-- ============================================================================
-- 5. Demo Authors (18 deterministic fictional/classic author entries)
-- ============================================================================
INSERT INTO public.authors (id, name)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'Ananya Deshmukh'),
  ('10000000-0000-4000-8000-000000000002', 'Rohan Kulkarni'),
  ('10000000-0000-4000-8000-000000000003', 'Siddharth Iyer'),
  ('10000000-0000-4000-8000-000000000004', 'Nandini Krishnan'),
  ('10000000-0000-4000-8000-000000000005', 'Kabir Chatterjee'),
  ('10000000-0000-4000-8000-000000000006', 'Elena Vance'),
  ('10000000-0000-4000-8000-000000000007', 'Prof. Raghavendra Rao'),
  ('10000000-0000-4000-8000-000000000008', 'Maya Subramanian'),
  ('10000000-0000-4000-8000-000000000009', 'Daniel Lindqvist'),
  ('10000000-0000-4000-8000-000000000010', 'Priya Venkatesh'),
  ('10000000-0000-4000-8000-000000000011', 'Thomas Alverez'),
  ('10000000-0000-4000-8000-000000000012', 'Harishankar Menon'),
  ('10000000-0000-4000-8000-000000000013', 'Clara Thornton'),
  ('10000000-0000-4000-8000-000000000014', 'Devika Sengupta'),
  ('10000000-0000-4000-8000-000000000015', 'Arjun Balakrishnan'),
  ('10000000-0000-4000-8000-000000000016', 'Neha Kapoor'),
  ('10000000-0000-4000-8000-000000000017', 'Prof. S. Natarajan'),
  ('10000000-0000-4000-8000-000000000018', 'Lakshmi Narayanan')
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 6. Demo Books (14 fictional titles across all 5 seeded categories)
-- ============================================================================
INSERT INTO public.books (
  id, title, subtitle, description, isbn10, isbn13, publisher,
  publication_year, edition, language, category_id, tags, metadata_source
)
VALUES
  (
    '20000000-0000-4000-8000-000000000001',
    'Foundations of Relational Systems',
    'Transactions, Indexing, and Storage Engines',
    'A practical university text covering B-tree indexes, MVCC isolation, query optimization, and relational schema design.',
    '8190123401', '9788190123402', 'Deccan Academic Press', 2024, '3rd Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Computer Science'),
    ARRAY['databases', 'postgres', 'transactions', 'indexing'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    'Algorithms for Structured Data',
    'Graph Traversal, Dynamic Programming, and Complexity',
    'Core algorithmic patterns with formal runtime proofs and annotated pseudocode for undergraduate computer science.',
    '8190123402', '9788190123419', 'Oxford Campus Editions', 2023, '2nd Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Computer Science'),
    ARRAY['algorithms', 'graphs', 'data-structures', 'complexity'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000003',
    'Operating Systems Architecture',
    'Scheduling, Virtual Memory, and File Systems',
    'Hands-on exploration of kernel abstractions, process synchronization, and POSIX I/O internals.',
    '8190123403', '9788190123426', 'Deccan Academic Press', 2022, '4th Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Computer Science'),
    ARRAY['operating-systems', 'concurrency', 'memory', 'systems'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000004',
    'Clean Modular TypeScript',
    'Type-Safe Domain Modeling for Web Applications',
    'Patterns for building maintainable client-server applications using algebraic types, schema validation, and testable modules.',
    '8190123404', '9788190123433', 'Southgate Technical Books', 2025, '1st Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Computer Science'),
    ARRAY['typescript', 'software-engineering', 'architecture'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000005',
    'Distributed Consensus in Cloud Clusters',
    'Replication, Raft, and Fault Tolerance',
    'Examines consensus protocols, network partitions, leader leases, and deterministic state machines in production clouds.',
    '8190123405', '9788190123440', 'Meridian Cloud Press', 2024, '2nd Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Cloud Computing'),
    ARRAY['cloud', 'distributed-systems', 'consensus', 'reliability'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000006',
    'Container Orchestration Field Guide',
    'Declarative Workloads, Networking, and Observability',
    'Architectural reference for scheduling stateless and stateful workloads across multi-zone Kubernetes clusters.',
    '8190123406', '9788190123457', 'Meridian Cloud Press', 2025, '1st Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Cloud Computing'),
    ARRAY['containers', 'kubernetes', 'cloud-infrastructure', 'devops'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000007',
    'Cloud Security & Identity Engineering',
    'Zero-Trust Policies, Key Rotation, and Audit Trails',
    'Designing least-privilege cloud architectures, row-level access controls, and verifiable audit pipelines.',
    '8190123407', '9788190123464', 'Southgate Technical Books', 2024, '1st Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Cloud Computing'),
    ARRAY['cloud-security', 'iam', 'rls', 'auditing'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000008',
    'Linear Algebra with Geometric Intuition',
    'Vector Spaces, Eigenvalues, and Matrix Decompositions',
    'Bridges abstract vector spaces with SVD, least-squares projection, and computational linear algebra.',
    '8190123408', '9788190123471', 'Madras Mathematical Society', 2021, '5th Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Mathematics'),
    ARRAY['linear-algebra', 'matrices', 'mathematics'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000009',
    'Discrete Structures & Combinatorics',
    'Logic, Proof Techniques, and Graph Theory',
    'Foundational discrete mathematics tailored for computer science and applied mathematics students.',
    '8190123409', '9788190123488', 'Madras Mathematical Society', 2023, '3rd Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Mathematics'),
    ARRAY['discrete-math', 'combinatorics', 'logic', 'proofs'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000010',
    'Probability & Stochastic Modeling',
    'Markov Chains, Queuing Theory, and Inference',
    'Applied probability models with exercises on queueing systems, reliability, and Bayesian estimation.',
    '8190123410', '9788190123495', 'Oxford Campus Editions', 2022, '2nd Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Mathematics'),
    ARRAY['probability', 'statistics', 'queuing-theory'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000011',
    'The Cartographer of Monsoon Libraries',
    'Essays on Archives, Memory, and Civic Spaces',
    'A collection of reflective literary essays examining historic reading rooms and public scholarship across South Asia.',
    '8190123411', '9788190123501', 'Banyan Literary House', 2023, 'Hardcover Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Literature'),
    ARRAY['essays', 'archives', 'cultural-history'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000012',
    'Voices from the Western Ghats',
    'Contemporary Short Fiction Anthology',
    'Twelve translated stories exploring coastal towns, university hostels, and quiet generational shifts.',
    '8190123412', '9788190123518', 'Banyan Literary House', 2024, '1st Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'Literature'),
    ARRAY['anthology', 'short-fiction', 'translated-literature'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000013',
    'Academic Research & Citation Craft',
    'Literature Reviews, Methodology, and Reference Ethics',
    'Step-by-step guide to framing research questions, evaluating primary sources, and formatting APA/MLA citations.',
    '8190123413', '9788190123525', 'University Press Collective', 2024, '2nd Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'General Studies'),
    ARRAY['research-methods', 'citations', 'academic-writing'], 'manual'
  ),
  (
    '20000000-0000-4000-8000-000000000014',
    'Technical Communication for Engineers',
    'Design Documents, Specifications, and Clear Prose',
    'Practical manual for writing unambiguous engineering specs, PRDs, and laboratory reports.',
    '8190123414', '9788190123532', 'University Press Collective', 2023, '1st Edition', 'English',
    (SELECT id FROM public.categories WHERE name = 'General Studies'),
    ARRAY['technical-writing', 'specifications', 'communication'], 'manual'
  )
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 7. Book-Author Relationships (includes 4 multi-author titles)
-- ============================================================================
INSERT INTO public.book_authors (book_id, author_id)
VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000004'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000005'),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000006'),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000007'),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000008'),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000009'),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000010'),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000011'),
  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000012'),
  ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000013'),
  ('20000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000014'),
  ('20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000015'),
  ('20000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000016'),
  ('20000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000017'),
  ('20000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000018')
ON CONFLICT (book_id, author_id) DO NOTHING;

-- ============================================================================
-- 8. Physical Book Copies (30 copies LIB-0001..LIB-0030 across Floor 1 & 2)
-- ============================================================================
INSERT INTO public.book_copies (
  book_id, accession_number, shelf_id, status, condition, acquired_at
)
VALUES
  -- Book 1: Foundations of Relational Systems (3 copies on Floor 2 CS)
  ('20000000-0000-4000-8000-000000000001', 'LIB-0001', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CS · R01 · S01'), 'available', 'new', '2025-07-15'),
  ('20000000-0000-4000-8000-000000000001', 'LIB-0002', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CS · R01 · S01'), 'available', 'good', '2025-07-15'),
  ('20000000-0000-4000-8000-000000000001', 'LIB-0003', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CS · R04 · S03'), 'available', 'good', '2025-08-01'),
  -- Book 2: Algorithms for Structured Data (3 copies, 1 in maintenance)
  ('20000000-0000-4000-8000-000000000002', 'LIB-0004', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CS · R01 · S01'), 'available', 'good', '2024-09-10'),
  ('20000000-0000-4000-8000-000000000002', 'LIB-0005', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CS · R04 · S03'), 'available', 'worn', '2024-09-10'),
  ('20000000-0000-4000-8000-000000000002', 'LIB-0006', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CS · R04 · S03'), 'maintenance', 'damaged', '2023-11-20'),
  -- Book 3: Operating Systems Architecture (2 copies)
  ('20000000-0000-4000-8000-000000000003', 'LIB-0007', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CS · R04 · S03'), 'available', 'good', '2024-01-12'),
  ('20000000-0000-4000-8000-000000000003', 'LIB-0008', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CS · R04 · S03'), 'available', 'good', '2024-01-12'),
  -- Book 4: Clean Modular TypeScript (2 copies)
  ('20000000-0000-4000-8000-000000000004', 'LIB-0009', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CS · R01 · S01'), 'available', 'new', '2026-01-08'),
  ('20000000-0000-4000-8000-000000000004', 'LIB-0010', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CS · R01 · S01'), 'available', 'new', '2026-01-08'),
  -- Book 5: Distributed Consensus in Cloud Clusters (3 copies on Floor 2 CLD)
  ('20000000-0000-4000-8000-000000000005', 'LIB-0011', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CLD · R02 · S01'), 'available', 'good', '2025-02-18'),
  ('20000000-0000-4000-8000-000000000005', 'LIB-0012', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CLD · R02 · S01'), 'available', 'new', '2025-02-18'),
  ('20000000-0000-4000-8000-000000000005', 'LIB-0013', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CLD · R02 · S02'), 'available', 'good', '2025-06-05'),
  -- Book 6: Container Orchestration Field Guide (2 copies)
  ('20000000-0000-4000-8000-000000000006', 'LIB-0014', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CLD · R02 · S01'), 'available', 'new', '2025-10-01'),
  ('20000000-0000-4000-8000-000000000006', 'LIB-0015', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CLD · R02 · S02'), 'available', 'good', '2025-10-01'),
  -- Book 7: Cloud Security & Identity Engineering (2 copies, 1 maintenance)
  ('20000000-0000-4000-8000-000000000007', 'LIB-0016', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CLD · R02 · S02'), 'available', 'good', '2025-04-20'),
  ('20000000-0000-4000-8000-000000000007', 'LIB-0017', (SELECT id FROM public.shelves WHERE display_label = 'F2 · CLD · R02 · S02'), 'maintenance', 'worn', '2024-05-14'),
  -- Book 8: Linear Algebra with Geometric Intuition (2 copies on Floor 1 MAT)
  ('20000000-0000-4000-8000-000000000008', 'LIB-0018', (SELECT id FROM public.shelves WHERE display_label = 'F1 · MAT · R03 · S01'), 'available', 'good', '2023-07-01'),
  ('20000000-0000-4000-8000-000000000008', 'LIB-0019', (SELECT id FROM public.shelves WHERE display_label = 'F1 · MAT · R03 · S01'), 'available', 'worn', '2022-07-01'),
  -- Book 9: Discrete Structures & Combinatorics (2 copies)
  ('20000000-0000-4000-8000-000000000009', 'LIB-0020', (SELECT id FROM public.shelves WHERE display_label = 'F1 · MAT · R03 · S01'), 'available', 'good', '2024-08-19'),
  ('20000000-0000-4000-8000-000000000009', 'LIB-0021', (SELECT id FROM public.shelves WHERE display_label = 'F1 · MAT · R03 · S01'), 'available', 'new', '2025-01-22'),
  -- Book 10: Probability & Stochastic Modeling (2 copies)
  ('20000000-0000-4000-8000-000000000010', 'LIB-0022', (SELECT id FROM public.shelves WHERE display_label = 'F1 · MAT · R03 · S01'), 'available', 'good', '2024-03-11'),
  ('20000000-0000-4000-8000-000000000010', 'LIB-0023', (SELECT id FROM public.shelves WHERE display_label = 'F1 · MAT · R03 · S01'), 'available', 'good', '2024-03-11'),
  -- Book 11: The Cartographer of Monsoon Libraries (2 copies on Floor 1 LIT)
  ('20000000-0000-4000-8000-000000000011', 'LIB-0024', (SELECT id FROM public.shelves WHERE display_label = 'F1 · LIT · R01 · S01'), 'available', 'new', '2025-09-05'),
  ('20000000-0000-4000-8000-000000000011', 'LIB-0025', (SELECT id FROM public.shelves WHERE display_label = 'F1 · LIT · R01 · S02'), 'available', 'good', '2025-09-05'),
  -- Book 12: Voices from the Western Ghats (2 copies)
  ('20000000-0000-4000-8000-000000000012', 'LIB-0026', (SELECT id FROM public.shelves WHERE display_label = 'F1 · LIT · R01 · S01'), 'available', 'good', '2025-11-12'),
  ('20000000-0000-4000-8000-000000000012', 'LIB-0027', (SELECT id FROM public.shelves WHERE display_label = 'F1 · LIT · R01 · S02'), 'available', 'new', '2025-11-12'),
  -- Book 13: Academic Research & Citation Craft (2 copies on Floor 1 GEN)
  ('20000000-0000-4000-8000-000000000013', 'LIB-0028', (SELECT id FROM public.shelves WHERE display_label = 'F1 · GEN · R02 · S01'), 'available', 'new', '2025-06-30'),
  ('20000000-0000-4000-8000-000000000013', 'LIB-0029', (SELECT id FROM public.shelves WHERE display_label = 'F1 · GEN · R02 · S01'), 'available', 'good', '2025-06-30'),
  -- Book 14: Technical Communication for Engineers (1 copy, unallocated shelf fallback example or assigned to GEN)
  ('20000000-0000-4000-8000-000000000014', 'LIB-0030', (SELECT id FROM public.shelves WHERE display_label = 'F1 · GEN · R02 · S01'), 'available', 'good', '2024-12-03')
ON CONFLICT (accession_number) DO NOTHING;

-- ============================================================================
-- 9. Instructions for Creating Demo Accounts (Student / Librarian / Admin)
-- ============================================================================
-- Do NOT commit real credentials or passwords to Git.
--
-- Step A: Create three users in Supabase Dashboard -> Authentication -> Users
--         (check "Auto Confirm User" so they can sign in immediately):
--   1. student.demo@shelfspace.local   (e.g., full_name metadata: "Aarav Menon")
--   2. librarian.demo@shelfspace.local (e.g., full_name metadata: "Meera Nair")
--   3. admin.demo@shelfspace.local     (e.g., full_name metadata: "Dr. Vikram Rao")
--
-- The `on_auth_user_created` trigger automatically creates each row in
-- `public.profiles` with `role = 'student'` and `status = 'active'`.
--
-- Step B: Run the snippet below in the Supabase SQL Editor (trusted postgres role)
--         to assign roles, member codes, and departments to the demo accounts:
--
-- UPDATE public.profiles
-- SET
--   full_name = 'Aarav Menon',
--   member_code = 'STU-2026-001',
--   department_id = (SELECT id FROM public.departments WHERE code = 'CSE'),
--   course_name = 'B.Tech Computer Science',
--   role = 'student',
--   status = 'active'
-- WHERE email = 'student.demo@shelfspace.local';
--
-- UPDATE public.profiles
-- SET
--   full_name = 'Meera Nair',
--   member_code = 'LIB-STAFF-001',
--   department_id = (SELECT id FROM public.departments WHERE code = 'CSE'),
--   role = 'librarian',
--   status = 'active'
-- WHERE email = 'librarian.demo@shelfspace.local';
--
-- UPDATE public.profiles
-- SET
--   full_name = 'Dr. Vikram Rao',
--   member_code = 'ADM-SYS-001',
--   role = 'admin',
--   status = 'active'
-- WHERE email = 'admin.demo@shelfspace.local';
