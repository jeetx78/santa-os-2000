"use client";
import {ConnectionsV2,AdminConnectionsV2,type ConnectionsView} from "@/components/connections-v2";
import {AdminArcadeDashboard} from "@/components/admin-arcade-dashboard";
import {AccountSecurity,NorthstarPanel,AdminUpgradePanel} from "@/components/santa-upgrade-panels";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties, FormEvent, ReactNode } from "react";
import {
  Archive, ArrowUpRight, Award, BarChart3, BookOpen, CalendarDays, Check,
  ChevronRight, CircleHelp, ClipboardList, Clock3, Download, FileText, Gift,
  HardDrive, Home, Inbox, Info, LockKeyhole, LogOut, Mail, MessageSquare,
  Minus, Monitor, Package, Plus, Radio, Search, Send, Settings, Shield,
  Sparkles, Star, Trash2, Trophy, Users, X, Zap
} from "lucide-react";

type WishItem = { id: string; name: string; description: string; budget: string; url: string; priority: string; photo: string };
type Participant = {
  id: string; name: string; code: string; passwordHash: string | null; photo: string; bio: string;
  ledgerProgress?:number; ledgerLastSaved?:string|null; ledgerCompletedAt?:string|null; ledgerHint?:string; ledgerCompleted?: boolean; giftOverride?: boolean; northstarFragments?: string[]; activated?: boolean;
  assignedTo: string | null; roastTo: string | null; preferences: string[]; wishlist: WishItem[]; wishlistPublic: boolean;
};
type SantaMessage = { id: string; fromId: string; toId: string; body: string; kind: "note" | "roast"; sentAt: string; anonymousSender?: boolean };
type ConnectionQuestion = { roundNo?:number; id: string; prompt: string; correctId: string | null; active: boolean; closed?: boolean; voteCounts?:Record<string,number> };
type SantaData = {
  ledgerSnapshotAt?:string;
  connectionsV2?:ConnectionsView;
  eventName: string; eventStart: string; eventEnd: string; exchangeDate: string; budget: string;
  assignmentsPublished: boolean; northstarEnabled?: boolean; northstarReward?: string; northstarArchiveText?:string; northstarArchivePhotos?:{path:string;url:string}[]; participants: Participant[]; messages: SantaMessage[];
  questions: ConnectionQuestion[]; answers: Record<string, Record<string, string>>;
  missionChecks: Record<string, string[]>;
};
type AppId = "home" | "directory" | "preferences" | "wishlist" | "mail" | "mission" | "connections" | "arcade" | "yearbook" | "profile" | "admin" | "northstar" | "recipient" | "roast";
type AdminTab = "overview" | "participants" | "preferences" | "assignments" | "wishlists" | "mail" | "event" | "connections" | "progress" | "upgrade" | "arcade-progress";

const STORAGE_KEY = "santa-os-prototype-v1";
const SESSION_KEY = "santa-os-prototype-session-v1";
const AUTH_KEY = "santa-os-supabase-session-v1";
type BrowserSession = { access_token: string; refresh_token: string; expires_at?: number; user?: { id: string; email?: string } };
const REMOTE_MODE = process.env.NEXT_PUBLIC_SANTA_BACKEND === "supabase";
const MISSION_TASKS = [
  { id: "profile", label: "Set up your profile", automatic: true, hint: "Add a photo or a short introduction." },
  { id: "preferences", label: "Choose your three gift preferences", automatic: true, hint: "Tell the organiser who you would enjoy gifting." },
  { id: "wishlist", label: "Build your wishlist", automatic: true, hint: "Add a few ideas to help your Secret Santa." },
  { id: "connections", label: "Play the Connections round", automatic: true, hint: "Make your picks in the group guessing game." },
  { id: "ledger", label: "Solve The Monsoon Ledger", automatic: true, hint: "Finish the investigation to unlock your gift assignment." },
  { id: "roast", label: "Roast your assigned target", automatic: true, hint: "Send a playful anonymous roast in the Roast Room." },
  { id: "gift", label: "Choose and purchase your gift", automatic: false, hint: "Keep the surprise under wraps." },
  { id: "wrapped", label: "Wrap and prepare your gift", automatic: false, hint: "A little presentation goes a long way." },
  { id: "exchange", label: "Complete the gift exchange", automatic: false, hint: "The final mission." }
];

function makeInitialData(): SantaData {
  const participants: Participant[] = Array.from({ length: 20 }, (_, i) => ({
    id: `p${String(i + 1).padStart(2, "0")}`,
    name: `Participant ${String(i + 1).padStart(2, "0")}`,
    code: `SANTA-${String(i + 1).padStart(2, "0")}`, passwordHash: null,
    photo: "", bio: "", assignedTo: null, roastTo: null, preferences: [], wishlist: [], wishlistPublic: true
  }));
  return {
    eventName: "SECRET SANTA IV · NORTH POLE NETWORK",
    eventStart: "2026-12-18", eventEnd: "2026-12-31", exchangeDate: "2026-12-31",
    budget: "₹1,000 – ₹1,500", assignmentsPublished: false,
    participants, messages: [],
    questions: [
      { id: "q1", prompt: "Who is most likely to turn a small plan into a full production?", correctId: null, active: true },
      { id: "q2", prompt: "Who would survive the longest without their phone?", correctId: null, active: true },
      { id: "q3", prompt: "Who is most likely to accidentally reveal a surprise?", correctId: null, active: true }
    ], answers: {}, missionChecks: {}
  };
}

function safeInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "SS";
}
function displayDate(value: string) {
  if (!value) return "DATE TBD";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
}
function timeRemaining(value: string) {
  const target = new Date(`${value}T23:59:00`).getTime();
  if (!value || Number.isNaN(target)) return "DATE TBD";
  const days = Math.ceil((target - Date.now()) / 86_400_000);
  if (days > 1) return `${days} DAYS TO GO`;
  if (days === 1) return "TOMORROW";
  if (days === 0) return "TODAY IS THE DAY";
  return "THE EXCHANGE DATE HAS PASSED";
}
async function hashDemoPassword(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error("Secure password hashing requires localhost or HTTPS.");
  const encoded = new TextEncoder().encode(value);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      const max = 480;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) { URL.revokeObjectURL(objectUrl); reject(new Error("Photo could not be processed.")); return; }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(objectUrl);
      resolve(canvas.toDataURL("image/webp", 0.76));
    };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error("That image could not be opened.")); };
    image.src = objectUrl;
  });
}

async function backendRequest(path: string, session: BrowserSession, body?: unknown): Promise<{ payload: any; session: BrowserSession }> {
  let current = session;
  const send = () => fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${current.access_token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  let response = await send();
  if (response.status === 401 && current.refresh_token) {
    const refreshed = await fetch("/api/auth/refresh", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: current.refresh_token }), cache: "no-store",
    });
    const newSession = await refreshed.json().catch(() => ({}));
    if (refreshed.ok && newSession.access_token) {
      current = newSession as BrowserSession;
      response = await send();
    }
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error || "The server request failed.");
  return { payload, session: current };
}

const APP_ITEMS: { id: AppId; label: string; icon: ReactNode; file: string }[] = [
  { id: "home", label: "Welcome", icon: <Home size={20}/>, file: "WELCOME.EXE" },
  { id: "directory", label: "People", icon: <Users size={20}/>, file: "DIRECTORY.EXE" },
  { id: "preferences", label: "Gift Preferences", icon: <Gift size={20}/>, file: "PREFERENCES.DAT" },
  { id: "wishlist", label: "Wishlist", icon: <Star size={20}/>, file: "WISHLIST.EXE" },
  { id: "recipient", label: "My Recipient", icon: <Gift size={20}/>, file: "RECIPIENT.DAT" },
  { id: "roast", label: "Roast Room", icon: <MessageSquare size={20}/>, file: "ROAST.EXE" },
  { id: "mail", label: "Santa Mail", icon: <Mail size={20}/>, file: "SANTA-MAIL.EXE" },
  { id: "mission", label: "Mission Tracker", icon: <ClipboardList size={20}/>, file: "MISSION.LOG" },
  { id: "connections", label: "Connections", icon: <Users size={20}/>, file: "CONNECT.EXE" },
  { id: "arcade", label: "Arcade", icon: <Zap size={20}/>, file: "ARCADE.EXE" },
  { id: "yearbook", label: "Yearbook", icon: <Archive size={20}/>, file: "YEARBOOK.EXE" },
  { id: "profile", label: "My Profile", icon: <Monitor size={20}/>, file: "PROFILE.DAT" },
  { id: "northstar", label: "Northstar", icon: <Star size={20}/>, file: "CLASSIFIED.DAT" },
  { id: "admin", label: "Admin Console", icon: <Settings size={20}/>, file: "CONTROL.EXE" }
];

export default function SantaOSPage() {
  const [data, setData] = useState<SantaData>(() => makeInitialData());
  const [hydrated, setHydrated] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isAdminSession, setIsAdminSession] = useState(false);
  const [authSession, setAuthSession] = useState<BrowserSession | null>(null);
  const [loginMode, setLoginMode] = useState<"participant" | "admin">("participant");
  const [passwordSetupRequired, setPasswordSetupRequired] = useState(false);
  const [newAccessCode, setNewAccessCode] = useState("");
  const eventSaveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [loginCode, setLoginCode] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginConfirmPassword, setLoginConfirmPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [activeApp, setActiveApp] = useState<AppId>("home");
  const [windowOpen, setWindowOpen] = useState(true);
  const [maximized, setMaximized] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [clock, setClock] = useState("00:00");
  const [toast, setToast] = useState("");
  const [preferenceDraft, setPreferenceDraft] = useState<string[]>(["", "", ""]);
  const [wishName, setWishName] = useState("");
  const [wishDescription, setWishDescription] = useState("");
  const [wishBudget, setWishBudget] = useState("");
  const [wishUrl, setWishUrl] = useState("");
  const [wishPriority, setWishPriority] = useState("Would love");
  const [wishPhoto, setWishPhoto] = useState("");
  const [wishPhotoError, setWishPhotoError] = useState("");
  const [mailTo, setMailTo] = useState("");
  const [mailKind, setMailKind] = useState<"note" | "roast">("note");
  const [mailBody, setMailBody] = useState("");
  const [adminTab, setAdminTab] = useState<AdminTab>("overview");
  const [newParticipantName, setNewParticipantName] = useState("");
  const [newQuestion, setNewQuestion] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [crashOpen,setCrashOpen]=useState(false);
  const [recycleClicks,setRecycleClicks]=useState(0);
  const [,setDemoProgress]=useState(0);

  useEffect(() => {
    let alive = true;
    async function initialise() {
      if (REMOTE_MODE) {
        try {
          const raw = window.localStorage.getItem(AUTH_KEY);
          if (raw) {
            const savedSession = JSON.parse(raw) as BrowserSession;
            const result = await backendRequest("/api/state", savedSession);
            if (!alive) return;
            setAuthSession(result.session);
            window.localStorage.setItem(AUTH_KEY, JSON.stringify(result.session));
            setData(result.payload.data);
            setSessionId(result.payload.participantId || "admin");
            setIsAdminSession(Boolean(result.payload.isAdmin));
          }
        } catch {
          window.localStorage.removeItem(AUTH_KEY);
          if (alive) { setAuthSession(null); setSessionId(null); setIsAdminSession(false); }
        }
        if (alive) setHydrated(true);
        return;
      }
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<SantaData>;
          const base = makeInitialData();
          setData({ ...base, ...parsed, participants: Array.isArray(parsed.participants) ? parsed.participants : base.participants,
            messages: Array.isArray(parsed.messages) ? parsed.messages : [], questions: Array.isArray(parsed.questions) ? parsed.questions : base.questions,
            answers: parsed.answers ?? {}, missionChecks: parsed.missionChecks ?? {} });
        }
        setSessionId(window.localStorage.getItem(SESSION_KEY));
      } catch {
        setData(makeInitialData());
        setSessionId(null);
      }
      if (alive) setHydrated(true);
    }
    void initialise();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!hydrated || REMOTE_MODE) return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch { setToast("Local storage is full. Consider using smaller profile photos."); }
  }, [data, hydrated]);

  // Keep already-open participant/admin desktops in sync with changes made on other devices.
  // Sync on focus and every 30 seconds while the tab is visible; no table Realtime access is exposed.
  useEffect(() => {
    if (!REMOTE_MODE || !hydrated || !authSession) return;
    let active = true;
    let busy = false;
    const syncState = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const stored=JSON.parse(window.localStorage.getItem(AUTH_KEY)||"null") as BrowserSession|null;
        const result = await backendRequest("/api/state", stored||authSession);
        if (!active) return;
        setAuthSession(result.session);
        window.localStorage.setItem(AUTH_KEY, JSON.stringify(result.session));
        setData(result.payload.data);
        setSessionId(result.payload.participantId || "admin");
        setIsAdminSession(Boolean(result.payload.isAdmin));
      } catch (error) {
        if (error instanceof Error && /session has expired|log in again/i.test(error.message)) {
          window.localStorage.removeItem(AUTH_KEY);
          if (active) {
            setAuthSession(null);
            setSessionId(null);
            setIsAdminSession(false);
            setLoginError("Your session expired. Please sign in again.");
          }
        }
      } finally {
        busy = false;
      }
    };
    const timer = window.setInterval(() => { void syncState(); }, 30_000);
    const handleFocus = () => { void syncState(); };
    const handleArcade=(e:MessageEvent)=>{if(e.origin!==window.location.origin)return;if(e.data?.type==="santa-progress-changed")void syncState();if(e.data?.type==="santa-return-recipient"){void syncState();setActiveApp("recipient");setWindowOpen(true);}};
    window.addEventListener("message",handleArcade);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("message",handleArcade);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
    };
  }, [hydrated, authSession]);

  useEffect(() => {
    const update = () => setClock(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
    update(); const interval = window.setInterval(update, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const isAdmin = REMOTE_MODE ? isAdminSession : sessionId === "admin";
  const me = useMemo(() => data.participants.find((person) => person.id === sessionId) ?? null, [data.participants, sessionId]);
  useEffect(()=>{
    const update=()=>setDemoProgress(v=>v+1);
    const handle=(e:MessageEvent)=>{if(e.origin!==window.location.origin)return;if(e.data?.type==="santa-progress-changed")update();if(e.data?.type==="santa-return-recipient"){update();setActiveApp("recipient");setWindowOpen(true);}};
    window.addEventListener("message",handle);window.addEventListener("focus",update);
    return()=>{window.removeEventListener("message",handle);window.removeEventListener("focus",update);};
  },[]);
  const localLedger = !REMOTE_MODE && hydrated && !!sessionId && window.localStorage.getItem("santa-ledger-complete-"+sessionId)==="yes";
  const localFragments:string[] = !REMOTE_MODE && hydrated && sessionId ? JSON.parse(window.localStorage.getItem("santa-northstar-"+sessionId)||"[]") : [];
  const fragments = REMOTE_MODE ? me?.northstarFragments??[] : localFragments;
  const northstarEnabled = data.northstarEnabled!==false;
  const hasSolved = Boolean(me?.ledgerCompleted||localLedger);
  const availableApps = isAdmin
    ? APP_ITEMS.filter((item) => ["home", "directory", "arcade", "yearbook", "admin"].includes(item.id))
    : APP_ITEMS.filter((item) => item.id !== "admin" && (item.id!=="northstar"||(northstarEnabled&&fragments.length>0)));
  const assignedPerson = me && data.assignmentsPublished && (hasSolved||me.giftOverride) && me.assignedTo ? data.participants.find((person) => person.id === me.assignedTo) ?? null : null;
  const assignedRoastPerson = me && data.assignmentsPublished && me.roastTo ? data.participants.find((person) => person.id === me.roastTo) ?? null : null;
  const receivedMessages = me ? data.messages.filter((message) => message.toId === me.id).slice().reverse() : [];
  const sentMessages = me ? data.messages.filter((message) => message.fromId === me.id).slice().reverse() : [];
  const ownWishlist = me?.wishlist ?? [];
  const answeredCount = me ? data.questions.filter((question) => data.answers[question.id]?.[me.id]).length : 0;
  const correctCount = me ? data.questions.filter((question) => question.correctId && data.answers[question.id]?.[me.id] === question.correctId).length : 0;
  const hasPreferences = Boolean(me && me.preferences.length === 3);
  const canPublish = data.participants.length >= 2
    && data.participants.every((person) => person.assignedTo && person.assignedTo !== person.id)
    && new Set(data.participants.map((person) => person.assignedTo)).size === data.participants.length
    && data.participants.every((person) => person.roastTo && person.roastTo !== person.id)
    && new Set(data.participants.map((person) => person.roastTo)).size === data.participants.length;

  useEffect(() => {
    if (!me) return;
    setRecycleClicks(0);setCrashOpen(false);
    setPreferenceDraft([me.preferences[0] ?? "", me.preferences[1] ?? "", me.preferences[2] ?? ""]);
    setProfileName(me.name);
    setProfileBio(me.bio);
    setMailTo("");
    const drafts: Record<string, string> = {};
    data.questions.forEach((question) => { drafts[question.id] = data.answers[question.id]?.[me.id] ?? ""; });
    setAnswerDrafts(drafts);
  }, [me?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  function updateData(updater: (current: SantaData) => SantaData) { setData((current) => updater(current)); }
  async function runRemoteAction(payload: Record<string, unknown>, refresh = true) {
    if (!authSession) throw new Error("Your session has expired. Please log in again.");
    const stored=JSON.parse(window.localStorage.getItem(AUTH_KEY)||"null") as BrowserSession|null;
    const result = await backendRequest("/api/state", stored||authSession, payload);
    setAuthSession(result.session);
    window.localStorage.setItem(AUTH_KEY, JSON.stringify(result.session));
    if (refresh) {
      const latest = await backendRequest("/api/state", result.session);
      setAuthSession(latest.session);
      window.localStorage.setItem(AUTH_KEY, JSON.stringify(latest.session));
      setData(latest.payload.data);
      setSessionId(latest.payload.participantId || "admin");
      setIsAdminSession(Boolean(latest.payload.isAdmin));
    }
    return result.payload;
  }
  async function updateParticipant(id: string, patch: Partial<Participant>) {
    if (REMOTE_MODE) {
      if (patch.preferences) await runRemoteAction({ action: "preferences.save", choices: patch.preferences });
      else if (patch.wishlistPublic !== undefined) await runRemoteAction({ action: "wishlist.visibility", isPublic: patch.wishlistPublic });
      else if (patch.photo) await runRemoteAction({ action: "profile.photo", photoDataUrl: patch.photo });
      else await runRemoteAction({ action: "profile.save", name: patch.name ?? me?.name ?? "", bio: patch.bio ?? me?.bio ?? "" });
      return;
    }
    updateData((current) => ({ ...current, assignmentsPublished: patch.assignedTo !== undefined ? false : current.assignmentsPublished,
      participants: current.participants.map((person) => person.id === id ? { ...person, ...patch } : person) }));
  }
  async function claimFragment(fragment:string,code?:string){
    if(!me||!northstarEnabled)return;
    if(REMOTE_MODE){await runRemoteAction({action:"northstar.claim",fragment,code});}
    else{
      if(fragment==="organiser"&&code?.trim().toUpperCase()!=="SOLSTICE")throw new Error("Invalid archive password.");
      if(fragment==="star"&&code?.trim().toUpperCase()!=="POLARIS")throw new Error("Unknown star.");
      localStorage.setItem("santa-northstar-"+me.id,JSON.stringify([...new Set([...fragments,fragment])]));setDemoProgress(v=>v+1);
    }
    if(!fragments.includes(fragment))setToast("NORTHSTAR fragment recovered.");
  }
  function secret(fragment:string){if(me&&northstarEnabled)void claimFragment(fragment).catch(error=>setToast(error.message));}
  function openApp(id: AppId) {
    if (id === "admin" && !isAdmin) return;
    setActiveApp(id); setWindowOpen(true); setStartOpen(false);
  }
  async function logIn(event: FormEvent) {
    event.preventDefault();
    if (REMOTE_MODE) {
      try {
        const response = await fetch("/api/auth", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: loginMode, identifier: loginCode.trim(), password: loginPassword, confirmPassword: loginConfirmPassword }),
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (response.status === 409 && payload.needsPasswordSetup) {
          setPasswordSetupRequired(true); setLoginError(payload.error || "Create and confirm your password."); return;
        }
        if (!response.ok || !payload.access_token) throw new Error(payload.error || "Could not sign in.");
        const nextSession = payload as BrowserSession;
        const result = await backendRequest("/api/state", nextSession);
        setAuthSession(result.session);
        window.localStorage.setItem(AUTH_KEY, JSON.stringify(result.session));
        setData(result.payload.data);
        setIsAdminSession(Boolean(result.payload.isAdmin));
        setSessionId(result.payload.participantId || "admin");
        setPasswordSetupRequired(false); setLoginError(""); setLoginPassword(""); setLoginConfirmPassword("");
        setActiveApp("home");
      } catch (error) {
        setLoginError(error instanceof Error ? error.message : "Could not verify your login.");
      }
      return;
    }
    const code = loginCode.trim().toUpperCase();
    if (code === "ADMIN-DEMO") {
      setSessionId("admin"); setIsAdminSession(true); window.localStorage.setItem(SESSION_KEY, "admin"); setLoginError(""); setLoginPassword(""); setLoginConfirmPassword(""); setActiveApp("home"); return;
    }
    const participant = data.participants.find((person) => person.code.toUpperCase() === code);
    if (!participant) { setLoginError("That access code was not found in this demo event."); return; }
    if (loginPassword.length < 8) { setLoginError("Use a password with at least 8 characters."); return; }
    try {
      const passwordHash = await hashDemoPassword(loginPassword);
      if (!participant.passwordHash) {
        if (loginPassword !== loginConfirmPassword) { setLoginError("The two passwords do not match."); return; }
        updateData((current) => ({ ...current, participants: current.participants.map((person) => person.id === participant.id ? { ...person, passwordHash } : person) }));
      } else if (participant.passwordHash !== passwordHash) {
        setLoginError("That password does not match this access code."); return;
      }
      setSessionId(participant.id); setIsAdminSession(false); window.localStorage.setItem(SESSION_KEY, participant.id); setLoginError(""); setLoginPassword(""); setLoginConfirmPassword(""); setActiveApp("home");
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Could not verify that password.");
    }
  }
  function logOut() {
    if (REMOTE_MODE && authSession?.access_token) {
      void fetch("/api/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${authSession.access_token}` } }).catch(() => null);
    }
    window.localStorage.removeItem(SESSION_KEY);
    window.localStorage.removeItem(AUTH_KEY);
    setAuthSession(null); setIsAdminSession(false); setSessionId(null); setLoginCode(""); setLoginPassword(""); setLoginConfirmPassword("");
    setPasswordSetupRequired(false); setNewAccessCode(""); setLoginMode("participant"); setActiveApp("home"); setStartOpen(false); setWindowOpen(true);
  }
  function savePreferences(event: FormEvent) {
    event.preventDefault();
    if (!me) return;
    if (data.assignmentsPublished) { setToast("Gift preferences are closed because assignments have been published."); return; }
    const chosen = preferenceDraft.filter(Boolean);
    if (chosen.length !== 3 || new Set(chosen).size !== 3) { setToast("Choose three different people to save your preferences."); return; }
    if (chosen.includes(me.id)) { setToast("You cannot select yourself."); return; }
    if (REMOTE_MODE) { void runRemoteAction({ action: "preferences.save", choices: chosen }).then(() => setToast("Your three gift preferences have been saved privately.")).catch((error) => setToast(error.message)); return; }
    updateParticipant(me.id, { preferences: chosen }); setToast("Your three gift preferences have been saved privately.");
  }
  function addWish(event: FormEvent) {
    event.preventDefault(); if (!me || !wishName.trim()) return;
    const item: WishItem = { id: `w-${Date.now()}`, name: wishName.trim(), description: wishDescription.trim(), budget: wishBudget.trim(), url: wishUrl.trim(), priority: wishPriority, photo: wishPhoto };
    if (REMOTE_MODE) {
      void runRemoteAction({ action: "wishlist.add", name: item.name, description: item.description, budget: item.budget, url: item.url, priority: item.priority, photoDataUrl: item.photo || "" })
        .then(() => setToast("Wishlist item saved.")).catch((error) => setToast(error.message));
    } else {
      updateParticipant(me.id, { wishlist: [...me.wishlist, item] });
      setToast("Wishlist item saved.");
    }
    setWishName(""); setWishDescription(""); setWishBudget(""); setWishUrl(""); setWishPriority("Would love"); setWishPhoto(""); setWishPhotoError("");
  }
  function deleteWish(itemId: string) {
    if (!me) return;
    if (REMOTE_MODE) { void runRemoteAction({ action: "wishlist.delete", itemId }).catch((error) => setToast(error.message)); return; }
    updateParticipant(me.id, { wishlist: me.wishlist.filter((item) => item.id !== itemId) });
  }
  function sendMail(event: FormEvent) {
    event.preventDefault(); if (!me || !mailBody.trim() || !mailTo || mailTo === me.id) return;
    if (mailKind === "roast" && (!data.assignmentsPublished || me.roastTo !== mailTo)) { setToast("Your assigned roast target is not available yet."); return; }
    const message: SantaMessage = { id: `m-${Date.now()}`, fromId: me.id, toId: mailTo, body: mailBody.trim(), kind: mailKind, sentAt: new Date().toISOString() };
    if (REMOTE_MODE) { void runRemoteAction({ action: "mail.send", toId: mailTo, kind: mailKind, message: mailBody.trim() }).then(() => setToast(mailKind === "roast" ? "Roast delivered anonymously." : "Your anonymous note has been sent.")).catch((error) => setToast(error.message)); }
    else updateData((current) => ({ ...current, messages: [...current.messages, message] }));
    setMailBody(""); if (!REMOTE_MODE) setToast(mailKind === "roast" ? "Roast delivered anonymously." : "Your anonymous note has been sent.");
  }
  async function sendAssignedRoast(text:string) {
    if (!me || !assignedRoastPerson || !data.assignmentsPublished || !text.trim() || text.length>2000) throw new Error("Enter a roast for your released target (max 2,000 characters).");
    if (REMOTE_MODE) await runRemoteAction({action:"mail.send",toId:assignedRoastPerson.id,kind:"roast",message:text.trim()});
    else updateData(current=>({...current,messages:[...current.messages,{id:`m-${Date.now()}`,fromId:me.id,toId:assignedRoastPerson.id,body:text.trim(),kind:"roast",sentAt:new Date().toISOString()}]}));
  }
  function submitAnswers(event: FormEvent) {
    event.preventDefault(); if (!me) return;
    const active = data.questions.filter((question) => question.active&&!question.closed&&!question.correctId);
    if (REMOTE_MODE) { void runRemoteAction({ action: "connections.submit", answers: answerDrafts }).then(() => setToast("Your Connections answers have been recorded.")).catch((error) => setToast(error.message)); return; }
    updateData((current) => {
      const answers = { ...current.answers };
      active.forEach((question) => { if (answerDrafts[question.id]) answers[question.id] = { ...(answers[question.id] ?? {}), [me.id]: answerDrafts[question.id] }; });
      return { ...current, answers };
    });
    setToast("Your Connections answers have been recorded.");
  }
  function toggleMission(taskId: string) {
    if (!me) return;
    if (REMOTE_MODE) { void runRemoteAction({ action: "mission.toggle", taskId }).catch((error) => setToast(error.message)); return; }
    updateData((current) => {
      const existing = current.missionChecks[me.id] ?? [];
      const next = existing.includes(taskId) ? existing.filter((id) => id !== taskId) : [...existing, taskId];
      return { ...current, missionChecks: { ...current.missionChecks, [me.id]: next } };
    });
  }
  async function onWishPhotoChange(event: ChangeEvent<HTMLInputElement>) {
    if (!event.target.files?.[0]) return;
    setWishPhotoError("");
    if (event.target.files[0].size > 8 * 1024 * 1024) { setWishPhotoError("Choose a photo under 8 MB."); return; }
    try { setWishPhoto(await compressPhoto(event.target.files[0])); }
    catch (error) { setWishPhotoError(error instanceof Error ? error.message : "Could not process that photo."); }
    event.target.value = "";
  }
  async function onPhotoChange(event: ChangeEvent<HTMLInputElement>) {
    if (!me || !event.target.files?.[0]) return;
    setPhotoError("");
    if (event.target.files[0].size > 8 * 1024 * 1024) { setPhotoError("Choose a photo under 8 MB."); return; }
    try { const photo = await compressPhoto(event.target.files[0]); if (REMOTE_MODE) { await runRemoteAction({ action: "profile.photo", photoDataUrl: photo }); setToast("Profile photo updated. It will appear in the yearbook mosaic."); } else { updateParticipant(me.id, { photo }); setToast("Profile photo updated. It will appear in the yearbook mosaic."); } }
    catch (error) { setPhotoError(error instanceof Error ? error.message : "Could not process that photo."); }
    event.target.value = "";
  }
  async function addParticipant(event: FormEvent) {
    event.preventDefault(); if (!newParticipantName.trim()) return;
    if (REMOTE_MODE) {
      try {
        const result = await runRemoteAction({ action: "admin.participant.add", name: newParticipantName.trim() });
        setNewAccessCode(result.accessCode || ""); setNewParticipantName(""); setToast("Participant created. Copy their access code from the invite panel.");
      } catch (error) { setToast(error instanceof Error ? error.message : "Could not add participant."); }
      return;
    }
    const number = data.participants.reduce((max, person) => Math.max(max, Number(person.code.match(/(\d+)$/)?.[1] ?? 0)), 0) + 1;
    const participant: Participant = { id: `p-${Date.now()}`, name: newParticipantName.trim(), code: `SANTA-${String(number).padStart(2, "0")}`, passwordHash: null, photo: "", bio: "", assignedTo: null, roastTo: null, preferences: [], wishlist: [], wishlistPublic: true };
    updateData((current) => ({ ...current, participants: [...current.participants, participant], assignmentsPublished: false }));
    setNewParticipantName(""); setToast(`Participant added. Access code: ${participant.code}`);
  }
  function removeParticipant(id: string) {
    const name = data.participants.find((p) => p.id === id)?.name ?? "this participant";
    if (REMOTE_MODE) { if (!window.confirm(`Remove ${name} from this event? Their account, preferences, assignments and messages will also be removed.`)) return; void runRemoteAction({ action: "admin.participant.remove", participantId: id }).then(() => setToast(`${name} removed.`)).catch((error) => setToast(error.message)); return; }
    if (!window.confirm(`Remove ${name} from this local demo? Their preferences, assignment and messages will also be removed.`)) return;
    updateData((current) => ({ ...current, participants: current.participants.filter((p) => p.id !== id).map((p) => ({ ...p, assignedTo: p.assignedTo === id ? null : p.assignedTo, roastTo: p.roastTo === id ? null : p.roastTo, preferences: p.preferences.filter((pref) => pref !== id) })),
      messages: current.messages.filter((m) => m.fromId !== id && m.toId !== id), assignmentsPublished: false }));
  }
  function assignTarget(participantId: string, field: "assignedTo" | "roastTo", targetId: string) {
    if (REMOTE_MODE) { void runRemoteAction({ action: "admin.assignment.set", participantId, field, targetId }).catch((error) => setToast(error.message)); return; }
    updateData((current) => ({ ...current, assignmentsPublished: false, participants: current.participants.map((p) => p.id === participantId ? { ...p, [field]: targetId || null } : p) }));
  }
  function publishAssignments() {
    if (REMOTE_MODE) { if (!canPublish) { setToast("Assign every participant a unique gift recipient and roast target first."); return; } void runRemoteAction({ action: "admin.assignment.publish" }).then(() => setToast("Assignments published. Roast targets released; gift matches are game-locked.")).catch((error) => setToast(error.message)); return; }
    if (!canPublish) { setToast("Assign every participant a unique gift recipient and roast target. Self-assignments are blocked."); return; }
    updateData((current) => ({ ...current, assignmentsPublished: true })); setToast("Assignments published. Participants can now see their gift recipient and roast target.");
  }
  function addConnectionQuestion(event: FormEvent) {
    event.preventDefault(); if (!newQuestion.trim()) return;
    if (REMOTE_MODE) { void runRemoteAction({ action: "admin.question.add", prompt: newQuestion.trim() }).then(() => { setNewQuestion(""); setToast("Connections round added."); }).catch((error) => setToast(error.message)); return; }
    const question: ConnectionQuestion = { id: `q-${Date.now()}`, prompt: newQuestion.trim(), correctId: null, active: true };
    updateData((current) => ({ ...current, questions: [...current.questions, question] })); setNewQuestion("");
  }
  function updateEvent(field: "eventName" | "eventStart" | "eventEnd" | "exchangeDate" | "budget", value: string) {
    updateData((current) => ({ ...current, [field]: value }));
    if (REMOTE_MODE) {
      const timer = eventSaveTimers.current[field];
      if (timer) clearTimeout(timer);
      eventSaveTimers.current[field] = setTimeout(() => {
        void runRemoteAction({ action: "admin.event.update", field, value }, false).catch((error) => setToast(error.message));
      }, 450);
    }
  }

  function setQuestionWinner(questionId: string, winnerId: string, majority = false) {
    if (REMOTE_MODE) { void runRemoteAction({ action: "admin.question.reveal", questionId, correctId: winnerId, majority }).catch((error) => setToast(error.message)); return; }
    updateData((current) => ({ ...current, questions: current.questions.map((q) => q.id === questionId ? { ...q, correctId: winnerId || null } : q) }));
  }


  if (!hydrated) return <main className="boot-screen"><div className="boot-mark">▦</div><p>Santa OS 2000 · Archive Edition</p><small>CONNECTING TO NORTH POLE NETWORK…</small><div className="boot-progress"><span/></div></main>;
  if (!sessionId || (!isAdmin && !me)) {
    const loginCandidate = data.participants.find((person) => person.code.toUpperCase() === loginCode.trim().toUpperCase()) ?? null;
    return <LoginScreen code={loginCode} setCode={setLoginCode} password={loginPassword} setPassword={setLoginPassword} confirmPassword={loginConfirmPassword} setConfirmPassword={setLoginConfirmPassword} needsPasswordSetup={REMOTE_MODE ? passwordSetupRequired : Boolean(loginCandidate && !loginCandidate.passwordHash)} error={loginError} onSubmit={logIn} backendMode={REMOTE_MODE} loginMode={loginMode} setLoginMode={(mode) => { setLoginMode(mode); setPasswordSetupRequired(false); setLoginError(""); setLoginConfirmPassword(""); }}/>;
  }

  const activeLabel = APP_ITEMS.find((item) => item.id === activeApp)?.label ?? "Welcome";
  const activeFile = APP_ITEMS.find((item) => item.id === activeApp)?.file ?? "WELCOME.EXE";
  const missionChecks = me ? data.missionChecks[me.id] ?? [] : [];
  const autoDone = (taskId: string) => {
    if (!me) return false;
    if (taskId === "profile") return Boolean(me.photo || me.bio.trim());
    if (taskId === "preferences") return me.preferences.length === 3;
    if (taskId === "wishlist") return me.wishlist.length > 0;
    if (taskId === "connections") return data.questions.some(q=>q.active&&(!data.connectionsV2||(q.roundNo??1)===1))&&data.questions.filter((q) => q.active&&(!data.connectionsV2||(q.roundNo??1)===1)).every((q) => Boolean(data.answers[q.id]?.[me.id]));
    if(taskId==="ledger")return hasSolved;
    if(taskId==="roast")return Boolean(me.roastTo&&data.messages.some(m=>m.fromId===me.id&&m.toId===me.roastTo&&m.kind==="roast"));
    return missionChecks.includes(taskId);
  };
  const completedMissions = MISSION_TASKS.filter((task) => autoDone(task.id)).length;
  const missionPercent = Math.round((completedMissions / MISSION_TASKS.length) * 100);

  return <main className="santa-desktop">
    <div className="desktop-snow" aria-hidden="true"/>
    {crashOpen&&<div className="santa-fake-crash" role="dialog" aria-modal="true"><h1>SANTA.EXE</h1><p>A Christmas exception has occurred. No files were lost.</p><p>NORTHSTAR / RECOVERY FRAGMENT</p><button onClick={()=>{setCrashOpen(false);secret("crash");}}>Recover system &amp; return</button></div>}
    <header className="system-menubar">
      <div className="system-brand"><span className="brand-pixel">▦</span><span>NORTH POLE NETWORK</span></div>
      <div className="system-menus">
        <button onClick={() => setStartOpen((open) => !open)}>FILE</button>
        <button onClick={() => openApp("home")}>DESKTOP</button>
        <button onClick={() => openApp("yearbook")}>ARCHIVE</button>
        <button onClick={() => setToast("Help files: open any desktop application to get started.")}>HELP</button>
      </div>
      <div className="system-topright"><span className="online-light"/> SESSION: {isAdmin ? "ADMIN" : "PARTICIPANT"} <span className="top-divider"/> {clock}</div>
    </header>

    <section className="desktop-workspace">
      <aside className="desktop-icons" aria-label="Desktop shortcuts">
        {availableApps.map((item) => <button key={item.id} className={`desktop-icon ${activeApp === item.id && windowOpen ? "selected" : ""}`} onClick={() => openApp(item.id)}>
          <span className={`desktop-icon-art icon-${item.id}`}>{item.icon}</span><span>{item.label}</span>
        </button>)}
        <button className="desktop-icon" onClick={() => {if(me&&northstarEnabled&&recycleClicks>=4){setCrashOpen(true);setRecycleClicks(0);}else{setRecycleClicks(v=>v+1);setToast("The recycle bin is empty.");}}}><span className="desktop-icon-art"><Trash2 size={21}/></span><span>Recycle Bin</span></button>
      </aside>

      {windowOpen ? <section className={`app-window ${maximized ? "app-window-max" : ""}`}>
        <header className="window-titlebar">
          <div className="window-title-left"><span className="window-app-symbol">✦</span><span>{activeLabel}</span><small>{activeFile}</small></div>
          <div className="window-controls">
            <button title="Minimise" onClick={() => setWindowOpen(false)}><Minus size={13}/></button>
            <button title="Maximise" onClick={() => setMaximized((value) => !value)}>□</button>
            <button title="Close" onClick={() => setWindowOpen(false)}><X size={14}/></button>
          </div>
        </header>
        <div className="window-toolbar"><span>◀</span><span>▶</span><span>↑</span><div className="toolbar-address"><LockKeyhole size={12}/><span>C:\\NORTHPOLE\\{activeFile}</span></div><button onClick={() => setToast("System files are up to date.")}><RefreshIcon/></button></div>
        <div className="window-content">
          {activeApp === "home" && <HomeApp data={data} me={me} isAdmin={isAdmin} missionPercent={missionPercent} onOpen={openApp} onSecret={()=>secret("notice")} />}
          {activeApp === "preferences" && me && <PreferencesApp data={data} me={me} assignmentsPublished={data.assignmentsPublished} draft={preferenceDraft} setDraft={setPreferenceDraft} onSave={savePreferences} />}
          {activeApp === "directory" && <DirectoryApp data={data} me={me} isAdmin={isAdmin} />}
          {activeApp === "wishlist" && <WishlistApp me={me} assignedPerson={assignedPerson} ownWishlist={ownWishlist} wishName={wishName} setWishName={setWishName} wishDescription={wishDescription} setWishDescription={setWishDescription} wishBudget={wishBudget} setWishBudget={setWishBudget} wishUrl={wishUrl} setWishUrl={setWishUrl} wishPriority={wishPriority} setWishPriority={setWishPriority} wishPhoto={wishPhoto} setWishPhoto={setWishPhoto} onWishPhotoChange={onWishPhotoChange} wishPhotoError={wishPhotoError} wishlistPublic={me?.wishlistPublic ?? false} onToggleVisibility={(value) => me && updateParticipant(me.id, { wishlistPublic: value })} onAdd={addWish} onDelete={deleteWish} />}
          {activeApp === "recipient" && me && <RecipientApp recipient={assignedPerson} published={data.assignmentsPublished} solved={hasSolved||!!me.giftOverride} budget={data.budget} onOpen={openApp}/>}
          {activeApp === "roast" && me && <RoastRoom target={assignedRoastPerson} outgoing={sentMessages.filter(m=>m.kind==="roast")} incoming={receivedMessages.filter(m=>m.kind==="roast")} onSend={sendAssignedRoast}/>}
          {activeApp === "mail" && me && <MailApp me={me} participants={data.participants} roastTarget={assignedRoastPerson} assignmentsPublished={data.assignmentsPublished} incoming={receivedMessages} outgoing={sentMessages} mailTo={mailTo} setMailTo={setMailTo} mailKind={mailKind} setMailKind={setMailKind} mailBody={mailBody} setMailBody={setMailBody} onSend={sendMail} />}
          {activeApp === "mission" && me && <MissionApp tasks={MISSION_TASKS} isDone={autoDone} percent={missionPercent} onToggle={toggleMission} onOpen={id=>{if(id==="mail"&&assignedRoastPerson){setMailKind("roast");setMailTo(assignedRoastPerson.id);}openApp(id);}} assignedPerson={assignedPerson} roastTarget={assignedRoastPerson} assignmentsPublished={data.assignmentsPublished} />}
          {activeApp === "connections" && me && (REMOTE_MODE && data.connectionsV2 ? <ConnectionsV2 view={data.connectionsV2} questions={data.questions} answers={data.answers} people={data.participants} me={me} action={runRemoteAction}/> : <ConnectionsApp data={data} me={me} drafts={answerDrafts} setDrafts={setAnswerDrafts} onSubmit={submitAnswers} correctCount={correctCount} answeredCount={answeredCount} />)}
          {activeApp === "arcade" && <ArcadeApp />}
          {activeApp === "yearbook" && <YearbookApp data={data} onSecret={()=>secret("yearbook")} />}
          {activeApp === "profile" && me && <ProfileApp me={me} name={profileName} setName={setProfileName} bio={profileBio} setBio={setProfileBio} onSave={() => { if (REMOTE_MODE) { void runRemoteAction({ action: "profile.save", name: profileName.trim() || me.name, bio: profileBio.trim() }).then(() => setToast("Profile saved.")).catch((error) => setToast(error.message)); } else { updateParticipant(me.id, { name: profileName.trim() || me.name, bio: profileBio.trim() }); setToast("Profile saved."); } }} onPhotoChange={onPhotoChange} photoError={photoError} />}
          {activeApp==="northstar"&&me&&northstarEnabled&&<NorthstarPanel fragments={fragments} reward={data.northstarReward||(!REMOTE_MODE?"Thank you for making this Christmas a memory worth keeping.":"")} claim={claimFragment} archiveText={data.northstarArchiveText||""} archivePhotos={data.northstarArchivePhotos||[]}/>}
          {activeApp==="profile"&&me&&REMOTE_MODE&&<AccountSecurity action={p=>runRemoteAction(p,false)} onPasswordChanged={()=>{window.alert("Password changed. Please sign in again.");logOut();}}/>}
          {activeApp === "admin" && isAdmin && <AdminApp data={data} setAdminTab={setAdminTab} adminTab={adminTab} newParticipantName={newParticipantName} setNewParticipantName={setNewParticipantName} onAddParticipant={addParticipant} onRemoveParticipant={removeParticipant} onAssignTarget={assignTarget} onPublish={publishAssignments} canPublish={canPublish} onEventChange={updateEvent} newQuestion={newQuestion} setNewQuestion={setNewQuestion} onAddQuestion={addConnectionQuestion} onQuestionWinner={setQuestionWinner} newAccessCode={newAccessCode} backendConnected={REMOTE_MODE} upgradeAction={runRemoteAction} />}
        </div>
        <footer className="window-status"><span><i/> READY</span><span>{isAdmin ? "ORGANISER MODE" : `SIGNED IN: ${me?.name.toUpperCase()}`} · {REMOTE_MODE ? "SUPABASE MODE" : "LOCAL DEMO"}</span></footer>
      </section> : <DesktopNote onOpen={() => { setWindowOpen(true); setActiveApp("home"); }} />}
    </section>

    {startOpen && <div className="start-menu"><div className="start-menu-ribbon">NORTH POLE<br/>NETWORK</div><div className="start-menu-list">
      {availableApps.map((item) => <button key={item.id} onClick={() => openApp(item.id)}>{item.icon}<span>{item.label}</span><ChevronRight size={13}/></button>)}
      <hr/><button onClick={logOut}><LogOut size={17}/><span>Log Out</span></button>
    </div></div>}

    <footer className="system-taskbar">
      <button className="start-button" onClick={() => setStartOpen((open) => !open)}><span>▦</span> START</button>
      <div className="taskbar-running"><button className={windowOpen ? "running-active" : ""} onClick={() => setWindowOpen(true)}><span>✦</span>{activeLabel}</button></div>
      <div className="taskbar-right"><span className="taskbar-holly">✳</span><span>{isAdmin ? "ADMIN CONSOLE" : me?.name.toUpperCase()}</span><span className="taskbar-time">{clock}</span><button className="logout-task" onClick={logOut} title="Log out"><LogOut size={14}/></button></div>
    </footer>
    {toast && <div className="system-toast"><Check size={15}/><span>{toast}</span><button onClick={() => setToast("")}><X size={13}/></button></div>}
  </main>;
}

function RefreshIcon() { return <Download size={13}/>; }

function LoginScreen({ code, setCode, password, setPassword, confirmPassword, setConfirmPassword, needsPasswordSetup, error, onSubmit, backendMode, loginMode, setLoginMode }: { code: string; setCode: (value: string) => void; password: string; setPassword: (value: string) => void; confirmPassword: string; setConfirmPassword: (value: string) => void; needsPasswordSetup: boolean; error: string; onSubmit: (event: FormEvent) => void | Promise<void>; backendMode: boolean; loginMode: "participant" | "admin"; setLoginMode: (mode: "participant" | "admin") => void }) {
  return <main className="login-screen">
    <div className="login-stars">✳　·　✦　·　✳　·　✦　·　✳</div>
    <div className="login-computer">
      <div className="login-bezel"><div className="login-screen-inner">
        <div className="login-brand"><span className="login-pixel">▦</span><div><small>THE NORTH POLE DIGITAL NETWORK</small><h1>SANTA OS <em>2000</em></h1></div></div>
        <div className="login-divider"/>
        <p className="login-kicker">WELCOME, VISITOR</p>
        {backendMode && <div className="login-mode-switch"><button type="button" className={loginMode === "participant" ? "active" : ""} onClick={() => setLoginMode("participant")}>PARTICIPANT</button><button type="button" className={loginMode === "admin" ? "active" : ""} onClick={() => setLoginMode("admin")}>ORGANISER</button></div>}
        <h2>{backendMode && loginMode === "admin" ? "Organiser sign in." : "Insert your access code."}</h2>
        <p className="login-subtitle">You will have one person to gift and one person to roast. Your gift recipient will only be revealed after you successfully complete The Monsoon Ledger and the organiser publishes assignments.</p>
        <form onSubmit={onSubmit} className="login-form"><label htmlFor="access-code">{backendMode && loginMode === "admin" ? "ORGANISER EMAIL" : "PARTICIPANT ACCESS CODE"}</label><input id="access-code" value={code} onChange={(event) => setCode(event.target.value)} placeholder={backendMode && loginMode === "admin" ? "organiser@example.com" : "SANTA-AB12CD34"} autoComplete="username"/><label htmlFor="access-password">{needsPasswordSetup ? "CREATE A PASSWORD · 8 CHARACTERS MINIMUM" : "PASSWORD"}</label><input id="access-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={needsPasswordSetup ? "Create a password" : "Enter your password"} autoComplete="current-password"/><label className="login-confirm-label" htmlFor="confirm-password">{needsPasswordSetup ? "CONFIRM YOUR PASSWORD" : ""}</label>{needsPasswordSetup && <input id="confirm-password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Repeat your password" autoComplete="new-password"/>}<button type="submit">{needsPasswordSetup ? "SET PASSWORD & ENTER" : "LOG IN"} <ArrowUpRight size={15}/></button>{error && <p className="login-error">{error}</p>}</form>
        <div className="login-bottom"><span><i/> NETWORK READY</span><span>VERSION 4.0.0</span></div>
      </div></div>
      <div className="login-monitor-foot"><div className="monitor-led"/><span>NORTH POLE NETWORK</span><span>CRT DISPLAY</span></div>
    </div>
    {!backendMode && <div className="demo-access"><strong>LOCAL PREVIEW ACCESS</strong><span>Participant: <code>SANTA-01</code></span><span>Organiser: <code>ADMIN-DEMO</code></span><small>These are demo codes only. This prototype stores data in this browser.</small></div>}
    <div className="login-copyright">© NORTH POLE NETWORK · ALL GIFTS RESERVED</div>
  </main>;
}

function DesktopNote({ onOpen }: { onOpen: () => void }) {
  return <div className="desktop-note"><div className="note-computer">▦</div><h2>YOUR DESKTOP IS READY.</h2><p>Open an application from the desktop or Start menu.</p><button onClick={onOpen}>OPEN WELCOME.EXE</button></div>;
}

function HomeApp({ data, me, isAdmin, missionPercent, onOpen, onSecret }: { data: SantaData; me: Participant | null; isAdmin: boolean; missionPercent: number; onOpen: (id: AppId) => void; onSecret:()=>void }) {
  const participantCount = data.participants.length;
  return <div className="home-app">
    <div className="home-hero">
      <div className="home-hero-copy"><div className="eyebrow"><span/> NORTH POLE DIGITAL NETWORK · EVENT TERMINAL</div><p className="hero-year">{data.eventName}</p><h1>MAKE THIS<br/><em>ONE TO REMEMBER.</em></h1><p className="hero-intro">A little mystery. A little mischief. A lot of Christmas spirit. Your Secret Santa universe starts here.</p>
        <button className="primary-button" onClick={() => onOpen(isAdmin ? "admin" : "preferences")}>{isAdmin ? "OPEN CONTROL PANEL" : "CHOOSE YOUR THREE"} <ArrowUpRight size={15}/></button>
      </div>
      <div className="hero-sticker" role="button" tabIndex={0} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onSecret();}}} onClick={onSecret}><span>✳</span><b>SECRET<br/>SANTA</b><small>ISSUE Nº 04</small></div>
      <div className="hero-side-label">EST. AT THE NORTH POLE · 2000</div>
    </div>
    {!isAdmin&&<section className="paper-panel santa-upgrade-panel"><h2>Christmas is not going to be that simple.</h2><p>You have one person to gift and one person to roast. Your gift recipient will only be revealed after you successfully complete The Monsoon Ledger and the organiser publishes assignments.</p><ol><li>Choose three preferred participants.</li><li>Prepare your wishlist.</li><li>Solve The Monsoon Ledger.</li><li>Prepare a playful roast for your assigned roast target.</li></ol><button className="primary-button" onClick={()=>onOpen("arcade")}>Open The Monsoon Ledger</button></section>}
    <div className="home-stats">
      <div><span>PARTICIPANTS</span><strong>{participantCount.toString().padStart(2, "0")}</strong><small>ON THE NETWORK</small></div>
      <div><span>GIFT EXCHANGE</span><strong className="stat-date">{displayDate(data.exchangeDate).split(" ").slice(0, 2).join(" ")}</strong><small>{timeRemaining(data.exchangeDate)}</small></div>
      <div><span>GIFT BUDGET</span><strong className="stat-budget">{data.budget || "TBC"}</strong><small>ORGANISER'S GUIDELINE</small></div>
      <div><span>YOUR PROGRESS</span><strong>{isAdmin ? `${data.assignmentsPublished ? "LIVE" : "SETUP"}` : `${missionPercent}%`}</strong><small>{isAdmin ? "EVENT STATUS" : "MISSION COMPLETE"}</small></div>
    </div>
    <div className="home-lower-grid">
      <section className="paper-panel notice-panel"><div className="panel-heading"><span>✦</span> THE NOTICE BOARD <small>NO. 004</small></div><h2>{isAdmin ? "THE EVENT IS IN YOUR HANDS." : "YOUR SECRET MISSION AWAITS."}</h2><p>{isAdmin ? "Manage the roster, review the three-name preferences, make the final gift assignments and publish them when you're ready." : data.assignmentsPublished && me?.assignedTo ? `Your assignment has been released. Open Mission Tracker to meet ${data.participants.find((p) => p.id === me.assignedTo)?.name ?? "your recipient"}.` : "Choose three people you would enjoy gifting. The organiser will review your preferences. Solve The Monsoon Ledger to unlock your published gift assignment; the roast target is revealed at publication."}</p><button className="text-link" onClick={() => onOpen(isAdmin ? "admin" : "mission")}>READ THE NOTICE <ChevronRight size={14}/></button></section>
      <section className="quick-launch"><div className="panel-heading">QUICK LAUNCH <small>APPLICATIONS</small></div><div className="quick-launch-grid">
        {isAdmin ? <>
          <button onClick={() => onOpen("admin")}><span className="quick-icon peach"><Settings size={20}/></span><b>Control Panel</b><small>ADMIN.EXE</small></button>
          <button onClick={() => onOpen("directory")}><span className="quick-icon blue"><Users size={20}/></span><b>People</b><small>DIRECTORY</small></button>
          <button onClick={() => onOpen("arcade")}><span className="quick-icon green"><Zap size={20}/></span><b>Arcade</b><small>PLAY.GAMES</small></button>
          <button onClick={() => onOpen("yearbook")}><span className="quick-icon lilac"><Archive size={20}/></span><b>Yearbook</b><small>PHOTO.ARCHIVE</small></button>
        </> : <>
          <button onClick={() => onOpen("wishlist")}><span className="quick-icon peach"><Star size={20}/></span><b>Wishlist</b><small>GIFT.IDEAS</small></button>
          <button onClick={() => onOpen("recipient")}><span className="quick-icon peach"><Gift size={20}/></span><b>My Recipient</b><small>SEALED ASSIGNMENT</small></button>
          <button onClick={() => onOpen("roast")}><span className="quick-icon blue"><MessageSquare size={20}/></span><b>Roast Room</b><small>ANONYMOUS</small></button>
          <button onClick={() => onOpen("mail")}><span className="quick-icon blue"><Mail size={20}/></span><b>Santa Mail</b><small>ANONYMOUS</small></button>
          <button onClick={() => onOpen("arcade")}><span className="quick-icon green"><Zap size={20}/></span><b>Arcade</b><small>PLAY.GAMES</small></button>
          <button onClick={() => onOpen("yearbook")}><span className="quick-icon lilac"><Archive size={20}/></span><b>Yearbook</b><small>PHOTO.ARCHIVE</small></button>
        </>}
      </div></section>
    </div>
    <div className="home-footnote"><span>✳</span> REMEMBER: THE BEST GIFTS ARE THE ONES THAT FEEL PERSONAL. <span>✳</span></div>
  </div>;
}

function PreferencesApp({ data, me, assignmentsPublished, draft, setDraft, onSave }: { data: SantaData; me: Participant; assignmentsPublished: boolean; draft: string[]; setDraft: (value: string[]) => void; onSave: (event: FormEvent) => void }) {
  const update = (index: number, value: string) => setDraft(draft.map((item, i) => i === index ? value : item));
  const selected = draft.filter(Boolean);
  return <div className="content-page preferences-page">
    <PageHeading kicker="GIFTING PREFERENCES · PRIVATE SUBMISSION" title="Who do you want to gift this year?" desc="Pick three people you'd be excited to surprise. These are preferences, not assignments. The organiser will make the final Secret Santa matches." stamp="FORM 03-A"/>
    <div className="preference-warning"><Shield size={18}/><div><strong>YOUR PICKS STAY PRIVATE.</strong><p>Other participants cannot see your choices. The organiser can review them while preparing the final assignments.</p></div></div>
    <form onSubmit={onSave} className="preference-form">
      {[0, 1, 2].map((index) => <label className="preference-row" key={index}><span className="preference-number">0{index + 1}</span><span className="preference-copy"><b>{["FIRST PICK", "SECOND PICK", "THIRD PICK"][index]}</b><small>{["Your top choice", "Another person you'd enjoy gifting", "One more name for the organiser to consider"][index]}</small></span><select value={draft[index] ?? ""} onChange={(event) => update(index, event.target.value)} disabled={assignmentsPublished}><option value="">Choose a participant…</option>{data.participants.filter((person) => person.id !== me.id && (!selected.includes(person.id) || person.id === draft[index])).map((person) => <option value={person.id} key={person.id}>{person.name}</option>)}</select></label>)}
      <div className="form-footer"><span>{selected.length}/3 UNIQUE NAMES SELECTED</span><button className="primary-button" type="submit" disabled={selected.length !== 3 || assignmentsPublished}>{assignmentsPublished ? "PREFERENCES CLOSED" : "SAVE MY PICKS"} <ArrowUpRight size={15}/></button></div>
    </form>
    <div className="preference-status"><div className="status-icon">{me.preferences.length === 3 ? <Check size={20}/> : <Info size={20}/>}</div><div><b>{assignmentsPublished ? "PREFERENCES LOCKED" : me.preferences.length === 3 ? "PREFERENCES RECEIVED" : "WAITING FOR YOUR PICKS"}</b><p>{assignmentsPublished ? "The organiser has published the final matches. Your preferences are now locked." : me.preferences.length === 3 ? "Your organiser has your three choices. You can update them until assignments are published." : "Once you save three names, your submission will appear in the organiser's control panel."}</p></div><span>{me.preferences.length === 3 ? "SAVED" : "PENDING"}</span></div>
    {me.preferences.length === 3 && <div className="saved-picks"><b>YOUR SAVED PREFERENCES</b><div>{me.preferences.map((id, index) => <span key={id}><i>0{index + 1}</i>{data.participants.find((person) => person.id === id)?.name ?? "Removed participant"}</span>)}</div></div>}
  </div>;
}

function PageHeading({ kicker, title, desc, stamp }: { kicker: string; title: string; desc: string; stamp: string }) {
  return <div className="page-heading"><div><div className="eyebrow"><span/>{kicker}</div><h1>{title}</h1><p>{desc}</p></div><div className="heading-stamp">{stamp}<b>✳</b></div></div>;
}

function DirectoryApp({ data, me, isAdmin }: { data: SantaData; me: Participant | null; isAdmin: boolean }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = data.participants.find((person) => person.id === selectedId) ?? null;
  const scoresFor = (personId: string) => data.questions.filter((question) => question.correctId && data.answers[question.id]?.[personId] === question.correctId).length;
  const canSeeWishlist = (person: Participant) => isAdmin || person.id === me?.id || person.wishlistPublic || Boolean(data.assignmentsPublished && me?.assignedTo === person.id && (REMOTE_MODE ? me.ledgerCompleted||me.giftOverride : typeof window!=="undefined"&&localStorage.getItem("santa-ledger-complete-"+me.id)==="yes"));
  return <div className="content-page directory-page">
    <PageHeading kicker="PARTICIPANT DIRECTORY · NORTH POLE NETWORK" title={selected ? selected.name : "Meet the people."} desc={selected ? "Profile, gift ideas and event badges." : "Get to know the people taking part. Open a profile to see their introduction and any wishlist items they've chosen to share."} stamp="DIRECTORY.EXE"/>
    {selected ? <><button className="directory-back" onClick={() => setSelectedId(null)}>← BACK TO DIRECTORY</button><div className="directory-profile paper-panel"><PersonAvatar person={selected} size="large"/><div className="directory-profile-main"><h2>{selected.name}</h2><p>{selected.bio || "This participant hasn't added an introduction yet."}</p><div className="directory-badges">{scoresFor(selected.id) >= 2 && <span><Award size={12}/> MIND READER</span>}{scoresFor(selected.id) === 1 && <span><Star size={12}/> SHARP EYE</span>}<span>SECRET SANTA IV</span></div></div></div><div className="directory-wishlist-head"><h3>WISHLIST</h3><span>{canSeeWishlist(selected) ? `${selected.wishlist.length} IDEAS` : "PRIVATE"}</span></div>{canSeeWishlist(selected) ? (selected.wishlist.length ? <div className="wish-card-grid">{selected.wishlist.map((item, index) => <article className="wish-card" key={item.id}><div className="wish-card-top"><span>GIFT IDEA Nº {String(index + 1).padStart(2, "0")}</span><span>{item.priority.toUpperCase()}</span></div><div className="wish-gift-art">{item.photo ? <img src={item.photo} alt={item.name}/> : ["✳", "✦", "❖", "◇"][index % 4]}</div><h3>{item.name}</h3><p>{item.description || "No extra details added."}</p><div className="wish-card-bottom"><span>{item.budget || "PRICE NOT SET"}</span>{item.url && <a href={item.url} target="_blank" rel="noreferrer">VIEW ITEM <ArrowUpRight size={12}/></a>}</div></article>)}</div> : <div className="empty-state"><Star size={26}/><b>NO WISHLIST ITEMS YET.</b></div>) : <div className="locked-note"><LockKeyhole size={17}/><span><b>THIS WISHLIST IS PRIVATE</b><small>Only the participant, organiser and assigned Secret Santa can see it.</small></span></div>}</> : <div className="directory-grid">{data.participants.map((person, index) => <button className="directory-card" key={person.id} onClick={() => setSelectedId(person.id)}><div className="directory-photo" style={{ background: `linear-gradient(145deg, hsl(${(index * 37 + 12) % 360} 35% 63%), hsl(${(index * 37 + 38) % 360} 32% 35%))` }}>{person.photo ? <img src={person.photo} alt=""/> : <span>{safeInitials(person.name)}</span>}</div><div className="directory-card-text"><b>{person.name}</b><small>{person.bio || "NORTH POLE NETWORK MEMBER"}</small><span>{person.wishlistPublic ? "WISHLIST PUBLIC" : "WISHLIST PRIVATE"} · {person.wishlist.length} IDEAS</span></div><ChevronRight size={15}/></button>)}</div>}
  </div>;
}

function WishlistApp({ me, assignedPerson, ownWishlist, wishName, setWishName, wishDescription, setWishDescription, wishBudget, setWishBudget, wishUrl, setWishUrl, wishPriority, setWishPriority, wishPhoto, setWishPhoto, onWishPhotoChange, wishPhotoError, wishlistPublic, onToggleVisibility, onAdd, onDelete }: {
  me: Participant | null; assignedPerson: Participant | null; ownWishlist: WishItem[]; wishName: string; setWishName: (v: string) => void; wishDescription: string; setWishDescription: (v: string) => void; wishBudget: string; setWishBudget: (v: string) => void; wishUrl: string; setWishUrl: (v: string) => void; wishPriority: string; setWishPriority: (v: string) => void; wishPhoto: string; setWishPhoto: (v: string) => void; onWishPhotoChange: (event: ChangeEvent<HTMLInputElement>) => void; wishPhotoError: string; wishlistPublic: boolean; onToggleVisibility: (value: boolean) => void; onAdd: (event: FormEvent) => void; onDelete: (id: string) => void;
}) {
  return <div className="content-page wishlist-page">
    <PageHeading kicker="GIFT CATALOGUE · PRIVATE TO YOU & YOUR SANTA" title="Your wishlist." desc="Save gift ideas, links and little hints. Other participants can browse this list in the directory while visibility is enabled. Your assigned Santa always gets access after assignments are released." stamp="GIFT.DAT"/>
    {me && <div className="wishlist-privacy-toggle"><label><input type="checkbox" checked={wishlistPublic} onChange={(event) => onToggleVisibility(event.target.checked)}/><span><b>Share my wishlist in the participant directory</b><small>Your assigned Secret Santa can always see it after assignments are released.</small></span></label><span>{wishlistPublic ? "PUBLIC" : "PRIVATE"}</span></div>}
    <div className="wishlist-layout">
      <section className="wishlist-add paper-panel"><div className="panel-heading">＋ ADD A NEW GIFT IDEA <small>NEW ITEM</small></div><form onSubmit={onAdd}>
        <label>ITEM NAME<input value={wishName} onChange={(e) => setWishName(e.target.value)} placeholder="e.g. A good desk lamp" required/></label>
        <label>DESCRIPTION / HINT<textarea value={wishDescription} onChange={(e) => setWishDescription(e.target.value)} placeholder="Colour, size, style, why you like it…" rows={3}/></label>
        <div className="two-fields"><label>PRICE RANGE<input value={wishBudget} onChange={(e) => setWishBudget(e.target.value)} placeholder="e.g. ₹500–₹900"/></label><label>PRIORITY<select value={wishPriority} onChange={(e) => setWishPriority(e.target.value)}><option>Dream gift</option><option>Would love</option><option>Nice to have</option></select></label></div>
        <label>GIFT PHOTO <input type="file" accept="image/*" onChange={onWishPhotoChange}/></label>{wishPhotoError && <p className="field-error">{wishPhotoError}</p>}{wishPhoto && <div className="wish-photo-preview"><img src={wishPhoto} alt="Gift idea preview"/><button type="button" onClick={() => setWishPhoto("")}>REMOVE PHOTO</button></div>}
        <label>PRODUCT LINK <input type="url" value={wishUrl} onChange={(e) => setWishUrl(e.target.value)} placeholder="https://…"/></label>
        <button className="primary-button" type="submit"><Plus size={15}/> ADD TO WISHLIST</button>
      </form></section>
      <section className="wishlist-items"><div className="panel-heading">MY GIFT IDEAS <small>{ownWishlist.length.toString().padStart(2, "0")} ITEMS</small></div>
        {ownWishlist.length ? <div className="wish-card-grid">{ownWishlist.map((item, index) => <article className="wish-card" key={item.id}><div className="wish-card-top"><span>IDEA Nº {String(index + 1).padStart(2, "0")}</span><button onClick={() => onDelete(item.id)} title="Remove item"><Trash2 size={14}/></button></div><div className="wish-gift-art">{item.photo ? <img src={item.photo} alt={item.name}/> : ["✳", "✦", "❖", "◇"][index % 4]}</div><h3>{item.name}</h3><p>{item.description || "No extra details added."}</p><div className="wish-card-bottom"><span>{item.priority.toUpperCase()} · {item.budget || "PRICE NOT SET"}</span>{item.url && <a href={item.url} target="_blank" rel="noreferrer">VIEW ITEM <ArrowUpRight size={12}/></a>}</div></article>)}</div> : <div className="empty-state"><Package size={30}/><b>YOUR WISHLIST IS EMPTY.</b><p>Add a few ideas to make gift shopping a little easier.</p></div>}
        {assignedPerson && <div className="assigned-wishlist"><div className="assigned-wishlist-head"><div><div className="eyebrow"><span/> YOUR SECRET SANTA ASSIGNMENT</div><h2>{assignedPerson.name}'s wishlist</h2><p>Use these ideas as inspiration. The surprise is still yours to plan.</p></div><PersonAvatar person={assignedPerson} size="large"/></div>{assignedPerson.wishlist.length ? <div className="recipient-wishes">{assignedPerson.wishlist.map((item) => <article key={item.id}>{item.photo && <img src={item.photo} alt={item.name}/>}<b>{item.name}</b><span>{item.description}</span><small>{item.priority} · {item.budget}</small>{item.url && <a href={item.url} target="_blank" rel="noreferrer">OPEN LINK <ArrowUpRight size={11}/></a>}</article>)}</div> : <p className="muted-note">This person hasn't added wishlist ideas yet.</p>}</div>}
        {me && !assignedPerson && <div className="locked-note"><LockKeyhole size={18}/><span><b>RECIPIENT WISHLIST LOCKED</b><small>Solve The Monsoon Ledger and wait for the organiser to publish the assignments.</small></span></div>}
      </section>
    </div>
  </div>;
}

function PersonAvatar({ person, size = "normal" }: { person: Participant; size?: "normal" | "large" }) {
  return <div className={`person-avatar ${size === "large" ? "avatar-large" : ""}`}>{person.photo ? <img src={person.photo} alt={`${person.name} profile`}/> : <span>{safeInitials(person.name)}</span>}</div>;
}

function MailApp({ me, participants, roastTarget, assignmentsPublished, incoming, outgoing, mailTo, setMailTo, mailKind, setMailKind, mailBody, setMailBody, onSend }: {
  me: Participant; participants: Participant[]; roastTarget: Participant | null; assignmentsPublished: boolean; incoming: SantaMessage[]; outgoing: SantaMessage[]; mailTo: string; setMailTo: (v: string) => void; mailKind: "note" | "roast"; setMailKind: (v: "note" | "roast") => void; mailBody: string; setMailBody: (v: string) => void; onSend: (event: FormEvent) => void;
}) {
  const [mailView, setMailView] = useState<"inbox" | "sent" | "compose">("inbox");
  return <div className="content-page mail-page">
    <PageHeading kicker="NORTH POLE POSTAL SERVICE · ENCRYPTED ROUTING" title="Santa Mail." desc="Send anonymous notes, ask for hints or deliver a harmless roast. The recipient sees the message, not the sender." stamp="MAIL.EXE"/>
    <div className="mail-toolbar"><button className={mailView === "inbox" ? "active" : ""} onClick={() => setMailView("inbox")}><Inbox size={15}/> INBOX <b>{incoming.length}</b></button><button className={mailView === "sent" ? "active" : ""} onClick={() => setMailView("sent")}><Send size={15}/> SENT</button><button className={mailView === "compose" ? "active" : ""} onClick={() => setMailView("compose")}><Plus size={15}/> COMPOSE</button></div>
    {mailView === "compose" ? <form className="compose-panel paper-panel" onSubmit={(event) => { onSend(event); setMailView("sent"); }}>
      <div className="panel-heading">NEW TRANSMISSION <small>ANONYMOUS</small></div>
      <label>RECIPIENT<select value={mailTo} onChange={(e) => setMailTo(e.target.value)} required disabled={mailKind === "roast"}><option value="">Select a participant…</option>{(mailKind === "roast" ? (roastTarget ? [roastTarget] : []) : participants.filter((p) => p.id !== me.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>{mailKind === "roast" && <small className="roast-target-note">YOUR ASSIGNED ROAST TARGET: {roastTarget?.name ?? "NOT YET RELEASED"}</small>}
      <div className="mail-mode"><button type="button" className={mailKind === "note" ? "chosen" : ""} onClick={() => setMailKind("note")}><Mail size={16}/> SECRET NOTE</button><button type="button" className={mailKind === "roast" ? "chosen roast" : ""} onClick={() => { if (assignmentsPublished && roastTarget) { setMailKind("roast"); setMailTo(roastTarget.id); } }} disabled={!assignmentsPublished || !roastTarget}><Sparkles size={16}/> FRIENDLY ROAST</button></div>
      <label>MESSAGE<textarea value={mailBody} onChange={(e) => setMailBody(e.target.value)} rows={6} placeholder={mailKind === "roast" ? "Keep it funny. Keep it kind." : "Write your anonymous message…"} required/></label>
      <div className="compose-bottom"><small>YOUR IDENTITY WILL BE HIDDEN FROM THE RECIPIENT.</small><button className="primary-button" type="submit" disabled={!mailTo || !mailBody.trim()}><Send size={14}/> SEND ANONYMOUSLY</button></div>
    </form> : <div className="mail-list">{(mailView === "inbox" ? incoming : outgoing).length ? (mailView === "inbox" ? incoming : outgoing).map((message) => {
      const other = participants.find((p) => p.id === (mailView === "inbox" ? message.fromId : message.toId));
      return <article className={`mail-letter ${message.kind === "roast" ? "roast-letter" : ""}`} key={message.id}><div className="letter-stamp">{message.kind === "roast" ? "✳" : "✉"}</div><div className="letter-content"><div className="letter-meta"><b>{message.kind === "roast" ? "ROAST-O-GRAM" : "ANONYMOUS LETTER"}</b><span>{new Date(message.sentAt).toLocaleDateString("en-IN")}</span></div><p>{message.body}</p><small>{mailView === "inbox" ? "FROM: ANONYMOUS SANTA" : `TO: ${other?.name ?? "UNKNOWN"}`} · IDENTITY SEALED</small></div></article>;
    }) : <div className="empty-state"><Mail size={30}/><b>{mailView === "inbox" ? "NO NEW MAIL." : "NOTHING IN SENT ITEMS."}</b><p>{mailView === "inbox" ? "Your secret inbox is quiet. For now." : "Messages you send will appear here."}</p><button className="secondary-button" onClick={() => setMailView("compose")}>WRITE A MESSAGE</button></div>}</div>}
    <div className="mail-footnote"><LockKeyhole size={14}/> Messages are anonymous to participants. The organiser can inspect sender and recipient details for moderation.</div>
  </div>;
}

function MissionApp({ tasks, isDone, percent, onToggle, onOpen, assignedPerson, roastTarget, assignmentsPublished }: { tasks: typeof MISSION_TASKS; isDone: (id: string) => boolean; percent: number; onToggle: (id: string) => void; onOpen:(id:AppId)=>void; assignedPerson: Participant | null; roastTarget: Participant | null; assignmentsPublished: boolean }) {
  const destinations:Record<string,{app:AppId;label:string}>={profile:{app:"profile",label:"Open profile"},preferences:{app:"preferences",label:"Choose names"},wishlist:{app:"wishlist",label:"Open wishlist"},connections:{app:"connections",label:"Answer questions"},ledger:{app:"arcade",label:"Play Monsoon Ledger"},roast:{app:"roast",label:"Write roast"},gift:{app:"recipient",label:"Open recipient"}};
  return <div className="content-page mission-page">
    <PageHeading kicker="PERSONAL CHECKLIST · PROGRESS SAVED TO YOUR EVENT" title="Your Santa mission." desc="A good Secret Santa is a series of small, thoughtful moves. Keep track of your progress here." stamp="MISSION.LOG"/>
    <div className="mission-overview"><div className="mission-ring" style={{ "--progress": `${percent}%` } as CSSProperties}><div><b>{percent}%</b><small>COMPLETE</small></div></div><div className="mission-summary"><div className="eyebrow"><span/> FIELD REPORT</div><h2>{percent === 100 ? "MISSION ACCOMPLISHED." : "THE MISSION IS UNDERWAY."}</h2><p>{tasks.filter((task) => isDone(task.id)).length} of {tasks.length} objectives completed. Keep the surprise alive until exchange day.</p><div className="mission-progress"><span style={{ width: `${percent}%` }}/></div></div></div>
    <div className="mission-list">{tasks.map((task, index) => <div className={`mission-item ${isDone(task.id) ? "mission-done" : ""}`} key={task.id}><button type="button" className="mission-check" aria-label={task.label} aria-pressed={isDone(task.id)} disabled={task.automatic} onClick={()=>onToggle(task.id)}>{isDone(task.id) ? <Check size={15}/> : String(index + 1).padStart(2, "0")}</button><span className="mission-task-copy"><b>{task.label}</b><small>{task.hint}</small></span><span className="mission-task-state">{isDone(task.id) ? "DONE" : task.automatic ? "AUTO" : "MARK WHEN DONE"}</span>{destinations[task.id]&&<button type="button" className="secondary-button mission-go" onClick={()=>onOpen(destinations[task.id].app)}>{destinations[task.id].label} →</button>}{!task.automatic&&<button type="button" className="secondary-button mission-go" onClick={()=>onToggle(task.id)}>{isDone(task.id)?"Undo":"Mark done"}</button>}</div>)}</div>
    <div className="mission-assignment">{assignmentsPublished && assignedPerson ? <><div className="assignment-seal">✦</div><div><small>YOUR CONFIDENTIAL GIFT ASSIGNMENT</small><h3>{assignedPerson.name}</h3><p>Check their wishlist and plan a thoughtful surprise.</p></div><span className="assignment-status">RELEASED</span></> : <><div className="assignment-seal">?</div><div><small>YOUR CONFIDENTIAL GIFT ASSIGNMENT</small><h3>Still under wraps.</h3><p>Complete The Monsoon Ledger to reveal your published gift assignment.</p></div><span className="assignment-status pending">PENDING</span></>}</div>
    <div className="mission-assignment roast-assignment">{assignmentsPublished && roastTarget ? <><div className="assignment-seal">✉</div><div><small>YOUR ANONYMOUS ROAST TARGET</small><h3>{roastTarget.name}</h3><p>Keep it playful. The sender stays anonymous.</p></div><span className="assignment-status">RELEASED</span></> : <><div className="assignment-seal">?</div><div><small>YOUR ANONYMOUS ROAST TARGET</small><h3>Classified.</h3><p>The organiser will release your roast target with the gift assignments.</p></div><span className="assignment-status pending">PENDING</span></>}</div>
  </div>;
}

function RecipientApp({recipient,published,solved,budget,onOpen}:{recipient:Participant|null;published:boolean;solved:boolean;budget:string;onOpen:(id:AppId)=>void}) {
  return <div className="content-page"><PageHeading kicker="CONFIDENTIAL · GIFT ASSIGNMENT" title="My Recipient" desc="Your gift assignment is private to you and the organiser." stamp="RECIPIENT.DAT"/>
    {!recipient?<section className="retro-reveal paper-panel"><LockKeyhole size={38}/><h2>SEALED ASSIGNMENT</h2><p>{!published?"The organiser has not published assignments yet.":!solved?"Complete The Monsoon Ledger to open your assignment.":"Your assignment has not been set yet."}</p>{!solved&&<button className="primary-button" onClick={()=>onOpen("arcade")}>OPEN ARCADE</button>}<button className="secondary-button" onClick={()=>onOpen("mission")}>MISSION TRACKER</button></section>:<><section className="retro-reveal paper-panel"><PersonAvatar person={recipient} size="large"/><small>ASSIGNMENT RELEASED</small><h2>{recipient.name}</h2><p>{recipient.bio}</p><p>Gift budget: {budget||"Ask the organiser"}</p></section><h2>Recipient wishlist</h2>{recipient.wishlist.length?<div className="retro-gift-grid">{recipient.wishlist.map(wish=><article className="paper-panel retro-gift" key={wish.id}>{wish.photo&&<img src={wish.photo} alt={wish.name}/>}<small>{wish.priority}</small><h3>{wish.name}</h3><p>{wish.description}</p><p>{wish.budget}</p>{/^https?:\/\//i.test(wish.url)&&<a className="secondary-button" href={wish.url} target="_blank" rel="noreferrer">VIEW PRODUCT</a>}</article>)}</div>:<p className="paper-panel">No wishlist items available yet.</p>}</>}
  </div>;
}
function RoastRoom({target,outgoing,incoming,onSend}:{target:Participant|null;outgoing:SantaMessage[];incoming:SantaMessage[];onSend:(text:string)=>Promise<void>}) {
  const [body,setBody]=useState("");const [busy,setBusy]=useState(false);const [status,setStatus]=useState("");
  async function submit(e:FormEvent){e.preventDefault();setBusy(true);setStatus("");try{await onSend(body);setBody("");setStatus("Roast delivered anonymously.");}catch(error){setStatus(error instanceof Error?error.message:"Delivery failed.");}finally{setBusy(false);}}
  return <div className="content-page"><PageHeading kicker="ANONYMOUS POST · PLAYFUL ONLY" title="Roast Room" desc="Make them laugh, not feel small. The organiser can moderate and see the sender." stamp="ROAST.EXE"/>
  {target?<form className="paper-panel retro-roast-form" onSubmit={submit}><PersonAvatar person={target} size="large"/><h2>To: {target.name}</h2><label>Write your roast<textarea maxLength={2000} value={body} onChange={e=>setBody(e.target.value)} required placeholder="Keep it friendly, funny and personal…"/></label><small>{body.length}/2000</small><button className="primary-button" disabled={busy||!body.trim()}>{busy?"SENDING…":"SEND ANONYMOUS ROAST"}</button><p role="status">{status}</p></form>:<div className="paper-panel retro-reveal"><LockKeyhole size={30}/><h2>TARGET CLASSIFIED</h2><p>The organiser will release your roast target with assignments.</p></div>}
  <h2>Sent roasts ({outgoing.length})</h2>{outgoing.map(m=><article className="paper-panel retro-message" key={m.id}><small>{new Date(m.sentAt).toLocaleDateString()}</small><p>{m.body}</p></article>)}<h2>Received roasts ({incoming.length})</h2>{incoming.map(m=><article className="paper-panel retro-message" key={m.id}><small>ANONYMOUS</small><p>{m.body}</p></article>)}</div>;
}
function VoteResults({counts,people}:{counts:Record<string,number>;people:Participant[]}) {
 const total=Object.values(counts).reduce((a,b)=>a+b,0);
 return <div className="retro-votes"><h4>Group votes · {total} submitted</h4>{Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([id,count])=><div key={id}><span>{people.find(p=>p.id===id)?.name??"Former participant"}</span><progress max={total||1} value={count}/><b>{count}</b></div>)}</div>;
}
function ConnectionsApp({ data, me, drafts, setDrafts, onSubmit, correctCount, answeredCount }: { data: SantaData; me: Participant; drafts: Record<string, string>; setDrafts: (v: Record<string, string>) => void; onSubmit: (event: FormEvent) => void; correctCount: number; answeredCount: number }) {
  const activeQuestions = data.questions.filter((q) => q.active);
  return <div className="content-page connections-page">
    <PageHeading kicker="GROUP GAME · ROUND 01" title="How well do you know the gang?" desc="Make your picks, compare notes and see who really knows everyone. The organiser can reveal the majority choice or resolve a tie. Once revealed, picks are locked." stamp="CONNECT.EXE"/>
    <div className="connection-score"><div><Trophy size={19}/><span><b>{correctCount}</b><small>CORRECT PICKS</small></span></div><div><ClipboardList size={19}/><span><b>{answeredCount}/{activeQuestions.length}</b><small>ROUNDS ANSWERED</small></span></div><div><Award size={19}/><span><b>{correctCount >= 2 ? "MIND READER" : "IN TRAINING"}</b><small>YOUR BADGE STATUS</small></span></div></div>
    <form onSubmit={onSubmit} className="connection-question-list">{activeQuestions.map((question, index) => <section className="connection-question paper-panel" key={question.id}><div className="question-index">ROUND {String(index + 1).padStart(2, "0")}</div><h3>{question.prompt}</h3><select value={question.closed||question.correctId?data.answers[question.id]?.[me.id]??"":drafts[question.id]??""} disabled={Boolean(question.closed||question.correctId)} onChange={(event) => setDrafts({ ...drafts, [question.id]: event.target.value })}><option value="">Choose your answer…</option>{data.participants.filter((person) => person.id !== me.id).map((person) => <option value={person.id} key={person.id}>{person.name}</option>)}</select>{question.correctId && <div className={`answer-reveal ${(data.answers[question.id]?.[me.id] === question.correctId) ? "answer-correct" : "answer-wrong"}`}>{data.answers[question.id]?.[me.id] === question.correctId ? "✓ CORRECT PICK" : `THE GROUP ANSWER: ${data.participants.find((p) => p.id === question.correctId)?.name ?? "REVEALED"}`}</div>}{(question.closed||question.correctId)&&question.voteCounts&&<VoteResults counts={question.voteCounts} people={data.participants}/>}</section>)}
      {activeQuestions.length ? <div className="connection-submit"><span>YOUR ANSWERS CAN BE UPDATED UNTIL THE ROUND CLOSES.</span><button className="primary-button" type="submit">SAVE MY ANSWERS <ArrowUpRight size={15}/></button></div> : <div className="empty-state">No active rounds right now.</div>}
    </form>
  </div>;
}

function ArcadeApp() {
  const [launched, setLaunched] = useState(false);
  return <div className={`content-page arcade-page ${launched ? "arcade-launched" : ""}`}>
    {!launched ? <><PageHeading kicker="NORTH POLE GAME LIBRARY · INSERT DISC" title="The Arcade." desc="One disc. One mystery. A complete game hidden inside your Secret Santa computer." stamp="ARCADE.EXE"/>
      <div className="arcade-feature"><div className="arcade-cover"><div className="cover-disc"><div className="disc-center">ML</div><span>THE<br/>MONSOON<br/>LEDGER</span><small>PLAYTEST EDITION · 02.4</small></div><div className="cover-copy"><small>FEATURED GAME · RESEARCH / MYSTERY</small><h2>THE MONSOON LEDGER</h2><p>A genealogy research mystery. Search an archive, collect portraits and records, reconstruct the Vardhan family tree, and uncover the founder's succession secret.</p><div className="arcade-tags"><span>INVESTIGATION</span><span>ARCHIVE PUZZLE</span><span>SINGLE PLAYER</span></div><button className="arcade-launch" onClick={() => setLaunched(true)}>INSERT DISC & PLAY <ArrowUpRight size={15}/></button><a
  className="secondary-button"
  href="/arcade/monsoon-ledger"
  target="_blank"
  rel="noopener noreferrer"
  style={{ marginTop: "12px", display: "inline-flex" }}
>
  OPEN IN NEW TAB <ArrowUpRight size={15} />
</a></div></div></div>
      <div className="arcade-library-note"><Info size={17}/><span>Solve the mystery to unlock your gift assignment. Your research is saved on this device and synced privately when signed in. Successful completion is recorded in the event database.</span></div>
    </> : <><div className="arcade-running-head"><div><span className="eyebrow"><span/> DISC ACTIVE · GAME RUNNING</span><h2>THE MONSOON LEDGER</h2></div><div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <a className="secondary-button" href="/arcade/monsoon-ledger" target="_blank" rel="noopener noreferrer">OPEN IN NEW TAB <ArrowUpRight size={15}/></a>
          <button type="button" className="secondary-button" onClick={() => setLaunched(false)}>EJECT DISC</button>
        </div></div><div className="arcade-frame"><iframe title="The Monsoon Ledger research game" src="/arcade/monsoon-ledger" allow="fullscreen; autoplay"/></div></>}
  </div>;
}

function YearbookApp({ data, onSecret }: { data: SantaData; onSecret:()=>void }) {
  return <div className="content-page yearbook-page">
    <div className="yearbook-cover"><div className="yearbook-cover-kicker">THE OFFICIAL DIGITAL YEARBOOK · VOL. 04</div><div className="yearbook-cover-title">THE<br/><em>PEOPLE</em><br/>OF CHRISTMAS.</div><div className="yearbook-cover-meta"><span>{data.eventName}</span><span>{data.participants.length} CONTRIBUTORS</span><span>{displayDate(data.eventStart)} — {displayDate(data.eventEnd)}</span></div><div className="yearbook-cover-sparkle">✳</div></div>
    <div className="yearbook-intro"><div><div className="eyebrow"><span/> THE PHOTO ARCHIVE</div><h2>One year. Many characters. Too many inside jokes.</h2><p>A tiled wall of the people who made this edition. Add a profile photo to claim your square in the archive.</p></div><div className="yearbook-index">INDEX<br/><b>{String(data.participants.length).padStart(2, "0")}</b><small>PEOPLE</small></div></div>
    <div className="yearbook-mosaic">{data.participants.map((person, index) => <article className={`yearbook-tile tile-${index % 8}`} key={person.id}><div className="yearbook-photo" style={{ background: `linear-gradient(145deg, hsl(${(index * 37 + 12) % 360} 35% 63%), hsl(${(index * 37 + 38) % 360} 32% 35%))` }}>{person.photo ? <img src={person.photo} alt={`${person.name} portrait`}/> : <div className="yearbook-initials">{safeInitials(person.name)}</div>}<span className="photo-corner">✳</span></div><div className="yearbook-tile-caption"><b>{person.name}</b><small>{person.bio || (person.assignedTo ? "A member of the North Pole network" : "SECRET SANTA IV · CONTRIBUTOR")}</small>{person.id === "" ? null : <span>{person.preferences.length === 3 ? "PREFERENCES FILED" : "ON THE NICE LIST"}</span>}</div></article>)}</div>
    <div className="yearbook-footer"><span>THE NORTH POLE NETWORK</span><b role="button" tabIndex={0} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onSecret();}}} onClick={onSecret}>MEMORIES ARE FOREVER. GIFTS ARE TEMPORARY.</b><span>PAGE 001 — {String(data.participants.length).padStart(2, "0")}</span></div>
  </div>;
}

function ProfileApp({ me, name, setName, bio, setBio, onSave, onPhotoChange, photoError }: { me: Participant; name: string; setName: (v: string) => void; bio: string; setBio: (v: string) => void; onSave: () => void; onPhotoChange: (event: ChangeEvent<HTMLInputElement>) => void; photoError: string }) {
  return <div className="content-page profile-page">
    <PageHeading kicker="PERSONAL DIRECTORY · VISIBLE TO PARTICIPANTS" title="Your profile." desc="A little introduction makes the whole event feel more personal. Your photo will appear in the digital yearbook." stamp="PROFILE.DAT"/>
    <div className="profile-editor paper-panel"><div className="profile-photo-column"><div className="profile-photo-preview">{me.photo ? <img src={me.photo} alt="Your profile"/> : <span>{safeInitials(me.name)}</span>}</div><label className="upload-photo-button">UPLOAD PHOTO<input type="file" accept="image/*" onChange={onPhotoChange}/></label><small>JPG, PNG or WEBP · MAX 8 MB</small>{photoError && <p className="field-error">{photoError}</p>}</div><div className="profile-fields"><label>DISPLAY NAME<input value={name} onChange={(e) => setName(e.target.value)} maxLength={48}/></label><label>ABOUT YOU<textarea rows={5} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={240} placeholder="A few things you like, your favourite snack, a hint for your Secret Santa…"/></label><label>ACCESS CODE<input value={me.code} readOnly/></label><button className="primary-button" onClick={onSave}>SAVE PROFILE <Check size={15}/></button></div></div>
    <div className="profile-note"><Info size={16}/><span>Your profile name, introduction and photo are visible to the other participants. Your gift preferences and assignment remain private.</span></div>
  </div>;
}

function AdminApp({ data, setAdminTab, adminTab, newParticipantName, setNewParticipantName, onAddParticipant, onRemoveParticipant, onAssignTarget, onPublish, canPublish, onEventChange, newQuestion, setNewQuestion, onAddQuestion, onQuestionWinner, newAccessCode, backendConnected, upgradeAction }: {
  data: SantaData; setAdminTab: (tab: AdminTab) => void; adminTab: AdminTab; newParticipantName: string; setNewParticipantName: (v: string) => void; onAddParticipant: (event: FormEvent) => void; onRemoveParticipant: (id: string) => void; onAssignTarget: (personId: string, field: "assignedTo" | "roastTo", targetId: string) => void; onPublish: () => void; canPublish: boolean; onEventChange: (field: "eventName" | "eventStart" | "eventEnd" | "exchangeDate" | "budget", value: string) => void; newQuestion: string; setNewQuestion: (v: string) => void; onAddQuestion: (event: FormEvent) => void; onQuestionWinner: (questionId: string, winnerId: string, majority?:boolean) => void; newAccessCode: string; backendConnected: boolean; upgradeAction:(p:Record<string,unknown>)=>Promise<any>;
}) {
  const [copiedCode, setCopiedCode] = useState("");
  const tabs: { id: AdminTab; label: string; icon: ReactNode }[] = [
    { id: "overview", label: "Overview", icon: <BarChart3 size={15}/> }, { id: "participants", label: "Participants", icon: <Users size={15}/> },
    { id: "preferences", label: "Gift Picks", icon: <Gift size={15}/> }, { id: "assignments", label: "Assignments", icon: <Shield size={15}/> },
    { id: "wishlists", label: "Wishlists", icon: <Star size={15}/> }, { id: "mail", label: "Santa Mail", icon: <Mail size={15}/> },
    { id: "event", label: "Event Setup", icon: <CalendarDays size={15}/> }, { id: "connections", label: "Connections", icon: <Trophy size={15}/> }, { id: "progress", label: "Mission Progress", icon: <ClipboardList size={15}/> }
  ];
  if(backendConnected)tabs.push({id:"arcade-progress",label:"Arcade Progress",icon:<Monitor size={15}/>},{id:"upgrade",label:"Game & Security",icon:<Shield size={15}/>});
  const publishedCount = data.participants.filter((p) => p.preferences.length === 3).length;
  const assignmentCount = data.participants.filter((p) => p.assignedTo).length;
  const roastAssignmentCount = data.participants.filter((p) => p.roastTo).length;
  const wishlistCount = data.participants.filter((p) => p.wishlist.length > 0).length;
  return <div className="admin-app">
    <div className="admin-topline"><div><div className="eyebrow"><span/> ORGANISER ACCESS · {backendConnected ? "SUPABASE LIVE" : "LOCAL DEMO MODE"}</div><h1>Control Panel.</h1><p>Manage the event, review participant submissions and release the final assignments.</p></div><div className="admin-lock"><Shield size={18}/><span>ADMIN<br/>SESSION</span></div></div>
    <div className="admin-shell"><nav className="admin-nav">{tabs.map((tab) => <button className={adminTab === tab.id ? "active" : ""} key={tab.id} onClick={() => setAdminTab(tab.id)}>{tab.icon}<span>{tab.label}</span><ChevronRight size={13}/></button>)}</nav><div className="admin-body">
      {adminTab === "overview" && <div className="admin-section"><h2>EVENT OVERVIEW</h2><p className="section-subtitle">A live snapshot of your local demo event.</p><div className="admin-metrics"><Metric label="PARTICIPANTS" value={data.participants.length} icon={<Users size={18}/>}/><Metric label="PREFERENCES IN" value={`${publishedCount}/${data.participants.length}`} icon={<Gift size={18}/>}/><Metric label="WISHLISTS STARTED" value={`${wishlistCount}/${data.participants.length}`} icon={<Star size={18}/>}/><Metric label="ASSIGNMENTS MADE" value={`${assignmentCount}/${data.participants.length}`} icon={<Shield size={18}/>}/></div><div className="admin-callout"><div><b>ASSIGNMENT RELEASE</b><p>{data.assignmentsPublished ? "Roast targets are live; gift matches require game completion." : "Assignments are private until you publish them."}</p></div><span className={data.assignmentsPublished ? "live-pill" : "pending-pill"}>{data.assignmentsPublished ? "PUBLISHED" : "NOT PUBLISHED"}</span></div><div className="admin-overview-grid"><button onClick={() => setAdminTab("preferences")}><Gift size={19}/><b>Review gift preferences</b><small>{publishedCount} submissions received</small></button><button onClick={() => setAdminTab("assignments")}><Shield size={19}/><b>Set gift assignments</b><small>{assignmentCount} assignments drafted</small></button><button onClick={() => setAdminTab("mail")}><Mail size={19}/><b>Moderate Santa Mail</b><small>{data.messages.length} anonymous messages</small></button><button onClick={() => setAdminTab("event")}><CalendarDays size={19}/><b>Configure event</b><small>Dates, budget and event title</small></button><button onClick={() => setAdminTab("progress")}><ClipboardList size={19}/><b>Mission progress</b><small>Participant checklist overview</small></button></div></div>}

      {adminTab === "participants" && <div className="admin-section"><h2>PARTICIPANT DIRECTORY</h2><p className="section-subtitle">Manage the roster and issue access codes. New invite codes are shown once when created. Store and share them privately.</p>{newAccessCode && <div className="new-invite-panel"><div><b>NEW PARTICIPANT ACCESS CODE</b><code>{newAccessCode}</code><small>Share this privately. It will not be shown again after you leave this screen.</small></div><button type="button" className="secondary-button" onClick={() => void navigator.clipboard?.writeText(newAccessCode)}>COPY CODE</button></div>}<form onSubmit={onAddParticipant} className="add-participant-form"><input value={newParticipantName} onChange={(e) => setNewParticipantName(e.target.value)} placeholder="Participant's display name" required/><button className="primary-button" type="submit"><Plus size={14}/> ADD PERSON</button></form><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>PARTICIPANT</th><th>ACCESS CODE</th><th>PHOTO</th><th>WISHLIST</th><th/></tr></thead><tbody>{data.participants.map((person) => <tr key={person.id}><td><div className="admin-person"><PersonAvatar person={person}/><b>{person.name}</b></div></td><td><code>{person.code || (backendConnected ? "INVITE ISSUED" : "—")}</code>{person.code && <button className="copy-code" onClick={() => { void navigator.clipboard?.writeText(person.code); setCopiedCode(person.id); }} title="Copy access code">{copiedCode === person.id ? "COPIED" : "COPY"}</button>}</td><td>{person.photo ? "UPLOADED" : "—"}</td><td>{person.wishlist.length} ITEM(S)</td><td><button className="icon-danger" onClick={() => onRemoveParticipant(person.id)} title="Remove participant"><Trash2 size={14}/></button></td></tr>)}</tbody></table></div></div>}

      {adminTab === "preferences" && <div className="admin-section"><h2>THREE-NAME PREFERENCES</h2><p className="section-subtitle">Review each participant's private choices. Preferences are suggestions; you control the final match.</p><div className="preference-admin-list">{data.participants.map((person) => <article key={person.id}><div className="admin-person"><PersonAvatar person={person}/><b>{person.name}</b></div><div className="admin-preference-picks">{person.preferences.length ? person.preferences.map((id, i) => <span key={id}><i>0{i + 1}</i>{data.participants.find((p) => p.id === id)?.name ?? "Removed"}</span>) : <small className="muted-note">NOT SUBMITTED</small>}</div><span className={person.preferences.length === 3 ? "live-pill" : "pending-pill"}>{person.preferences.length === 3 ? "RECEIVED" : "PENDING"}</span></article>)}</div></div>}

      {adminTab === "assignments" && <div className="admin-section"><h2>SECRET SANTA ASSIGNMENTS</h2><p className="section-subtitle">Choose one unique gift recipient and one unique roast target for each participant. Nobody can be assigned to themselves. Roast targets appear after publication. Gift recipients also require Ledger completion or a manual override.</p><div className="assignment-admin-banner"><div><b>{assignmentCount}/{data.participants.length} GIFT MATCHES · {roastAssignmentCount}/{data.participants.length} ROAST TARGETS</b><small>{data.assignmentsPublished ? "LIVE: gift assignments remain game-locked until eligible" : "DRAFT: assignments are hidden from participants"}</small></div><span className={data.assignmentsPublished ? "live-pill" : "pending-pill"}>{data.assignmentsPublished ? "PUBLISHED" : "PRIVATE"}</span></div><div className="assignment-admin-list assignment-admin-list-wide">{data.participants.map((person) => {
        const usedGiftTargets = data.participants.filter((other) => other.id !== person.id && other.assignedTo).map((other) => other.assignedTo);
        const usedRoastTargets = data.participants.filter((other) => other.id !== person.id && other.roastTo).map((other) => other.roastTo);
        const giftOptions = data.participants.filter((candidate) => candidate.id !== person.id && (!usedGiftTargets.includes(candidate.id) || candidate.id === person.assignedTo));
        const roastOptions = data.participants.filter((candidate) => candidate.id !== person.id && (!usedRoastTargets.includes(candidate.id) || candidate.id === person.roastTo));
        return <div className="assignment-admin-row" key={person.id}><span className="admin-person"><PersonAvatar person={person}/><b>{person.name}</b></span><label>GIFT TO<select value={person.assignedTo ?? ""} onChange={(event) => onAssignTarget(person.id, "assignedTo", event.target.value)}><option value="">Choose…</option>{giftOptions.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}{person.preferences.includes(candidate.id) ? ` · PICK ${person.preferences.indexOf(candidate.id) + 1}` : ""}</option>)}</select></label><label>ROAST TARGET<select value={person.roastTo ?? ""} onChange={(event) => onAssignTarget(person.id, "roastTo", event.target.value)}><option value="">Choose…</option>{roastOptions.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select></label></div>;
      })}</div><div className="assignment-publish-row"><p>Publishing releases roast targets; gift matches and private wishlists require Ledger completion.</p><button className="primary-button" disabled={!canPublish} onClick={onPublish}>{data.assignmentsPublished ? "REPUBLISH ASSIGNMENTS" : "PUBLISH ASSIGNMENTS"} <ArrowUpRight size={14}/></button></div>{!canPublish && <small className="validation-note">To publish: assign every participant one unique gift recipient and one unique roast target, with no self-assignments.</small>}</div>}

      {adminTab === "wishlists" && <div className="admin-section"><h2>WISHLIST DIRECTORY</h2><p className="section-subtitle">Review participants' gift hints and links while planning the event. This panel is organiser-only.</p><div className="admin-wishlist-list">{data.participants.map((person) => <details key={person.id}><summary><span>{person.name}</span><small>{person.wishlist.length} IDEAS</small><ChevronRight size={14}/></summary>{person.wishlist.length ? person.wishlist.map((item) => <div className="admin-wish-detail" key={item.id}>{item.photo && <img src={item.photo} alt=""/>}<b>{item.name}</b><span>{item.description}</span><small>{item.priority} · {item.budget}</small>{item.url && <a href={item.url} target="_blank" rel="noreferrer">OPEN LINK <ArrowUpRight size={11}/></a>}</div>) : <p className="muted-note">No wishlist items yet.</p>}</details>)}</div></div>}

      {adminTab === "mail" && <div className="admin-section"><h2>SANTA MAIL MONITOR</h2><p className="section-subtitle">For moderation only. Participants see anonymous sender labels; this organiser view retains sender and recipient identities.</p>{data.messages.length ? <div className="admin-message-list">{data.messages.slice().reverse().map((message) => <article key={message.id}><div><b>{message.kind === "roast" ? "ROAST-O-GRAM" : "SECRET NOTE"}</b><small>{new Date(message.sentAt).toLocaleString("en-IN")}</small></div><p>{message.body}</p><footer>FROM <b>{data.participants.find((p) => p.id === message.fromId)?.name ?? "REMOVED"}</b> → TO <b>{data.participants.find((p) => p.id === message.toId)?.name ?? "REMOVED"}</b></footer></article>)}</div> : <div className="empty-state"><Mail size={28}/><b>NO MAIL HAS BEEN SENT.</b></div>}</div>}

      {adminTab === "progress" && <div className="admin-section"><h2>MISSION PROGRESS MONITOR</h2><p className="section-subtitle">A participant-by-participant overview of setup tasks and self-reported gift preparation. Manual checklist steps are participant-reported, not independently verified.</p><div className="admin-progress-list">{data.participants.map((person) => {
        const completed = MISSION_TASKS.filter((task) => {
          if (task.id === "profile") return Boolean(person.photo || person.bio.trim());
          if (task.id === "preferences") return person.preferences.length === 3;
          if (task.id === "wishlist") return person.wishlist.length > 0;
          if (task.id === "connections") return data.questions.some(q=>q.active&&(!data.connectionsV2||(q.roundNo??1)===1))&&data.questions.filter((q) => q.active&&(!data.connectionsV2||(q.roundNo??1)===1)).every((q) => Boolean(data.answers[q.id]?.[person.id]));
          if(task.id==="ledger")return Boolean(person.ledgerCompleted);
          if(task.id==="roast")return data.messages.some(m=>m.fromId===person.id&&m.toId===person.roastTo&&m.kind==="roast");
          return Boolean(data.missionChecks[person.id]?.includes(task.id));
        }).length;
        const percent = Math.round((completed / MISSION_TASKS.length) * 100);
        return <article className="admin-progress-row" key={person.id}><PersonAvatar person={person}/><div className="admin-progress-main"><div><b>{person.name}</b><small>{completed}/{MISSION_TASKS.length} OBJECTIVES COMPLETE</small></div><div className="admin-progress-track"><span style={{ width: `${percent}%` }}/></div></div><strong>{percent}%</strong></article>;
      })}</div></div>}

      {adminTab === "event" && <div className="admin-section"><h2>EVENT CONFIGURATION</h2><p className="section-subtitle">Set the event's identity, dates and suggested gift budget.</p><div className="event-settings-form"><label>EVENT TITLE<input value={data.eventName} onChange={(e) => onEventChange("eventName", e.target.value)}/></label><label>EVENT START<input type="date" value={data.eventStart} onChange={(e) => onEventChange("eventStart", e.target.value)}/></label><label>EVENT END<input type="date" value={data.eventEnd} onChange={(e) => onEventChange("eventEnd", e.target.value)}/></label><label>GIFT EXCHANGE DATE<input type="date" value={data.exchangeDate} onChange={(e) => onEventChange("exchangeDate", e.target.value)}/></label><label>GIFT BUDGET<input value={data.budget} onChange={(e) => onEventChange("budget", e.target.value)}/></label></div><div className="admin-callout"><div><b>ASSIGNMENT STATUS</b><p>{data.assignmentsPublished ? "Published to participants." : "Assignments remain private."}</p></div><span className={data.assignmentsPublished ? "live-pill" : "pending-pill"}>{data.assignmentsPublished ? "LIVE" : "DRAFT"}</span></div></div>}

      {adminTab==="arcade-progress"&&backendConnected&&<AdminArcadeDashboard people={data.participants} snapshotAt={data.ledgerSnapshotAt} refresh={()=>upgradeAction({action:"admin.arcade.refresh"})} onManage={()=>setAdminTab("upgrade")}/>}
      {adminTab==="upgrade"&&backendConnected&&<AdminUpgradePanel people={data.participants} enabled={data.northstarEnabled!==false} reward={data.northstarReward||""} archiveText={data.northstarArchiveText||""} archivePhotos={data.northstarArchivePhotos||[]} action={upgradeAction}/>}
      {adminTab === "connections" && backendConnected && data.connectionsV2 && <AdminConnectionsV2 view={data.connectionsV2} questions={data.questions} answers={data.answers} people={data.participants} action={upgradeAction}/>}
      {adminTab === "connections" && (!backendConnected || !data.connectionsV2) && <div className="admin-section"><h2>CONNECTIONS GAME MANAGER</h2><p className="section-subtitle">Add prompts, inspect every participant's answer and reveal the correct group answer when each round closes.</p><form className="add-question-form" onSubmit={onAddQuestion}><input value={newQuestion} onChange={(e) => setNewQuestion(e.target.value)} placeholder="Write a new group question…" required/><button className="primary-button" type="submit"><Plus size={14}/> ADD ROUND</button></form><div className="admin-connection-list">{data.questions.map((question) => <article className="admin-connection-question" key={question.id}><div><b>{question.prompt}</b><small>{Object.keys(data.answers[question.id] ?? {}).length}/{data.participants.length} RESPONSE(S)</small><details className="admin-answer-details"><summary>VIEW PARTICIPANT ANSWERS</summary>{data.participants.map((person) => <div className="admin-answer-row" key={person.id}><span>{person.name}</span><b>{data.participants.find((candidate) => candidate.id === data.answers[question.id]?.[person.id])?.name ?? "NO ANSWER"}</b></div>)}</details></div><div className="upgrade-actions">{backendConnected&&<button className="secondary-button" onClick={()=>onQuestionWinner(question.id,"",true)}>Reveal majority</button>}<label>REVEAL ANSWER<select value={question.correctId ?? ""} onChange={(e) => onQuestionWinner(question.id, e.target.value)}><option value="">Not revealed</option>{data.participants.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label></div></article>)}</div></div>}
    </div></div>
    {!backendConnected ? <div className="admin-demo-warning"><Info size={14}/> This organiser panel is running in local demo mode. Connect Supabase before using a real event.</div> : <div className="admin-demo-warning"><Info size={14}/> Supabase mode enabled. Confirm your project keys and event ID before inviting participants; admin actions are checked server-side.</div>}
  </div>;
}

function Metric({ label, value, icon }: { label: string; value: string | number; icon: ReactNode }) {
  return <div className="admin-metric"><span>{icon}</span><small>{label}</small><b>{value}</b></div>;
}
