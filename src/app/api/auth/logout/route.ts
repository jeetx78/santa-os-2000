import { config, jsonError } from "@/server/supabase-rest";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { url, anonKey } = config();
    const authorization = request.headers.get("authorization") || "";
    if (authorization.startsWith("Bearer ")) {
      await fetch(`${url}/auth/v1/logout`, {
        method: "POST",
        headers: { apikey: anonKey, Authorization: authorization },
        cache: "no-store",
      });
    }
    return Response.json({ ok: true });
  } catch (error) { return jsonError(error, 500); }
}
