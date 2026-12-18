import { createHash, randomUUID } from "node:crypto";

export type SupabaseUser = { id: string; email?: string; user_metadata?: Record<string, unknown> };
export type EventContext = {
  user: SupabaseUser;
  event: Record<string, any>;
  eventId: string;
  isAdmin: boolean;
  participant: Record<string, any> | null;
};

export function config() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) throw new Error("Supabase is not configured. Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.");
  return { url, anonKey, serviceKey, eventId: process.env.SANTA_EVENT_ID };
}

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function serviceFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const { url, serviceKey } = config();
  const response = await fetch(`${url}${path.startsWith("/") ? path : `/${path}`}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  const raw = await response.text();
  let payload: any = null;
  try { payload = raw ? JSON.parse(raw) : null; } catch { payload = raw; }
  if (!response.ok) {
    const message = payload?.message || payload?.error_description || payload?.error || `Supabase request failed (${response.status})`;
    throw new Error(message);
  }
  return payload as T;
}

export async function rest<T = any>(tablePath: string, init: RequestInit = {}) {
  return serviceFetch<T>(`/rest/v1/${tablePath}`, init);
}

export async function getAuthUser(accessToken: string): Promise<SupabaseUser> {
  const { url, anonKey } = config();
  const response = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.id) throw new Error("Your session has expired. Please log in again.");
  return payload as SupabaseUser;
}

export function bearerFrom(request: Request) {
  const value = request.headers.get("authorization") || "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
}

export async function resolveContext(accessToken: string): Promise<EventContext> {
  const user = await getAuthUser(accessToken);
  const { eventId: configuredEventId } = config();
  let events: any[] = [];
  if (configuredEventId) {
    events = await rest(`events?id=eq.${encodeURIComponent(configuredEventId)}&select=*`);
  } else {
    events = await rest(`events?admin_user_id=eq.${encodeURIComponent(user.id)}&select=*&limit=1`);
    if (!events.length) {
      const membership = await rest<any[]>(`participants?auth_user_id=eq.${encodeURIComponent(user.id)}&select=event_id&limit=1`);
      if (membership[0]?.event_id) events = await rest(`events?id=eq.${encodeURIComponent(membership[0].event_id)}&select=*`);
    }
  }
  const event = events[0];
  if (!event) throw new Error("No Secret Santa event is linked to this account. Check SANTA_EVENT_ID and the event setup SQL.");
  const isAdmin = event.admin_user_id === user.id;
  const members = isAdmin ? [] : await rest<any[]>(`participants?event_id=eq.${encodeURIComponent(event.id)}&auth_user_id=eq.${encodeURIComponent(user.id)}&select=*&limit=1`);
  const participant = isAdmin ? null : (members[0] ?? null);
  if (!isAdmin && !participant) throw new Error("This account is not a participant in the configured event.");
  return { user, event, eventId: event.id, isAdmin, participant };
}

export async function uploadDataUrl(eventId: string, participantId: string, kind: "avatar" | "wishlist", dataUrl: string) {
  const match = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) throw new Error("Photo format is not supported. Use WEBP, JPG or PNG.");
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.byteLength > 3 * 1024 * 1024) throw new Error("Compressed photos must be under 3 MB.");
  const extension = match[1] === "image/jpeg" ? "jpg" : match[1].split("/")[1];
  const path = `${eventId}/${participantId}/${kind}-${cryptoRandomId()}.${extension}`;
  const { url } = config();
  const response = await fetch(`${url}/storage/v1/object/santa-media/${path.split("/").map(encodeURIComponent).join("/")}`, {
    method: "POST",
    headers: {
      apikey: config().serviceKey,
      Authorization: `Bearer ${config().serviceKey}`,
      "Content-Type": match[1],
      "x-upsert": "false",
    },
    body: bytes,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.message || "Could not upload photo to Supabase Storage.");
  return path;
}

function cryptoRandomId() {
  // UUID-safe identifier without relying on browser crypto in server routes.
  return randomUUID();
}

export async function signedMediaUrl(path: string | null | undefined) {
  if (!path) return "";
  try {
    const { url } = config();
    const result = await serviceFetch<{ signedURL?: string }>(`/storage/v1/object/sign/santa-media/${path.split("/").map(encodeURIComponent).join("/")}`, {
      method: "POST",
      body: JSON.stringify({ expiresIn: 60 * 60 * 6 }),
    });
    if (!result?.signedURL) return "";
    return result.signedURL.startsWith("http") ? result.signedURL : `${url}/storage/v1${result.signedURL.startsWith("/") ? "" : "/"}${result.signedURL}`;
  } catch {
    // A missing/expired media object should not prevent the rest of the event from loading.
    return "";
  }
}

export function jsonError(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : "Unexpected server error.";
  return Response.json({ error: message }, { status });
}

export async function requireAdmin(context: EventContext) {
  if (!context.isAdmin) throw new Error("Organiser permission is required for this action.");
}

export async function requireParticipant(context: EventContext) {
  if (!context.participant) throw new Error("Participant account required for this action.");
}
