import { exportJWK, generateKeyPair, SignJWT, createLocalJWKSet } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { AuthError, E2E_HEADER, isE2EAuthEnabled, requireEditor, verifyGoogleToken } from "@/lib/auth";

const CLIENT = "test-client.apps.googleusercontent.com";
let privateKey: CryptoKey;
let keys: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), alg: "RS256", use: "sig" }] });
});

async function token(claims: Record<string, unknown> = {}, opts: { aud?: string; iss?: string; exp?: string } = {}) {
  return new SignJWT({ email: "ed@teamhoneybadger.com", email_verified: true, hd: "teamhoneybadger.com", ...claims })
    .setProtectedHeader({ alg: "RS256" })
    .setAudience(opts.aud ?? CLIENT)
    .setIssuer(opts.iss ?? "https://accounts.google.com")
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? "1h")
    .sign(privateKey);
}

const status = async (p: Promise<unknown>) => p.then(() => 200, (e: unknown) => (e instanceof AuthError ? e.status : 0));

describe("editor auth", () => {
  it("AC-15: accepts a valid THB Google token", async () => {
    expect(await verifyGoogleToken(await token(), { clientId: CLIENT, keys })).toBe("ed@teamhoneybadger.com");
  });

  it("AC-15: rejects wrong audience, issuer, expired and garbage tokens with 401", async () => {
    expect(await status(verifyGoogleToken(await token({}, { aud: "other" }), { clientId: CLIENT, keys }))).toBe(401);
    expect(await status(verifyGoogleToken(await token({}, { iss: "https://evil.example" }), { clientId: CLIENT, keys }))).toBe(401);
    expect(await status(verifyGoogleToken(await token({}, { exp: "-1h" }), { clientId: CLIENT, keys }))).toBe(401);
    expect(await status(verifyGoogleToken("not.a.token", { clientId: CLIENT, keys }))).toBe(401);
  });

  it("AC-15: rejects other domains and unverified emails with 403", async () => {
    const other = await token({ email: "x@gmail.com", hd: undefined });
    expect(await status(verifyGoogleToken(other, { clientId: CLIENT, keys }))).toBe(403);
    const wrongHd = await token({ hd: "example.com" });
    expect(await status(verifyGoogleToken(wrongHd, { clientId: CLIENT, keys }))).toBe(403);
    const unverified = await token({ email_verified: false });
    expect(await status(verifyGoogleToken(unverified, { clientId: CLIENT, keys }))).toBe(403);
  });

  it("AC-15: a request with no token gets 401", async () => {
    expect(await status(requireEditor(new Request("http://x/api/editor"), { env: {}, keys, clientId: CLIENT }))).toBe(401);
  });

  it("AC-16: test auth works only with SDS_E2E_AUTH=1 and no Vercel variables", async () => {
    expect(isE2EAuthEnabled({ SDS_E2E_AUTH: "1" })).toBe(true);
    expect(isE2EAuthEnabled({})).toBe(false);
    expect(isE2EAuthEnabled({ SDS_E2E_AUTH: "true" })).toBe(false);
    expect(isE2EAuthEnabled({ SDS_E2E_AUTH: "1", VERCEL: "1" })).toBe(false);
    expect(isE2EAuthEnabled({ SDS_E2E_AUTH: "1", VERCEL_ENV: "preview" })).toBe(false);
    const req = () => new Request("http://x", { headers: { [E2E_HEADER]: "qa@teamhoneybadger.com" } });
    expect(await requireEditor(req(), { env: { SDS_E2E_AUTH: "1" }, keys, clientId: CLIENT })).toBe("qa@teamhoneybadger.com");
    expect(await status(requireEditor(req(), { env: {}, keys, clientId: CLIENT }))).toBe(401);
    expect(await status(requireEditor(req(), { env: { SDS_E2E_AUTH: "1", VERCEL: "1" }, keys, clientId: CLIENT }))).toBe(401);
    const bad = new Request("http://x", { headers: { [E2E_HEADER]: "qa@gmail.com" } });
    expect(await status(requireEditor(bad, { env: { SDS_E2E_AUTH: "1" }, keys, clientId: CLIENT }))).toBe(401);
  });
});
