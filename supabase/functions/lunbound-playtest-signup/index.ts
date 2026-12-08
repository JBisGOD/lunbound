const allowedOrigin = /* PLAYTEST_ORIGIN */ "";
const inviteDigest = /* PLAYTEST_INVITE_SHA256 */ "";
const projectUrl = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const usernamePattern = /^[a-z0-9][a-z0-9_-]{2,23}$/;

function json(data: Record<string, string>, status: number) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": allowedOrigin,
      "Cache-Control": "no-store",
      "Vary": "Origin",
    },
  });
}

async function validInvite(code: string | null) {
  if (!inviteDigest || !code || !/^[A-Za-z0-9_-]{32}$/.test(code)) return false;
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code)));
  let mismatch = 0;
  for (let index = 0; index < bytes.length; index++) {
    mismatch |= bytes[index] ^ parseInt(inviteDigest.slice(index * 2, index * 2 + 2), 16);
  }
  return mismatch === 0;
}

Deno.serve(async (request) => {
  if (!allowedOrigin || request.headers.get("Origin") !== allowedOrigin) {
    return json({ error: "origin_denied" }, 403);
  }
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": allowedOrigin,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "apikey, content-type, x-lunbound-invite",
        "Vary": "Origin",
      },
    });
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!await validInvite(request.headers.get("x-lunbound-invite"))) return json({ error: "invite_required" }, 403);
  if (!projectUrl || !serviceKey) return json({ error: "signup_unavailable" }, 503);

  let username;
  let password;
  try {
    const body = await request.text();
    if (body.length > 2048) return json({ error: "invalid_details" }, 400);
    const input = JSON.parse(body);
    username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
    password = input.password;
  } catch {
    return json({ error: "invalid_details" }, 400);
  }
  if (!usernamePattern.test(username) || typeof password !== "string" ||
      password.length < 8 || new TextEncoder().encode(password).length > 72) {
    return json({ error: "invalid_details" }, 400);
  }

  // This address identifies an account inside Supabase. Signup never sends mail to it.
  const email = `lunbound-playtest+${username}@example.com`;
  try {
    const response = await fetch(projectUrl + "/auth/v1/admin/users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": serviceKey,
        "Authorization": "Bearer " + serviceKey,
      },
      body: JSON.stringify({ email, password, email_confirm: true, app_metadata: {lunbound_playtest: true} }),
    });
    if (response.ok) return json({ status: "created" }, 201);
    const result = await response.json();
    if (["email_exists", "user_already_exists"].includes(result.error_code ?? result.code)) {
      return json({ error: "username_taken" }, 409);
    }
    if (response.status === 429) return json({ error: "try_again_later" }, 429);
  } catch {
    return json({ error: "signup_unavailable" }, 503);
  }
  return json({ error: "signup_unavailable" }, 503);
});
