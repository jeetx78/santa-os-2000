import fs from "node:fs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
async function load(code){
  try {const ts=createRequire(import.meta.url)("typescript");code=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;}
  catch {const {stripTypeScriptTypes}=await import("node:module");code=stripTypeScriptTypes(code,{mode:"transform"});}
  return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
}
const ui=read("src/components/admin-arcade-dashboard.tsx");
const {arcadeProgress}=await load(ui.slice(ui.indexOf("type ArcadePerson"),ui.indexOf("const labels")));
assert.deepEqual(arcadeProgress({}),{savedCount:0,verified:0,milestones:0,completed:false,status:"not-started"});
assert.equal(arcadeProgress({ledgerLastSaved:"2026-12-21"}).status,"investigating");
assert.equal(arcadeProgress({ledgerProgress:10}).milestones,3);
assert.equal(arcadeProgress({ledgerProgress:36}).status,"deduction");
assert.equal(arcadeProgress({ledgerProgress:7,ledgerCompleted:true}).verified,36);
assert.equal(arcadeProgress({giftOverride:true}).completed,false);
assert.equal(arcadeProgress({ledgerProgress:-1}).verified,0);
assert.equal(arcadeProgress({ledgerProgress:99}).verified,36);
const src=read("src/app/api/state/route.ts");
const model=src.slice(src.indexOf("const q ="),src.indexOf("export async function GET"))+"\nexport {loadState};";
const rows={participants:[{id:"a",display_name:"A",ledger_completed_at:"2026-12-21T10:00:00Z"},{id:"b",display_name:"B",gift_unlock_override:true}],ledger_saves:[{participant_id:"a",verified_count:36,updated_at:"2026-12-21T09:58:00Z",save:{notesText:"PRIVATE_NOTE"}},{participant_id:"b",verified_count:9,updated_at:"2026-12-21T09:00:00Z"}]};
const mocked="const rows="+JSON.stringify(rows)+";const rest=async(path)=>rows[path.split('?')[0]]||[];const signedMediaUrl=async()=>'';const resolveContext=()=>null;\n";
const {loadState}=await load(mocked+model);
const ctx={eventId:"e",event:{name:"test"},isAdmin:false,participant:{id:"b"}};
const normal=(await loadState(ctx)).data;
assert.equal(normal.ledgerSnapshotAt,undefined);
assert.equal(normal.participants[0].ledgerCompletedAt,undefined);
assert.equal(normal.participants[0].ledgerProgress,undefined);
assert.equal(normal.participants[0].ledgerLastSaved,undefined);
const admin=(await loadState({...ctx,isAdmin:true,participant:null})).data;
assert.ok(admin.ledgerSnapshotAt);
assert.equal(admin.participants[0].ledgerCompletedAt,"2026-12-21T10:00:00Z");
assert.equal(admin.participants[0].ledgerProgress,36);
assert.equal(admin.participants[1].ledgerProgress,9);
assert.ok(!JSON.stringify(admin).includes("PRIVATE_NOTE"));
const post=src.slice(src.indexOf("export async function POST"),src.indexOf("async function serviceDeleteUser"));
const mock='let ctx={isAdmin:false,participant:{id:"a"},eventId:"event"};export function setAdmin(){ctx.isAdmin=true;}const bearerFrom=()=>"token";const resolveContext=async()=>ctx;const requireAdmin=async(c)=>{if(!c.isAdmin)throw Error("Organiser permission is required")};const jsonError=(e,status)=>Response.json({error:e.message},{status});';
const handler=await load(mock+post);
const call=()=>handler.POST(new Request("http://localhost/api/state",{method:"POST",body:JSON.stringify({action:"admin.arcade.refresh"})}));
assert.equal((await call()).status,401);
handler.setAdmin();
assert.equal((await call()).status,200);
console.log("PASS: progress calculation, milestones, verified completion, independent override, admin-only timestamps, no private research content, authenticated refresh gate.");
