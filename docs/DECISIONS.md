# Decision log

ADR style. Add newest at the top. Every new dependency needs an entry.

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
