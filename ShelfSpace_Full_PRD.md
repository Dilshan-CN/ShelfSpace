# ShelfSpace — Product Requirements Document (PRD)

**Product:** ShelfSpace — Intelligent Campus Library Management System  
**Document type:** Product Requirements + Technical Implementation Specification  
**Version:** 1.0  
**Status:** Build specification  
**Target build window:** 3 days  
**Delivery model:** Individual project; software-only; fully working, deployable web application  
**Primary collection model:** Physical library + authorized digital resources  
**Primary technology:** React, TypeScript, Vite, Supabase (PostgreSQL, Auth, Storage, Realtime, SQL functions)  
**Intended users:** Students, librarians, system administrators  

---

## 0. Executive Summary

ShelfSpace is a unified campus library platform that connects the physical library with its digital collection. It manages book metadata and individual physical copies, student membership, catalogue discovery, shelf locations, issue/return transactions, renewals, reservations, fines, authorized digital resources, study-seat reservations, notifications, staff operations and library analytics.

ShelfSpace is not intended to be a static catalogue or a collection of disconnected dashboard screens. A successful implementation must use a persistent database and enforce important rules on the server/database side. For example, when a librarian issues a physical copy, the copy status, loan record, student's active-loan list, availability count, audit record and relevant notifications must remain consistent.

The product's five headline differentiators are:

1. **Smart Shelf Navigation:** Show the exact physical location of a copy and provide a visual floor/section/rack/shelf guide.
2. **QR-Assisted Circulation:** Use browser-camera QR scanning to identify a physical copy for librarian-verified issue and return transactions, with manual lookup as a fallback.
3. **Intelligent Reservation Queue:** Use a fair first-in-first-out queue, allocate returned copies to eligible waiting students, and manage pickup deadlines and expirations.
4. **Library Intelligence:** Turn circulation and inventory data into useful reports, demand signals, overdue trends and explainable recommendations for stock planning.
5. **Personal Research Workspace:** Let students collect resources into reading lists, track progress and generate basic citations from catalogue metadata.

The system also includes the supporting capabilities necessary for a complete library product: student and staff authentication, role-based access, catalogue and copy management, physical and digital resource management, fine tracking, in-app notifications, an optional study-seat booking module, metadata autofill, audit logs, operational settings, accessibility and deployment.

### 0.1 Three-day delivery reality

The project has a strict three-day individual-build constraint. Therefore, requirements are prioritized:

- **P0 — Must work:** authentication and roles, book catalogue, individual copy inventory, search, shelf metadata, issue/return, reservations, basic fine calculations, digital resource listing/access, librarian/student dashboards, basic notifications, security policies, seed data, deployment and a verified demo flow.
- **P1 — Target if P0 is stable:** QR scanner, automatic queue allocation, shelf map, analytics, research workspace and citation export.
- **P2 — Stretch:** live study-seat booking, advanced recommendation ranking, bilingual UI, email delivery, advanced floor-plan editing and offline/PWA enhancements.

P1 and P2 must not be represented as complete when only static screens exist. Any feature marked implemented must operate against real persisted data and pass its acceptance tests. The P0 experience must remain coherent if a stretch feature is deferred.

---

## 1. Product Vision and Objectives

### 1.1 Vision

Make the campus library easier to discover, operate and understand by connecting students, librarians, physical book copies, shelf locations, digital learning resources and library usage data in one secure application.

### 1.2 Product objectives

- Let students discover books and digital resources without needing to visit the circulation desk first.
- Show whether a title has available physical copies, active loans, waiting reservations or accessible digital resources.
- Reduce the time required for librarians to find and process individual copies.
- Make the physical location of a copy understandable before a student walks to the shelf.
- Apply borrowing limits, loan durations, renewals, reservations and fines consistently.
- Provide fair and transparent waiting-list behavior.
- Make authorized college digital materials discoverable through the same catalogue.
- Give librarians useful inventory and demand information rather than only raw transaction lists.
- Give students a simple way to organize academic reading and references.
- Protect student profiles and borrowing activity through strict access controls.

### 1.3 Success measures

The following are project acceptance targets, not claims about an already deployed system:

- A student can sign in and see only their own account, active loans, reservations, fines, notifications and reading lists.
- A librarian can create a title, register individual copies, assign shelf locations and process an issue and return.
- The inventory count changes correctly after issue, return, loss, maintenance or reservation allocation.
- Two concurrent requests cannot issue the same physical copy.
- A student cannot exceed configured borrowing limits or act as a librarian/admin.
- A student can discover a digital resource and access it only when permitted.
- The librarian dashboard reflects persisted data, not hard-coded chart values.
- A complete demonstration can be performed using seeded test accounts and sample catalogue data.
- The production build succeeds and the deployed frontend connects to the configured Supabase project.

---

## 2. Scope

### 2.1 In scope

- Responsive web application for desktop, tablet and mobile browser.
- Student, librarian and administrator experiences.
- Secure authentication and role-based authorization.
- Physical book catalogue and copy-level inventory.
- Digital resource catalogue and secure file access.
- Book search, filters, sorting and detailed book pages.
- Floor, section, rack and shelf metadata with visual location guidance.
- Issue, return and renewal workflows.
- Reservation queue and hold pickup lifecycle.
- Configurable borrowing limits, loan durations, renewal limits and fine policy.
- QR generation and browser-camera scanning, subject to browser permissions and HTTPS.
- In-app notifications and live updates where Realtime is configured.
- Library analytics and operational reports.
- Student reading lists, progress tracking and basic bibliography generation.
- Explainable, rule-based book recommendations.
- Study-seat booking as a stretch module.
- Audit logs, library settings, validation, error handling and deployment.

### 2.2 Out of scope for this three-day build

- Native Android/iOS applications.
- RFID gates, RFID readers, barcode guns or any dedicated hardware requirement.
- Indoor GPS, Bluetooth beacons or live indoor positioning.
- Face recognition, biometric attendance or student surveillance.
- Online fine payments or payment-gateway integration.
- Automated institutional single sign-on unless the college supplies a supported provider and credentials.
- Scraping paid ebook platforms or distributing copyrighted books without permission.
- Full-scale digital rights management (DRM) or copy-protection guarantees.
- AI chatbot functionality that requires an unreliable or unconfigured model service.
- Complex library standards integrations such as full MARC import/export, Z39.50 or institutional discovery-protocol integrations.
- Production-grade email/SMS delivery unless a provider is deliberately configured.

These items may be future extensions. Their absence must be documented rather than simulated.

---

## 3. User Roles and Permissions

### 3.1 Guest / unauthenticated visitor

A guest may:
- View the public landing page and sign-in page.
- Browse only catalogue fields explicitly configured as public, if public catalogue access is enabled.

A guest may not:
- View student accounts, borrowing history, reservations, fines or private digital resources.
- Issue, return, renew, reserve or book seats.
- Access librarian or administrator pages.

### 3.2 Student

A student may:
- View and update permitted profile fields.
- Search and browse the catalogue.
- View availability and physical location information.
- Place and cancel eligible reservations.
- View their own loans, due dates, renewals, fines and transaction history.
- Request a renewal when policy permits.
- Access authorized digital resources.
- Create and manage their own reading lists and progress records.
- View their own notifications.
- Receive recommendations based on explicitly saved interests and/or permitted activity signals.
- Book and cancel study seats only if the seat module is enabled.

A student may not:
- Change their role, student identifier, account status or borrowing privileges.
- Issue or return books on behalf of themselves or another student.
- Modify a copy's availability or loan records directly.
- View another student's profile, borrowing history, fines, reservations or reading activity.
- Upload arbitrary files into the college digital collection.
- Modify staff-only library settings, audit logs or reports.

### 3.3 Librarian

A librarian may:
- Search and view member records required for circulation.
- Create and update book metadata and categories.
- Register, edit, locate, mark, archive and manage physical copies.
- Assign copy locations to floors, sections, racks and shelves.
- Upload authorized digital resources if granted the digital-resource permission.
- Process issue, return and eligible renewal transactions.
- Create and manage reservations where policy requires staff intervention.
- Review, assess and record fines; record offline settlement where appropriate.
- Manage seat inventory and bookings if that module is enabled and permission is granted.
- View circulation and inventory analytics.
- Send in-app announcements or operational notices if authorized.
- View audit entries relevant to their work.

A librarian may not:
- Promote themselves to administrator.
- Change system-level role assignments unless explicitly granted a separate permission.
- Read unrelated sensitive account data.
- Delete audit history.
- access Supabase service-role credentials from the browser.

### 3.4 Administrator

An administrator may:
- Create, suspend and manage librarian accounts and roles.
- Configure library policies, borrowing limits, loan periods, renewal limits, grace periods and fine rates.
- Manage departments, categories, floors, sections, shelf locations, seats and operational settings.
- View system-wide analytics and audit logs.
- Configure whether catalogue browsing, digital access, seat bookings and notifications are enabled.
- Review account status and handle account-management requests.

Administrator privileges must be assigned through a protected server-side process or trusted database operation. Registration must never allow a user to choose an administrator/librarian role.

### 3.5 Authorization model

- Supabase Auth authenticates users.
- `profiles.id` must reference `auth.users.id`.
- The authoritative role is stored in a protected profile/role record and is never writable by the end user.
- Enable Row Level Security (RLS) on every table exposed through the Supabase API.
- Use explicit policies for student-owned rows and staff-only operations.
- Sensitive multi-record operations must run through PostgreSQL functions (RPC) or trusted server-side functions, not client-side sequences of independent writes.
- The Supabase service-role key must never be included in frontend environment variables or client bundles.

---

## 4. Core Product Modules and Requirements

Priority definitions: **P0** = release-blocking; **P1** = important target; **P2** = stretch. Each feature must be marked in the implementation tracker as `Not started`, `In progress`, `Implemented`, or `Tested`. `Implemented` is not the same as `Tested`.

### 4.1 Authentication, onboarding and profiles

**Purpose:** Securely identify students and library staff and apply role-specific access.

Requirements:
- **AUTH-001 (P0):** Support sign-in and sign-out using Supabase Auth.
- **AUTH-002 (P0):** Support student registration only if self-registration is enabled. Otherwise use administrator/librarian-created or invited accounts.
- **AUTH-003 (P0):** Create a profile record after account creation through a trusted trigger or server-side workflow.
- **AUTH-004 (P0):** Store full name, student/member identifier, department, course/program where relevant, contact email and account status.
- **AUTH-005 (P0):** Protect profile updates so students can edit only allowed fields.
- **AUTH-006 (P0):** Protect roles and account status from student-side updates.
- **AUTH-007 (P0):** Redirect users to the appropriate student, librarian or administrator portal after authentication.
- **AUTH-008 (P0):** Protect every private route and repeat authorization at the database/backend layer.
- **AUTH-009 (P1):** Provide password reset flow using Supabase Auth.
- **AUTH-010 (P1):** Show clear loading, invalid-credential, disabled-account and expired-session states.

Acceptance criteria:
- A student cannot access staff routes by editing a URL.
- A student cannot update their role using the browser or direct API call.
- A disabled account cannot carry out protected transactions.
- Signing out removes access to protected pages and private data.

### 4.2 Catalogue and book metadata

**Purpose:** Maintain a clean record for each bibliographic title independently of its individual physical copies.

Requirements:
- **CAT-001 (P0):** Create, view, edit and archive book-title records.
- **CAT-002 (P0):** Store title, subtitle, description, ISBN-10/ISBN-13 where available, publisher, publication year, edition, language, category, cover image URL and metadata source.
- **CAT-003 (P0):** Support one or more authors per book through a many-to-many relationship.
- **CAT-004 (P0):** Support category/subject classification.
- **CAT-005 (P0):** Search by title, author, ISBN and category.
- **CAT-006 (P0):** Filter by availability, category, language, format and publication year where values are present.
- **CAT-007 (P0):** Sort by title, author, newest, popularity or availability where supported by stored data.
- **CAT-008 (P0):** Display total physical copies, available copies, issued copies, copies under maintenance and active holds.
- **CAT-009 (P0):** Display the distinction between a title and its physical copies. Do not represent a whole title as a single copy.
- **CAT-010 (P1):** Provide optional ISBN metadata autofill using Open Library or another approved catalogue API.
- **CAT-011 (P1):** Allow the librarian to review and correct externally imported metadata before saving.
- **CAT-012 (P1):** Cache metadata lookup results and provide manual entry when the external API is unavailable.
- **CAT-013 (P1):** Display a book detail page with synopsis, authors, edition, category, formats, availability and shelf locations.
- **CAT-014 (P2):** Support CSV import/export for catalogue administration, with validation and duplicate detection.

External metadata integration rules:
- External APIs are enrichment sources, not the source of truth for college inventory.
- ISBN autofill must not create fake physical copies.
- The librarian must confirm imported fields before saving.
- Failure, rate limits or missing records must not block manual cataloguing.
- Do not hotlink or redistribute cover images where usage rights do not permit it.

### 4.3 Physical copy and inventory management

**Purpose:** Track each copy independently so circulation remains accurate.

Requirements:
- **INV-001 (P0):** Register one or more physical copies against a book title.
- **INV-002 (P0):** Give every copy a unique accession number or copy code.
- **INV-003 (P0):** Track copy status: `available`, `on_loan`, `reserved`, `maintenance`, `lost`, `withdrawn`.
- **INV-004 (P0):** Record condition: `new`, `good`, `worn`, `damaged`, `unusable` (configurable if needed).
- **INV-005 (P0):** Assign each active copy to a shelf location where applicable.
- **INV-006 (P0):** Show copy-level history to authorized staff.
- **INV-007 (P0):** Prevent deletion of a copy with an active loan; use status/archive instead.
- **INV-008 (P0):** Exclude copies in maintenance, lost or withdrawn status from available-copy counts.
- **INV-009 (P0):** Update inventory only through protected operations.
- **INV-010 (P1):** Provide stock-taking and missing-copy review reports.
- **INV-011 (P1):** Provide a copy condition inspection step during return.

Core data distinction:

- A **book** is the title-level bibliographic record (for example, one record for *Clean Code*).
- A **book copy** is a specific physical item (for example, accession IDs `LIB-0001`, `LIB-0002`, `LIB-0003`).
- Digital resources are separate records and are not counted as physical copies.

### 4.4 Smart Shelf Navigation (headline differentiator #1)

**Purpose:** Help a student move from an online book result to the correct physical shelf.

Requirements:
- **SHELF-001 (P0):** Support a location hierarchy: library/site → floor → section/zone → rack → shelf.
- **SHELF-002 (P0):** Store a location reference on each physical copy or on the copy's current shelf assignment.
- **SHELF-003 (P0):** Display a human-readable location on book details and search results when the copy is available.
- **SHELF-004 (P1):** Display a visual floor/section map using an SVG or static image with location labels.
- **SHELF-005 (P1):** Highlight the destination section/rack/shelf on the visual map when a student selects an available copy.
- **SHELF-006 (P1):** Provide text directions such as `Main entrance → Floor 2 → Computer Science → Rack CS-04 → Shelf 03`.
- **SHELF-007 (P1):** Display more than one available copy location if multiple copies are on different shelves.
- **SHELF-008 (P1):** Make the map usable on mobile, with a text-only location fallback.
- **SHELF-009 (P2):** Let authorized staff maintain map coordinates or upload revised floor plans.

Three-day implementation approach:
- Do not attempt indoor GPS or live positioning.
- Use configured shelf hierarchy plus a simple SVG floor plan or section diagram.
- If map data is absent, show the structured location text and a clear `Location not configured` state.
- Never invent shelf locations in live inventory.

Acceptance criteria:
- A librarian can assign a copy a location.
- A student can see the same saved location on the title/copy page.
- Changing a copy's shelf location updates what the student sees after refresh/realtime update.

### 4.5 QR-Assisted Circulation (headline differentiator #2)

**Purpose:** Speed up librarian issue/return operations without requiring dedicated hardware.

Requirements:
- **QR-001 (P0):** Generate a QR code for each physical copy using a unique, opaque copy identifier or random token.
- **QR-002 (P0):** Allow a librarian to view and print/download a copy's QR label.
- **QR-003 (P1):** Scan a QR code using a supported browser camera through a library such as `@zxing/browser`.
- **QR-004 (P0):** Provide manual accession-number/copy-code lookup as a fallback if camera access is unavailable.
- **QR-005 (P0):** Require an authenticated librarian and an eligible borrower before processing an issue.
- **QR-006 (P0):** Require an authenticated librarian before processing a return.
- **QR-007 (P0):** Display the resolved copy and borrower details for confirmation before final transaction.
- **QR-008 (P0):** Call a transactional backend/database function for issue and return.
- **QR-009 (P0):** Prevent QR scanning from bypassing borrowing limits, copy status checks or permissions.
- **QR-010 (P1):** Show a clear result state after a scan: valid copy, already issued, unavailable, unknown code, permission denied or successfully processed.
- **QR-011 (P1):** Record who processed each scan-assisted transaction.

Security requirements:
- A QR code is an identifier, not proof of authorization.
- Do not put private student information, loan details or credentials inside the QR payload.
- Do not expose sequential database IDs if an opaque public identifier is available.
- The server/database must validate the current copy state and borrower's eligibility on every operation.
- Camera scanning requires user permission and normally HTTPS in deployed environments; manual lookup must remain available.

Acceptance criteria:
- A librarian can scan or manually enter a valid copy identifier, choose a borrower and complete an eligible issue.
- The same copy cannot be issued twice.
- A student cannot use the QR page to issue a book to themselves.
- A return updates the copy and loan state exactly once.

### 4.6 Issue, return, renewal and circulation rules

**Purpose:** Implement the core library workflow as reliable transactions.

Requirements:
- **CIRC-001 (P0):** Librarian can issue an available physical copy to an eligible student.
- **CIRC-002 (P0):** The system records borrower, copy, issuing librarian, issue timestamp, due timestamp and transaction status.
- **CIRC-003 (P0):** Loan duration comes from library settings or a policy assigned to the member category.
- **CIRC-004 (P0):** Enforce maximum active-loan count.
- **CIRC-005 (P0):** Enforce member account status and any configured restrictions.
- **CIRC-006 (P0):** Librarian can return an active loan.
- **CIRC-007 (P0):** Return records timestamp and returning staff member, and captures condition notes when needed.
- **CIRC-008 (P0):** Renewal is allowed only when renewal count is below the policy limit and no blocking reservation exists, according to policy.
- **CIRC-009 (P0):** Students may submit a renewal request if policy allows; librarian approval may be required.
- **CIRC-010 (P0):** A copy with an active loan cannot be issued again.
- **CIRC-011 (P0):** A returned copy must not become available if marked damaged, lost or maintenance-required.
- **CIRC-012 (P1):** Show upcoming due dates and overdue indicators on the student dashboard.
- **CIRC-013 (P1):** Show circulation timeline on the staff member and copy pages.

Minimum transaction behavior:

**Issue operation** must atomically:
1. Verify caller is an authorized librarian.
2. Verify borrower exists, is active and is eligible.
3. Verify copy belongs to the requested title and is in `available` state.
4. Verify active-loan limit and applicable restrictions.
5. Verify reservation priority if an active queue exists.
6. Create the loan with a due date calculated from the active policy.
7. Change copy state to `on_loan` (or another policy-consistent state).
8. Create an audit entry and in-app notification.
9. Commit all changes or none of them.

**Return operation** must atomically:
1. Verify caller is an authorized librarian.
2. Verify the loan is active and not already returned.
3. Set `returned_at`, return staff and condition.
4. Calculate/record any applicable fine according to policy.
5. If an eligible reservation is queued, allocate the returned copy to the next student and set a pickup deadline; otherwise set copy to `available` or `maintenance` according to condition.
6. Create audit and notification records.
7. Commit all changes or none of them.

### 4.7 Intelligent Reservation Queue (headline differentiator #3)

**Purpose:** Manage unavailable-book requests fairly and automatically.

Requirements:
- **RES-001 (P0):** Student can reserve a title when no eligible physical copy is immediately available, subject to configured policy.
- **RES-002 (P0):** Do not allow duplicate active reservations by the same student for the same title.
- **RES-003 (P0):** Maintain FIFO order using a trusted server/database timestamp or queue sequence.
- **RES-004 (P0):** Show the student's current reservation state and approximate position where safe.
- **RES-005 (P0):** Allow a student to cancel their own queued reservation.
- **RES-006 (P1):** On return, allocate an eligible copy to the earliest active reservation.
- **RES-007 (P1):** Set a configurable pickup deadline for a ready hold.
- **RES-008 (P1):** Notify the next student when a copy is ready.
- **RES-009 (P1):** Expire unclaimed ready reservations after the pickup window and allocate the copy to the next eligible student.
- **RES-010 (P1):** Prevent a reserved copy from being issued to a different student during the hold window, except through an authorized override recorded in the audit log.
- **RES-011 (P1):** If a student becomes ineligible, skip or suspend their queue entry according to a documented policy.
- **RES-012 (P2):** Display estimated availability using recorded due dates and active loans, but label it as an estimate and never promise a return.

Reservation states:
- `queued`: waiting for a copy.
- `ready`: a copy has been allocated and is waiting for pickup.
- `fulfilled`: the reservation was fulfilled by issuing the allocated copy.
- `cancelled`: student or authorized staff cancelled it.
- `expired`: pickup window elapsed or reservation became invalid.
- `skipped`: optional state for an ineligible member if the implementation needs to preserve queue history.

Queue rules:
- FIFO is based on server-generated `created_at` plus a stable tie-breaker.
- Current queue position should be calculated from active rows, not trusted from a client-supplied number.
- A hold allocation and copy status change must occur in one transaction.
- If multiple copies become available, allocate in queue order while respecting eligibility.
- When a ready hold expires, the copy must be reallocated or made available; it must not remain stuck in a reserved state.

Acceptance criteria:
- Two students can queue for the same unavailable title and see a fair ordering.
- When a copy is returned, the next eligible reservation becomes ready.
- The allocated copy cannot be borrowed by another student during the configured hold window.
- Cancelling or expiring a reservation correctly advances the queue.

### 4.8 Fines and policy management

**Purpose:** Apply consistent and explainable late-return rules.

Requirements:
- **FINE-001 (P0):** Store the fine amount, reason, related loan, member, assessment timestamp and status.
- **FINE-002 (P0):** Calculate an overdue fine using a configurable per-day rate and optional maximum cap.
- **FINE-003 (P0):** Support statuses `unpaid`, `paid`, `waived` and `disputed` if dispute workflow is included.
- **FINE-004 (P0):** Let authorized staff record offline payment or waive a fine with a reason.
- **FINE-005 (P0):** Students can view only their own fines and status.
- **FINE-006 (P1):** Show a fine breakdown explaining overdue days, rate and cap.
- **FINE-007 (P1):** Include fine totals in operational reports.

Rules:
- Store currency consistently. For INR, prefer integer paise or a fixed-precision numeric representation; never use binary floating-point arithmetic for money.
- Fine policy must be configurable in the database.
- Do not implement a payment gateway in this scope. Recording an offline settlement is not the same as processing an online payment.
- A waiver/adjustment must be audited with staff identity and a reason.

### 4.9 Digital Library and authorized resources

**Purpose:** Make college-owned or otherwise legitimately accessible digital learning material discoverable alongside physical books.

Requirements:
- **DIG-001 (P0):** Create a digital-resource record with title, description, type, related book/category, creator/uploader, storage path, access level, license/permission note and status.
- **DIG-002 (P0):** Support PDF as the primary reader format for the three-day build.
- **DIG-003 (P0):** Allow authorized librarians to upload permitted files to Supabase Storage.
- **DIG-004 (P0):** Restrict upload, update and delete permissions to authorized staff.
- **DIG-005 (P0):** Restrict private file access using protected storage policies or short-lived signed URLs generated only after authorization.
- **DIG-006 (P0):** Students can browse only resources available to their account/member group.
- **DIG-007 (P0):** Open an authorized PDF in an in-app viewer or controlled new tab.
- **DIG-008 (P0):** Display resource metadata, file type, size and access conditions.
- **DIG-009 (P0):** Allow librarian to archive a resource without deleting its audit history.
- **DIG-010 (P1):** Track resource views or progress only to the minimum level required for the reading workspace, with appropriate privacy controls.
- **DIG-011 (P1):** Support external links to open-access books, journals and research resources.
- **DIG-012 (P2):** Add EPUB or other formats if a reliable reader is implemented.

Content and copyright rules:
- Upload only material owned by the college, supplied by an authorized instructor/library, public-domain material or material whose license explicitly allows distribution.
- Do not scrape, mirror or distribute commercial ebooks or paid academic databases.
- Store the license or permission note for every uploaded resource where possible.
- A link to an external resource does not imply that ShelfSpace owns or may redistribute it.

### 4.10 Library Intelligence and analytics (headline differentiator #4)

**Purpose:** Convert catalogue and circulation records into operational insights that can support collection planning.

Requirements:
- **ANA-001 (P0):** Show live summary counts: total titles, physical copies, available copies, active loans, active holds, overdue loans and registered members.
- **ANA-002 (P1):** Show most borrowed books within a selected date range.
- **ANA-003 (P1):** Show least-circulated or never-circulated titles where enough data exists.
- **ANA-004 (P1):** Show monthly issue/return trend.
- **ANA-005 (P1):** Show overdue trend and outstanding fine totals.
- **ANA-006 (P1):** Show category-wise circulation or demand.
- **ANA-007 (P1):** Show reservation-to-available-copy ratios to identify high-demand titles.
- **ANA-008 (P1):** Show inventory state breakdown: available, on loan, reserved, maintenance, lost and withdrawn.
- **ANA-009 (P1):** Provide date filters and empty states.
- **ANA-010 (P1):** Provide CSV export for authorized reports if time permits.
- **ANA-011 (P2):** Provide department-level aggregate insights only where the sample size protects student privacy.
- **ANA-012 (P2):** Provide a peak library-hour report if visit or seat-booking data is actually collected; do not infer attendance from borrowing records.

Dashboard behavior:
- Use data from SQL queries/views, not static values embedded in React.
- Display the date range and the meaning of each metric.
- Avoid leaking individual student reading or borrowing histories in aggregate charts.
- For small datasets, show `Not enough data yet` rather than misleading charts.

### 4.11 Personal Research Workspace (headline differentiator #5)

**Purpose:** Help students organize reading connected to subjects, projects and assignments.

Requirements:
- **RESW-001 (P1):** Student can create, rename and delete their own reading lists.
- **RESW-002 (P1):** Student can add/remove catalogue books or permitted digital resources to a list.
- **RESW-003 (P1):** Student can add a short personal note to a list item.
- **RESW-004 (P1):** Student can record reading status: `want_to_read`, `reading`, `completed`.
- **RESW-005 (P1):** Student can optionally record progress percentage or page number.
- **RESW-006 (P1):** Student can export a bibliography for selected resources.
- **RESW-007 (P1):** Support basic APA-style and MLA-style formatting from available metadata.
- **RESW-008 (P1):** Show missing citation fields and avoid inventing authors, dates or publishers.
- **RESW-009 (P2):** Export references as plain text/Markdown/CSV.
- **RESW-010 (P2):** Support reading lists organized by course, subject or project.

Citation disclaimer:
- Citation output is a formatting aid, not a guarantee of compliance with every edition or institutional requirement.
- Missing fields must be omitted or clearly marked for manual completion; never fabricate bibliography data.

### 4.12 Explainable book recommendations

**Purpose:** Help students discover relevant resources without a paid AI dependency.

Requirements:
- **REC-001 (P1):** Generate recommendations from transparent signals such as shared categories, subject tags, author, keywords, saved interests and aggregate popularity.
- **REC-002 (P1):** Show a short explanation for each recommendation, such as `Because you saved books in Cloud Computing`.
- **REC-003 (P1):** Do not claim that a recommendation is AI-generated unless a real model is integrated.
- **REC-004 (P1):** Allow students to dismiss or refresh recommendations.
- **REC-005 (P2):** Allow students to select interest categories during onboarding.
- **REC-006 (P2):** Make personalized recommendations optional and avoid exposing one student's activity to another student.

A deterministic scoring approach is sufficient:
- Shared category or subject: strongest signal.
- Shared keywords: medium signal.
- Explicit saved-interest match: strong signal.
- Aggregate popularity: small tie-breaker.
- Exclude books already completed or saved if that improves usefulness.

### 4.13 Study-seat booking (stretch module)

**Purpose:** Let students reserve physical study spaces during configured library hours.

This module was discussed as a differentiator and must remain in the full product design, but it is **P2/stretch for the three-day deadline**. It must not delay P0 circulation and security work.

Requirements:
- **SEAT-001 (P2):** Librarian/admin can create floors, zones and seats.
- **SEAT-002 (P2):** Student can view seats and their availability for a selected time slot.
- **SEAT-003 (P2):** Student can reserve one eligible seat for a permitted duration.
- **SEAT-004 (P2):** Prevent overlapping bookings for the same seat at database level.
- **SEAT-005 (P2):** Student can cancel their own future booking.
- **SEAT-006 (P2):** QR check-in can confirm a student has arrived for the booking.
- **SEAT-007 (P2):** Apply a configurable grace period and release no-show bookings after it.
- **SEAT-008 (P2):** Staff can view current and upcoming bookings.
- **SEAT-009 (P2):** Show a floor-plan seat map with available, reserved and occupied states.
- **SEAT-010 (P2):** Handle timezone consistently; use the library's configured timezone and store timestamps in UTC.

Rules:
- Do not treat a seat's color on the frontend as authoritative availability.
- Booking conflict detection must run in PostgreSQL using a transaction and, where possible, a non-overlapping range/exclusion constraint.
- Check-in QR codes must be bound to the booking/seat and validated against the authenticated student and booking window.
- The seat module must be hidden or clearly marked unavailable when its backend is not implemented.

### 4.14 Notifications and announcements

**Purpose:** Inform users about events that affect their library activity.

Requirements:
- **NOTIF-001 (P0):** Create in-app notifications for issue confirmation, return confirmation, due-date reminder (when scheduled processing is available), reservation-ready and reservation-expired events.
- **NOTIF-002 (P0):** Students can read and mark their own notifications as read.
- **NOTIF-003 (P0):** Librarians can view relevant operational notifications.
- **NOTIF-004 (P1):** Use Supabase Realtime to update notification badges and selected live availability views.
- **NOTIF-005 (P1):** Provide a staff announcement feature with audience selection if time permits.
- **NOTIF-006 (P2):** Add email delivery through a configured provider; do not show `Email sent` when no provider is connected.

Notification creation tied to an issue/return/hold transaction should be performed in the same transaction where practical, or through a reliable outbox/event pattern. Do not depend solely on a browser tab being open.

### 4.15 Audit logs and administration

**Purpose:** Make important staff actions traceable and give administrators safe control over policies.

Requirements:
- **ADMIN-001 (P0):** Store important staff actions in an append-only audit log.
- **ADMIN-002 (P0):** Include actor, action, target record, timestamp and safe metadata.
- **ADMIN-003 (P0):** Audit issue, return, copy-state changes, metadata changes, role changes, fine adjustments and policy changes.
- **ADMIN-004 (P0):** Prevent students from reading staff audit logs.
- **ADMIN-005 (P0):** Prevent ordinary staff users from deleting or editing historical audit records.
- **ADMIN-006 (P0):** Provide basic library settings for max active loans, loan duration, renewal count, pickup window and fine rate.
- **ADMIN-007 (P1):** Provide staff user management and account suspension.
- **ADMIN-008 (P1):** Provide category, floor, section, rack and shelf management.
- **ADMIN-009 (P1):** Provide a protected role assignment workflow.
- **ADMIN-010 (P2):** Provide configurable member groups with different policy profiles.

### 4.16 Accessibility, responsive design and reliability

Requirements:
- **UX-001 (P0):** Responsive layouts for common desktop and mobile widths.
- **UX-002 (P0):** Clear navigation and distinct student/staff portals.
- **UX-003 (P0):** Accessible form labels, keyboard focus states, sufficient contrast and semantic headings.
- **UX-004 (P0):** Provide loading, empty, success, error and permission-denied states.
- **UX-005 (P0):** Prevent destructive actions without confirmation.
- **UX-006 (P0):** Show human-readable errors rather than raw database stack traces.
- **UX-007 (P0):** Use a consistent date/time format and configured library timezone for display.
- **UX-008 (P1):** Add skeleton loading for catalogue and dashboards.
- **UX-009 (P1):** Provide keyboard-accessible search and dialog interactions.
- **UX-010 (P2):** Add installable PWA/offline shell support, without promising offline borrowing/issuing.
- **UX-011 (P2):** Add Tamil/English or other bilingual localization if required by the institution.

---

## 5. Primary User Journeys

### 5.1 Student discovers and borrows a physical book

1. Student signs in.
2. Student searches by title, author, ISBN or category.
3. Catalogue displays title details, copy availability and digital-resource availability.
4. Student opens the physical-copy location panel.
5. The system displays floor, section, rack and shelf; the visual map highlights the location if configured.
6. Student visits the circulation desk.
7. Librarian opens the issue workflow and identifies the student.
8. Librarian scans the copy QR or enters the accession number manually.
9. System validates borrower eligibility and copy availability.
10. Librarian confirms the issue.
11. Database transaction creates the loan, changes copy status and records the audit/notification.
12. Student sees the active loan and due date on their dashboard.

### 5.2 Student reserves an unavailable title

1. Student opens a title with no immediately available copy.
2. Student selects `Reserve`.
3. System verifies there is no duplicate active reservation and that the student is eligible.
4. System inserts a queue row with server-generated timestamp/sequence.
5. Student sees their current position or queue status.
6. When a copy returns, the transaction allocates it to the next eligible reservation.
7. The student receives an in-app notification and pickup deadline.
8. Librarian verifies the student and completes the issue against the allocated copy.
9. If not collected before the deadline, the hold expires and the copy is offered to the next person or released.

### 5.3 Student accesses a digital resource

1. Student searches the catalogue or digital library.
2. Student opens a resource details page.
3. System checks the resource's visibility and the student's access group.
4. System issues a protected signed URL or streams the authorized file.
5. Student views the PDF.
6. Reading progress is saved only if the progress feature is enabled and the student chooses to use it.

### 5.4 Librarian registers a new title and copies

1. Librarian opens Book Management.
2. Librarian enters ISBN and optionally requests metadata autofill.
3. Librarian reviews and corrects imported metadata.
4. Librarian saves the title and author/category relationships.
5. Librarian registers each physical copy with a unique accession number.
6. Librarian assigns its current shelf location and condition.
7. System generates a copy QR label.
8. Catalogue availability reflects the newly registered copies.

### 5.5 Librarian returns a book and advances the queue

1. Librarian scans or manually locates the active loan/copy.
2. System confirms that the loan is active.
3. Librarian records condition and confirms return.
4. System calculates a fine if applicable.
5. System checks the reservation queue.
6. If a valid hold exists, the copy is allocated and pickup deadline is set; otherwise the copy becomes available or is sent to maintenance.
7. Audit and notification records are created.
8. Catalogue, borrower dashboard and staff dashboard show the updated state.

### 5.6 Student uses the research workspace

1. Student creates a reading list such as `Cloud Computing Semester Project`.
2. Student adds catalogue books and permitted digital resources.
3. Student records notes and reading progress.
4. Student selects resources for bibliography export.
5. System formats available metadata into basic APA or MLA references.
6. Missing fields are indicated for manual completion.

### 5.7 Student reserves a study seat (stretch)

1. Student opens seat booking and selects date/time.
2. System shows seat availability from persisted bookings.
3. Student books an available seat.
4. Database prevents overlapping booking conflicts.
5. Student checks in using a booking QR during the allowed window.
6. If no check-in occurs before the grace period, the reservation expires and the seat becomes available.

---

## 6. User Interface and Screen Inventory

The visual design should feel like a contemporary academic product: calm, readable, professional and information-dense without looking like a generic admin template. Use a consistent design system, restrained color palette, clear status colors, typography hierarchy and responsive layouts. Avoid decorative UI that obscures operational state.

### 6.1 Public/authentication screens

- Landing page / product overview.
- Sign-in page.
- Student registration page if self-registration is enabled.
- Password reset page.
- Access denied / account disabled page.

### 6.2 Student portal

- Student home/dashboard.
- Catalogue search/results.
- Book detail page.
- Physical availability and Smart Shelf location panel.
- Reservation details / queue status.
- My loans and due dates.
- My reservation list.
- My fines.
- Digital library catalogue.
- PDF resource detail/reader.
- Reading workspace and reading-list detail.
- Citation export dialog.
- Recommendations page/panel.
- Notifications.
- Profile and settings.
- Study-seat booking pages (stretch).

### 6.3 Librarian portal

- Librarian dashboard.
- Book catalogue administration.
- Add/edit book form.
- Copy inventory list.
- Add/edit copy form.
- QR label page.
- Scan/issue workflow.
- Return workflow.
- Active loans and overdue list.
- Reservation queue management.
- Fine management.
- Digital resource upload/manage page.
- Shelf/location management.
- Analytics/reports.
- Audit log viewer.
- Seat inventory and booking management (stretch).

### 6.4 Administrator portal

- System overview.
- User and role management.
- Librarian account management.
- Library policy/settings.
- Departments/member groups.
- Categories and metadata settings.
- Floors, zones, racks and shelf configuration.
- Seat configuration (stretch).
- System-wide reports.
- Audit log review.

### 6.5 Shared UI requirements

- Persistent role-aware navigation.
- Search input with filters and clear-all action.
- Reusable data table with pagination or incremental loading.
- Reusable confirmation dialog for issue, return, archive, waive and delete-like actions.
- Reusable status badges with textual labels (color must not be the only signal).
- Toast/in-app feedback for success and failure.
- Empty states that explain how to proceed.
- Error boundaries and graceful network-failure handling.

---

## 7. Technical Architecture

### 7.1 Recommended stack

| Layer | Technology | Reason |
|---|---|---|
| Frontend | React + Vite + TypeScript | Fast development, reusable components and type safety |
| Styling | Tailwind CSS + shadcn/ui | Consistent responsive UI and accessible primitives |
| Routing | React Router | Role-aware application routes |
| Server state | TanStack Query or a small typed service layer | Cache and mutation lifecycle; choose one approach and use it consistently |
| Lightweight client state | React Context or Zustand | UI-only state, such as open menus or selected filters |
| Backend | Supabase | Integrated Auth, Postgres, Storage and Realtime |
| Database | PostgreSQL | Transactions, constraints, views and row-level policies |
| Validation | Zod + React Hook Form | Typed client-side input validation; database validation remains authoritative |
| Charts | Recharts | Library usage analytics |
| QR generation | `qrcode` | Generate copy labels |
| QR scanning | `@zxing/browser` | Browser camera scanning |
| PDF display | Browser PDF viewer or PDF.js/react-pdf | Show authorized PDFs |
| Icons | Lucide React | Consistent icon system |
| Hosting | Vercel (or another static frontend host) | Deploy Vite frontend |
| Version control | Git + GitHub | Source control and rollback |

Do not add an Express backend simply to proxy normal Supabase CRUD operations. Use PostgreSQL functions/RPC for atomic operations and Supabase Edge Functions only when a trusted server-side integration is necessary.

### 7.2 High-level architecture

```text
Student / Librarian / Admin browser
                 |
                 v
       React + TypeScript + Vite
                 |
       Supabase client (public anon key)
                 |
       +---------+-----------+
       |         |           |
       v         v           v
    Auth      Postgres     Storage
                |           |
             RLS + RPC   Storage policies
                |
          Database views
                |
          Realtime events
```

### 7.3 Frontend structure

Suggested folder structure:

```text
shelfspace/
├── public/
│   ├── logo.svg
│   └── floor-maps/
├── src/
│   ├── app/
│   │   ├── router.tsx
│   │   └── providers.tsx
│   ├── components/
│   │   ├── ui/
│   │   ├── layout/
│   │   ├── data-table/
│   │   ├── status-badge/
│   │   └── feedback/
│   ├── features/
│   │   ├── auth/
│   │   ├── catalogue/
│   │   ├── inventory/
│   │   ├── shelf-navigation/
│   │   ├── circulation/
│   │   ├── reservations/
│   │   ├── fines/
│   │   ├── digital-library/
│   │   ├── qr-circulation/
│   │   ├── analytics/
│   │   ├── research-workspace/
│   │   ├── recommendations/
│   │   ├── notifications/
│   │   ├── administration/
│   │   └── seat-booking/
│   ├── pages/
│   │   ├── public/
│   │   ├── student/
│   │   ├── librarian/
│   │   └── admin/
│   ├── lib/
│   │   ├── supabase.ts
│   │   ├── validators.ts
│   │   └── date.ts
│   ├── services/
│   ├── hooks/
│   ├── stores/
│   ├── types/
│   ├── utils/
│   └── main.tsx
├── supabase/
│   ├── migrations/
│   ├── functions/
│   └── seed.sql
├── tests/
├── .env.example
├── README.md
└── package.json
```

Organize by feature, keep database access in typed service modules, and avoid putting all data logic into page components. Do not create empty folders for every theoretical module if they do not yet contain code; keep the structure practical.

---

## 8. Database Design

This is a logical schema specification. Exact SQL types and constraints should be created through versioned Supabase migrations. Do not create the schema only by manually clicking in the dashboard; migration files must be committed to Git.

### 8.1 Core tables

#### `profiles`

| Column | Suggested type | Notes |
|---|---|---|
| `id` | uuid PK/FK | References `auth.users.id` |
| `full_name` | text | Required |
| `member_code` | text unique | Student/member identifier |
| `email` | text | From trusted auth/profile flow |
| `department_id` | uuid nullable | References departments |
| `course_name` | text nullable | Optional |
| `role` | text/enum | `student`, `librarian`, `admin`; protected |
| `status` | text/enum | `active`, `suspended`, `pending` |
| `created_at` | timestamptz | Server-generated |
| `updated_at` | timestamptz | Server-generated |

#### `departments`

- `id` uuid primary key
- `name` text unique
- `code` text unique nullable
- `created_at` timestamptz

#### `books`

| Column | Suggested type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `title` | text | Required |
| `subtitle` | text nullable | |
| `description` | text nullable | |
| `isbn10` | text nullable | Indexed; normalize before comparison |
| `isbn13` | text nullable | Indexed; normalize before comparison |
| `publisher` | text nullable | |
| `publication_year` | integer nullable | Validate reasonable range |
| `edition` | text nullable | |
| `language` | text nullable | |
| `category_id` | uuid nullable | FK to categories |
| `cover_image_url` | text nullable | Validate allowed URL/source |
| `metadata_source` | text nullable | Manual/Open Library/etc. |
| `archived_at` | timestamptz nullable | Soft archive |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

#### `authors`

- `id` uuid primary key
- `name` text not null
- `created_at` timestamptz

#### `book_authors`

- `book_id` uuid FK to books
- `author_id` uuid FK to authors
- composite primary key (`book_id`, `author_id`)

#### `categories`

- `id` uuid primary key
- `name` text unique
- `description` text nullable
- `parent_id` uuid nullable for hierarchy

#### `shelves`

- `id` uuid primary key
- `site_name` text default/configured
- `floor_label` text
- `section_code` text
- `section_name` text
- `rack_code` text
- `shelf_code` text
- `display_label` text
- `map_x` numeric nullable
- `map_y` numeric nullable
- `map_floor_id` text nullable
- `active` boolean default true
- `created_at` timestamptz

Coordinates are optional and represent positions on the configured SVG/image, not geographic coordinates.

#### `book_copies`

| Column | Suggested type | Notes |
|---|---|---|
| `id` | uuid PK | Internal identifier |
| `book_id` | uuid FK | References books |
| `accession_number` | text unique | Human-readable copy ID |
| `qr_token` | uuid/text unique | Opaque identifier used in QR payload |
| `shelf_id` | uuid nullable FK | Current location |
| `status` | text/enum | `available`, `on_loan`, `reserved`, `maintenance`, `lost`, `withdrawn` |
| `condition` | text/enum | `new`, `good`, `worn`, `damaged`, `unusable` |
| `acquired_at` | date nullable | |
| `notes` | text nullable | Staff-only notes |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

#### `library_settings`

Recommended keys/fields:
- `id` uuid primary key (single active settings row or keyed settings model)
- `timezone` text, default `Asia/Kolkata` unless institution config differs
- `max_active_loans` integer
- `loan_duration_days` integer
- `max_renewals` integer
- `renewal_extension_days` integer
- `fine_per_day_paise` bigint or fixed-precision numeric
- `fine_cap_paise` bigint nullable
- `reservation_pickup_hours` integer
- `reservation_enabled` boolean
- `seat_booking_enabled` boolean
- `updated_at` timestamptz
- `updated_by` uuid

#### `loans`

- `id` uuid primary key
- `copy_id` uuid FK to book_copies
- `borrower_id` uuid FK to profiles
- `issued_by` uuid FK to profiles
- `returned_by` uuid nullable FK to profiles
- `issued_at` timestamptz
- `due_at` timestamptz
- `returned_at` timestamptz nullable
- `status` text/enum: `active`, `returned`, `lost`, `cancelled`
- `renewal_count` integer default 0
- `return_condition` text nullable
- `created_at` timestamptz

Database constraint/index requirement: enforce at most one active loan per copy with a partial unique index or equivalent transactional guarantee.

#### `reservations`

- `id` uuid primary key
- `book_id` uuid FK to books
- `requester_id` uuid FK to profiles
- `status` text/enum: `queued`, `ready`, `fulfilled`, `cancelled`, `expired`, optional `skipped`
- `allocated_copy_id` uuid nullable FK to book_copies
- `created_at` timestamptz server-generated
- `ready_at` timestamptz nullable
- `pickup_deadline` timestamptz nullable
- `fulfilled_at` timestamptz nullable
- `cancelled_at` timestamptz nullable

Database constraint/index requirement: prevent more than one active reservation by the same student for the same title using a partial unique index across active states.

Queue order should be computed from server-generated timestamps plus a deterministic tie-breaker. Do not allow clients to write queue position.

#### `fines`

- `id` uuid primary key
- `loan_id` uuid FK to loans
- `member_id` uuid FK to profiles
- `amount_paise` bigint or fixed-precision numeric
- `reason` text
- `status` text/enum: `unpaid`, `paid`, `waived`, `disputed`
- `assessed_at` timestamptz
- `settled_at` timestamptz nullable
- `adjusted_by` uuid nullable FK to profiles
- `adjustment_reason` text nullable

#### `digital_resources`

- `id` uuid primary key
- `title` text not null
- `description` text nullable
- `book_id` uuid nullable FK to books
- `category_id` uuid nullable FK to categories
- `resource_type` text (e.g. `pdf`, `external_link`, `epub`)
- `storage_path` text nullable
- `external_url` text nullable
- `access_level` text (e.g. `all_members`, `department`, `staff_only`)
- `license_note` text nullable
- `file_size_bytes` bigint nullable
- `uploaded_by` uuid FK to profiles
- `status` text (e.g. `active`, `archived`)
- `created_at` timestamptz
- `updated_at` timestamptz

Store files in a private Supabase Storage bucket unless there is a deliberate reason the file is public. Store the object path, not a permanent public URL, for private resources.

#### `reading_lists`

- `id` uuid primary key
- `owner_id` uuid FK to profiles
- `name` text
- `description` text nullable
- `created_at` timestamptz
- `updated_at` timestamptz

#### `reading_list_items`

- `id` uuid primary key
- `reading_list_id` uuid FK to reading_lists
- `book_id` uuid nullable FK to books
- `digital_resource_id` uuid nullable FK to digital_resources
- `status` text: `want_to_read`, `reading`, `completed`
- `progress_value` integer nullable
- `progress_unit` text nullable (e.g. pages or percent)
- `notes` text nullable
- `added_at` timestamptz

Constraint: exactly one of `book_id` or `digital_resource_id` should be set for each row.

#### `notifications`

- `id` uuid primary key
- `recipient_id` uuid FK to profiles
- `type` text
- `title` text
- `message` text
- `related_entity_type` text nullable
- `related_entity_id` uuid nullable
- `read_at` timestamptz nullable
- `created_at` timestamptz

#### `audit_logs`

- `id` uuid primary key
- `actor_id` uuid nullable FK to profiles
- `action` text
- `entity_type` text
- `entity_id` uuid nullable
- `metadata` jsonb (no secrets or unnecessary personal information)
- `created_at` timestamptz server-generated

Audit table should be append-only for application roles. Do not record passwords, auth tokens, signed URLs or unnecessary private content in metadata.

### 8.2 Optional study-seat tables (P2)

#### `seat_areas`

- `id` uuid primary key
- `name` text
- `floor_label` text
- `map_asset_path` text nullable

#### `seats`

- `id` uuid primary key
- `area_id` uuid FK to seat_areas
- `seat_code` text unique
- `qr_token` uuid/text unique
- `status` text: `active`, `maintenance`, `disabled`
- `map_x` numeric nullable
- `map_y` numeric nullable

#### `seat_bookings`

- `id` uuid primary key
- `seat_id` uuid FK to seats
- `student_id` uuid FK to profiles
- `starts_at` timestamptz
- `ends_at` timestamptz
- `status` text: `reserved`, `checked_in`, `completed`, `cancelled`, `expired`, `no_show`
- `checked_in_at` timestamptz nullable
- `created_at` timestamptz

Add a database-level guarantee preventing overlapping active booking ranges for the same seat. A frontend availability check alone is insufficient.

### 8.3 Recommended indexes and constraints

- Unique index on normalized `accession_number`.
- Unique index on `qr_token`.
- Index `book_copies(book_id, status)`.
- Index `book_copies(shelf_id)`.
- Index `loans(borrower_id, status, due_at)`.
- Partial unique index ensuring one active loan per copy.
- Index `reservations(book_id, status, created_at)`.
- Partial unique index preventing duplicate active reservation per borrower/title.
- Index `fines(member_id, status)`.
- Index `notifications(recipient_id, read_at, created_at)`.
- Index `digital_resources(status, access_level, category_id)`.
- Index `audit_logs(entity_type, entity_id, created_at)`.
- Search indexes for title, author and ISBN; use PostgreSQL full-text/trigram search only if configured and tested.
- Foreign keys should use deliberate delete behavior. Prefer archive/soft-delete for records referenced by transactions.

### 8.4 Database functions / RPC contracts

The frontend must not directly mutate sensitive state transitions. Implement transactional functions such as:

- `issue_copy(p_copy_id, p_borrower_id)` — verifies caller role and borrower eligibility, validates copy/queue, creates loan, updates copy and records audit/notification.
- `return_copy(p_loan_id, p_condition, p_notes)` — verifies caller role, closes loan, assesses fine, allocates waiting reservation or updates copy status and records audit/notification.
- `request_renewal(p_loan_id)` — applies renewal rules or creates staff review request depending on policy.
- `place_reservation(p_book_id)` — checks member eligibility and duplicate active reservation, then creates FIFO entry.
- `cancel_reservation(p_reservation_id)` — permits owner or authorized staff and safely handles ready-copy release/reallocation.
- `expire_reservations()` — scheduled/server-side process for expired pickup holds; if a scheduler is unavailable, provide a protected staff action and document the limitation.
- `get_copy_location(p_copy_id)` — returns only permitted location fields.
- `mark_fine_paid(p_fine_id, p_note)` / `waive_fine(p_fine_id, p_reason)` — staff-only audited operation.
- `check_in_seat(p_booking_id, p_token)` — P2 only, validates booking owner/time/seat.

Use `SECURITY DEFINER` only when necessary, with a fixed safe `search_path`, explicit caller checks and minimal grants. Prefer invoker security when possible. Never assume a function is secure merely because its name is hidden.

### 8.5 RLS policy matrix

| Table/data | Student | Librarian | Admin |
|---|---|---|---|
| Own profile | Read/update allowed fields | Read member fields needed for work | Manage through protected workflow |
| Other profiles | No access | Limited operational access | Authorized management |
| Public catalogue metadata | Read | Read/create/update/archive | Read/manage |
| Physical copies | Read availability/location | Read/manage | Read/manage |
| Loans | Own rows only | Operational read/write through RPC | Authorized oversight |
| Reservations | Own rows only | Manage queue/fulfilment | Oversight |
| Fines | Own rows only | Assess/record/waive with audit | Oversight/configuration |
| Digital resources | Read when access policy permits | Upload/manage with permission | Manage policy |
| Reading lists | Own rows only | No access by default | No access by default |
| Notifications | Own rows only | Own/relevant staff notices | Own/relevant admin notices |
| Audit logs | No access | Limited read if required | Read; no edit/delete |
| Library settings | No write; selected public policy read | Read operational settings | Manage |
| Seats/bookings | Own booking rows and availability | Manage if permitted | Manage |

This is a starting policy matrix. Implement actual RLS policies and test them with different authenticated accounts. UI route guards are not a substitute for RLS.

---

## 9. Business Rules and State Models

### 9.1 Physical copy state

```text
available ──issue──> on_loan
on_loan ──return/no hold──> available
on_loan ──return/queued hold──> reserved
reserved ──pickup issue──> on_loan
available/on_loan ──condition issue──> maintenance
any eligible state ──verified loss──> lost
available/maintenance ──withdrawal──> withdrawn
```

A copy in `maintenance`, `lost` or `withdrawn` state must never be counted as available. `reserved` copies are not available to general walk-in issue.

### 9.2 Loan state

- `active`: issued and not returned.
- `returned`: returned successfully.
- `lost`: confirmed lost according to staff policy.
- `cancelled`: issue transaction cancelled/voided with an audit reason.

A late active loan is still active; overdue should be calculated from `due_at` rather than relying on an inconsistent manually changed state.

### 9.3 Reservation state

```text
queued -> ready -> fulfilled
   |        |
   |        +-> expired -> next eligible queue entry
   +-> cancelled
   +-> skipped (optional)
```

The same active reservation must not be allocated to multiple copies. A copy must not be allocated to two simultaneously active ready reservations.

### 9.4 Seat booking state (P2)

```text
reserved -> checked_in -> completed
    |            |
    +-> cancelled +-> completed
    +-> expired
    +-> no_show
```

Bookings have a start/end range. A booking is not valid outside the configured check-in window. The backend must prevent overlapping active ranges.

### 9.5 Time, timezone and dates

- Persist timestamps as `timestamptz` in UTC.
- Display local time using the library-configured timezone; default `Asia/Kolkata` if the college operates in India.
- Calculate due dates using one consistent server-side rule, not browser clock time.
- Use the same policy function for issue, renewal, overdue reporting and fine calculation.
- Test date boundaries, daylight saving behavior if a different timezone is selected, and midnight transitions.

---

## 10. Security, Privacy and Data Integrity

### 10.1 Mandatory protections

- Enable RLS on every exposed table.
- Use least-privilege grants and policies.
- Keep Supabase service-role and other privileged secrets server-side only.
- Validate all important inputs on both frontend and database/server.
- Enforce copy, loan, queue and seat conflicts at database level.
- Restrict private Storage buckets and signed URL generation.
- Protect role changes using a trusted admin workflow.
- Use safe SQL functions and avoid string-concatenated SQL.
- Do not expose stack traces or secrets in user-facing errors.
- Rate-limit or otherwise protect sensitive account/transaction operations where feasible.
- Use HTTPS on deployment.
- Keep dependencies updated and remove unused packages.

### 10.2 Privacy principles

- Students can access only their own individual borrowing, reservations, fines, notifications and reading workspace.
- Do not display a student's name or personal borrowing history in public queue interfaces.
- Queue position may be displayed without revealing other queue members' identities.
- Recommendations should not disclose another student's activity.
- Analytics should be aggregated and should not expose identifiable individual behavior.
- Store only the personal information needed for library operations.
- Avoid collecting attendance or location data unrelated to a requested library function.

### 10.3 QR security

- QR payload identifies a copy or booking only; it does not authorize an action.
- The server resolves the token and validates current state.
- Use opaque, unguessable tokens rather than sequential student-facing identifiers where possible.
- Do not put name, email, student ID, loan status or private information inside QR payloads.
- Regenerate/revoke a compromised token if needed.

### 10.4 File security and copyright

- Use a private Storage bucket for restricted PDFs.
- Validate file type and maximum upload size.
- Restrict upload to authorized librarians/admins.
- Store a license/permission note.
- Generate short-lived signed URLs only after checking access.
- Do not assume a PDF is safe or authorized merely because someone can upload it.
- Never upload commercial books or paid course material without permission.

### 10.5 Auditability

Audit at minimum:
- Issue and return.
- Fine assessment, payment recording, waiver or adjustment.
- Copy creation, state changes and archival.
- Book metadata changes where useful.
- Reservation override, allocation and expiry.
- Role/account status changes.
- Library policy changes.
- Digital resource upload, permission changes and archival.

Audit logs must avoid secrets and excessive personal data.

---

## 11. Integrations and External Services

### 11.1 Open Library metadata lookup (optional P1)

- Use an official Open Library endpoint for ISBN/title metadata lookup.
- Request only when a librarian explicitly chooses autofill.
- Cache results where practical and respect published usage guidance/rate limits.
- Treat returned metadata as unverified and editable.
- Do not infer inventory or licensing rights from metadata.
- Provide manual entry when the API is unavailable.

### 11.2 Supabase Realtime

Use for narrow, useful updates such as:
- Notification count changes.
- Copy availability changes on an open title page.
- Reservation status changes for the signed-in student.
- Seat state updates if seat booking is implemented.

Do not subscribe every client to every table. Scope subscriptions to the relevant user/records and apply RLS.

### 11.3 Email notifications (P2)

Email is optional. Use a provider only after configuration of secrets and sender identity. If no provider is configured, the application must still create in-app notifications and must not pretend that an email was sent.

### 11.4 Hosting

- Frontend: Vercel or another static hosting service.
- Backend: Supabase project.
- Source control: GitHub repository.
- Configure production environment variables in the hosting dashboard.
- Add authorized production redirect URLs and authentication callback URLs in Supabase.
- Verify browser camera scanning only on a secure deployed origin or localhost.

---

## 12. Non-Functional Requirements

### 12.1 Performance

- Catalogue list should use pagination or bounded result queries.
- Add indexes for common catalogue and transaction queries.
- Avoid loading all books, loans or notifications in one request.
- Use optimized images and lazy loading for covers.
- Avoid unnecessary Realtime subscriptions.
- Show loading feedback for operations that take noticeable time.

### 12.2 Reliability and consistency

- Critical transitions use transactions.
- Duplicate submissions must not create duplicate loans, fines, holds or bookings.
- Retry behavior must not issue the same copy twice.
- Display the persisted result returned by the backend.
- If an operation fails, show an actionable message and leave the UI consistent with database state.

### 12.3 Maintainability

- Use TypeScript types for database entities and service responses.
- Keep SQL migrations in source control.
- Separate UI, data access, validation and business rules.
- Use named functions for core transaction operations.
- Keep `.env.example` free of actual secrets.
- Document setup and deployment in `README.md`.

### 12.4 Compatibility

- Latest stable Chrome/Edge and current mobile Chrome/Safari where supported.
- Responsive from small mobile viewport through desktop.
- Camera scanning depends on browser support and permissions; manual lookup is mandatory fallback.
- PDF display must provide a download/open fallback when embedded preview is unsupported.

---

## 13. Testing and Acceptance Plan

Every P0 flow must be tested with at least one student account and one librarian account. Admin-only flows need an admin account. Do not rely only on a single privileged session.

### 13.1 Authentication and access tests

| ID | Test | Expected result |
|---|---|---|
| T-AUTH-01 | Sign in with valid student account | Student portal opens |
| T-AUTH-02 | Sign in with invalid credentials | Safe error; no session |
| T-AUTH-03 | Student opens admin URL | Access denied |
| T-AUTH-04 | Student attempts direct role update | Database rejects it |
| T-AUTH-05 | Suspended user attempts issue/reserve | Operation rejected |
| T-AUTH-06 | Student reads another student's loan | RLS denies it |

### 13.2 Catalogue and inventory tests

| ID | Test | Expected result |
|---|---|---|
| T-CAT-01 | Create a title with author/category | Title saved and searchable |
| T-CAT-02 | Add multiple physical copies | Each gets unique accession number |
| T-CAT-03 | Search by title/author/ISBN | Correct matching results |
| T-CAT-04 | Duplicate accession number | Database rejects it |
| T-CAT-05 | Mark copy maintenance | It is excluded from available count |
| T-CAT-06 | Archive a title with loan history | History remains intact |

### 13.3 Shelf and QR tests

| ID | Test | Expected result |
|---|---|---|
| T-SHELF-01 | Assign copy to a rack/shelf | Saved location displays on copy page |
| T-SHELF-02 | No location configured | Clear fallback state appears |
| T-QR-01 | Scan a valid copy QR as librarian | Correct copy is resolved |
| T-QR-02 | Enter valid accession manually | Same issue workflow is available |
| T-QR-03 | Scan unknown token | Safe error; no transaction |
| T-QR-04 | Student opens issue action | Access denied |
| T-QR-05 | Scan already-issued copy | Duplicate issue is rejected |

### 13.4 Circulation tests

| ID | Test | Expected result |
|---|---|---|
| T-CIRC-01 | Issue available copy to eligible student | One active loan; copy becomes on loan |
| T-CIRC-02 | Issue same copy to second student | Rejected |
| T-CIRC-03 | Student exceeds borrowing limit | Rejected with policy message |
| T-CIRC-04 | Return active loan | Loan closes and copy state is updated |
| T-CIRC-05 | Return same loan twice | Second return rejected/no duplicate fine |
| T-CIRC-06 | Renew with no blocking hold and below limit | Due date extends correctly |
| T-CIRC-07 | Renew when blocked by reservation | Rejected according to policy |
| T-CIRC-08 | Return damaged copy | Copy moves to maintenance |

### 13.5 Reservation and fine tests

| ID | Test | Expected result |
|---|---|---|
| T-RES-01 | Student reserves unavailable title | Queue row created |
| T-RES-02 | Same student reserves title again | Duplicate active hold rejected |
| T-RES-03 | Copy returned with queue present | Next eligible member receives ready hold |
| T-RES-04 | Ready hold passes pickup deadline | Hold expires and copy is reallocated/released |
| T-RES-05 | Student cancels queued hold | Queue advances correctly |
| T-FINE-01 | Return overdue copy | Fine matches configured rate/cap |
| T-FINE-02 | Fine waived by librarian | Status changes and audit reason is stored |
| T-FINE-03 | Student reads another person's fine | RLS denies it |

### 13.6 Digital library and research tests

| ID | Test | Expected result |
|---|---|---|
| T-DIG-01 | Librarian uploads authorized PDF | Resource record and file are saved |
| T-DIG-02 | Student accesses permitted file | Viewer opens |
| T-DIG-03 | Student accesses staff-only file | Access denied |
| T-DIG-04 | Student attempts upload | Storage policy rejects it |
| T-RESW-01 | Student creates reading list | List persists after refresh |
| T-RESW-02 | Student adds book and marks completed | State persists |
| T-RESW-03 | Generate citation with missing metadata | Missing fields are not fabricated |

### 13.7 Analytics and recommendation tests

| ID | Test | Expected result |
|---|---|---|
| T-ANA-01 | Issue/return a book | Dashboard counts update from database |
| T-ANA-02 | Empty dataset for selected period | Honest empty state appears |
| T-ANA-03 | Student opens admin analytics | Access denied |
| T-REC-01 | Student saves a Cloud Computing interest | Related subjects can be recommended |
| T-REC-02 | Recommendation explanation shown | Explanation matches actual rule/signal |

### 13.8 Seat booking tests (P2)

| ID | Test | Expected result |
|---|---|---|
| T-SEAT-01 | Reserve an available seat | Booking is created |
| T-SEAT-02 | Two users book overlapping slot for same seat | Only one succeeds |
| T-SEAT-03 | Student checks in during valid window | Booking changes to checked_in |
| T-SEAT-04 | No check-in before grace period ends | Booking expires/no_show and slot is released |

### 13.9 Deployment smoke tests

- Production URL loads over HTTPS.
- Authentication redirect/callback works.
- Student, librarian and admin test accounts reach the correct routes.
- Production frontend uses the intended Supabase project.
- All required RLS policies exist in production.
- Private PDF access works only for permitted users.
- Issue/return succeeds against production database using test data.
- QR camera permission works where supported; manual fallback works.
- Refreshing a page does not lose persisted records.
- No service-role secret or private key appears in browser source or network responses.

---

## 14. Three-Day Build Plan

This plan is intentionally aggressive. Build in vertical slices and keep a working application after every stage. Do not attempt to generate the entire application in one Antigravity prompt.

### Day 1 — Foundation and core library operations

**Goal:** A student and librarian can sign in, catalogue books, manage copies and complete a basic issue/return workflow.

Tasks:
1. Create Vite React TypeScript project and configure Tailwind/shadcn/ui.
2. Create Supabase project and configure Auth.
3. Add environment variables and `.env.example`.
4. Create SQL migrations for profiles, departments, categories, books, authors, book_authors, shelves, book_copies, library_settings, loans, reservations, fines, notifications and audit_logs.
5. Add RLS policies and test with role-specific accounts.
6. Build route protection and role-aware layouts.
7. Build student and librarian dashboards.
8. Build catalogue, search and book details.
9. Build copy inventory and location assignment.
10. Implement `issue_copy` and `return_copy` transactional functions.
11. Test borrowing limit, copy conflict and return behavior.

**Day 1 exit gate:** No fake issue/return; database is persistent; duplicate issue is rejected; student cannot use staff operations.

### Day 2 — Signature workflows and digital resources

**Goal:** Add shelf guidance, reservations, QR, digital access and student-facing account information.

Tasks:
1. Build Smart Shelf location panel and basic floor/section SVG map.
2. Generate QR codes for individual copies.
3. Build browser QR scan screen and manual accession lookup.
4. Connect scanner result to the real librarian issue/return workflow.
5. Implement FIFO reservation placement and cancellation.
6. Implement queue allocation on return where feasible; test pickup deadline/expiry path.
7. Implement fine calculation and staff adjustment/waiver with audit.
8. Create private Supabase Storage bucket and storage policies.
9. Build librarian digital-resource upload/management.
10. Build student digital-library listing and protected PDF viewer.
11. Build student loans, reservations, fines and notification pages.

**Day 2 exit gate:** A copy can be located, scanned or manually identified, issued, returned and reflected in the student's account; a permitted PDF opens and a restricted one does not.

### Day 3 — Intelligence, research, hardening and delivery

**Goal:** Add differentiators that fit after the core is stable and deploy a verified release.

Tasks:
1. Build database-backed KPI cards and inventory breakdown.
2. Add most-borrowed, overdue and category-demand charts.
3. Build reading lists and resource saving.
4. Add reading status/progress and basic APA/MLA citation formatter.
5. Add explainable rule-based recommendations.
6. Add Realtime updates for selected availability/notifications.
7. Implement seat booking only if all P0 flows are already tested; otherwise leave it documented as a future P2 module.
8. Run the test matrix, fix critical bugs and inspect mobile layouts.
9. Add seed/demo data and test accounts without exposing real personal details.
10. Deploy frontend and confirm production Supabase configuration.
11. Record the live demonstration sequence and document known limitations.

**Day 3 exit gate:** Production build succeeds, deployed app uses real backend data, demo flow passes, role isolation is verified and no critical operation relies on hard-coded mock data.

### 14.1 Time-protection rules

- If a feature is blocking P0, defer the feature rather than weakening security.
- Do not spend hours tuning visual animation before the issue/return transaction works.
- Do not add a second backend framework without a concrete need.
- Use a small, consistent component system rather than building every control from scratch.
- Do not accept a generated feature until the browser and database behavior have been checked.
- Keep a `BUILD_STATUS.md` or task checklist and update it after every verified phase.
- Commit to Git at each stable milestone.

---

## 15. Antigravity Agent Working Rules

Use Antigravity as an implementation agent, but keep the PRD as the source of truth.

### 15.1 Initial instruction

```text
Read ShelfSpace_Full_PRD.md completely before making changes.

You are the lead engineer for ShelfSpace, a three-day solo academic project.
The application must be a real, working web application, not a static mockup.

Technology:
- React + Vite + TypeScript
- Tailwind CSS and shadcn/ui
- Supabase Auth, PostgreSQL, Storage and Realtime
- PostgreSQL migrations committed to the repository

First, inspect the workspace and summarize:
1. The product modules in the PRD.
2. The P0/P1/P2 priority split.
3. The database entities and critical relationships.
4. The security risks and transaction functions required.
5. The implementation sequence for Day 1.

Then implement Day 1 only. Do not jump ahead to stretch features.

Rules:
- Never use localStorage or hard-coded arrays as a substitute for persistent business data.
- Never expose the Supabase service-role key in the frontend.
- Never let students change their role.
- Never implement issue, return, reservation or seat conflict logic only in React.
- Use database constraints and transactional functions for critical state changes.
- Add loading, empty, error and success states.
- After each phase, run TypeScript checks and a production build.
- Inspect the application in the browser and test the real workflow.
- Fix errors before continuing.
- Update BUILD_STATUS.md with implemented, tested, incomplete and blocked items.
- Do not claim a feature is complete until it passes its acceptance criteria.

Follow the PRD. If a requirement cannot fit the remaining time, report it and preserve a secure, usable fallback rather than faking it.
```

### 15.2 Phase prompt template

```text
Continue ShelfSpace using ShelfSpace_Full_PRD.md as the source of truth.

Implement only the next priority phase from BUILD_STATUS.md.
Before coding, list the exact requirements being implemented and the files/database migrations likely to change.

After coding:
1. Run type checking.
2. Run the production build.
3. Inspect the relevant pages in the browser.
4. Test success, failure, unauthorized and duplicate-submission cases.
5. Verify persisted database state and RLS behavior.
6. Update BUILD_STATUS.md accurately.

Do not replace unfinished backend behavior with mock UI. Do not weaken security to make a demo pass.
```

### 15.3 Review prompt

```text
Audit the current ShelfSpace implementation against ShelfSpace_Full_PRD.md.

Do not add new features yet. Find:
- missing requirements,
- buttons that do not perform real actions,
- mock/static business data,
- direct client mutations of protected states,
- missing RLS/storage policies,
- role escalation vulnerabilities,
- duplicate issue/return/reservation risks,
- broken responsive states,
- TypeScript/build/runtime errors.

Report each issue with severity, file/table/function, reproduction steps and recommended fix. Fix critical security and data-integrity problems first, then rerun relevant tests.
```

---

## 16. Seed Data and Demonstration Setup

Use fictional data only. Seed data is for development/demo and must not contain real student information.

Suggested demo dataset:
- 15–25 book titles across Computer Science, Cloud Computing, Mathematics, Literature and General Studies.
- 1–4 physical copies per selected title.
- At least 3 titles with different availability states.
- At least 2 books with more than one author.
- 3–5 authorized open/public-domain or institution-created digital PDFs/resources.
- 1–2 titles with queued reservations.
- At least one overdue test loan and one assessed fine.
- Shelf locations across at least two floors and several racks.
- One student, one librarian and one admin test account.

Do not commit production passwords to Git. Create test accounts through the Supabase dashboard/invite process or a secure local seed procedure. Document how to configure them.

### 16.1 Four-minute demo sequence

1. **Discover:** Sign in as a student, search for a title and open its detail page.
2. **Locate:** Show physical availability and the exact floor/section/rack/shelf; open the visual map if implemented.
3. **Borrow:** Switch to librarian, identify student and copy using QR or manual accession lookup, then complete the issue.
4. **Verify:** Return to student dashboard and show the active loan/due date.
5. **Reserve:** Demonstrate a second title with no available copy and place the student in the queue; if allocation is implemented, return a copy and show ready status.
6. **Digital:** Open a permitted digital resource; demonstrate that a restricted resource is unavailable to an unauthorized account if seeded.
7. **Intelligence:** Switch to librarian dashboard and show updated inventory, issue count, holds and analytics.
8. **Research:** Add a book to a reading list and generate a citation using actual catalogue metadata.

The exact demo order may change, but use the same real database records across roles so judges can see that the modules are connected.

---

## 17. Deployment and Configuration

### 17.1 Environment variables

Frontend `.env.local` may contain only public client configuration, for example:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

Never put the Supabase service-role key, database password or private integration keys in a `VITE_` variable. Vite exposes `VITE_` variables to the browser bundle.

### 17.2 Supabase setup checklist

- Create project and record project URL/public anon key.
- Apply all migrations in order.
- Configure authentication providers and redirect URLs.
- Create storage bucket(s) and access policies.
- Enable RLS on exposed tables.
- Create protected administrator account through trusted procedure.
- Configure library settings and timezone.
- Insert demo catalogue/location records.
- Verify database RPC permissions.
- Test using student, librarian and admin identities.

### 17.3 Frontend deployment checklist

- Push source to GitHub.
- Configure Vercel project using the correct root directory/build command.
- Add public Supabase environment variables.
- Configure production auth redirect/callback URLs.
- Deploy and run production smoke tests.
- Confirm the browser bundle contains no privileged secret.
- Test QR scan on HTTPS and retain manual lookup fallback.

---

## 18. Risks, Dependencies and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Three-day time limit | Some P1/P2 features may remain incomplete | Protect P0 scope; defer seat booking/advanced extras |
| Antigravity generates unverified code | Hidden runtime or security bugs | Small phases, build checks, browser tests and database verification |
| Poor database model | Inventory/loan inconsistency | Separate books from copies; use migrations and transaction functions |
| RLS misconfiguration | Student data exposure or blocked app | Test with separate roles and direct API calls |
| QR camera unavailable | Circulation demo blocked | Manual accession lookup is mandatory fallback |
| External metadata API unavailable | Catalogue entry blocked | Manual metadata entry and cached lookup |
| Digital file rights unclear | Copyright and institutional risk | Upload only owned/licensed/openly permitted resources |
| Storage policies too permissive | Unauthorized PDF access | Private bucket, RLS/storage policies and signed URLs |
| Reservation cron unavailable | Expired holds remain stuck | Protected staff expiry action or configured scheduler; document mechanism |
| Realtime complexity | Unreliable live UI | Core pages must remain correct after refresh; realtime is enhancement |
| Demo data looks unrealistic | Weak presentation | Seed coherent linked records and show real workflows |
| Feature overload | Core remains unfinished | P0/P1/P2 gates and explicit stretch boundary |

---

## 19. Definition of Done

The project can be called **demo-ready** only when all of the following are true:

### Product
- [ ] Student, librarian and administrator experiences exist.
- [ ] Catalogue supports title metadata, authors, categories and physical copies.
- [ ] Students can search and view book availability.
- [ ] Shelf locations are saved and shown where configured.
- [ ] Librarian can issue and return physical copies using real database transactions.
- [ ] Borrow limits and copy-state rules are enforced.
- [ ] Students can view their own loans and due dates.
- [ ] Students can place/cancel reservations, at minimum in FIFO order.
- [ ] Digital resources are stored/accessed under the documented permissions.
- [ ] Fine rules are calculated from persisted policy values.
- [ ] Staff actions are auditable.
- [ ] Dashboards use real database data.

### Security
- [ ] RLS enabled and tested for every exposed table.
- [ ] Student cannot elevate role.
- [ ] Student cannot access another student's private records.
- [ ] Student cannot perform staff circulation operations.
- [ ] Private digital resources are not publicly accessible.
- [ ] No service-role key/private secret is exposed in the client.
- [ ] Critical state changes are transactional and duplicate-safe.

### Quality and deployment
- [ ] TypeScript check passes.
- [ ] Production build passes.
- [ ] Critical test cases pass.
- [ ] Main pages work at desktop and mobile widths.
- [ ] Loading, empty, error and success states exist.
- [ ] Production deployment connects to the correct Supabase project.
- [ ] Demo test accounts and data are prepared securely.
- [ ] README describes setup, environment variables, migrations, roles, deployment and known limitations.
- [ ] `BUILD_STATUS.md` truthfully records what is implemented, tested, deferred and blocked.

A feature must not be checked merely because its page exists. Its data operation and permission behavior must work.

---

## 20. Final Product Positioning

**ShelfSpace — One library. Physical shelves. Digital knowledge. Smarter access.**

ShelfSpace combines the essential functions of a library-management system with five standout capabilities: smart shelf navigation, QR-assisted circulation, intelligent reservation queues, library intelligence and a personal research workspace. Authorized digital resources and optional study-seat booking extend the system beyond book transactions.

The project's strongest demonstration is a connected workflow: a student discovers a title, finds the real shelf location, a librarian scans and issues a specific copy, the student sees the due date, the reservation queue advances when copies return, an authorized digital resource opens, and the librarian dashboard reflects the same database activity.

The goal is not to claim that every feature is novel in the library-software industry. The goal is to combine them into one usable, secure and demonstrably working campus application within the available build window.

---

## Appendix A — Suggested project names and labels

- Product name: **ShelfSpace**
- Tagline: **One library. Physical shelves. Digital knowledge.**
- Student portal: **My Library**
- Catalogue: **Explore**
- Physical location: **Find on Shelf**
- Circulation desk: **Issue & Return**
- Reservation: **My Queue**
- Digital collection: **Digital Library**
- Reading workspace: **My Research**
- Analytics: **Library Insights**
- Seat module: **Study Spaces**

## Appendix B — Requirement priority quick reference

| Module | Priority | Notes |
|---|---|---|
| Authentication and roles | P0 | Mandatory |
| Catalogue and search | P0 | Mandatory |
| Physical copy inventory | P0 | Mandatory |
| Shelf location text | P0 | Visual map P1 |
| Issue and return | P0 | Transactional |
| Renewal | P0 | Basic policy validation |
| Reservation placement/cancellation | P0 | Basic FIFO |
| Automatic hold allocation/expiry | P1 | Important differentiator |
| Fine calculation | P0 | No online payment |
| QR generation/manual lookup | P0/P1 | Manual lookup P0; camera scan P1 |
| Digital resource catalogue/access | P0 | Authorized content only |
| Digital PDF viewer | P0 | Browser viewer acceptable |
| Analytics summary | P0 | Advanced charts P1 |
| Research workspace | P1 | Reading lists and citations |
| Explainable recommendations | P1 | Rule-based, no AI API needed |
| Study-seat booking | P2 | Stretch, database conflict rules required |
| Realtime updates | P1 | Enhancement, not source of truth |
| Email/SMS | P2 | Requires provider |
| PWA/offline shell | P2 | No offline circulation |
| Bilingual UI | P2 | Add only if time permits |

## Appendix C — External technical documentation

Use current official documentation during implementation; APIs and product interfaces can change.

- Supabase documentation: https://supabase.com/docs
- Supabase Auth: https://supabase.com/docs/guides/auth
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Storage access control: https://supabase.com/docs/guides/storage/security/access-control
- Supabase Database Functions: https://supabase.com/docs/guides/database/functions
- Supabase Realtime: https://supabase.com/docs/guides/realtime
- Open Library APIs: https://openlibrary.org/developers/api
- React documentation: https://react.dev/
- Vite documentation: https://vite.dev/guide/
- TypeScript documentation: https://www.typescriptlang.org/docs/
- ZXing browser package: https://github.com/zxing-js/browser
- Recharts documentation: https://recharts.org/en-US/

