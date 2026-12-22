// Santa OS: wishlist aggregation and independent assignment release v1
"use client";
import { useState } from "react";
type ArcadePerson = {id:string;name:string;ledgerProgress?:number;ledgerLastSaved?:string|null;ledgerCompleted?:boolean;ledgerCompletedAt?:string|null;giftOverride?:boolean};
type Filter = "all"|"investigating"|"deduction"|"completed"|"not-started"|"override";
export function arcadeProgress(person:ArcadePerson) {
  const savedCount=Number.isFinite(person.ledgerProgress) ? Math.max(0,Math.min(36,Math.floor(person.ledgerProgress!))) : 0;
  const completed=Boolean(person.ledgerCompleted);
  const verified=completed?36:savedCount;
  const status=completed?"completed":savedCount===36?"deduction":person.ledgerLastSaved||savedCount>0?"investigating":"not-started";
  return {savedCount,verified,milestones:Math.floor(verified/3),completed,status};
}
const labels:Record<string,string>={"completed":"Solved","deduction":"Final deduction pending","investigating":"Investigating","not-started":"No cloud save"};
function dateLabel(value?:string|null){
  if(!value)return "—";
  const date=new Date(value);
  return Number.isFinite(date.getTime())?new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(date):"—";
}
function timeAgo(value?:string|null){
  if(!value)return "No recorded save";
  const t=new Date(value).getTime();
  if(!Number.isFinite(t))return "Time unavailable";
  const mins=Math.max(0,Math.floor((Date.now()-t)/60000));
  return mins<1?"Just now":mins<60?mins+" min ago":mins<1440?Math.floor(mins/60)+" hr ago":Math.floor(mins/1440)+" days ago";
}
export function AdminArcadeDashboard({people,snapshotAt,refresh,onManage}:{people:ArcadePerson[];snapshotAt?:string;refresh:()=>Promise<unknown>;onManage:()=>void}){
  const [filter,setFilter]=useState<Filter>("all"),[search,setSearch]=useState(""),[sort,setSort]=useState<"name"|"progress"|"recent">("progress");
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const rows=people.map(person=>({person,...arcadeProgress(person)}));
  const solved=rows.filter(r=>r.completed).length;
  const started=rows.filter(r=>r.status!=="not-started").length;
  const pending=rows.filter(r=>r.status==="deduction").length;
  const overrides=rows.filter(r=>r.person.giftOverride).length;
  const totalSlots=rows.length*36;
  const verified=rows.reduce((total,r)=>total+r.verified,0);
  const visible=rows.filter(r=>(filter==="all"||(filter==="override"?r.person.giftOverride:r.status===filter))&&r.person.name.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>{
    if(sort==="name")return a.person.name.localeCompare(b.person.name);
    if(sort==="recent")return (Date.parse(b.person.ledgerLastSaved??"")||0)-(Date.parse(a.person.ledgerLastSaved??"")||0)||a.person.name.localeCompare(b.person.name);
    return Number(b.completed)-Number(a.completed)||b.verified-a.verified||a.person.name.localeCompare(b.person.name);
  });
  async function reload(){if(busy)return;setBusy(true);setError("");try{await refresh();}catch(e){setError(e instanceof Error?e.message:"Refresh failed. Wait for the next automatic update.");}finally{setBusy(false);}}
  return <section className="admin-section arcd">
    <div className="arcd-head"><div><h2>MONSOON LEDGER / LIVE PROGRESS</h2><p className="section-subtitle">Administrator view of verified cloud saves and completed investigations.</p></div><button type="button" className="secondary-button" disabled={busy} onClick={()=>void reload()}>{busy?"SYNCING…":"REFRESH NOW"}</button></div>
    <div className="arcd-sync"><span className="arcd-dot"/> Auto-sync every 30 seconds while visible <span>·</span> Last fetched: {snapshotAt?dateLabel(snapshotAt)+" IST":"awaiting snapshot"}</div>
    {error&&<p className="arcd-error" role="alert">{error}</p>}
    <div className="arcd-metrics">
      <article><small>INVESTIGATIONS STARTED</small><b>{started}/{rows.length}</b></article><article><small>VERIFIED POSITIONS</small><b>{verified}/{totalSlots}</b></article><article><small>FINAL DEDUCTION PENDING</small><b>{pending}</b></article><article><small>GAME COMPLETED</small><b>{solved}/{rows.length}</b></article>
    </div>
    <div className="arcd-filters">
      <label>Search <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Participant name"/></label>
      <label>Status <select value={filter} onChange={e=>setFilter(e.target.value as Filter)}><option value="all">All participants</option><option value="investigating">Investigating</option><option value="deduction">Final deduction pending</option><option value="completed">Solved</option><option value="not-started">No cloud save</option><option value="override">Historical override</option></select></label>
      <label>Sort <select value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="progress">Progress</option><option value="recent">Recent save</option><option value="name">Name</option></select></label>
    </div>
    <div className="arcd-caption"><span>{visible.length} of {rows.length} participants</span><span>{overrides} historical override{overrides===1?"":"s"} · <button className="arcd-link" type="button" onClick={onManage}>Manage hints</button></span></div>
    <div className="arcd-list">{visible.map(row=><article key={row.person.id} className="arcd-person">
      <div className="arcd-person-head"><div><h3>{row.person.name}</h3>{row.person.giftOverride&&<span className="arcd-override">HISTORICAL OVERRIDE</span>}</div><span className={"arcd-status arcd-"+row.status}>{labels[row.status]}</span></div>
      <div className="arcd-count"><b>{row.verified}<small>/36</small></b><span>{Math.round(row.verified/36*100)}% · {row.milestones}/12 milestones</span></div>
      <progress max={36} value={row.verified} aria-label={row.person.name+" verified positions"}/>
      <div className="arcd-milestones" aria-label={row.milestones+" of 12 milestones completed"}>{Array.from({length:12},(_,i)=><span key={i} title={"Milestone "+(i+1)} className={i<row.milestones?"done":i===row.milestones&&row.verified%3>0?"partial":""}>{i+1}</span>)}</div>
      <div className="arcd-times"><div><small>LAST CLOUD SAVE</small><b>{dateLabel(row.person.ledgerLastSaved)}</b><span>{timeAgo(row.person.ledgerLastSaved)}{row.completed&&row.savedCount<36?" · last save "+row.savedCount+"/36":""}</span></div><div><small>GAME COMPLETED</small><b>{dateLabel(row.person.ledgerCompletedAt)}</b><span>{row.completed?"Final solution authenticated":"Not yet authenticated"}</span></div></div>
    </article>)}</div>
    {!visible.length&&<p className="arcd-empty">No participants match these filters.</p>}
    <p className="arcd-foot">Progress is based on the last authenticated cloud save (or a verified final solution). No cloud save does not prove a participant has never opened the game. Historical overrides neither affect gift access nor count as a solved investigation. Investigation notes, searched documents and puzzle answers are not displayed.</p>
  </section>;
}
