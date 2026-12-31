# ShelfSpace — Build Status

**Last updated:** Phase 3 implementation complete (awaiting live SQL migration + `verify-phase3.mjs`)  
**Current phase:** Phase 3 — Smart Shelf Navigation & QR-Assisted Circulation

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
| Shelf Map Coordinate Backfill & `resolve_copy_by_token` RPC (`202612310006_shelf_map_and_qr_rpc.sql`) | P0/P1 | **Implemented** | Idempotent coordinate backfill for all 8 seeded shelves; staff-only `SECURITY DEFINER` RPC matching `qr_token` or normalized `accession_number`; awaiting live `verify-phase3.mjs` |
| Smart Shelf SVG Floor Plan (`<SmartShelfMap />`) & Interactive Copy Toggle (`/student/books/:id`) | P1 | **Implemented** | Architectural Floor 1 & Floor 2 SVG blueprints (`#FFFFFF`, `#E5E7EB`, `#F3F4F6`, `#1E3A5F` target highlight), step-by-step text directions, multi-copy switcher, `Location not configured` fallback |
| QR Label Generation (`qrcode`, `<QrLabelDialog />` on `/librarian/books/:id`) | P0 | **Implemented** | Encodes ONLY opaque `qr_token`; renders accession, title, and shelf code with **Download PNG** and **Print Label** |
| Browser QR Scanner (`@zxing/browser`, `<QrScannerPanel />` on `/librarian/circulation`) | P1 | **Implemented** | Toggleable camera scanner + manual lookup fallback; routes `available`/`reserved` to Issue tab, `on_loan` to Return tab, blocks `maintenance`/`lost`/`withdrawn`/unknown; cleans up camera tracks on unmount/stop |
| Phase 3 TypeScript & Production Build (`tsc --noEmit`, `npm run build`) | P0 | **Tested** | Passed with 0 errors (`vite build` succeeded in 1.34s; static CSS scan passed with 0 banned patterns) |
| Live Phase 3 Verification (`scripts/verify-phase3.mjs`) | P0 | **Pending** | Awaiting execution of `202612310006_shelf_map_and_qr_rpc.sql` and `node scripts/verify-phase3.mjs` |

---

## Pending Verification Before Phase 4

1. Run `supabase/migrations/202612310006_shelf_map_and_qr_rpc.sql` in the Supabase SQL Editor.
2. Run `node scripts/verify-phase3.mjs` with `STUDENT_*` and `LIBRARIAN_*` env vars.
3. Enable Chrome remote debugging (`chrome://inspect/#remote-debugging`) if browser inspection at `1440×900` and `390×844` is desired.

---

## Upcoming Phases (Not Started)

- **Phase 4:** Reservation Queue (FIFO placement, auto-allocation on return, hold expiry), Fines management & waivers, Digital Library (PDF upload & protected signed-URL viewer), Notifications.
- **Phase 5:** Library Intelligence analytics, Personal Research Workspace & APA/MLA citation export, explainable recommendations.
- **Phase 6:** Admin user/policy/location management, audit log viewer, Realtime updates, final deployment & end-to-end QA.
