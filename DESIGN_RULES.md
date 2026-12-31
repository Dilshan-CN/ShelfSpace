# ShelfSpace Frontend Design Rules (Strict — Zero AI Slop)

## Visual Direction
Modern academic editorial meets high-clarity operational utility (inspired by Linear, Stripe Docs, and university library archives). Calm, warm, readable, information-dense, and built for real daily library work.

## Color System (Light Mode First)
- Page background: `#FAF9F6` (warm paper off-white)
- Surface / Cards / Tables: `#FFFFFF` with `1px solid #E5E7EB` borders (no heavy drop shadows; use subtle shadow only on modals, dropdowns, and popovers)
- Primary text: `#111827` | Secondary text: `#4B5563` | Muted metadata: `#6B7280`
- Single brand accent: Deep Oxford Navy (`#1E3A5F`, hover `#152943`) OR Forest Pine (`#1B4332`, hover `#143326`) — pick ONE and use it consistently
- Semantic status badges (muted pastel fill + dark text + 1px border, never loud solid fills):
  - Available / Active: `#ECFDF5` bg, `#065F46` text
  - On Loan / Pending: `#FFFBEB` bg, `#92400E` text
  - Overdue / Lost / Error: `#FEF2F2` bg, `#991B1B` text
  - Reserved / Info: `#EFF6FF` bg, `#1E40AF` text
  - Maintenance / Archived: `#F3F4F6` bg, `#374151` text

## Typography
- Page & Book Titles: `Newsreader` or `Source Serif 4` (subtle editorial character)
- UI Controls, Body, Navigation: `Inter` or `IBM Plex Sans`
- Codes, Accession Numbers (`LIB-0001`), ISBNs, Shelf Paths (`F2 · CS · R04 · S03`), Currency & Dates: `JetBrains Mono` with `tabular-nums`

## Hard Banned Patterns (Never Generate These)
1. NO CSS gradients anywhere (no gradient buttons, headers, hero banners, or card backgrounds).
2. NO purple, indigo, violet, or neon accent colors.
3. NO emojis in navigation, buttons, headings, table headers, or badges. Use `lucide-react` icons only (`16px`–`18px`, `strokeWidth={1.75}`).
4. NO glassmorphism (`backdrop-blur`), neon glows, or decorative background blobs.
5. NO marketing-fluff hero banners inside authenticated portals—land directly into search, active loans, or operational tables.
6. NO decorative stat cards with invented percentages ("+12% vs last month") or fake sparklines. Show real counts only.
7. NO colorful circular icon badges slapped onto every card header.
8. NO wall-of-text modals or cramped 10-column tables. Right-align numeric/currency columns, keep row padding generous (`py-3`), and use clean empty states with one clear action.

## Layout Structure
- Desktop: Fixed `240px` left sidebar (`#FFFFFF`, right border `#E5E7EB`) + clean top bar (`56px`) with page title and primary action only. No double navbars.
- Mobile: Collapsible drawer navigation; tables collapse gracefully into clean stacked cards.
- Every data view must ship with real skeleton loading, honest empty state, and human-readable error state.