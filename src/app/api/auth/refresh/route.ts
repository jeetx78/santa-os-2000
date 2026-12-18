import { config, jsonError } from "@/server/supabase-rest";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { url, anonKey } = config();
    const { refresh_token } = await request.json();
    if (!refresh_token || typeof refresh_token !== "string") return Response.json({ error: "Refresh token is required." }, { status: 400 });
    const response = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST", headers: { apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token }), cache: "no-store",
    });
    const session = await response.json().catch(() => ({}));
    if (!response.ok || !session.access_token) return Response.json({ error: "Session expired. Please log in again." }, { status: 401 });
    return Response.json({ access_token: session.access_token, refresh_token: session.refresh_token, expires_at: session.expires_at, user: { id: session.user.id, email: session.user.email } });
  } catch (error) { return jsonError(error, 500); }
}
