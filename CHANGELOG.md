# Changelog

All notable changes. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Add an entry in every PR.

## [Unreleased]

### Added
- Public search and add (issue #13, AC-1 to AC-9): store users can search stored sheets first, search online, add a found sheet or upload a PDF without signing in (`POST /api/public/lookup`, `POST /api/public/add`). Add-only; an already stored PDF is not added twice; safe fetch, PDF check and 4 MiB limit apply; NFPA and HMIS ratings the auto-fill reads are kept. `/editor` keeps the Google sign-in and stays unlinked (ADR-0015).
- NFPA and HMIS III ratings (issue #12): chemicals can store them as sold, upload suggests them from the sheet text (as sold over use dilution, chronic `*`, special hazard and word ratings kept, empty when unsure), the editor form has fields for them, and the chemical page shows an NFPA diamond and HMIS bars when any rating is saved. Existing chemicals are unchanged; the binder PDF is unchanged (ADR-0014).

### Changed
- Home page emergency numbers (issue #8): "Emergency:" label then one number per line (no " · "); phone numbers never break across lines (also on the chemical page and QR poster). Binder cover already used one row per number.
- Muted the 16 wheel colors by about 10% saturation in `lib/theme.ts` (carries to chips, card bands and edges, detail bars, hero ring and PDF strips/ticks); QR poster accents now come from the palette. Navy, caution stripe and binder yellow unchanged; wedge text colors re-checked for AA (ADR-0012).

### Fixed
- Upload auto-fill QA fixes (PR #11): pictograms are now suggested from the Section 2 GHS classification when the sheet only draws them as images (OSHA HCS precedence, ADR-0013); "Hazard statement(s):" labels keep the first statement; statements printed without H-codes are suggested from Section 2; names stop before "Other means of identification" / "Additional Names"; manufacturer reads "Company and address" and "Name and Address of Responsible Parties" and stops before the street address; revision date also reads Issuing date, Date of issue and Preparation Date; names starting with "Na" are no longer treated as N/A; code-first statements with parentheses are kept; a trailing "(H304)" no longer picks up the previous statement; an inline "see Section 3" no longer cuts Section 2 short; corrosive to metals now also drops the skin/eye irritation exclamation mark (SuperClean gives corrosion only).
- Upload auto-fill (issue #10, AC-1 to AC-10): pictograms and hazard statements now come only from Section 2 (never precautions, transport, NFPA or Section 3/16 ingredient rows), statement-first style "... (H304)" is supported, name/manufacturer come from Section 1, revision date is normalized (more formats), and the emergency phone prefers emergency/24-hour/CHEMTREC numbers over information lines. Existing saved chemicals are unchanged.
- Compact category chips on home (4 per row at 390px, 44px tall, white ring when selected); category lookup no longer breaks on names like `constructor`/`__proto__`; editor success message uses dark text on yellow; PDF cover site name stops before the binder art; PDF table-of-contents category column no longer overlaps page numbers.
- Claude workflow: gave the job token write access to contents, pull requests and issues so @claude can push its branch and open a PR; merging stays human-only.

### Added
- Design polish round (issue #6): vivid distinct category colors (never gray wedges, unit-tested), category-colored top band and hover lift on cards, home hero with glow, bigger binder motif and desktop-only wheel ring, category-colored title bar and pill back button on SDS detail, bolder binder page and PDF cover (binder art, wheel strip, caution edge). Theme ADR renumbered to ADR-0012.
- Design restyle (issue #6, D-AC-1 to D-AC-11): dark navy theme with a 16-section SDS color wheel palette (`lib/theme.ts`), yellow binder motif, sparing caution stripes (header, binder area, `/qr` poster), colored category chips and card edges, sticky back link on SDS detail, reduced-motion-safe transitions, themed editor, and a navy/yellow binder PDF cover and TOC with wheel color accents. See ADR-0012.
- Store SDS Manager Phase 3 (issue #1, AC-23 to AC-27): SSRF-safe PDF import from a pasted HTTPS link (`lib/safe-fetch.ts`, `POST /api/editor/import-url`), DuckDuckGo Lite web lookup with a paste-a-URL fallback (`POST /api/editor/lookup`), QR Code modal and printable `/qr` poster generated locally with `qrcode`, and editor-set store name and emergency numbers (`PATCH /api/editor/settings`) shown on the home page, chemical pages, `/qr` and the binder cover.
- Store SDS Manager Phase 2 (issue #1, AC-15 to AC-22): `/editor` with Google sign-in (ID token verified on the server with `jose`), PDF upload with magic-byte and 4 MB checks, `pdfjs-dist` metadata suggestions, edit, archive and restore with a change log, storage writes for Blob and local files with a version check, CSP allows `accounts.google.com`, test-only editor auth (`SDS_E2E_AUTH=1`, never on Vercel).
- Store SDS Manager Phase 1 (issue #1, AC-1 to AC-14): storage adapter (`lib/storage`: Blob read path, local `.data/`, bundled samples), generated sample SDS PDFs (`npm run samples`), bold search home page with category chips and cards, chemical page, `/api/chemicals/[id]/pdf`, binder PDF with cover, alphabetized TOC and merged SDS (`/api/binder`, `/binder`), CSP, axe and layout e2e tests.
- Starter app: home page and /api/health route.
- CI (lint, typecheck, unit, build, Playwright, Lighthouse, audit, secret scan), CodeQL, Dependabot.
- Claude Code workflow, issue and PR templates, builder rules (AGENTS.md, CLAUDE.md).
