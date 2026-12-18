import fs from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const key=JSON.parse(read("src/server/answer-key.json"));
const requirements=JSON.parse(read("src/data/succession-requirements.json"));
let code=read("src/server/santa-completion.ts")
 .replace('import answerKey from "@/server/answer-key.json";','const answerKey='+JSON.stringify(key)+';')
 .replace('import requirements from "@/data/succession-requirements.json";','const requirements='+JSON.stringify(requirements)+';');
try{const ts=createRequire(import.meta.url)("typescript");code=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;}
catch{const {stripTypeScriptTypes}=await import("node:module");if(!stripTypeScriptTypes)throw new Error("Run npm install first.");code=stripTypeScriptTypes(code,{mode:"transform"});}
const {validateLedgerSolution}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
const placements=Object.fromEntries(Object.entries(key).map(([id,p])=>[id,{personId:p.personId,occupation:p.occupation,portraitId:p.validPhotoIds[0]}]));
const solution={placements,discoveredIds:requirements.requiredEvidenceIds,candidatePersonId:key.S36.personId};
assert.equal(validateLedgerSolution(solution),true);
assert.equal(validateLedgerSolution({...solution,placements:{},verifiedSlotIds:Object.keys(key)}),false);
const wrong=structuredClone(solution);wrong.placements.S36.occupation="incorrect";assert.equal(validateLedgerSolution(wrong),false);
assert.equal(validateLedgerSolution({...solution,discoveredIds:[]}),false);
assert.equal(validateLedgerSolution({...solution,candidatePersonId:"incorrect"}),false);
console.log("PASS: complete solution required; spoofed slot IDs, bad placements, missing evidence, and wrong successor rejected.");
// Exercise the actual loadState function with mocked database rows, without a live project.
let route=read("src/app/api/state/route.ts");
const start=route.indexOf("const q =");const end=route.indexOf("export async function GET");
route=route.slice(start,end)+"\nexport {loadState};";
const records={
 participants:[{id:"a",display_name:"A",wishlist_public:true,ledger_completed_at:null,northstar_fragments:[]},{id:"b",display_name:"B",wishlist_public:false}],
 santa_assignments:[{giver_id:"a",recipient_id:"b",roast_recipient_id:"b"}],
 wishlist_items:[{id:"wish",participant_id:"b",item_name:"secret",created_at:"2026-12-18"}]
};
route='const records='+JSON.stringify(records)+';const rest=async(path)=>records[path.split("?")[0]]||[];const signedMediaUrl=async()=>"";const resolveContext=()=>null;\n'+route;
try{const ts=createRequire(import.meta.url)("typescript");route=ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;}
catch{const {stripTypeScriptTypes}=await import("node:module");route=stripTypeScriptTypes(route,{mode:"transform"});}
const {loadState}=await import("data:text/javascript;base64,"+Buffer.from(route).toString("base64"));
const ctx={eventId:"event",event:{name:"test",assignments_published:true,northstar_enabled:true,northstar_reward:"secret reward",northstar_archive_text:"secret archive"},isAdmin:false,participant:{id:"a",northstar_fragments:[]}};
let result=await loadState(ctx);assert.equal(result.data.participants[0].assignedTo,null);assert.equal(result.data.participants[0].roastTo,"b");assert.equal(result.data.participants[1].wishlist.length,0);assert.equal(result.data.northstarReward,"");assert.equal(result.data.northstarArchiveText,"");
ctx.participant.ledger_completed_at="done";result=await loadState(ctx);assert.equal(result.data.participants[0].assignedTo,"b");assert.equal(result.data.participants[1].wishlist.length,1);
ctx.event.assignments_published=false;result=await loadState(ctx);assert.equal(result.data.participants[0].assignedTo,null);assert.equal(result.data.participants[0].roastTo,null);
ctx.event.assignments_published=true;ctx.participant.ledger_completed_at=null;ctx.participant.gift_unlock_override=true;result=await loadState(ctx);assert.equal(result.data.participants[0].assignedTo,"b");
console.log("PASS: actual state serializer withholds gift recipient and private wishlist until completion or override; roast releases separately and unpublished matches stay hidden.");
