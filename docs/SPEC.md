# Spec

> Owner: Forge (Build PM). Full detail lives in issue #1; this file records what was built.

## Goal
**Store SDS Manager**: a web app to search, store and produce Safety Data Sheets (SDS) for the chemicals used in store operations. Crew find a chemical fast on a phone, and managers print a single SDS or a full, inspection-ready store SDS binder for health and OSHA inspectors.

## Users
| User | Access | Needs |
| --- | --- | --- |
| Store crew | Open read through the store link or a QR code, no login | Find a chemical in seconds on a phone, see hazards, open or print its SDS |
| Inspectors | Open read, no login | Download or print the full store SDS binder |
| THB editors (managers, ops) | Google sign-in with a `@teamhoneybadger.com` account | Upload SDS PDFs, find SDS on the web, edit details, archive chemicals, manage the chemical list, print the QR poster |

Devices: phone first (390px, often from a QR scan), also desktop (1280px).

## Pages and features
| ID | Feature | Behavior | Priority | Phase |
| --- | --- | --- | --- | --- |
| P-1 | Home / search | Big search bar front and center. Instant search as you type over product name, synonyms, manufacturer, category and location. Category filter chips. Results as bold cards: product name, manufacturer, category/location, signal word badge, GHS pictogram icons. Active chemicals only. Empty state and "no results" state with a clear message. | Must | 1 |
| P-2 | Chemical page | Mobile-friendly summary card: product name, manufacturer, revision date, category, location, signal word (DANGER / WARNING), GHS pictograms with names, hazard statements, first aid, emergency phone, PPE if known. One-tap **Open PDF** and **Print**. Embedded PDF preview on desktop; on phones a large Open PDF button (mobile browsers often will not embed PDFs). Link to download the PDF. | Must | 1 |
| P-3 | Single SDS PDF | `/api/chemicals/[id]/pdf` serves the stored PDF inline (`application/pdf`, safe file name), so the browser's own viewer and print work. | Must | 1 |
| P-4 | Full store binder PDF | `/api/binder` builds one PDF with pdf-lib: cover page (title "Safety Data Sheet Binder", store/site name from settings, generated date, chemical count, emergency numbers), alphabetized table of contents (product name, manufacturer, revision date, category/location, page number), then every active chemical's full SDS in the same order. Page numbers in the TOC point at the real pages. Downloadable and printable without login. | Must | 1 |
| P-5 | Binder page | `/binder`: explains the binder, shows the chemical count, Download and Print buttons. | Must | 1 |
| P-6 | Storage adapter | One module (`lib/storage`) with Vercel Blob and local/sample implementations. See ADR-0004. | Must | 1 |
| P-7 | Sample library | Bundled generic sample chemicals with generated sample SDS PDFs, used when nothing is stored yet and always in tests and CI. Clearly marked "SAMPLE". | Must | 1 |
| P-8 | Editor sign-in | Google Identity Services ID token, verified on the server (`aud`, `iss`, `exp`, `hd === "teamhoneybadger.com"`, `email_verified`). Read pages never require sign-in. See ADR-0006. | Must | 2 |
| P-9 | Upload SDS PDF | Editors upload a PDF (size and magic-byte check). Text is extracted server-side with pdfjs-dist and product name, manufacturer, revision date, signal word, pictograms, hazard statements and emergency phone are suggested; the editor reviews and edits before saving. Suggestions read only the relevant SDS section (Section 1 for name, manufacturer; Section 2 for pictograms and hazard statements) and leave a field empty when unsure. When a sheet draws pictograms only as images, they are suggested from the Section 2 GHS classification (ADR-0013). | Must | 2 |
| P-10 | Edit and archive | Editors edit metadata; archive hides a chemical from search and binder without deleting the PDF; restore brings it back. Change log (who, when, what) kept in the catalog. | Must | 2 |
| P-11 | Web SDS lookup | Editors search by product name; the server queries DuckDuckGo Lite and lists candidate SDS links. Editors can also paste a manufacturer PDF URL. The server fetches it with SSRF guards, checks it is a PDF, extracts suggestions, shows a preview, and saves on confirm. See ADR-0007. | Must | 3 |
| P-12 | QR code and poster | QR code for the store link, shown in a modal and on a printable poster page (`/qr`) for the chemical cabinet or office wall. | Must | 3 |
| P-14 | Public search and add | (Issue #13) Anyone with the link can search stored sheets first, then search online (same DuckDuckGo Lite lookup), add a found sheet, or upload a PDF, with no sign-in (`POST /api/public/lookup`, `POST /api/public/add`). Add-only: nothing public can edit, replace, archive, restore, delete or change settings. A PDF whose SHA-256 is already stored is not added again. Same safe fetch rules, PDF check and 4 MiB limit as the editor. Auto-fill (including NFPA and HMIS ratings) is saved as read; category is "Other" and location empty until an editor sets them. `/editor` keeps the Google sign-in and is linked from no public page. See ADR-0015. (Issue #18) Each online result title links to the result in a new tab. A result that is not a direct PDF (by URL or title) shows a notice that it will not be saved unless a PDF is uploaded and has no Add button; see ADR-0017. | Must | 4 |
| P-13 | Settings | Editors set the binder site name and emergency numbers shown on the cover and cards. | Should | 3 |

## Design direction
Bold industrial safety look: near-black and white base, safety yellow (#FFD500) and safety orange accents, heavy condensed-feeling headings, thick borders, big touch targets (at least 44px). Signal words as badges with text (DANGER red, WARNING amber), never color alone. GHS pictograms use the official UN GHS artwork (white background, red diamond, black symbol; files in `public/pictograms/`, ADR-0016), each with a text label or accessible name. Search bar large and first on the page. WCAG 2.2 AA contrast, visible focus, one h1 per page, no horizontal scroll at 360px.

## Data
Catalog layout in storage: `catalog.json` plus `pdfs/<pdfKey>` objects. Catalog: one JSON document (versioned) listing chemicals and settings. Each chemical: `id`, `name`, `synonyms[]`, `manufacturer`, `revisionDate`, `category`, `location`, `signalWord` (`DANGER` | `WARNING` | `NONE` | null), `pictograms[]` (GHS codes), `hazardStatements[]`, `firstAid`, `emergencyPhone`, `ppe`, optional `ratings` (NFPA and HMIS III, as sold; see ADR-0014), `pdfKey`, `pdfSha256`, `source` (`sample` | `upload` | `web`), `sourceUrl`, `status` (`active` | `archived`), `createdAt`, `updatedAt`, `updatedBy`. PDFs are stored as separate objects.

Stored through `lib/storage` only:
- **Vercel Blob** (private store) when `BLOB_READ_WRITE_TOKEN` is set (Vercel production and preview).
- **Local filesystem** (`.data/`, gitignored) when no token is set and the disk is writable (local dev).
- **Bundled samples** (read-only) otherwise, including CI and Playwright.

Reads are open to anyone with the link. Public users can only add (`/api/public/*`, ADR-0015). All other writes only through editor API routes that verify the THB Google ID token. No personal data beyond the editor's email in the change log.

## Integrations
- Google Identity Services (Phase 2): `NEXT_PUBLIC_GOOGLE_CLIENT_ID`. Script loaded on demand on the editor page only. CSP allows `accounts.google.com` like food-recon.
- Vercel Blob (Phase 2 for writes; adapter read path in Phase 1): `BLOB_READ_WRITE_TOKEN`.
- DuckDuckGo Lite search and manufacturer sites (Phase 3): server-side only, editor-only, no API key. Imports go through the SSRF-safe fetcher (`lib/safe-fetch.ts`, ADR-0011). QR codes are generated locally (`qrcode`); the store URL is the site's own origin.
- Test-only editor auth: `SDS_E2E_AUTH=1`, ignored on Vercel.

## Out of scope
Per-store catalogs (v1 is one shared library and binder), editing PDF contents, translations, chemical inventory counts, accounts other than THB Google, analytics, notifications.

## Built so far
- **Phase 1 (AC-1 to AC-14):** P-1 to P-7. Pages `/`, `/chemicals/[id]`, `/binder`; routes `/api/chemicals/[id]/pdf` and `/api/binder` (add `?download=1` to download instead of view). Search runs in the browser over the active catalog. Print uses a hidden same-origin frame. Samples live in `data/samples/` (8 generic chemicals). A chemical whose PDF is missing is left out of the binder so TOC page numbers stay correct.
