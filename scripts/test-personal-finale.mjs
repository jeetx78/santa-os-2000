import fs from "node:fs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const portraits=JSON.parse(read("src/server/finale-portraits.json"));
assert.equal(portraits.length,10);
assert.equal(new Set(portraits.map(p=>p.name)).size,10);
assert.equal(new Set(portraits.map(p=>p.image)).size,10);
assert.equal(new Set(portraits.map(p=>p.theme)).size,10);
assert.equal(new Set(portraits.map(p=>p.note)).size,10);
assert.equal(portraits.find(p=>p.theme==="sunflower").name,"Kashish Jha");
assert.equal(portraits.find(p=>p.theme==="library").name,"Kashish Tripathi");
assert.equal(portraits.find(p=>p.theme==="banana").name,"Ayush Tripathi");
for(const p of portraits){
  assert.ok(p.aliases.length&&p.note&&p.caption&&p.tagline);
  const bytes=Buffer.from(p.image.split(",")[1],"base64");
  assert.equal(bytes.subarray(0,4).toString(),"RIFF");
  assert.equal(bytes.subarray(8,12).toString(),"WEBP");
}
assert.ok(portraits.some(p=>p.name==="Kashish Tripathi"));
assert.ok(portraits.some(p=>p.name==="Kashish Jha"));
const src=read("src/app/api/state/route.ts");
const start=src.indexOf("export async function POST");
let handler=src.slice(start,src.indexOf("async function serviceDeleteUser",start));
handler=handler.replace('await import("@/server/finale-portraits.json")','await Promise.resolve({default:archivePortraits})');
const mock=`const archivePortraits=${JSON.stringify(portraits)};let token=true;let context={eventId:"event",participant:{id:"viewer"},event:{connections_finale_released:false},isAdmin:false};export function set(value,t=true){context=value;token=t;}const bearerFrom=()=>token?"token":null;const resolveContext=async()=>context;const requireParticipant=async(c)=>{if(!c.participant)throw new Error("Participant account required")};const jsonError=(e,status)=>Response.json({error:e.message},{status});`;
let code=mock+handler;
try{const ts=createRequire(import.meta.url)("typescript");code=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;}
catch{const {stripTypeScriptTypes}=await import("node:module");code=stripTypeScriptTypes(code,{mode:"transform"});}
const m=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
const call=()=>m.POST(new Request("http://localhost/api/state",{method:"POST",body:JSON.stringify({action:"connections.finale.assets"})}));
const ctx={eventId:"event",participant:{id:"viewer"},event:{connections_finale_released:false},isAdmin:false};
m.set(ctx,false);assert.equal((await call()).status,401);
m.set(ctx);assert.equal((await call()).status,403);
m.set({...ctx,event:{connections_finale_released:true}});let r=await call();assert.equal(r.status,200);assert.equal((await r.json()).portraits.length,10);assert.equal(r.headers.get("cache-control"),"private, no-store");
m.set({...ctx,participant:null,isAdmin:true});r=await call();assert.equal(r.status,200);assert.equal((await r.json()).portraits.length,10);
m.set({...ctx,participant:null,event:{connections_finale_released:true}});assert.equal((await call()).status,401);
const ui=read("src/components/connections-v2.tsx");
assert.match(ui,/action=\{action\} viewer=\{me\} report=\{view\.reportsReleased\?view\.report:undefined\}/);
assert.match(ui,/PAUSE STORY/);
assert.match(ui,/\/music\/vienna\.mp3/);
const css=read("src/app/globals.css");
for(const p of portraits)assert.ok(css.includes(".f27-"+p.theme));
assert.match(css,/prefers-reduced-motion:reduce/);
assert.match(ui,/FinaleAtmosphere/);
assert.match(ui,/f27-banana-token/);
console.log("PASS: all ten portrait files, confirmed identities, unique personal messages and themes, reduced-motion handling, server release gate, unauthenticated rejection, member scope, private cache control, organiser preview and viewer-only report wiring.");
