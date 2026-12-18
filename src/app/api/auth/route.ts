import { config, rest, serviceFetch, sha256, jsonError } from "@/server/supabase-rest";

export const runtime = "nodejs";

export async function GET() {
  try {
    config();
    return Response.json({ configured: true });
  } catch {
    return Response.json({ configured: false });
  }
}

export async function POST(request: Request) {
  try {
    const { url, anonKey } = config();
    const body = await request.json();
    const mode = body?.mode === "admin" ? "admin" : "participant";
    const password = String(body?.password ?? "");
    if (password.length < 8 || password.length > 72) return Response.json({ error: "Use a password between 8 and 72 characters." }, { status: 400 });

    const identity = mode === "admin" ? String(body?.identifier ?? "").trim().toLowerCase() : String(body?.identifier ?? "").trim().toUpperCase();
    if (!identity) return Response.json({ error: mode === "admin" ? "Enter your organiser email." : "Enter your participant access code." }, { status: 400 });
    const attemptKey = sha256(`${mode}:${identity}`);
    try {
      const allowed = await serviceFetch<boolean>("/rest/v1/rpc/allow_santa_login", { method: "POST", body: JSON.stringify({ p_key_hash: attemptKey }) });
      if (allowed === false) return Response.json({ error: "Too many attempts. Please wait 15 minutes before trying again." }, { status: 429 });
    } catch (rateError) {
      // Fail closed when the rate-limit function has not been installed.
      return Response.json({ error: "The login protection function is missing. Apply supabase/schema.sql before logging in." }, { status: 503 });
    }

    let email = identity;
    if (mode === "participant") {
      const codeHash = sha256(identity);
      const invites = await rest<any[]>(`participant_invites?code_hash=eq.${encodeURIComponent(codeHash)}&select=id,event_id,participant_id,login_email,expires_at,redeemed_at&limit=1`);
      const invite = invites[0];
      if (!invite) return Response.json({ error: "That participant access code was not found." }, { status: 401 });
      if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) return Response.json({ error: "This invite has expired. Ask the organiser for a new code." }, { status: 401 });
      if (!invite.login_email) return Response.json({ error: "This invite is missing its login email. Ask the organiser to reissue it." }, { status: 500 });
      email = invite.login_email;
      const people = await rest<any[]>(`participants?id=eq.${encodeURIComponent(invite.participant_id)}&select=id,event_id,auth_user_id&limit=1`);
      const person = people[0];
      if (!person) return Response.json({ error: "Participant record not found." }, { status: 404 });

      if (!person.auth_user_id) {
        const confirmPassword = String(body?.confirmPassword ?? "");
        if (!confirmPassword || confirmPassword !== password) {
          return Response.json({ needsPasswordSetup: true, error: "Create a password and confirm it to activate your account." }, { status: 409 });
        }
        const created = await serviceFetch<any>("/auth/v1/admin/users", {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            email_confirm: true,
            user_metadata: { santa_role: "participant", participant_id: person.id, event_id: person.event_id },
          }),
        });
        const claimed = await rest<any[]>(`participants?id=eq.${encodeURIComponent(person.id)}&auth_user_id=is.null&select=id`, {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ auth_user_id: created.id }),
        });
        if (!claimed.length) {
          await serviceFetch(`/auth/v1/admin/users/${encodeURIComponent(created.id)}`, { method: "DELETE" }).catch(() => null);
          return Response.json({ error: "This access code was activated in another session. Please log in again." }, { status: 409 });
        }
        await rest(`participant_invites?id=eq.${encodeURIComponent(invite.id)}`, {
          method: "PATCH", body: JSON.stringify({ redeemed_at: new Date().toISOString() }),
        });
      }
    }

    const sessionResponse = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
    });
    const session = await sessionResponse.json().catch(() => ({}));
    if (!sessionResponse.ok || !session.access_token) {
      return Response.json({ error: session.msg || session.message || "Email/access code or password is incorrect." }, { status: 401 });
    }
    return Response.json({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at,
      user: { id: session.user.id, email: session.user.email },
    });
  } catch (error) {
    return jsonError(error, 500);
  }
}
