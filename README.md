# ShelfSpace — Campus Library Operations & Research Platform

ShelfSpace is a role-isolated academic library system built with Vite, React, TypeScript, Tailwind CSS, TanStack Query, Recharts, and Supabase (PostgreSQL, Row Level Security, Auth, Storage, and Realtime).

It coordinates three portals (`student`, `librarian`, and `admin`) across physical circulation, copy-level inventory, architectural floor wayfinding, FIFO reservations, INR fine accounting, private signed-URL digital resources, research reading lists, rule-based recommendations, and audited administration.

---

## Architecture Overview

- **Frontend:** Vite + React 19 + TypeScript (`strict`, `noUnusedLocals`) + Tailwind CSS v4 + Radix Dialog + Lucide React + Recharts + `@zxing/browser` + `qrcode`.
- **AI Assistant (Folio):** Grounded `gemini-2.5-flash` Vercel Serverless Function (`api/chat.ts`, also served locally during `npm run dev` via `vite.config.ts`) invoked by `<FolioDrawer />` with caller Supabase JWT + RLS isolation (uses server-side `GEMINI_API_KEY` only — never exposed in Vite browser bundles).
- **State & Networking:** TanStack Query v5 + Supabase JS client (`src/lib/supabase.ts`, anon key only — never embeds `service_role`).
- **Database & Security:** PostgreSQL 15+ on Supabase with RLS enabled on all 17 core tables, non-recursive `SECURITY DEFINER` role helpers (`public.current_user_role()`, `public.is_active_staff()`, `public.is_active_admin()`), `SELECT ... FOR UPDATE` transactional RPCs for circulation/reservations/fines/admin updates, append-only `audit_logs`, and private Storage bucket (`digital-resources`).
- **External ISBN Lookup:** Optional client-side Open Library lookup (`https://openlibrary.org/isbn/{cleanIsbn}.json`) with timeout, 404 fallback, and in-memory cache; librarians confirm/edit every field before saving.

---

## Environment Configuration

Copy `.env.example` to `.env.local` for local development (never commit `.env.local` or `SUPABASE_SERVICE_ROLE_KEY`):

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key

# Server-side Vercel Serverless Function secret for api/chat.ts ONLY (NEVER VITE_*)
GEMINI_API_KEY=
```

---

## Database Setup & Migration Order

Run the SQL files in Supabase SQL Editor (or via Supabase CLI) in strict numeric order:

1. [`supabase/migrations/202612310001_core_schema.sql`](supabase/migrations/202612310001_core_schema.sql) — 17 core tables, constraints, `resources/{resource_id}/{filename}.pdf` check, partial unique concurrency indexes
2. [`supabase/migrations/202612310002_auth_helpers_and_triggers.sql`](supabase/migrations/202612310002_auth_helpers_and_triggers.sql) — non-recursive `SECURITY DEFINER` helpers, `handle_new_user`, profile/notification column guards, immutable `audit_logs` trigger
3. [`supabase/migrations/202612310003_rls_policies.sql`](supabase/migrations/202612310003_rls_policies.sql) — table grants and RLS policies across all 17 tables
4. [`supabase/migrations/202612310004_storage_digital_resources.sql`](supabase/migrations/202612310004_storage_digital_resources.sql) — private `digital-resources` bucket (50 MB PDF limit) and path-validated Storage RLS
5. [`supabase/migrations/202612310005_circulation_rpcs.sql`](supabase/migrations/202612310005_circulation_rpcs.sql) — `issue_copy`, `return_copy`, `request_renewal`, `book_catalogue_summary` view
6. [`supabase/migrations/202612310006_shelf_map_and_qr_rpc.sql`](supabase/migrations/202612310006_shelf_map_and_qr_rpc.sql) — Floor 1 & Floor 2 shelf coordinate backfill + staff `resolve_copy_by_token` RPC
7. [`supabase/migrations/202612310007_reservations_fines_digital.sql`](supabase/migrations/202612310007_reservations_fines_digital.sql) — `expire_reservations`, `place_reservation`, `cancel_reservation`, `get_my_reservation_positions`, upgraded `return_copy`/`issue_copy`, `mark_fine_paid`, `waive_fine`, Realtime `notifications` publication
8. [`supabase/migrations/202612310008_analytics_and_recommendations.sql`](supabase/migrations/202612310008_analytics_and_recommendations.sql) — `get_library_analytics` & `get_student_recommendations`
9. [`supabase/migrations/202612310009_admin_controls_and_hardening.sql`](supabase/migrations/202612310009_admin_controls_and_hardening.sql) — `admin_update_member_account` (with self-lockout guard) & `admin_update_library_settings`
10. [`supabase/migrations/202612310010_study_table_reservations.sql`](supabase/migrations/202612310010_study_table_reservations.sql) — `seat_areas`, `seats`, `seat_bookings` (`btree_gist` overlap exclusion), `fines.seat_booking_id`, Floor 1 & 2 study tables, booking/check-in/breach RPCs
11. [`supabase/seed.sql`](supabase/seed.sql) — idempotent demo singleton policy settings, 5 departments, 5 categories, 8 shelves (Floor 1 & Floor 2), 14 titles, 18 authors, 30 copies (`LIB-0001`–`LIB-0030`)

---

## Demo Accounts Setup

1. Create three users in **Supabase Dashboard -> Authentication -> Users** (enable **Auto Confirm User** for local/demo accounts):
   - `student.demo@shelfspace.local`
   - `librarian.demo@shelfspace.local`
   - `admin.demo@shelfspace.local`
2. Run the role assignment SQL snippet at the bottom of `supabase/seed.sql` in the Supabase SQL Editor to promote the librarian and admin profiles and assign demo member codes/departments.

---

## Local Development & Build

```bash
npm install
npm run typecheck
npm run build
npm run dev
```

---

## Live Verification Suite

Each phase verification script signs into live Supabase JWT sessions (never bypassing RLS via `service_role`) and cleans up test state on completion:

```powershell
$env:STUDENT_EMAIL="student.demo@shelfspace.local"
$env:STUDENT_PASSWORD="..."
$env:LIBRARIAN_EMAIL="librarian.demo@shelfspace.local"
$env:LIBRARIAN_PASSWORD="..."
$env:ADMIN_EMAIL="admin.demo@shelfspace.local"
$env:ADMIN_PASSWORD="..."

node scripts/verify-rls.mjs      # Student + Librarian env vars
node scripts/verify-phase2.mjs   # Student + Librarian env vars
node scripts/verify-phase3.mjs   # Student + Librarian env vars
node scripts/verify-phase4.mjs   # Student + Librarian env vars
node scripts/verify-phase5.mjs   # Student + Librarian env vars
node scripts/verify-phase6.mjs   # Student + Librarian + Admin env vars
node scripts/verify-phase7.mjs   # Student + Librarian env vars
```

---

## Production Deployment Checklist (Vercel + Supabase)

1. **Vercel Project Settings:**
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - SPA Routing: included via [`vercel.json`](vercel.json) (`/(?!api/).* -> /index.html`) so `/api/chat` reaches the Vercel Serverless Function while deep SPA routes never 404 on refresh.
   - Environment Variables: configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and server-side `GEMINI_API_KEY` (never `VITE_GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY`) in Vercel.
2. **Supabase Auth Redirect Allowlist:**
   - In **Supabase Dashboard -> Authentication -> URL Configuration**, set **Site URL** to your production domain (`https://your-domain.vercel.app`) and add `https://your-domain.vercel.app/reset-password` (and `http://localhost:5173/reset-password` for dev) to **Redirect URLs**.
3. **Final Pre-Deploy Checks:**
   - Run `npm run typecheck && npm run build`.
   - Confirm zero `service_role` or `GEMINI_API_KEY` strings exist in `src/` or `dist/`.
   - Confirm RLS is enabled on all 17 tables and Storage bucket `digital-resources` remains private (`public = false`).

---

## Future Extensions (P2 Roadmap — Not Yet Implemented)

The following capabilities from the specification remain documented as future extensions and are intentionally not mocked or faked in this release:

- **Email & SMS Reminders:** In-app notifications and Realtime unread badges are active (`notifications` table); SMTP/Edge Function email & SMS dispatch jobs are planned for a future backend cron worker.
- **Progressive Web App (PWA) & Offline Sync:** Online operation is required for real-time circulation, holds, study-table bookings, and signed PDF streaming; service worker caching and offline read-only snapshots remain future enhancements.
