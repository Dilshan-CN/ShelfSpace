# ShelfSpace — Build Status

**Last updated:** Phase 4 implementation complete (awaiting live SQL migration + `verify-phase4.mjs`)  
**Current phase:** Phase 4 — Reservation Queue, Fines Management, Digital Library & Notifications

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
| Smart Shelf SVG Floor Plan (`<SmartShelfMap />`) & Interactive Copy Toggle (`/student/books/:id`) | P1 | **Implemented** | Architectural Floor 1 & Floor 2 SVG blueprints (`#FFFFFF`, `#E5E7EB`, `#F3F4F6`, `#1E3A5F` target highlight), step-by-step text directions, multi-copy switcher, `Location not configured` fallback |
| QR Label Generation (`qrcode`, `<QrLabelDialog />` on `/librarian/books/:id`) | P0 | **Implemented** | Encodes ONLY opaque `qr_token`; renders accession, title, and shelf code with **Download PNG** and **Print Label** |
| Browser QR Scanner (`@zxing/browser`, `<QrScannerPanel />` on `/librarian/circulation`) | P1 | **Implemented** | Toggleable camera scanner + manual lookup fallback; routes `available`/`reserved` to Issue tab, `on_loan` to Return tab, blocks `maintenance`/`lost`/`withdrawn`/unknown; cleans up camera tracks on unmount/stop |
| Phase 3 TypeScript & Production Build (`tsc --noEmit`, `npm run build`) | P0 | **Tested** | Passed with 0 errors (`vite build` succeeded cleanly) |
| Live Phase 3 Verification (`scripts/verify-phase3.mjs`) | P0 | **Tested** | All 7 assertions passed against Supabase (shelf coordinates, `qr_token` lookup, `accession_number` lookup, unknown token `null`, student rejection) |

---

## Phase 4 Implementation & Verification Matrix

| Item | Priority | Status | Notes / Verification Evidence |
|---|---|---|---|
| Reservation Queue RPCs & Upgraded Circulation (`202612310007_reservations_fines_digital.sql`) | P0/P1 | **Implemented** | `_allocate_copy_to_next_hold`, `expire_reservations`, `place_reservation`, `cancel_reservation`, `get_my_reservation_positions`, upgraded `return_copy` & `issue_copy`; awaiting `verify-phase4.mjs` |
| Fines Settlement & Waiver RPCs (`mark_fine_paid`, `waive_fine`) | P0 | **Implemented** | Staff-only `FOR UPDATE` locking, required waiver reason, `audit_logs` + `notifications`; awaiting `verify-phase4.mjs` |
| Realtime Publication on `notifications` | P1 | **Implemented** | Added `public.notifications` to `supabase_realtime` publication and scoped client channel in `AppShell.tsx` |
| Student Reservations & Book Reserve (`/student/books/:id`, `/student/reservations`) | P0/P1 | **Implemented** | Reserve button when `available_copies === 0`, FIFO `#` queue position, ready pickup deadline, confirmation cancel dialog |
| Student & Librarian Fines (`/student/fines`, `/librarian/fines`) | P0 | **Implemented** | INR currency formatting (`tabular-nums`), offline desk notice, payment recording & audited waiver dialogs |
| Digital Library Upload & Signed PDF Viewer (`/librarian/digital`, `/student/digital`) | P0 | **Implemented** | Enforces `resources/{resource_id}/{filename}.pdf` private bucket upload, license notes, `all_members`/`department`/`staff_only` access, 300s signed URL modal + New Tab fallback |
| In-App Notifications & Realtime Unread Badge (`/student/notifications`, `/librarian/notifications`, `AppShell.tsx`) | P0/P1 | **Implemented** | Topbar unread badge + scoped Realtime invalidation + mark-read / mark-all-read |
| Phase 4 TypeScript & Production Build (`tsc --noEmit`, `npm run build`) | P0 | **Tested** | Passed with 0 errors (`vite build` succeeded in 1.26s; static CSS scan passed with 0 banned patterns) |
| Live Phase 4 Verification (`scripts/verify-phase4.mjs`) | P0 | **Pending** | Awaiting execution of `202612310007_reservations_fines_digital.sql` and `node scripts/verify-phase4.mjs` |

---

## Pending Verification Before Phase 5

1. Run `supabase/migrations/202612310007_reservations_fines_digital.sql` in the Supabase SQL Editor.
2. Run `node scripts/verify-phase4.mjs` with `STUDENT_*` and `LIBRARIAN_*` env vars.
3. Enable Chrome remote debugging (`chrome://inspect/#remote-debugging`) if browser inspection at `1440×900` and `390×844` is desired.

---

## Upcoming Phases (Not Started)

- **Phase 5:** Library Intelligence analytics, Personal Research Workspace & APA/MLA citation export, explainable recommendations.
- **Phase 6:** Admin user/policy/location management, audit log viewer, deployment & end-to-end QA.
