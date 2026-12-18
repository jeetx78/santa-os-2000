"use client";
import { useState } from "react";
import {familyBranches,directoryPeople} from "@/data/family-tree";
import type {EvidenceDocument} from "@/data/evidence";

const hints=[
 "Begin with Devendra Vardhan. Search a full name, open relevant sources, and extract any portraits you find.",
 "The eldest sibling is on the left; the youngest is on the far right. A sibling's column begins after the preceding sibling's spouse and descendants.",
 "Compare birth dates, marriage notices and professions across more than one source. Names alone do not authenticate an identity.",
 "Three complete correct identities lock together. If you are stuck, research another branch and return with more evidence.",
 "After all 36 identities are verified, open the succession dossier and read the required records."
];
export function InvestigationPanel({verified,opened,photos,onSearch,onEvidence}:{verified:string[];opened:number;photos:number;onSearch:()=>void;onEvidence:()=>void}){
 const [hint,setHint]=useState(-1);
 const branches=[{title:"Founders",slots:["S01","S02"]},...familyBranches.map((branch,i)=>({title:"Branch "+(i+1),slots:[...new Set([branch.head,...branch.spouses.map(s=>s.id),...branch.unions.flatMap(u=>[...u.people,...(u.child?[u.child]:[])])].filter((v):v is string=>!!v))]}))];
 return <section className="investigation-panel"><div className="investigation-heading"><strong>INVESTIGATION STATUS · {verified.length}/36 VERIFIED</strong><span>{opened} sources · {photos} portraits</span></div><progress max={36} value={verified.length}/><div className="investigation-branches">{branches.map(b=>{const count=b.slots.filter(s=>verified.includes(s)).length;return <div key={b.title}><span>{b.title} · {count}/{b.slots.length}</span><progress max={b.slots.length||1} value={count}/></div>})}</div><div className="investigation-buttons"><button onClick={onSearch}>NandiSearch</button><button onClick={onEvidence}>Research journal</button><button onClick={()=>setHint(n=>Math.min(n+1,hints.length-1))} disabled={hint===hints.length-1}> {hint<0?"Need a hint?":"Next hint"}</button>{hint>=0&&<button onClick={()=>setHint(-1)}>Hide hints</button>}</div>{hint>=0&&<p role="status">{hints[hint]}</p>}</section>;
}
export function ResearchJournal({documents,known,names,onOpen}:{documents:EvidenceDocument[];known:string[];names:Record<string,string>;onOpen:(doc:EvidenceDocument)=>void}){
 const groups=directoryPeople.filter(p=>known.includes(p.id)).map(person=>({person,docs:documents.filter(doc=>doc.personIdsMentioned?.includes(person.id)||doc.peopleToUnlock?.includes(person.id))})).filter(g=>g.docs.length);
 return <details className="research-journal"><summary>Research journal · {groups.length} people with opened sources</summary>{groups.length?groups.map(({person,docs})=><section key={person.id}><strong>{names[person.id]??person.name}</strong>{docs.map(doc=><button key={doc.id} onClick={()=>onOpen(doc)}>{doc.title} · {doc.dateLabel}</button>)}</section>):<p>Open evidence to start building your journal.</p>}</details>;
}
