// Santa OS: wishlist aggregation and independent assignment release v1
import { validateCloudSave } from "@/server/ledger-save";
import { validateLedgerSolution } from "@/server/santa-completion";
import { verifyCurrentPassword, rotateParticipantCode } from "@/server/santa-accounts";
import { randomBytes } from "node:crypto";
import {
  bearerFrom, jsonError, requireAdmin, requireParticipant, resolveContext,
  rest, sha256, signedMediaUrl, uploadDataUrl, serviceFetch,
} from "@/server/supabase-rest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const q = (value: string) => encodeURIComponent(value);
const eq = (column: string, value: string) => `${column}=eq.${q(value)}`;
const byEvent = (eventId: string) => eq("event_id", eventId);

// Connections 2.0. The report is a projection of real, revealed nominations only.
function nominationReport(id:string, questions:any[], votes:any[]) {
  const categories = questions.filter(q=>q.revealed_at && q.report_label && q.is_active).map(q=>({
    label:String(q.report_label), prompt:String(q.prompt),
    votes:votes.filter(v=>v.question_id===q.id && v.answer_participant_id===id).length,
  })).filter(c=>c.votes>0).sort((a,b)=>b.votes-a.votes || a.label.localeCompare(b.label)).slice(0,3);
  return {participantId:id,title:categories[0]?.label ?? "A chapter of our story",categories};
}
async function loadConnectionsV2(eventId:string,event:any,isAdmin:boolean,meId:string|null,people:any[],questions:any[],votes:any[],rounds:any[]) {
  const capsuleStatus = event.connections_capsule_status ?? "open";
  const reportsReleased = Boolean(event.connections_reports_revealed);
  const revealedRounds = new Set(rounds.filter(r=>r.status==="revealed").map(r=>r.round_no));
  const reportQuestions = questions.filter(q=>revealedRounds.has(q.round_no));
  const ownCapsule = meId && !isAdmin ? await rest<any[]>(`connection_capsule?${byEvent(eventId)}&${eq("participant_id",meId)}&select=prompt_no,answer,share_allowed`) : [];
  const sharedCapsule = capsuleStatus==="released" ? await rest<any[]>(`connection_capsule?${byEvent(eventId)}&share_allowed=eq.true&select=participant_id,prompt_no,answer&order=prompt_no.asc,participant_id.asc`) : [];
  // Admin gets progress metadata, never non-consented response bodies.
  const capsuleMeta = isAdmin ? await rest<any[]>(`connection_capsule?${byEvent(eventId)}&select=participant_id,prompt_no,share_allowed`) : [];
  const roundView = rounds.map(r=>{
    const ids = new Set(questions.filter(q=>q.round_no===r.round_no && (q.is_active || r.status==="scheduled")).map(q=>q.id));
    const eligible = votes.filter(v=>ids.has(v.question_id));
    const completed = people.filter(p=>ids.size>0 && [...ids].every(id=>eligible.some(v=>v.question_id===id && v.participant_id===p.id)));
    return {roundNo:r.round_no,title:r.title,status:r.status,total:ids.size,
      myAnswered:meId ? new Set(eligible.filter(v=>v.participant_id===meId).map(v=>v.question_id)).size : 0,
      completed:isAdmin ? completed.length : undefined,
      incomplete:isAdmin ? people.filter(p=>!completed.some(c=>c.id===p.id)).map(p=>p.id) : undefined};
  });
  return {
    rounds:roundView,capsuleStatus,reportsReleased,finaleReleased:Boolean(event.connections_finale_released),
    ownCapsule:ownCapsule.map(r=>({promptNo:r.prompt_no,answer:r.answer,shareAllowed:r.share_allowed===true})),
    sharedCapsule:sharedCapsule.filter(r=>r.answer!=null).map(r=>({participantId:r.participant_id,promptNo:r.prompt_no,answer:r.answer})),
    capsuleProgress:isAdmin ? people.map(p=>({participantId:p.id,submitted:capsuleMeta.filter(r=>r.participant_id===p.id).length,consented:capsuleMeta.filter(r=>r.participant_id===p.id&&r.share_allowed).length})) : undefined,
    report:!isAdmin&&meId&&reportsReleased ? nominationReport(meId,reportQuestions,votes) : undefined,
    reportPreviews:isAdmin ? people.map(p=>nominationReport(p.id,reportQuestions,votes)) : undefined,
  };
}

async function loadState(context: Awaited<ReturnType<typeof resolveContext>>) {
  const { eventId, event, isAdmin, participant } = context;
  const meId = participant?.id ?? null;
  const [peopleRows, preferenceRows, assignmentRows, wishlistRows, messageRows, questionRows, answerRows, progressRows] = await Promise.all([
    rest<any[]>(`participants?${byEvent(eventId)}&select=id,display_name,bio,avatar_path,wishlist_public,ledger_completed_at,gift_unlock_override,northstar_fragments,auth_user_id,ledger_hint&order=created_at.asc`),
    rest<any[]>(`gift_preferences?${byEvent(eventId)}&select=participant_id,rank,preferred_participant_id&order=rank.asc`),
    rest<any[]>(`santa_assignments?${byEvent(eventId)}&select=giver_id,recipient_id,roast_recipient_id`),
    rest<any[]>(`wishlist_items?${byEvent(eventId)}&select=id,participant_id,item_name,description,budget_hint,product_url,priority,photo_path,created_at&order=created_at.asc`),
    rest<any[]>(`santa_messages?${byEvent(eventId)}&select=id,sender_id,recipient_id,message_kind,body,created_at&order=created_at.asc`),
    rest<any[]>(`connection_questions?${byEvent(eventId)}&select=id,prompt,is_active,revealed_at,correct_participant_id,round_no,report_label&order=created_at.asc,seed_key.asc.nullslast,id.asc`),
    rest<any[]>(`connection_answers?${byEvent(eventId)}&select=question_id,participant_id,answer_participant_id`),
    rest<any[]>(`mission_progress?${byEvent(eventId)}&select=participant_id,task_id,completed`),
  ]);

  const ledgerRows = isAdmin ? await rest<any[]>(`ledger_saves?${byEvent(eventId)}&select=participant_id,verified_count,updated_at`) : [];
  const ledgerByPerson = new Map<string, any>(ledgerRows.map(row => [row.participant_id, row]));
  const permittedAssignments = isAdmin ? assignmentRows : (event.assignments_published ? assignmentRows.filter((row) => row.giver_id === meId) : []);
  const assignmentByGiver = new Map<string, any>(permittedAssignments.map((row) => [row.giver_id, row]));
  const myAssignment = meId && event.assignments_published ? assignmentByGiver.get(meId) : null;
  const assignedRecipientId = myAssignment?.recipient_id ?? null;
  const permittedWishlists = wishlistRows.filter((item) => {
    if (isAdmin || item.participant_id === meId) return true;
    const owner = peopleRows.find((person) => person.id === item.participant_id);
    if (owner?.wishlist_public) return true;
    return Boolean(event.assignments_published && assignedRecipientId && item.participant_id === assignedRecipientId);
  });

  const wishlistByOwner = new Map<string, any[]>();
  const resolvedWishlists = await Promise.all(permittedWishlists.map(async (item) => ({
    ownerId: item.participant_id,
    wish: {
      id: item.id,
      name: item.item_name,
      description: item.description ?? "",
      budget: item.budget_hint ?? "",
      url: item.product_url ?? "",
      priority: item.priority ?? "Would love",
      photo: await signedMediaUrl(item.photo_path),
    },
  })));
  for (const { ownerId, wish } of resolvedWishlists) {
    const list = wishlistByOwner.get(ownerId) ?? [];
    list.push(wish);
    wishlistByOwner.set(ownerId, list);
  }

  const permittedPreferences = isAdmin ? preferenceRows : preferenceRows.filter((row) => row.participant_id === meId);
  const preferencesByOwner = new Map<string, string[]>();
  for (const row of permittedPreferences) {
    const list = preferencesByOwner.get(row.participant_id) ?? [];
    list[row.rank - 1] = row.preferred_participant_id;
    preferencesByOwner.set(row.participant_id, list);
  }

  const participantIds = new Set(peopleRows.map((person) => person.id));
  const participants = await Promise.all(peopleRows.map(async (person) => {
    const assignment = isAdmin ? assignmentByGiver.get(person.id) : (person.id === meId ? myAssignment : null);
    return {
      id: person.id,
      name: person.display_name,
      code: person.id === meId ? "ACCESS CODE" : "",
      passwordHash: null,
      photo: await signedMediaUrl(person.avatar_path),
      bio: person.bio ?? "",
      assignedTo: isAdmin ? (assignment?.recipient_id ?? null) : (person.id === meId ? assignedRecipientId : null),
      ledgerCompleted: (isAdmin || person.id === meId) && Boolean(person.ledger_completed_at),
      giftOverride: (isAdmin || person.id === meId) && Boolean(person.gift_unlock_override),
      northstarFragments: (isAdmin || person.id === meId) ? person.northstar_fragments ?? [] : [],
      ledgerProgress: isAdmin ? (ledgerByPerson.get(person.id)?.verified_count ?? 0) : undefined,
      ledgerLastSaved: isAdmin ? (ledgerByPerson.get(person.id)?.updated_at ?? null) : undefined,
      ledgerCompletedAt: isAdmin ? (person.ledger_completed_at ?? null) : undefined,
      ledgerHint: isAdmin ? (person.ledger_hint ?? "") : undefined,
      activated: isAdmin ? Boolean(person.auth_user_id) : undefined,
      roastTo: event.assignments_published || isAdmin ? (assignment?.roast_recipient_id ?? null) : null,
      preferences: preferencesByOwner.get(person.id) ?? [],
      wishlist: wishlistByOwner.get(person.id) ?? [],
      wishlistPublic: Boolean(person.wishlist_public),
    };
  }));

  const messages = messageRows.filter((message) => isAdmin || message.sender_id === meId || message.recipient_id === meId).map((message) => {
    const incoming = !isAdmin && message.recipient_id === meId && message.sender_id !== meId;
    return {
      id: message.id,
      fromId: incoming ? "anonymous" : message.sender_id,
      toId: message.recipient_id,
      body: message.body,
      kind: message.message_kind,
      sentAt: message.created_at,
      anonymousSender: incoming,
    };
  });

  const roundRows = await rest<any[]>(`connection_rounds?${byEvent(eventId)}&select=round_no,title,status&order=round_no.asc`);
  const connectionsV2 = roundRows.length ? await loadConnectionsV2(eventId,event,isAdmin,meId,peopleRows,questionRows,answerRows,roundRows) : undefined;
  const now = Date.now();
  const questions = questionRows.map((question) => ({
    id: question.id,
    roundNo: question.round_no ?? 1,
    prompt: question.prompt,
    active: Boolean(question.is_active),
    closed: Boolean(question.revealed_at),
    voteCounts: question.revealed_at && new Date(question.revealed_at).getTime() <= now ? Object.fromEntries([...new Set(answerRows.filter(row => row.question_id === question.id).map(row => row.answer_participant_id))].map(id => [id, answerRows.filter(row => row.question_id === question.id && row.answer_participant_id === id).length])) : undefined,
    correctId: isAdmin || (question.revealed_at && new Date(question.revealed_at).getTime() <= now) ? question.correct_participant_id : null,
  }));
  const visibleAnswers = isAdmin ? answerRows : answerRows.filter((row) => row.participant_id === meId);
  const answers: Record<string, Record<string, string>> = {};
  for (const row of visibleAnswers) {
    answers[row.question_id] ??= {};
    answers[row.question_id][row.participant_id] = row.answer_participant_id;
  }
  const visibleProgress = isAdmin ? progressRows : progressRows.filter((row) => row.participant_id === meId);
  const missionChecks: Record<string, string[]> = {};
  for (const row of visibleProgress) {
    if (row.completed) (missionChecks[row.participant_id] ??= []).push(row.task_id);
  }

  const canReadArchive = isAdmin || (event.northstar_enabled && participant?.northstar_fragments?.includes("organiser"));
  const archivePhotos = canReadArchive ? await Promise.all((event.northstar_archive_photos??[]).map(async(path:string)=>({path,url:await signedMediaUrl(path)}))) : [];
  return {
    isAdmin,
    participantId: meId,
    data: {
      ledgerSnapshotAt: isAdmin ? new Date().toISOString() : undefined,
      eventName: event.name,
      eventStart: event.event_start ?? "",
      eventEnd: event.event_end ?? "",
      exchangeDate: event.exchange_date ?? "",
      budget: event.gift_budget ?? "",
      assignmentsPublished: Boolean(event.assignments_published),
      northstarEnabled: Boolean(event.northstar_enabled),
      northstarArchiveText:canReadArchive?event.northstar_archive_text:"",
      northstarArchivePhotos:archivePhotos,
      northstarReward: isAdmin || (event.northstar_enabled && participant?.northstar_fragments?.length === 7) ? event.northstar_reward : "",
      participants,
      messages,
      questions,
      answers,
      missionChecks,
      connectionsV2,
    },
  };
}

export async function GET(request: Request) {
  try {
    const token = bearerFrom(request);
    if (!token) return Response.json({ error: "Login required." }, { status: 401 });
    const context = await resolveContext(token);
    return Response.json(await loadState(context));
  } catch (error) {
    return jsonError(error, 401);
  }
}

export async function POST(request: Request) {
  try {
    const token = bearerFrom(request);
    if (!token) return Response.json({ error: "Login required." }, { status: 401 });
    const context = await resolveContext(token);
    const body = await request.json();
    const action = String(body?.action ?? "");
    const eventId = context.eventId;
    const meId = context.participant?.id;

    switch (action) {
      case "admin.arcade.refresh": {
        await requireAdmin(context);
        return Response.json({ok:true});
      }
      case "ledger.load": {
        await requireParticipant(context);
        const rows = await rest<any[]>(`ledger_saves?${byEvent(eventId)}&${eq("participant_id",meId!)}&select=revision,save,updated_at&limit=1`);
        return Response.json({revision:rows[0]?.revision??0,save:rows[0]?.save??null,updated_at:rows[0]?.updated_at??null,hint:context.participant?.ledger_hint??""});
      }
      case "ledger.save": {
        await requireParticipant(context);
        const revision = body.revision;
        if (!Number.isSafeInteger(revision) || revision < 0) throw new Error("Invalid save revision.");
        const { save, verifiedCount } = validateCloudSave(body.save);
        const result = await serviceFetch("/rest/v1/rpc/santa_store_ledger", {method:"POST",body:JSON.stringify({p_event:eventId,p_person:meId,p_revision:revision,p_save:save,p_verified_count:verifiedCount})});
        return Response.json(result);
      }
      case "admin.ledger.hint": {
        await requireAdmin(context);
        const id = String(body.participantId ?? "");
        if (!id) throw new Error("Choose a participant.");
        const hint = String(body.hint ?? "").trim().slice(0,1000);
        await rest(`participants?${byEvent(eventId)}&${eq("id",id)}`,{method:"PATCH",body:JSON.stringify({ledger_hint:hint})});
        return Response.json({ok:true});
      }
      case "arcade.complete": {
        if (!validateLedgerSolution(body)) throw new Error("The complete family tree and final identification could not be authenticated.");
        if (!context.isAdmin && !context.participant?.ledger_completed_at) {
          await requireParticipant(context);
          await rest(`participants?${eq("id",meId!)}&${byEvent(eventId)}`,{method:"PATCH",body:JSON.stringify({ledger_completed_at:new Date().toISOString()})});
        }
        return Response.json({ok:true});
      }
      case "account.password": {
        await requireParticipant(context);
        const password=String(body.newPassword??"");
        if(password.length<8||password.length>72||password!==body.confirmPassword) throw new Error("Use matching passwords of 8–72 characters.");
        await verifyCurrentPassword(context,body.currentPassword);
        await serviceFetch(`/auth/v1/admin/users/${encodeURIComponent(context.user.id)}`,{method:"PUT",body:JSON.stringify({password})});
        return Response.json({ok:true});
      }
      case "account.code": {
        await requireParticipant(context);
        await verifyCurrentPassword(context,body.currentPassword);
        return Response.json({ok:true,accessCode:await rotateParticipantCode(eventId,meId!)});
      }
      case "admin.account.code":
      case "admin.account.reset":
      case "admin.gift.override": {
        await requireAdmin(context);
        const personId=String(body.participantId??"");
        const rows=await rest<any[]>(`participants?${eq("id",personId)}&${byEvent(eventId)}&select=id,auth_user_id`);
        if(!rows.length) throw new Error("Participant not found.");
        if(action==="admin.gift.override"){
          await rest(`participants?${eq("id",personId)}&${byEvent(eventId)}`,{method:"PATCH",body:JSON.stringify({gift_unlock_override:body.enabled===true})});
          return Response.json({ok:true});
        }
        if(action==="admin.account.code") return Response.json({ok:true,accessCode:await rotateParticipantCode(eventId,personId)});
        if(!rows[0].auth_user_id) throw new Error("Participant has not activated their account. Issue a new access code instead.");
        const tempPassword=randomBytes(18).toString("base64url");
        await serviceFetch(`/auth/v1/admin/users/${encodeURIComponent(rows[0].auth_user_id)}`,{method:"PUT",body:JSON.stringify({password:tempPassword})});
        return Response.json({ok:true,tempPassword});
      }
      case "northstar.claim": {
        await requireParticipant(context);
        const fragment=String(body.fragment??"");
        if(fragment==="organiser" && String(body.code??"").trim().toUpperCase()!=="SOLSTICE") throw new Error("Invalid archive password.");
        if(fragment==="star" && String(body.code??"").trim().toUpperCase()!=="POLARIS") throw new Error("Unknown star.");
        const fragments=await serviceFetch<string[]>("/rest/v1/rpc/santa_northstar_claim",{method:"POST",body:JSON.stringify({p_event:eventId,p_person:meId,p_fragment:fragment})});
        return Response.json({ok:true,fragments});
      }
      case "admin.northstar.update": {
        await requireAdmin(context);
        let patch:Record<string,unknown>;
        if(typeof body.enabled==="boolean")patch={northstar_enabled:body.enabled};
        else if(typeof body.archiveText==="string")patch={northstar_archive_text:body.archiveText.slice(0,4000)};
        else if(typeof body.photoDataUrl==="string"){
          const photos:string[]=context.event.northstar_archive_photos??[];
          if(photos.length>=8)throw new Error("The organiser archive supports up to eight photos.");
          const path=await uploadDataUrl(eventId,context.user.id,"wishlist",body.photoDataUrl);
          patch={northstar_archive_photos:[...photos,path]};
        }else if(typeof body.removePhoto==="string"){
          const photos:string[]=context.event.northstar_archive_photos??[];
          if(!photos.includes(body.removePhoto))throw new Error("Archive photo not found.");
          patch={northstar_archive_photos:photos.filter(path=>path!==body.removePhoto)};
        }else patch={northstar_reward:String(body.reward??"").slice(0,4000)};
        await rest(`events?${eq("id",eventId)}`,{method:"PATCH",body:JSON.stringify(patch)});
        return Response.json({ok:true});
      }
      case "profile.save": {
        await requireParticipant(context);
        const patch: Record<string, unknown> = {
          display_name: String(body.name ?? "").trim().slice(0, 48),
          bio: String(body.bio ?? "").trim().slice(0, 240),
        };
        if (!patch.display_name) throw new Error("Display name cannot be empty.");
        if (body.photoDataUrl) patch.avatar_path = await uploadDataUrl(eventId, meId!, "avatar", String(body.photoDataUrl));
        await rest(`participants?${eq("id", meId!)}&${eq("event_id", eventId)}`, { method: "PATCH", body: JSON.stringify(patch) });
        return Response.json({ ok: true });
      }
      case "profile.photo": {
        await requireParticipant(context);
        const path = await uploadDataUrl(eventId, meId!, "avatar", String(body.photoDataUrl ?? ""));
        await rest(`participants?${eq("id", meId!)}&${eq("event_id", eventId)}`, { method: "PATCH", body: JSON.stringify({ avatar_path: path }) });
        return Response.json({ ok: true });
      }
      case "preferences.save": {
        await requireParticipant(context);
        if (context.event.assignments_published) throw new Error("Gift preferences are closed because assignments have been published.");
        const choices = Array.isArray(body.choices) ? body.choices.map(String) : [];
        if (choices.length !== 3 || new Set(choices).size !== 3 || choices.includes(meId)) throw new Error("Choose exactly three different participants, excluding yourself.");
        const people = await rest<any[]>(`participants?${byEvent(eventId)}&select=id`);
        if (choices.some((id: string) => !people.some((person) => person.id === id))) throw new Error("One of those participants is no longer in the event.");
        await rest(`gift_preferences?${eq("participant_id", meId!)}&${eq("event_id", eventId)}`, { method: "DELETE" });
        await rest("gift_preferences", { method: "POST", body: JSON.stringify(choices.map((preferred_participant_id: string, index: number) => ({ event_id: eventId, participant_id: meId, rank: index + 1, preferred_participant_id }))) });
        return Response.json({ ok: true });
      }
      case "wishlist.visibility": {
        await requireParticipant(context);
        await rest(`participants?${eq("id", meId!)}&${eq("event_id", eventId)}`, { method: "PATCH", body: JSON.stringify({ wishlist_public: Boolean(body.isPublic) }) });
        return Response.json({ ok: true });
      }
      case "wishlist.add": {
        await requireParticipant(context);
        const name = String(body.name ?? "").trim().slice(0, 100);
        if (!name) throw new Error("Give your wishlist item a name.");
        let photoPath: string | null = null;
        if (body.photoDataUrl) photoPath = await uploadDataUrl(eventId, meId!, "wishlist", String(body.photoDataUrl));
        await rest("wishlist_items", {
          method: "POST",
          body: JSON.stringify({
            event_id: eventId, participant_id: meId, item_name: name,
            description: String(body.description ?? "").slice(0, 1000),
            budget_hint: String(body.budget ?? "").slice(0, 100),
            product_url: String(body.url ?? "").slice(0, 1000) || null,
            priority: ["Dream gift", "Would love", "Nice to have"].includes(body.priority) ? body.priority : "Would love",
            photo_path: photoPath,
          }),
        });
        return Response.json({ ok: true });
      }
      case "wishlist.delete": {
        await requireParticipant(context);
        await rest(`wishlist_items?${eq("id", String(body.itemId))}&${eq("participant_id", meId!)}&${eq("event_id", eventId)}`, { method: "DELETE" });
        return Response.json({ ok: true });
      }
      case "mail.send": {
        await requireParticipant(context);
        const recipientId = String(body.toId ?? "");
        const kind = body.kind === "roast" ? "roast" : "note";
        const message = String(body.message ?? "").trim();
        if (!message || message.length > 2000 || !recipientId || recipientId === meId) throw new Error("Choose another participant and enter a message under 2,000 characters.");
        const recipients = await rest<any[]>(`participants?id=eq.${q(recipientId)}&${byEvent(eventId)}&select=id`);
        if (!recipients.length) throw new Error("Recipient not found in this event.");
        if (kind === "roast") {
          if (!context.event.assignments_published) throw new Error("Your roast target has not been released yet.");
          const assignment = await rest<any[]>(`santa_assignments?${byEvent(eventId)}&${eq("giver_id", meId!)}&select=roast_recipient_id`);
          if (assignment[0]?.roast_recipient_id !== recipientId) throw new Error("You can only roast your assigned target.");
        }
        await rest("santa_messages", { method: "POST", body: JSON.stringify({ event_id: eventId, sender_id: meId, recipient_id: recipientId, message_kind: kind, body: message }) });
        return Response.json({ ok: true });
      }
      case "admin.connections.round": {
        await requireAdmin(context);
        const n=Number(body.roundNo);
        if(!Number.isInteger(n)||n<1||n>5||!["open","close","reveal"].includes(body.command)) throw new Error("Invalid round command.");
        await serviceFetch("/rest/v1/rpc/santa_connection_round",{method:"POST",body:JSON.stringify({p_event:eventId,p_round:n,p_action:body.command})});
        return Response.json({ok:true});
      }
      case "admin.connections.release": {
        await requireAdmin(context);
        if(!["capsule.open","capsule.close","capsule.release","reports.release","finale.release"].includes(body.command)) throw new Error("Invalid release command.");
        await serviceFetch("/rest/v1/rpc/santa_connection_release",{method:"POST",body:JSON.stringify({p_event:eventId,p_action:body.command})});
        return Response.json({ok:true});
      }
      case "connections.finale.assets": {
        // Last year's portraits are server-only; no public image URLs or database writes.
        if (!context.isAdmin) {
          await requireParticipant(context);
          if (context.event.connections_finale_released !== true) {
            return Response.json({error:"The final transmission has not been released."},{status:403});
          }
        }
        const portraits = (await import("@/server/finale-portraits.json")).default;
        return Response.json({portraits},{headers:{"Cache-Control":"private, no-store"}});
      }
      case "connections.capsule.save":
      case "connections.capsule.withdraw": {
        await requireParticipant(context);
        const n=Number(body.promptNo);
        const withdraw=action==="connections.capsule.withdraw";
        const answer=typeof body.answer==="string"?body.answer.trim():"";
        if(!Number.isInteger(n)||n<1||n>3||(!withdraw&&(!answer||answer.length>2000))) throw new Error("Invalid capsule response.");
        await serviceFetch("/rest/v1/rpc/santa_connection_capsule",{method:"POST",body:JSON.stringify({p_event:eventId,p_person:meId,p_prompt:n,p_answer:answer,p_share:body.shareAllowed===true,p_withdraw:withdraw})});
        return Response.json({ok:true});
      }
      case "connections.submit": {
        await requireParticipant(context);
        const answers = body.answers && typeof body.answers === "object" ? body.answers as Record<string, string> : {};
        await serviceFetch("/rest/v1/rpc/santa_connection_submit", {method:"POST",body:JSON.stringify({p_event:eventId,p_person:meId,p_answers:answers})});
        return Response.json({ ok: true });
      }
      case "mission.toggle": {
        await requireParticipant(context);
        const taskId = String(body.taskId ?? "");
        const allowed = ["gift", "wrapped", "exchange"];
        if (!allowed.includes(taskId)) throw new Error("That mission task is not manually editable.");
        const existing = await rest<any[]>(`mission_progress?${byEvent(eventId)}&${eq("participant_id", meId!)}&${eq("task_id", taskId)}&select=completed&limit=1`);
        const completed = !Boolean(existing[0]?.completed);
        await rest("mission_progress?on_conflict=participant_id,task_id", {
          method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ event_id: eventId, participant_id: meId, task_id: taskId, completed, updated_at: new Date().toISOString() }),
        });
        return Response.json({ ok: true });
      }
      case "admin.participant.add": {
        await requireAdmin(context);
        const name = String(body.name ?? "").trim().slice(0, 48);
        if (!name) throw new Error("Participant name is required.");
        const people = await rest<any[]>(`participants?${byEvent(eventId)}&select=id`);
        if (people.length >= 100) throw new Error("This event has reached the 100-participant limit.");
        const created = await rest<any[]>("participants?select=id", {
          method: "POST", headers: { Prefer: "return=representation" },
          body: JSON.stringify({ event_id: eventId, display_name: name, bio: "", wishlist_public: true }),
        });
        const person = created[0];
        if (!person?.id) throw new Error("Could not create participant record.");
        const accessCode = `SANTA-${randomBytes(10).toString("hex").toUpperCase()}`;
        const loginEmail = `participant-${person.id}@login.santaos.example.com`;
        await rest("participant_invites", {
          method: "POST",
          body: JSON.stringify({ event_id: eventId, participant_id: person.id, code_hash: sha256(accessCode), login_email: loginEmail }),
        });
        await rest(`events?${eq("id", eventId)}`, { method: "PATCH", body: JSON.stringify({ assignments_published: false }) });
        return Response.json({ ok: true, accessCode, participantId: person.id });
      }
      case "admin.participant.remove": {
        await requireAdmin(context);
        const participantId = String(body.participantId ?? "");
        if (!participantId) throw new Error("Participant ID is required.");
        const rows = await rest<any[]>(`participants?${eq("id", participantId)}&${byEvent(eventId)}&select=auth_user_id`);
        if (!rows.length) throw new Error("Participant not found.");
        if (rows[0].auth_user_id) await serviceDeleteUser(rows[0].auth_user_id);
        await rest(`participants?${eq("id", participantId)}&${byEvent(eventId)}`, { method: "DELETE" });
        await rest(`events?${eq("id", eventId)}`, { method: "PATCH", body: JSON.stringify({ assignments_published: false }) });
        return Response.json({ ok: true });
      }
      case "admin.assignment.set": {
        await requireAdmin(context);
        const giverId = String(body.participantId ?? "");
        const field = body.field === "roastTo" ? "roast_recipient_id" : "recipient_id";
        const targetId = String(body.targetId ?? "") || null;
        const people = await rest<any[]>(`participants?${byEvent(eventId)}&select=id`);
        if (!people.some((person) => person.id === giverId)) throw new Error("Giver not found.");
        if (targetId && (!people.some((person) => person.id === targetId) || targetId === giverId)) throw new Error("Choose another participant in this event.");
        const current = await rest<any[]>(`santa_assignments?${byEvent(eventId)}&${eq("giver_id", giverId)}&select=recipient_id,roast_recipient_id&limit=1`);
        const row = current[0] ?? { recipient_id: null, roast_recipient_id: null };
        row[field] = targetId;
        await rest("santa_assignments?on_conflict=event_id,giver_id", {
          method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ event_id: eventId, giver_id: giverId, recipient_id: row.recipient_id, roast_recipient_id: row.roast_recipient_id }),
        });
        await rest(`events?${eq("id", eventId)}`, { method: "PATCH", body: JSON.stringify({ assignments_published: false }) });
        return Response.json({ ok: true });
      }
      case "admin.assignment.publish": {
        await requireAdmin(context);
        const people = await rest<any[]>(`participants?${byEvent(eventId)}&select=id`);
        const assignments = await rest<any[]>(`santa_assignments?${byEvent(eventId)}&select=giver_id,recipient_id,roast_recipient_id`);
        const valid = people.length >= 2 && assignments.length === people.length
          && assignments.every((row) => row.recipient_id && row.roast_recipient_id && row.giver_id !== row.recipient_id && row.giver_id !== row.roast_recipient_id)
          && new Set(assignments.map((row) => row.giver_id)).size === people.length
          && new Set(assignments.map((row) => row.recipient_id)).size === people.length
          && new Set(assignments.map((row) => row.roast_recipient_id)).size === people.length
          && people.every((person) => assignments.some((row) => row.giver_id === person.id));
        if (!valid) throw new Error("Every participant needs one unique gift recipient and one unique roast target. No self-assignments are allowed.");
        await rest(`events?${eq("id", eventId)}`, { method: "PATCH", body: JSON.stringify({ assignments_published: true }) });
        return Response.json({ ok: true });
      }
      case "admin.event.update": {
        await requireAdmin(context);
        const fields: Record<string, string> = {
          eventName: "name", eventStart: "event_start", eventEnd: "event_end", exchangeDate: "exchange_date", budget: "gift_budget",
        };
        const field = String(body.field);
        const column = fields[field];
        if (!column) throw new Error("Unknown event setting.");
        const value = String(body.value ?? "").trim();
        if (field === "eventName" && !value) throw new Error("Event title cannot be empty.");
        const nullableDate = ["eventStart", "eventEnd", "exchangeDate"].includes(field);
        const savedValue = nullableDate && !value ? null : value;
        await rest(`events?${eq("id", eventId)}`, { method: "PATCH", body: JSON.stringify({ [column]: savedValue }) });
        return Response.json({ ok: true });
      }
      case "admin.question.add": {
        await requireAdmin(context);
        const prompt = String(body.prompt ?? "").trim().slice(0, 300);
        if (!prompt) throw new Error("Enter a Connections prompt.");
        const roundNo = Number(body.roundNo ?? 1);
        if (!Number.isInteger(roundNo)||roundNo<1||roundNo>5) throw new Error("Invalid round.");
        await serviceFetch("/rest/v1/rpc/santa_connection_add",{method:"POST",body:JSON.stringify({p_event:eventId,p_round:roundNo,p_prompt:prompt})});
        return Response.json({ ok: true });
      }
      case "admin.question.reveal": {
        await requireAdmin(context);
        const questionId = String(body.questionId ?? "");
        const correctId = String(body.correctId ?? "") || null;
        await serviceFetch("/rest/v1/rpc/santa_connection_reveal",{method:"POST",body:JSON.stringify({p_event:eventId,p_question:questionId,p_winner:correctId,p_majority:body.majority===true})});
        return Response.json({ ok: true });
      }
      case "aaditri.open": {
        await requireParticipant(context);
        await rest("aaditri_readers?on_conflict=event_id,participant_id", {
          method:"POST",headers:{Prefer:"resolution=ignore-duplicates,return=minimal"},
          body:JSON.stringify({event_id:eventId,participant_id:meId,reader_name:context.participant!.display_name})
        });
        return Response.json({ok:true});
      }
      default:
        throw new Error("Unknown action.");
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    const status = /session has expired|Login required|permission is required|Participant account|required/i.test(message) ? 401 : 400;
    return jsonError(error, status);
  }
}

async function serviceDeleteUser(userId: string) {
  await serviceFetch(`/auth/v1/admin/users/${encodeURIComponent(userId)}`, { method: "DELETE" });
}
