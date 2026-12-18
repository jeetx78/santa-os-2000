import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
async function load(code){
  try{const ts=createRequire(import.meta.url)("typescript");code=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;}
  catch{const {stripTypeScriptTypes}=await import("node:module");if(!stripTypeScriptTypes)throw new Error("Install project dependencies, or use Node 24.");code=stripTypeScriptTypes(code,{mode:"transform"});}
  return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
}
const answer=JSON.parse(read("src/server/answer-key.json"));
const saveModule=read("src/server/ledger-save.ts").replace('import answerKey from "@/server/answer-key.json";','const answerKey='+JSON.stringify(answer)+';');
const {validateCloudSave}=await load(saveModule);
const empty={discoveredIds:[],recentIds:[],searchHistory:[],collectedPhotoIds:[],collectedTextIds:[],collectedTextItems:[],collectedMiscIds:[],unlockedPersonIds:[],unlockedOccupationIds:[],unlockedPersonNames:{},unlockedOccupationValues:{},verifiedSlotIds:[],successionResolved:false,notesText:"Private note",placements:{}};
assert.deepEqual(validateCloudSave(empty).save,empty);
assert.throws(()=>validateCloudSave({...empty,notesText:"x".repeat(100001)}));
assert.throws(()=>validateCloudSave({...empty,placements:{BAD:{personId:null,portraitId:null,occupation:null}}}));
const placed={personId:answer.S01.personId,portraitId:answer.S01.validPhotoIds[0],occupation:answer.S01.occupation};
assert.equal(validateCloudSave({...empty,placements:{S01:placed},verifiedSlotIds:["S01","S01","S02"]}).verifiedCount,1);
assert.equal(validateCloudSave({...empty,placements:{S01:{...placed,occupation:"incorrect"}},verifiedSlotIds:["S01"]}).verifiedCount,0);
assert.equal(validateCloudSave({...empty,placements:{S01:placed}}).verifiedCount,0);
console.log("PASS: cloud save shape, size, slot identifiers, verified-count validation and note preservation.");
const ev=read("src/data/evidence.ts");
const importMatch=ev.match(/import archiveData from ["']([^"']+)["'];/);
assert.ok(importMatch);
const archive=JSON.parse(read("src/data/archive.json"));
const search=await load(ev.replace(importMatch[0],"const archiveData="+JSON.stringify(archive)+";"));
const found=search.searchEvidence("Devendra Vardhan");
assert.ok(found.length>1&&found.length<=5);
assert.ok(found.every(doc=>!doc.isPostSolution));
assert.deepEqual(found.map(d=>d.id),search.searchEvidence("Vardhan Devendra").map(d=>d.id));
assert.deepEqual(search.searchEvidence(""),[]);
console.log("PASS: real NandiSearch returns several ranked results, order-independent queries and excludes final record.");
const src=read("src/app/api/state/route.ts");
let route=src.slice(src.indexOf("const q ="),src.indexOf("export async function GET"))+"\nexport {loadState};";
const rows={
 participants:[{id:"a",display_name:"A",ledger_hint:"Private hint"},{id:"b",display_name:"B",ledger_hint:"Private B"}],
 ledger_saves:[{participant_id:"a",verified_count:9,updated_at:"2026-12-18"}],
 connection_questions:[{id:"open",is_active:true,prompt:"Open"},{id:"closed",is_active:true,prompt:"Closed",revealed_at:"2026-12-01",correct_participant_id:"b"}],
 connection_answers:[{question_id:"open",participant_id:"a",answer_participant_id:"b"},{question_id:"open",participant_id:"b",answer_participant_id:"a"},{question_id:"closed",participant_id:"a",answer_participant_id:"b"},{question_id:"closed",participant_id:"b",answer_participant_id:"a"}]
};
route="const rows="+JSON.stringify(rows)+";const rest=async(path)=>rows[path.split('?')[0]]||[];const signedMediaUrl=async()=>'';const resolveContext=()=>null;\n"+route;
const {loadState}=await load(route);
const ctx={eventId:"e",event:{name:"test",assignments_published:false},isAdmin:false,participant:{id:"a"}};
const result=await loadState(ctx);
assert.equal(result.data.participants[0].ledgerHint,undefined);assert.equal(result.data.participants[1].ledgerProgress,undefined);
assert.equal(result.data.questions[0].voteCounts,undefined);assert.deepEqual(result.data.questions[1].voteCounts,{a:1,b:1});
assert.deepEqual(result.data.answers.open,{a:"b"});
const admin=await loadState({...ctx,isAdmin:true,participant:null});
assert.equal(admin.data.participants[0].ledgerProgress,9);assert.equal(admin.data.participants[0].ledgerHint,"Private hint");
assert.equal(admin.data.participants[0].save,undefined);
console.log("PASS: unrevealed votes and other players' hints/progress stay private; revealed tallies are anonymous; admin summary contains no research save.");
const layout=JSON.parse(read("src/data/tree-layout.json"));
const slots=["S01","S02",...layout.branches.flatMap(b=>[b.head,...b.spouses.map(s=>s.id),...b.unions.flatMap(u=>[...u.people,...(u.child?[u.child]:[])])])];
assert.equal(slots.length,36);assert.equal(new Set(slots).size,36);
console.log("PASS: progress branches cover exactly the 36 original family positions.");
