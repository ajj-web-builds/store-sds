import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

export const EDITOR_DOMAIN = "teamhoneybadger.com";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
/** Header used only by the test-only editor auth (AC-16). */
export const E2E_HEADER = "x-sds-e2e-editor";

type Env = Record<string, string | undefined>;

export class AuthError extends Error {
  constructor(
    readonly status: 401 | 403,
    message: string,
  ) {
    super(message);
  }
}

/** AC-16: test auth only when SDS_E2E_AUTH=1 and not running on Vercel in any form. */
export function isE2EAuthEnabled(env: Env = process.env): boolean {
  return env.SDS_E2E_AUTH === "1" && !env.VERCEL && !env.VERCEL_ENV;
}

let googleKeys: JWTVerifyGetKey | null = null;
function defaultKeys(): JWTVerifyGetKey {
  googleKeys ??= createRemoteJWKSet(new URL(GOOGLE_JWKS_URL));
  return googleKeys;
}

/** Verifies a Google ID token and returns the editor's email (AC-15). */
export async function verifyGoogleToken(
  token: string,
  opts: { clientId?: string; keys?: JWTVerifyGetKey } = {},
): Promise<string> {
  const clientId = opts.clientId ?? process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  if (!clientId) throw new AuthError(401, "Editor sign-in is not configured.");
  let payload;
  try {
    ({ payload } = await jwtVerify(token, opts.keys ?? defaultKeys(), {
      audience: clientId,
      issuer: GOOGLE_ISSUERS,
    }));
  } catch {
    throw new AuthError(401, "Your sign-in is not valid or has expired. Please sign in again.");
  }
  const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
  if (payload.email_verified !== true || !email) {
    throw new AuthError(403, "Your Google email is not verified.");
  }
  if (payload.hd !== EDITOR_DOMAIN || !email.endsWith(`@${EDITOR_DOMAIN}`)) {
    throw new AuthError(403, `Only @${EDITOR_DOMAIN} accounts can edit.`);
  }
  return email;
}

/** Returns the editor email for a request, or throws AuthError (401/403). Used by every write route. */
export async function requireEditor(
  request: Request,
  opts: { env?: Env; keys?: JWTVerifyGetKey; clientId?: string } = {},
): Promise<string> {
  const env = opts.env ?? process.env;
  if (isE2EAuthEnabled(env)) {
    const fake = request.headers.get(E2E_HEADER)?.trim().toLowerCase();
    if (fake && /^[^\s@]+@teamhoneybadger\.com$/.test(fake)) return fake;
  }
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) throw new AuthError(401, "Please sign in with your Team Honey Badger Google account.");
  return verifyGoogleToken(match[1], { keys: opts.keys, clientId: opts.clientId ?? env.NEXT_PUBLIC_GOOGLE_CLIENT_ID });
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export type RouteCtx = { params: Promise<Record<string, string>> };

/** Wraps a write handler in editor auth; failures become JSON 401/403 (AC-15, AC-17). */
export function withEditor(handler: (request: Request, email: string, ctx: RouteCtx) => Promise<Response>) {
  return async (request: Request, ctx: RouteCtx): Promise<Response> => {
    let email: string;
    try {
      email = await requireEditor(request);
    } catch (e) {
      if (e instanceof AuthError) return json({ error: e.message }, e.status);
      throw e;
    }
    return handler(request, email, ctx);
  };
}
