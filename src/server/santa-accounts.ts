import { randomBytes } from "node:crypto";
import { config, rest, serviceFetch, sha256, type EventContext } from "@/server/supabase-rest";

export async function verifyCurrentPassword(context: EventContext, password: unknown) {
  if (typeof password !== "string" || !password || !context.user.email) throw new Error("Enter your current password.");
  const { url, anonKey } = config();
  // Use the normal auth provider and the existing login limiter.
  const allowed = await serviceFetch<boolean>("/rest/v1/rpc/allow_santa_login", {method:"POST",body:JSON.stringify({p_key_hash:sha256("account:"+context.user.id)})});
  if (!allowed) throw new Error("Too many security attempts. Wait 15 minutes.");
  const response = await fetch(url+"/auth/v1/token?grant_type=password", {method:"POST",headers:{apikey:anonKey,"Content-Type":"application/json"},body:JSON.stringify({email:context.user.email,password}),cache:"no-store"});
  if (!response.ok) throw new Error("The current password is incorrect.");
  const data = await response.json();
  if (data.user?.id !== context.user.id) throw new Error("Account verification failed.");
  // Revoke only the extra verification session, not the ongoing browser session.
  if (data.access_token) await fetch(url+"/auth/v1/logout?scope=local",{method:"POST",headers:{apikey:anonKey,Authorization:"Bearer "+data.access_token}}).catch(()=>null);
}

export async function rotateParticipantCode(eventId:string, personId:string) {
  const accessCode = "SANTA-"+randomBytes(10).toString("hex").toUpperCase();
  const rows = await rest<any[]>(`participant_invites?event_id=eq.${encodeURIComponent(eventId)}&participant_id=eq.${encodeURIComponent(personId)}&select=id`,{
    method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({code_hash:sha256(accessCode),expires_at:null})
  });
  if (rows.length !== 1) throw new Error("Expected one invite. Check the participant record.");
  return accessCode;
}
