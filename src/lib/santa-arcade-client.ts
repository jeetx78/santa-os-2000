export const SANTA_LIVE = process.env.NEXT_PUBLIC_SANTA_BACKEND === "supabase";
const AUTH_KEY = "santa-os-supabase-session-v1";
export function arcadeScope() {
  try {
    if (SANTA_LIVE) return JSON.parse(localStorage.getItem(AUTH_KEY)||"{}").user?.id || "guest";
    return localStorage.getItem("santa-os-prototype-session-v1") || "guest";
  } catch { return "guest"; }
}
export async function arcadeAction(body: Record<string,unknown>, notifyParent = true) {
  const raw = localStorage.getItem(AUTH_KEY);
  const session = JSON.parse(raw || "{}");
  if(!session.access_token) throw new Error("Sign into Santa OS before saving event progress.");
  const request = (token:string) => fetch("/api/state",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body),cache:"no-store"});
  let response=await request(session.access_token);
  if(response.status===401 && session.refresh_token){
    // Read the latest token in case Santa OS refreshed it while the arcade was open.
    const latest=JSON.parse(localStorage.getItem(AUTH_KEY)||"{}");
    if(latest.access_token && latest.access_token!==session.access_token) response=await request(latest.access_token);
    else {
      const refresh=await fetch("/api/auth/refresh",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({refresh_token:session.refresh_token})});
      const next=await refresh.json();
      if(refresh.ok&&next.access_token){
        localStorage.setItem(AUTH_KEY,JSON.stringify(next));
        response=await request(next.access_token);
      }
    }
  }
  const result=await response.json();
  if(!response.ok) throw new Error(result.error||"Could not save event progress.");
  if(notifyParent && window.parent!==window) window.parent.postMessage({type:"santa-progress-changed"},window.location.origin);
  return result;
}
export async function claimArcadeFragment(fragment:string) {
  if(SANTA_LIVE) return arcadeAction({action:"northstar.claim",fragment});
  const key="santa-northstar-"+arcadeScope();
  const old=JSON.parse(localStorage.getItem(key)||"[]");
  localStorage.setItem(key,JSON.stringify([...new Set([...old,fragment])]));
  if(window.parent!==window) window.parent.postMessage({type:"santa-progress-changed"},window.location.origin);
}
