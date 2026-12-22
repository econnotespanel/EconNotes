import { createClient } from "npm:@supabase/supabase-js@2";
import { createPrivateKey } from "node:crypto";
import { SignJWT, importPKCS8 } from "npm:jose@5.10.0";
import {
  enforceRateLimit,
  getAuthenticatedUser,
  isTrustedOrigin,
  jsonResponse,
  preflightResponse,
  RequestError,
} from "../_shared/request-security.ts";

const appId = Deno.env.get("ONESIGNAL_APP_ID")?.trim() || "ce5179d9-cf07-4115-b29a-a7d73713818d";

// Import the Identity Verification key once per worker. Never log key material or parsing errors.
async function loadSigningKey() {
  const pem = Deno.env
    .get("ONESIGNAL_IDENTITY_VERIFICATION_SECRET_KEY")
    ?.trim()
    .replace(/(?:\\r)?\\n|\r\n?/g, "\n");
  if (!pem) return null;
  const pkcs8 = pem.startsWith("-----BEGIN EC PRIVATE KEY-----")
    ? createPrivateKey(pem).export({ format: "pem", type: "pkcs8" }).toString()
    : pem;
  return importPKCS8(pkcs8, "ES256");
}

const key = await loadSigningKey().catch(() => null);
if (key) console.info("push-identity: ES256 signer ready");
else console.error("push-identity: signer unavailable");

// A user's external ID is exclusively derived from their verified Supabase session.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflightResponse(req);
  if (!isTrustedOrigin(req.headers.get("origin"))) return jsonResponse(req, { error: "origin" }, 403);
  if (req.method !== "POST") return jsonResponse(req, { error: "method" }, 405);
  try {
    const user = await getAuthenticatedUser(req);
    if (!user?.id) return jsonResponse(req, { error: "session" }, 401);
    if (!key) return jsonResponse(req, { error: "identity_not_configured" }, 503);
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return jsonResponse(req, { error: "unavailable" }, 503);
    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await enforceRateLimit(admin, "push_identity:" + user.id, 30, 600);

    const jwt = await new SignJWT({ identity: { external_id: user.id } })
      .setProtectedHeader({ alg: "ES256", typ: "JWT" })
      .setIssuer(appId)
      .setIssuedAt()
      .setExpirationTime("30m")
      .sign(key);
    return jsonResponse(req, { externalId: user.id, appId, jwt });
  } catch (error) {
    if (error instanceof RequestError) return jsonResponse(req, { error: "rate_limit" }, error.status);
    return jsonResponse(req, { error: "identity_unavailable" }, 503);
  }
});
