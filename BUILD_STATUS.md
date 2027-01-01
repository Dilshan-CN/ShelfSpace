# ShelfSpace — Build Status

**Last updated:** All 7 build phases complete and backend-verified (`verify-rls.mjs` + `verify-phase2`–`verify-phase7.mjs` passed against Supabase)  
**Current phase:** Release Candidate (Phases 1–7 Complete)

---

## Phase 1 Implementation & Verification Matrix

| Item | Priority | Status | Notes / Verification Evidence |
|---|---|---|---|
| Vite + React + TypeScript + Tailwind + shadcn/ui + React Router + TanStack Query + Zod + Lucide scaffold | P0 | **Tested** | Verified via `npx tsc --noEmit` (0 errors) and `npm run build` |
| Design System tokens (`#FAF9F6`, `#1E3A5F`, semantic badges) & typography (`Newsreader`, `Inter`, `JetBrains Mono`) | P0 | **Implemented** | Local `@fontsource` weights bundled; static scan found 0 banned CSS patterns. Browser inspection pending Chrome remote debugging |
| Core SQL schema (`0001_core_schema.sql`) — all 17 tables + partial unique indexes | P0 | **Tested** | Applied to Supabase and verified with live client queries |
| Mandatory Technical Patches (#1–#4) | P0 | **Tested** | `current_user_role()` (`SECURITY DEFINER`, `SET search_path = public`), `grace_period_days`, `max_unpaid_fine_paise`, `books.tags`, `profiles.interest_category_ids`, `resources/{resource_id}/{filename}.pdf` constraint, partial unique indexes |
| Auth helpers, `handle_new_user` trigger, privilege & audit immutability guards (`0002_auth_helpers_and_triggers.sql`) | P0 | **Tested** | Verified student/librarian role update rejections via `verify-rls.mjs` |
| RLS policies & explicit grants across all 17 tables (`0003_rls_policies.sql`) | P0 | **Tested** | All 12 assertions in `scripts/verify-rls.mjs` passed against live Supabase JWTs |
| Private `digital-resources` Storage bucket & Storage RLS (`0004_storage_digital_resources.sql`) | P0 | **Implemented** | Enforces `resources/{resource_id}/{filename}.pdf` (live upload/signed URL testing scheduled in Phase 4) |
| Sign-In, Access Denied, Route Guards & Role-Aware App Shell (`240px` sidebar + `56px` topbar) | P0 | **Implemented** | Role redirects and route guards wired for `student`, `librarian`, `admin` |

---

## Phase 2 Implementation & Verification Matrix

| Item | Priority | Status | Notes / Verification Evidence |
|---|---|---|---|
| Transactional RPCs: `issue_copy`, `return_copy`, `request_renewal` (`202612310005_circulation_rpcs.sql`) | P0 | **Tested** | `SECURITY DEFINER`, `SET search_path = public`, `FOR UPDATE` row locking, server-side `due_at` & integer paise fine math; verified via `scripts/verify-phase2.mjs` |
| `book_catalogue_summary` SQL view (`202612310005_circulation_rpcs.sql`) | P0 | **Tested** | Pre-aggregated authors, category, total/available/on-loan/reserved/maintenance copy counts, active holds count; verified via `scripts/verify-phase2.mjs` |
| Phase 2 Demo Seed (`supabase/seed.sql`) | P0 | **Tested** | 14 fictional titles across 5 categories (4 multi-author titles, tags), 18 authors, 30 copies (`LIB-0001`–`LIB-0030`) across Floor 1 & Floor 2 shelves |
| Librarian Catalogue & Copy Inventory (`/librarian/catalogue`, `/librarian/books/:id`) | P0 | **Implemented** | Search, category/availability/archive filters, pagination, Add/Edit/Archive Book modal, Add/Edit/Delete-guarded Copy modal, shelf assignment; `tsc --noEmit` & `npm run build` passed |
| Librarian Circulation Desk (`/librarian/circulation`) | P0 | **Implemented** | Two-tab Issue / Return desk with accession & member search, confirmation dialogs, assessed INR fine display, and active/overdue loans ledger with Return/Renew actions |
| Student Catalogue, Book Detail & My Loans (`/student/catalogue`, `/student/books/:id`, `/student/loans`) | P0 | **Implemented** | Search, category/availability/language filters, sort, real counts from `book_catalogue_summary`, shelf path text (`Location not configured` fallback), loan history & `request_renewal` button |
| Phase 2 TypeScript & Production Build (`tsc --noEmit`, `npm run build`) | P0 | **Tested** | Passed with 0 errors (`vite build` succeeded cleanly) |
| Live Circulation RPC Verification (`scripts/verify-phase2.mjs`) | P0 | **Tested** | All 11 assertions passed against Supabase (role isolation, issue, duplicate reject, student renewal, damaged return -> maintenance, double return reject, cleanup) |

---

## Phase 3 Implementation & Verification Matrix

| Item | Priority | Status | Notes / Verification Evidence |
|---|---|---|---|
| Shelf Map Coordinate Backfill & `resolve_copy_by_token` RPC (`202612310006_shelf_map_and_qr_rpc.sql`) | P0/P1 | **Tested** | Idempotent coordinate backfill for all 8 seeded shelves; staff-only `SECURITY DEFINER` RPC matching `qr_token` or normalized `accession_number`; verified via `scripts/verify-phase3.mjs` |
| Smart Shelf 3D Wayfinding & 2D Blueprint (`<SmartShelfMap3D />`, `<SmartShelfMap />`) on `/student/books/:id` | P1 | **Implemented** | Architectural Mappedin-style Three.js maquette (`#FAF9F6`/`#F8F7F4`/`#1E3A5F`, `ACESFilmicToneMapping`, frosted walls + `EdgesGeometry`), slim steel/oak 3-tier shelves with packed neutral `InstancedMesh` book spines, protruding `#1E3A5F` target book with projected 2D HTML pill label, rounded `#1E3A5F` route ribbon with animated chevrons & navigation puck, `OrbitControls`, **Replay Route** / **Reset View** / **3D / 2D Blueprint** controls with WebGL fallback |
| QR Label Generation (`qrcode`, `<QrLabelDialog />` on `/librarian/books/:id`) | P0 | **Implemented** | Encodes ONLY opaque `qr_token`; renders accession, title, and shelf code with **Download PNG** and **Print Label** |
| Browser QR Scanner (`@zxing/browser`, `<QrScannerPanel />` on `/librarian/circulation`) | P1 | **Implemented** | Toggleable camera scanner + manual lookup fallback; routes `available`/`reserved` to Issue tab, `on_loan` to Return tab, blocks `maintenance`/`lost`/`withdrawn`/unknown; cleans up camera tracks on unmount/stop |
| Phase 3 TypeScript & Production Build (`tsc --noEmit`, `npm run build`) | P0 | **Tested** | Passed with 0 errors (`vite build` succeeded cleanly) |
| Live Phase 3 Verification (`scripts/verify-phase3.mjs`) | P0 | **Tested** | All 7 assertions passed against Supabase (shelf coordinates, `qr_token` lookup, `accession_number` lookup, unknown token `null`, student rejection) |

---

## Phase 4 Implementation & Verification Matrix

| Item | Priority | Status | Notes / Verification Evidence |
|---|---|---|---|
| Reservation Queue RPCs & Upgraded Circulation (`202612310007_reservations_fines_digital.sql`) | P0/P1 | **Tested** | `_allocate_copy_to_next_hold`, `expire_reservations`, `place_reservation`, `cancel_reservation`, `get_my_reservation_positions`, upgraded `return_copy` & `issue_copy`; verified via `scripts/verify-phase4.mjs` |
| Fines Settlement & Waiver RPCs (`mark_fine_paid`, `waive_fine`) | P0 | **Tested** | Staff-only `FOR UPDATE` locking, required waiver reason, `audit_logs` + `notifications`; student invocation rejection verified via `scripts/verify-phase4.mjs` |
| Realtime Publication on `notifications` | P1 | **Tested** | Added `public.notifications` to `supabase_realtime` publication and scoped client channel in `AppShell.tsx` |
| Student Reservations & Book Reserve (`/student/books/:id`, `/student/reservations`) | P0/P1 | **Implemented** | Reserve button when `available_copies === 0`, FIFO `#` queue position, ready pickup deadline, confirmation cancel dialog |
| Student & Librarian Fines (`/student/fines`, `/librarian/fines`) | P0 | **Implemented** | INR currency formatting (`tabular-nums`), offline desk notice, payment recording & audited waiver dialogs |
| Digital Library Upload & Signed PDF Viewer (`/librarian/digital`, `/student/digital`) | P0 | **Tested** | Enforces `resources/{resource_id}/{filename}.pdf` private bucket upload, license notes, `all_members`/`department`/`staff_only` access, 300s signed URL verified via `scripts/verify-phase4.mjs` |
| In-App Notifications & Realtime Unread Badge (`/student/notifications`, `/librarian/notifications`, `AppShell.tsx`) | P0/P1 | **Implemented** | Topbar unread badge + scoped Realtime invalidation + mark-read / mark-all-read |
| Phase 4 TypeScript & Production Build (`tsc --noEmit`, `npm run build`) | P0 | **Tested** | Passed with 0 errors (`vite build` succeeded cleanly) |
| Live Phase 4 Verification (`scripts/verify-phase4.mjs`) | P0 | **Tested** | All 19 assertions passed against Supabase (single-copy issue, FIFO queue + duplicate reject, return auto-allocation, ready hold cancellation, fine RPC isolation, digital RLS + signed URL, cleanup) |

---

## Phase 5 Implementation & Verification Matrix

| Item | Priority | Status | Notes / Verification Evidence |
|---|---|---|---|
| Library Intelligence & Recommendations RPCs (`202612310008_analytics_and_recommendations.sql`) | P0/P1 | **Tested** | `get_library_analytics(p_days)` (staff-only KPIs, 6-month trend, category demand, stock planning ratios, zero student PII) & `get_student_recommendations(p_limit)` (deterministic rule-based scoring + explicit `reason`, `#variable_conflict use_column` + qualified `excluded_books`); verified via `scripts/verify-phase5.mjs` |
| Recharts Editorial Charts (`recharts`) & Library Insights (`/librarian/analytics`) | P0 | **Implemented** | `30d`/`90d`/`365d`/`All time` window selector, CSV export (`ANA-010`), flat `#1E3A5F`/`#0F766E`/`#B45309`/`#991B1B`/`#64748B` palette, `Not enough data yet` empty states, High-Demand & Most/Least Borrowed tables |
| Personal Research Workspace (`/student/research`) & Save Actions (`/student/books/:id`, `/student/digital`) | P0/P1 | **Implemented** | Create/rename/delete private reading lists (`reading_lists` / `reading_list_items`), progress (`pages`/`percent`), notes, and `<SaveToReadingListDialog />` |
| Honest APA & MLA Citation Export (`<CitationExportDialog />`) | P1 | **Implemented** | Generates APA & MLA entries strictly from persisted metadata, flags missing fields for manual entry without fabrication, Copy / `.txt` / `.md` export |
| Explainable Recommendations & Interest Categories (`/student/recommendations`, `/student`) | P0 | **Implemented** | Interest category checkboxes saving directly to `profiles.interest_category_ids`, explicit rule-based `reason` per card, Dismiss (session) & Refresh controls, plus top-3 dashboard preview |
| Phase 5 TypeScript, Production Build & Static CSS Scan (`tsc --noEmit`, `npm run build`) | P0 | **Tested** | Passed with 0 TypeScript/Vite build errors, `verify-phase5.mjs` passed `node --check`, static scan found 0 banned CSS patterns |
| Live Phase 5 Verification (`scripts/verify-phase5.mjs`) | P0 | **Tested** | All 11 assertions passed against Supabase (`get_library_analytics` counts/arrays & student rejection, private reading list persistence & librarian RLS isolation, `interest_category_ids` rule-based recommendations, cleanup) |

---

## Phase 6 Implementation & Verification Matrix

| Item | Priority | Status | Notes / Verification Evidence |
|---|---|---|---|
| Admin Controls RPCs (`202612310009_admin_controls_and_hardening.sql`) | P0 | **Tested** | `admin_update_member_account` (self-lockout guard + `profile.updated_by_admin` audit log) & `admin_update_library_settings` (bounds validation + `settings.updated` audit log); verified via `scripts/verify-phase6.mjs` |
| Admin Portal (`/admin/users`, `/admin/settings`, `/admin/locations`, `/admin/analytics`) | P0 | **Implemented** | Member directory edit + confirmation dialog, INR-to-paise editable policy form, tabbed Shelves/Categories/Departments console, shared analytics access |
| Append-Only Audit Trail (`/admin/audit`, `/librarian/audit`) | P0/P1 | **Implemented** | Timezone-formatted timestamp, action/entity filters, search, expandable JSON metadata, zero edit/delete controls |
| Open Library ISBN Autofill (`BookFormDialog.tsx`, `openLibraryService.ts`) | P1 | **Implemented** | Calls `https://openlibrary.org/isbn/{cleanIsbn}.json` with timeout, 404/network fallback, in-memory cache, and editable pre-save confirmation |
| Public Landing (`/`) & Password Reset (`/reset-password`) | P0/P1 | **Implemented** | Crisp editorial `#FAF9F6` / `#1E3A5F` landing page (`LandingPage.tsx`) + `resetPasswordForEmail` / recovery update flow (`ResetPasswordPage.tsx`) |
| Production Deployment Config & Documentation (`vercel.json`, `README.md`) | P0 | **Implemented** | SPA rewrite in `vercel.json`, full migration/env/demo/verification docs, honest P2 roadmap (Study-Seat Booking, Email/SMS, PWA) |
| Phase 6 TypeScript, Build, CSS Ban & `service_role` Scan | P0 | **Tested** | Passed `npx tsc --noEmit`, `npm run build` (3375 modules), `node --check scripts/verify-phase6.mjs`, `CSS_BAN_HITS=0`, and `SERVICE_ROLE_HITS=0` across `src/` & `dist/` |
| Live Phase 6 Verification (`scripts/verify-phase6.mjs`) | P0 | **Tested** | All 13 assertions passed against Supabase (Admin settings update + `settings.updated` log, Librarian & Student RPC denials, Admin self-demotion guard, Member account update + `profile.updated_by_admin` log, Student `audit_logs` RLS 0-row isolation, cleanup) |

---

## Phase 7 (P2 Stretch) — Study Table Reservations Matrix

| Item | Priority | Status | Notes / Verification Evidence |
|---|---|---|---|
| Study Table Schema, Overlap Constraint & Breach Fine Migration (`202612310010_study_table_reservations.sql`) | P2 | **Tested** | `btree_gist` non-overlap constraint on `seat_bookings`, `seat_areas` + `seats` (`T01`/`T02` `reservable_academic`, `T03`/`T04` `open_walkin`), nullable `fines.loan_id` + `fines.seat_booking_id`, `book_study_table`, `cancel_study_booking`, `check_in_study_table`, `expire_no_show_bookings`, `flag_seat_booking_breach`, `get_seat_availability`; verified via `scripts/verify-phase7.mjs` |
| Student Study Spaces (`/student/seats`, conditional nav in `AppShell.tsx`) | P2 | **Implemented** | Floor & library-timezone slot picker, separate `T01`/`T02` reservable vs `T03`/`T04` walk-in cards, mandatory Project/Research/Hackathon purpose & disclaimer acceptance, QR check-in modal, My Bookings list |
| Librarian Study Tables Enforcement (`/librarian/seats`) | P2 | **Implemented** | Live bookings queue, **Expire No-Shows**, Table QR Label generator/printer (`<TableQrLabelDialog />`), **Check In**, **Cancel**, and **Flag Breach / Issue Fine** modal |
| Integrated Breach Fines, Warning Notifications & 3D Map Sync | P2 | **Implemented** | `StudentFinesPage.tsx`, `LibrarianFinesPage.tsx`, `NotificationsPage.tsx` (`seat_breach_warning` badge), and `SmartShelfMap3D.tsx` (`F1-T01 · Project`, `F2-T01 · Project` indicators) |
| Phase 7 TypeScript, Build & CSS Ban Scan (`tsc --noEmit`, `npm run build`) | P2 | **Tested** | Passed `npx tsc --noEmit`, `npm run build` (`3384` modules), `node --check scripts/verify-phase7.mjs`, `CSS_BAN_HITS=0`, and `SERVICE_ROLE_HITS=0` |
| Live Phase 7 Verification (`scripts/verify-phase7.mjs`) | P2 | **Tested** | All 12 assertions passed against Supabase (disclaimer enforcement, `open_walkin` reject, Hackathon booking, GIST overlap reject, student breach RPC reject, breach flag + `10000` paise fine + `seat_breach_warning` notification + `seat_booking.breached` audit log, cleanup) |

---

## Folio AI Assistant (Vercel Serverless + `gemini-2.5-flash`)

| Item | Priority | Status | Notes / Verification Evidence |
|---|---|---|---|
| Serverless Function (`api/chat.ts`, `vercel.json`, `.env.example`) | P1 | **Implemented** | Verifies caller JWT (`auth.getUser` + active `profiles`), enforces RLS via user-scoped anon client, grounds on Student or Staff context, calls `gemini-2.5-flash` using server-only `GEMINI_API_KEY` (`401`/`403`/`429`/`503` handling); `vercel.json` excludes `/api/*` from SPA rewrite |
| Slide-Over Drawer & Topbar Trigger (`FolioDrawer.tsx`, `AppShell.tsx`) | P1 | **Implemented** | Editorial `#FFFFFF` / `#FAF9F6` / `#1E3A5F` right drawer (`420px`), **Ask Folio** button on Student, Librarian, and Admin portals, 3 starter prompts per portal, Clear Conversation, loading/error states |
| Folio Build, CSS Ban, `GEMINI_API_KEY` & `service_role` Leak Scan | P0 | **Tested** | Passed `npx tsc --noEmit`, `npx tsc -p tsconfig.node.json --noEmit`, `npm run build` (`3385` modules), `CSS_BAN_HITS=0`, and `SECRET_LEAK_HITS=0` across `src/` & `dist/` |

---

## Production Deployment & Optional Interactive QA

1. Deploy Vite build (`dist`) via Vercel using [`vercel.json`](vercel.json) SPA rewrite (`VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` only).
2. Add production `/reset-password` URL to Supabase Auth Redirect URLs.
3. Optional: enable Chrome remote debugging (`chrome://inspect/#remote-debugging`) to inspect live desktop (`1440×900`) and mobile (`390×844`) layouts in an active browser session.

---

## Future Extensions (Out of Scope for v1)

- Automated Email & SMS overdue/hold reminders
- Progressive Web App (PWA) offline read-only cache
