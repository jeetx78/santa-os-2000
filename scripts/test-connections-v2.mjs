import fs from "node:fs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import path from "node:path";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
async function load(code){
  try{const ts=createRequire(import.meta.url)("typescript");code=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;}
  catch{const {stripTypeScriptTypes}=await import("node:module");if(!stripTypeScriptTypes)throw new Error("Install dependencies or use Node 24.");code=stripTypeScriptTypes(code,{mode:"transform"});}
  return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
}
const src=read("src/app/api/state/route.ts");
const state=src.slice(src.indexOf("const q ="),src.indexOf("export async function GET"))+"\nexport {loadState};";
const rows={
 participants:[{id:"a",display_name:"A"},{id:"b",display_name:"B"},{id:"c",display_name:"C"}],
 connection_rounds:[1,2,3,4,5].map(n=>({round_no:n,title:"Round "+n,status:n===1?"open":n===2?"revealed":"scheduled"})),
 connection_questions:[{id:"first",round_no:1,prompt:"Original question",is_active:true},{id:"positive",round_no:2,prompt:"Positive prompt",report_label:"Listener",is_active:true,revealed_at:"2026-01-01",correct_participant_id:"b"},{id:"unreleased",round_no:4,prompt:"Future",report_label:"Future label",is_active:true,revealed_at:"2026-01-01"}],
 connection_answers:[{question_id:"first",participant_id:"a",answer_participant_id:"b"},{question_id:"first",participant_id:"b",answer_participant_id:"a"},{question_id:"positive",participant_id:"a",answer_participant_id:"b"},{question_id:"positive",participant_id:"c",answer_participant_id:"b"},{question_id:"unreleased",participant_id:"a",answer_participant_id:"b"}],
 connection_capsule:[{participant_id:"a",prompt_no:1,answer:"A_PRIVATE",share_allowed:false},{participant_id:"b",prompt_no:1,answer:"B_SHARED",share_allowed:true},{participant_id:"b",prompt_no:2,answer:"B_PRIVATE",share_allowed:false}]
};
const prelude=`const rows=${JSON.stringify(rows)};const requests=[];async function rest(path){requests.push(path);const [table,query]=path.split("?");const params=new URLSearchParams(query);let result=rows[table]||[];for(const [key,value] of params.entries()){if(key==="participant_id"&&value.startsWith("eq."))result=result.filter(r=>r[key]===value.slice(3));if(key==="share_allowed"&&value==="eq.true")result=result.filter(r=>r[key]===true);}const select=params.get("select");return result.map(r=>select?Object.fromEntries(select.split(",").filter(k=>k in r).map(k=>[k,r[k]])):r);}const signedMediaUrl=async()=>"";const resolveContext=()=>null;export {requests};`;
const {loadState,requests}=await load(prelude+"\n"+state);
const ctx={eventId:"e",event:{name:"test",connections_capsule_status:"open",connections_reports_revealed:false},isAdmin:false,participant:{id:"a"}};
const a=(await loadState(ctx)).data;
assert.equal(a.questions[0].prompt,"Original question");
assert.deepEqual(a.answers.first,{a:"b"});
assert.equal(a.questions[0].voteCounts,undefined);
assert.equal(a.connectionsV2.rounds.length,5);
assert.equal(a.connectionsV2.rounds[0].myAnswered,1);
assert.equal(a.connectionsV2.rounds[0].completed,undefined);
assert.equal(a.connectionsV2.report,undefined);
assert.equal(a.connectionsV2.reportPreviews,undefined);
assert.equal(a.connectionsV2.ownCapsule[0].answer,"A_PRIVATE");
assert.equal(a.connectionsV2.sharedCapsule.length,0);
assert.ok(!JSON.stringify(a).includes("B_PRIVATE"));
assert.ok(!JSON.stringify(a).includes("B_SHARED"));
const admin=(await loadState({...ctx,isAdmin:true,participant:null})).data;
assert.ok(!JSON.stringify(admin).includes("A_PRIVATE"));
assert.ok(!JSON.stringify(admin).includes("B_PRIVATE"));
assert.ok(!JSON.stringify(admin).includes("B_SHARED"));
assert.equal(admin.connectionsV2.capsuleProgress.find(p=>p.participantId==="b").submitted,2);
assert.equal(admin.connectionsV2.rounds[0].completed,2);
assert.equal(admin.connectionsV2.reportPreviews.find(r=>r.participantId==="b").categories[0].votes,2);
assert.equal(admin.connectionsV2.reportPreviews.find(r=>r.participantId==="b").categories.length,1);
const release={...ctx,event:{...ctx.event,connections_capsule_status:"released",connections_reports_revealed:true,connections_finale_released:true}};
const after=(await loadState({...release,participant:{id:"b"}})).data;
assert.equal(after.connectionsV2.report.title,"Listener");
assert.equal(after.connectionsV2.report.categories[0].votes,2);
assert.equal(after.connectionsV2.report.categories.length,1);
assert.equal(after.connectionsV2.sharedCapsule.length,1);
assert.equal(after.connectionsV2.sharedCapsule[0].answer,"B_SHARED");
assert.ok(!JSON.stringify(after).includes("A_PRIVATE"));
assert.equal(after.connectionsV2.finaleReleased,true);
const afterA=(await loadState(release)).data;
assert.ok(!JSON.stringify(afterA).includes("B_PRIVATE"));
assert.equal(afterA.connectionsV2.report.title,"A chapter of our story");
assert.ok(requests.some(r=>r.includes("share_allowed=eq.true")));
console.log("PASS: existing questions and votes, five rounds, progress, anonymous ballots, release gate, consent filtering, private/admin report scopes, positive real-vote counts and neutral fallback.");
// Exercise actual POST authorization and RPC payload construction; Supabase itself is stubbed.
const post=src.slice(src.indexOf("export async function POST"),src.indexOf("async function serviceDeleteUser"));
const mock=`const calls=[];export {calls};const bearerFrom=()=> "token";let context={eventId:"event",participant:{id:"owner"},isAdmin:false};export function setContext(c){context=c;}const resolveContext=async()=>context;const requireAdmin=async(c)=>{if(!c.isAdmin)throw Error("Organiser permission is required")};const requireParticipant=async(c)=>{if(!c.participant)throw Error("Participant account required")};const serviceFetch=async(url,init)=>{calls.push({url,body:JSON.parse(init.body)})};const jsonError=(e,status)=>Response.json({error:e.message},{status});`;
const m=await load(mock+post);
async function call(body){return m.POST(new Request("http://localhost/api/state",{method:"POST",body:JSON.stringify(body)}));}
assert.equal((await call({action:"admin.connections.round",roundNo:1,command:"reveal"})).status,401);
assert.equal((await call({action:"admin.connections.release",command:"reports.release"})).status,401);
assert.equal(m.calls.length,0);
assert.equal((await call({action:"connections.capsule.save",promptNo:1,answer:"Hello",participantId:"other",shareAllowed:"true"})).status,200);
assert.deepEqual(m.calls.at(-1).body,{p_event:"event",p_person:"owner",p_prompt:1,p_answer:"Hello",p_share:false,p_withdraw:false});
assert.equal((await call({action:"connections.capsule.save",promptNo:4,answer:"Hello"})).status,400);
assert.equal((await call({action:"connections.capsule.withdraw",promptNo:1})).status,200);
assert.equal(m.calls.at(-1).body.p_withdraw,true);
m.setContext({eventId:"event",isAdmin:true,participant:null});
assert.equal((await call({action:"connections.capsule.save",promptNo:1,answer:"Hello"})).status,401);
assert.equal((await call({action:"admin.connections.round",roundNo:5,command:"close"})).status,200);
assert.deepEqual(m.calls.at(-1).body,{p_event:"event",p_round:5,p_action:"close"});
assert.equal((await call({action:"admin.connections.release",command:"made.up"})).status,400);
assert.equal((await call({action:"admin.connections.release",command:"finale.release"})).status,200);
console.log("PASS: actual POST handlers reject participant admin commands and admin-only identities writing capsules; consent requires boolean true; owner/event come from authenticated context.");
const sql=read("supabase/migrations/20261219_connections_v2.sql");
assert.match(sql,/begin;[\s\S]*commit;/);
assert.match(sql,/on conflict\(event_id,seed_key\) do nothing/);
assert.match(sql,/round_status<>'open'/);
assert.match(sql,/cardinality\(leaders\)=1/);
assert.match(sql,/enable row level security/);
assert.match(sql,/revoke all on function[\s\S]+from public,anon,authenticated/);
assert.equal((sql.match(/\(\d,'r\dq\d'/g)||[]).length,20);
assert.doesNotMatch(sql,/drop table|truncate|delete from connection_answers/i);
const ui=read("src/components/connections-v2.tsx");
assert.match(ui,/\/music\/vienna\.mp3/);
assert.match(ui,/setVolume\(0\)/);
assert.match(ui,/saved\?\.shareAllowed\?\?false/);
console.log("PASS: static migration invariants (not live Postgres execution), 20 non-destructive seeds and finale asset/mute/consent wiring.");
