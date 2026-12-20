# Decision log

ADR style. Add newest at the top. Every new dependency needs an entry.

## ADR-0017: Online web-page results are viewable, not addable
- **Date:** 2026-12-20
- **Status:** Accepted
- **Context:** Anthony wants web-page search results viewable with a notice that they are not saved without a PDF upload. Add failed for HTML pages.
- **Decision:** Result titles link out (`target=_blank`, `rel=noopener noreferrer`). Results the existing `likelyPdf` check does not flag show the notice and no Add button; the server fetch rules are unchanged.
- **Consequences:** A PDF served from a URL without a `.pdf` ending or `[PDF]` title can be opened, saved and uploaded instead of added directly.

## ADR-0016: Official GHS pictogram SVG files
- **Date:** 2026-12-20
- **Status:** Accepted
- **Context:** The hand-drawn glyphs in `components/Pictogram.tsx` did not match the pictograms printed on SDS sheets (issue #15).
- **Decision:** Ship the standard UN GHS pictograms GHS01 to GHS09 as static SVG files in `public/pictograms/ghsNN.svg` (taken from the Wikimedia Commons `GHS-pictogram-*` files, which reproduce the UN artwork), shown with a plain `<img>`. No new npm dependency. Labels, accessible names and pictogram selection are unchanged. The editor pictogram checkboxes now also show the symbol (decorative, the label text names it).
- **Consequences:** CSP `img-src 'self'` already allows them. To update artwork, replace the file with the same name.

## ADR-0015: Public add-only routes next to the editor sign-in
- **Date:** 2026-12-20
- **Status:** Accepted
- **Context:** Anthony wants every store user to search online and add a sheet or upload a PDF without signing in, while edit, archive, restore, delete and settings stay behind the THB Google sign-in, and `/editor` stays unlinked.
- **Decision:** New routes `POST /api/public/lookup` and `POST /api/public/add` (JSON `{url}` or multipart `file`). They export only POST, so nothing public can edit or delete. A public add is one step: fetch (safe fetch) or read the PDF, check type and 4 MiB, skip it if its SHA-256 is already stored, auto-fill (ratings included), save as category "Other", logged as `public`. Version conflicts retry up to 3 times. No new dependencies.
- **Consequences:** Anonymous writes are possible, so a bad actor could add junk sheets or fill storage. Editors can archive junk. There is no rate limit yet; add one (for example Vercel Firewall rules on `/api/public/*`) if abuse appears. Public adds never overwrite or remove anything.

## ADR-0014: NFPA and HMIS ratings on a chemical
- **Date:** 2026-12-20
- **Status:** Accepted (approved by Anthony Jimenez on 2026-12-20, issue #12)
- **Context:** Many sheets print an NFPA diamond and an HMIS III chart, usually in Section 16, sometimes with use-dilution ratings after the as-sold ones, as words instead of numbers, or not at all.
- **Decision:** Add an optional `ratings` object to a chemical: `nfpa` (`health`, `flammability`, `instability`, `special`) and `hmis` (`health`, `flammability`, `physical`, `ppe`). Every value is a string kept as written (`2*`, `OX`, `None`); `""` means not listed. Existing records are not migrated: they have no `ratings` key and read as all empty, and `parseCatalog` only keeps the key when the record has it. Extraction reads only the text after an HMIS or NFPA label, uses the as-sold part when use-dilution ratings follow, and leaves a value empty when unsure. Ratings show on the chemical page only; the binder PDF is unchanged. No new dependencies.
- **Consequences:** The editor sees empty ratings on old records and can fill them in. Image-only sheets suggest nothing.

## ADR-0013: Suggest pictograms from the Section 2 classification
- **Date:** 2026-12-20
- **Status:** Accepted (requirement from Anthony, PR #11)
- **Context:** Most real SDS sheets draw pictograms only as images, so text extraction found none. Section 2 does state the GHS classification in text. OSHA's HCS pictogram quick card (OSHA 3491-08R, 2024) says the classification decides the pictogram and each pictogram appears once.
- **Decision:** `lib/extract.ts` first uses what the sheet prints in Section 2 (GHS codes, or pictogram label words, including "None"). Only when Section 2 prints no pictograms does it derive them from class names and categories in Section 2 (hazard statement and precaution text excluded). Precedence: skull drops the acute-toxicity exclamation mark; whenever the corrosion pictogram is suggested, including from corrosive to metals alone, the skin/eye irritation exclamation mark is dropped (OSHA HCS Appendix C.2.1.3); health hazard from respiratory sensitization drops the skin-sensitization and irritation exclamation marks. Exclamation marks for other hazards (acute toxicity 4, skin sensitization, narcotic effects) stay unless another rule drops them. Eye irritation 2B, flammable liquids 4, acute toxicity 5 and aquatic chronic 3 get none. Self-reactives and organic peroxides without a printed type get the flame only. The combined "respiratory or skin sensitization" heading is treated as skin sensitization. A class with no category is only used where the class name alone decides (skin or eye irritation, serious eye damage, skin sensitization, corrosive to metals, oxidizing liquids/solids, gases under pressure). "Not classified" answers, "not hazardous" text and missing classification give none. Suggestions stay editable before saving.
- **Consequences:** No new dependencies. Wrong guesses are possible on unusual wording, so the editor review step stays. Words outside Section 2 are never used.

## ADR-0012: Navy + 16-section color wheel theme
- **Date:** 2026-12-20
- **Status:** Proposed (preview on branch `sds-theme`, awaiting Anthony's approval)
- **Context:** Issue #6 asks for a more enjoyable, phone-first look based on a 16-wedge SDS section color wheel on navy.
- **Decision:** Palette defined once in `lib/theme.ts` (also used by the binder PDF); navy page background, white content cards with dark text, wheel colors for category chips and card edges (assigned from the vivid wedges only, never gray, with fixed colors for the sample categories and a deterministic hash for others), light wedges use `#0B1B3A` text and dark wedges white. Caution stripes and the binder icon are CSS/inline SVG. No new dependencies, fonts or images. A decorative wheel SVG was not added (D-AC-8): the PDF cover wheel strip serves as the legend. Wheel colors were muted by ~10% saturation (HSL, hue and lightness kept) at Anthony's request; text-color choice re-verified at 4.5:1 or better on every wedge. Navy, the caution stripe and binder yellow `#FFD500` are unchanged.
- **Consequences:** Hazard meaning stays in text (DANGER/WARNING badges), never color alone. Changing the palette means editing `lib/theme.ts` only.

## ADR-0011: Phase 3 web import, lookup and QR codes
- **Date:** 2026-12-19
- **Status:** Accepted
- **Context:** Editors need to find an SDS on the web and import it, and the store needs a scannable link, without sending data to third-party services or opening server-side request forgery (SSRF) holes.
- **Decision:** (1) `qrcode` (already installed) renders the QR as inline SVG on the server; no QR web service, so CSP is unchanged. (2) URL import goes through `lib/safe-fetch.ts`: HTTPS only, no credentials, DNS resolved with `all: true` and every address checked against private, loopback, link-local, metadata, multicast and reserved IPv4 and IPv6 ranges (IPv4-mapped, NAT64 and 6to4 are unwrapped to IPv4), manual redirects re-validated per hop (max 3), 15 s overall timeout, 4 MB cap, `%PDF-` check. Editor auth is required. (3) Web lookup posts to `https://lite.duckduckgo.com/lite/` with a descriptive User-Agent, server-side, editor-only; a bot challenge, error or empty page becomes an "unavailable" status and the UI falls back to paste-a-URL and an "Open web search" link. No new dependency. (4) Binder settings (`siteName`, `emergencyNumbers`) live in the catalog and use the same version check and change log as chemicals.
- **Consequences:** Known limit: Node `fetch` resolves DNS again after our check, so a hostile DNS server could in theory answer differently the second time (DNS rebinding). The route is editor-only and cannot read the response except as a validated PDF, which lowers the risk; pinning the resolved IP needs a custom dispatcher and is a possible follow-up. The QR poster uses the request host (sanitized) as the store URL, so it matches whichever domain the editor opens it from.

## ADR-0010: Phase 2 dependencies and write-path choices
- **Date:** 2026-12-19
- **Status:** Accepted
- **Context:** Phase 2 needs server-side Google ID token verification, PDF text extraction and safe writes (AC-15 to AC-22).
- **Decision:** Add `jose` (JWKS signature, `aud`, `iss`, `exp` checks via `createRemoteJWKSet`; small, no native code) and `pdfjs-dist` (loaded from `pdfjs-dist/legacy/build/pdf.mjs`, first 8 pages only, 15 s timeout, never throws; kept external to the bundle and traced for the upload route). `qrcode` and `@types/qrcode` are installed for Phase 3 and unused until then. Catalog writes use an integer `version` check (read, compare, write; serialized per process for local files). Vercel Blob has no atomic compare-and-set in our usage, so the Blob check narrows the lost-update window but cannot close it fully; acceptable for a handful of editors. `SDS_DATA_DIR` optionally moves the local data folder (used by Playwright so tests never touch `.data/`). Test-only editor auth (`SDS_E2E_AUTH=1`, header `x-sds-e2e-editor`) is read only when neither `VERCEL` nor `VERCEL_ENV` is set.
- **Consequences:** The Google client ID is public by design; no secret is stored. Extraction is best-effort, so editors always review the suggestions before saving. Uploaded PDFs are stored when uploaded; an upload that is never saved leaves an unlisted PDF in storage.

## ADR-0009: CSP allows inline scripts and styles for Next.js
- **Date:** 2026-12-19
- **Status:** Accepted
- **Context:** AC-12 requires `default-src 'self'` and no third-party origins. Next.js App Router emits inline bootstrap scripts, and a nonce-based CSP would force every page to be dynamic and complicates caching.
- **Decision:** `script-src 'self' 'unsafe-inline'` and `style-src 'self' 'unsafe-inline'`; `'unsafe-eval'` and websockets only in dev. `object-src 'none'`, `frame-src 'self'` (PDF preview and print frame), `frame-ancestors 'self'`. Phase 2 adds only Google sign-in origins on the editor page.
- **Consequences:** No remote origins are allowed. Moving to nonces later is possible if needed.

## ADR-0008: Phase 1 dependencies
- **Date:** 2026-12-19
- **Status:** Accepted
- **Context:** Phase 1 needs PDF building and merging, a Blob read path, and automated accessibility checks.
- **Decision:** `pdf-lib` (runtime): builds the sample SDS PDFs, the binder cover and TOC, and merges SDS (ADR-0005). `@vercel/blob` (runtime): official Vercel client, used only in `lib/storage/blob.ts` for the private Blob store (ADR-0004). `@axe-core/playwright` (dev only): runs axe in e2e tests for AC-11. `npm audit --audit-level=high` passes.
- **Consequences:** `@vercel/blob` is imported only by the Blob adapter, so CI and local runs never use it without a token. Sample PDFs are generated by `npm run samples` and committed under `data/samples/`.

## ADR-0007: Web SDS lookup = best-effort DuckDuckGo Lite search + paste-a-URL import
- **Date:** 2026-12-19
- **Status:** Accepted
- **Context:** Editors want to find manufacturer SDS PDFs on the web without a paid search API. Tested from our box on 2026-12-19: DuckDuckGo HTML and Lite answered 200 with 10 results for SDS queries (including direct manufacturer PDF links from Clorox, Ecolab `assets.pim.ecolab.com` and P&G Professional `istudio.pgpro.com`), but often answered 202 with a bot challenge on repeated requests. Bing returned unrelated results for the query, Brave 429, Mojeek and Startpage captchas, Google a challenge, Qwant 403. The Ecolab SDS search page returned 403 to scripted requests. Direct PDF downloads from manufacturer hosts worked and some SDS links do not end in ".pdf" but return `application/pdf`.
- **Decision:** Lookup is best-effort: the server queries `https://lite.duckduckgo.com/lite/` with a descriptive User-Agent, parses result links (decode the `uddg` redirect parameter), and ranks likely PDFs first. When it gets a challenge, an error or no results, the UI says web search is unavailable right now and offers paste-a-URL plus a normal link that opens a web search in the editor's own browser. Paste-a-URL is the reliable path and must always work. Both paths end in the same guarded fetch and validation: HTTPS only, block private/loopback/link-local/metadata IPs after DNS resolution (and on every redirect), size cap, timeout, and `%PDF-` magic bytes instead of trusting the extension or content type. Lookup and import are editor-only.
- **Consequences:** No API key or paid service. Search quality depends on a third-party page and may break; the URL path keeps the feature usable. Tests mock `fetch`; CI never calls the web.

## ADR-0006: Editor auth with Google ID tokens verified on the server
- **Date:** 2026-12-19
- **Status:** Accepted
- **Context:** Anyone may read SDS through the store link or QR, but only THB staff may change the library. food-recon already uses Google Identity Services in the browser with a public client ID and no client secret.
- **Decision:** The editor page uses Google Identity Services to get an ID token (Sign in with Google). The browser sends it as `Authorization: Bearer <id token>` on write requests. The server verifies it (for example with `jose` and Google's JWKS, or `google-auth-library`): signature, `aud` equals `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `iss` is `accounts.google.com` or `https://accounts.google.com`, not expired, `hd === "teamhoneybadger.com"`, `email_verified === true`. No client secret, no refresh tokens, nothing stored beyond the editor email in the change log. A test-only editor sign-in exists only when `SDS_E2E_AUTH=1` and neither `VERCEL` nor `VERCEL_ENV` is set, so no Vercel deployment can enable it.
- **Consequences:** Every new preview alias must be added to the OAuth client's Authorized JavaScript origins before it is shared. One new dependency for JWT verification is allowed with this ADR as its reason.

## ADR-0005: PDF generation and text extraction libraries
- **Date:** 2026-12-19
- **Status:** Accepted
- **Context:** The binder merges a generated cover and TOC with many SDS PDFs. Upload and import need text from PDFs to suggest metadata.
- **Decision:** `pdf-lib` builds the cover and TOC and merges PDFs (already proven in food-recon). `pdfjs-dist` extracts text on the server for metadata suggestions (Phase 2). QR codes (Phase 3) use a small maintained library such as `qrcode`, rendered locally as SVG; record it here when added.
- **Consequences:** Two PDF libraries with clear roles. Heavy libraries load only in the routes that need them.

## ADR-0004: One storage adapter: Vercel Blob, local files, or bundled samples
- **Date:** 2026-12-19
- **Status:** Accepted
- **Context:** PDFs and the catalog must persist in production, but local dev, Playwright and CI must work with zero external services. Vercel Blob is available on all plans; Hobby includes 1 GB storage, 10,000 simple and 2,000 advanced operations a month, and pauses Blob for 30 days if a limit is exceeded. Vercel Functions accept request bodies up to 4.5 MB.
- **Decision:** All reads and writes go through `lib/storage` (`getCatalog`, `saveCatalog`, `getPdf`, `putPdf`, ...). Selection: `BLOB_READ_WRITE_TOKEN` set -> Vercel Blob, using a **private** store accessed only through app routes; else writable local disk -> `.data/` (gitignored); else the bundled read-only samples. On Vercel without Blob, writes return a clear error. Catalog writes use a version/ETag check so two editors cannot silently overwrite each other. Server uploads are capped at 4 MB.
- **Consequences:** CI and local QA need no tokens. Serving PDFs through app routes keeps the store private and lets responses set safe headers. Blob store creation and the token are set up by Forge at deploy time, only after Anthony approves.

## ADR-0003: Give the Claude workflow write permissions
- **Date:** 2026-12-14
- **Status:** Accepted
- **Context:** In the first todo-pilot run, @claude built the change but its push failed with 403 because the workflow token was read-only.
- **Decision:** The Claude job gets contents, pull-requests and issues write so the builder can push branches and open PRs. It still runs only for OWNER, MEMBER or COLLABORATOR mentions, and merging stays human-only (Forge reviews, Anthony approves go-live).
- **Consequences:** Builders can push branches but are still barred from pushing to or merging main by AGENTS.md and process.

## ADR-0002: Run the gitleaks binary instead of the gitleaks action
- **Date:** 2026-12-14
- **Status:** Accepted
- **Context:** gitleaks/gitleaks-action requires a paid license on organization repos.
- **Decision:** CI downloads the pinned open-source gitleaks binary and scans full history.
- **Consequences:** Update the pinned version in .github/workflows/ci.yml when Dependabot-style bumps are needed.

## ADR-0001: Starter stack
- **Date:** 2026-12-14
- **Status:** Accepted
- **Context:** Needs one stack that Claude Code, Codex and Vercel all handle well.
- **Decision:** Next.js App Router, TypeScript strict, Tailwind, npm, Vitest, Playwright, Lighthouse CI.
- **Consequences:** Add new dependencies only with a recorded reason.
