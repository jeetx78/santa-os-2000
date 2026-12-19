"use client";
import {useEffect,useRef,useState} from "react";

type Person = {id:string;name:string};
type Question = {id:string;prompt:string;active:boolean;closed?:boolean;correctId:string|null;voteCounts?:Record<string,number>;roundNo?:number};
type Ballots = Record<string,Record<string,string>>;
type Round = {roundNo:number;title:string;status:"scheduled"|"open"|"closed"|"revealed";total:number;myAnswered:number;completed?:number;incomplete?:string[]};
type Report = {participantId:string;title:string;categories:{label:string;prompt:string;votes:number}[]};
type Capsule = {promptNo:number;answer:string;shareAllowed:boolean};
export type ConnectionsView = {rounds:Round[];capsuleStatus:"open"|"closed"|"released";reportsReleased:boolean;finaleReleased:boolean;ownCapsule:Capsule[];sharedCapsule:{participantId:string;promptNo:number;answer:string}[];capsuleProgress?:{participantId:string;submitted:number;consented:number}[];report?:Report;reportPreviews?:Report[]};
type Props = {view:ConnectionsView;questions:Question[];answers:Ballots;people:Person[];action:(p:Record<string,unknown>)=>Promise<unknown>};
const prompts = [
  "What is a small memory with this group that you hope never fades?",
  "What would you like to tell your future self before our next reunion?",
  "What is one thing you hope we still make time for, even when life gets busy?"
];
const statusLabel = {scheduled:"AWAITING SIGNAL",open:"VOTING OPEN",closed:"VOTING LOCKED",revealed:"RESULTS RELEASED"};
const nameOf=(people:Person[],id?:string|null)=>people.find(p=>p.id===id)?.name??"Unknown";
function useCommand(action:Props["action"]) {
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState("");
  const lock=useRef(false);
  async function send(payload:Record<string,unknown>,success="Saved.") {
    if(lock.current)return false;
    lock.current=true;setBusy(true);setNotice("");
    try {await action(payload);setNotice(success);return true;}
    catch(error){setNotice(error instanceof Error?error.message:"Request failed. Please try again.");return false;}
    finally {lock.current=false;setBusy(false);}
  }
  return {busy,notice,send};
}
function ReportCard({report,person}:{report:Report;person:string}) {
  return <article className="c2-report"><small>PERSONAL TRANSMISSION // {person}</small><h3>{report.title}</h3>
    {report.categories.length?<><p>These were some of the positive things people nominated you for.</p>
      {report.categories.map(c=><div className="c2-report-line" key={c.prompt}><b>{c.label}</b><span>{c.votes} {c.votes===1?"nomination":"nominations"}</span><small>{c.prompt}</small></div>)}</>:
      <p>There are things a vote cannot measure. Your presence is part of this story, and no score can change that.</p>}
    <small>From released, report-enabled questions only. No ranking, no personality score, and no voter identities.</small>
  </article>;
}
function CapsuleEntry({index,saved,status,send,busy}:{index:number;saved?:Capsule;status:ConnectionsView["capsuleStatus"];send:ReturnType<typeof useCommand>["send"];busy:boolean}) {
  const [draft,setDraft]=useState<string|null>(null),[consent,setConsent]=useState<boolean|null>(null);
  const answer=draft??saved?.answer??"",share=consent??saved?.shareAllowed??false;
  const editable=status==="open";
  return <article className="c2-card"><b>{index}. {prompts[index-1]}</b>
    <textarea aria-label={prompts[index-1]} value={answer} maxLength={2000} rows={4} disabled={!editable||busy} onChange={e=>setDraft(e.target.value)}/>
    <small>{answer.length}/2000 characters · {saved?"Saved":"Not saved"}</small>
    <label className="c2-consent"><input type="checkbox" checked={share} disabled={!editable||busy} onChange={e=>setConsent(e.target.checked)}/> Share my name and this answer with the group when the organiser releases the capsule.</label>
    {editable&&<button className="primary-button" disabled={busy||!answer.trim()} onClick={async()=>{if(await send({action:"connections.capsule.save",promptNo:index,answer,shareAllowed:share},"Capsule answer saved.")){setDraft(null);setConsent(null);}}}>SAVE THIS ANSWER</button>}
    {saved?.shareAllowed&&<button className="secondary-button" disabled={busy} onClick={async()=>{if(window.confirm("Withdraw sharing consent? Your private answer will remain saved.")){if(await send({action:"connections.capsule.withdraw",promptNo:index},"Sharing consent withdrawn."))setConsent(false);}}}>WITHDRAW SHARING</button>}
  </article>;
}
type FinaleTheme = "banana"|"road"|"clouds"|"stars"|"sunflower"|"library"|"neon"|"room"|"garden"|"rain";
type FinalePortrait = {name:string;aliases:string[];image:string;note:string;theme:FinaleTheme;caption:string;tagline:string};
const finaleParticles:Record<FinaleTheme,{marks:string[];count:number}> = {
  banana:{marks:["○","·","🍌"],count:13},road:{marks:["—","·"],count:15},
  clouds:{marks:["☁","☁","✧"],count:10},stars:{marks:["✦","✧","·"],count:24},
  sunflower:{marks:["✿","·","❀"],count:19},library:{marks:["·","▱","✧"],count:16},
  neon:{marks:["◇","▱","△","·"],count:15},room:{marks:["·","✧","·"],count:21},
  garden:{marks:["❀","🦋","·","✿"],count:15},rain:{marks:[""],count:24}
};
function FinaleAtmosphere({portrait}:{portrait?:FinalePortrait}) {
  const theme=portrait?.theme??"stars";
  const effect=finaleParticles[theme]??finaleParticles.stars;
  return <div className={"f27-atmosphere f27-"+theme} aria-hidden="true">
    {portrait&&<img className="f27-backdrop" src={portrait.image} alt=""/>}
    <div className="f27-wash"/>
    <div className="f27-particles">{Array.from({length:effect.count},(_,i)=><span key={i}
      className={theme==="banana"&&i%7===6?"f27-banana-token":undefined}
      style={{left:((i*37+7)%100)+"%",top:((i*23+9)%100)+"%",animationDelay:(-(i*1.23)%8)+"s",animationDuration:(5+(i%5)*2)+"s",fontSize:(13+(i%5)*6)+"px"}}
    >{theme==="banana"?(i%7===6?"🍌":i%2?"○":"·"):effect.marks[i%effect.marks.length]}</span>)}</div>
  </div>;
}
type FinaleScene = {kind:"text";line:string;sub?:string;ms:number}|{kind:"portrait";portrait:FinalePortrait;ms:number}|{kind:"group";ms:number}|{kind:"personal";ms:number}|{kind:"end";ms:number};
function portraitFor(people:FinalePortrait[],name:string) {
  const words=name.toLowerCase().replace(/[^a-z ]/g," ").trim().split(/\s+/);
  return people.find(p=>p.aliases.some(a=>a.includes(" ")?words.join(" ").includes(a):words.includes(a)));
}
function Finale({action,viewer,report,preview=false}:{action:Props["action"];viewer?:Person;report?:Report;preview?:boolean}) {
  const audio=useRef<HTMLAudioElement>(null);
  const requestVersion=useRef(0);
  const [playing,setPlaying]=useState(false),[step,setStep]=useState(0),[audioError,setAudioError]=useState(false);
  const [volume,setVolume]=useState(0.55),[paused,setPaused]=useState(false);
  const [portraits,setPortraits]=useState<FinalePortrait[]>([]),[loading,setLoading]=useState(false),[portraitError,setPortraitError]=useState("");
  const portrait=viewer?portraitFor(portraits,viewer.name):undefined;
  const scenes:FinaleScene[]=[
    {kind:"text",line:"There was a time when meeting was ordinary.",sub:"CHRISTMAS ARCHIVE · 2025 → 2026",ms:6500},
    {kind:"text",line:"Now, the calendar gives us one day a year.",sub:"Different cities. Different lives. Familiar voices.",ms:7500},
    ...portraits.map(p=>({kind:"portrait" as const,portrait:p,ms:8500})),
    {kind:"group",ms:10000},
    ...(viewer?[{kind:"personal" as const,ms:30000}]:[]),
    {kind:"text",line:"Some of us are here in the room. Some of us are here from afar.",sub:"There is room for every one of us in this story.",ms:8500},
    {kind:"text",line:"If it takes another year to see one another, I hope we can still pick up where we left off.",sub:"No matter how much life has changed in between.",ms:9500},
    {kind:"text",line:"May we never become strangers with shared memories.",ms:7500},
    {kind:"end",ms:0}
  ];
  const scene=scenes[Math.min(step,scenes.length-1)];
  const scenePortrait=scene.kind==="portrait"?scene.portrait:scene.kind==="personal"?portrait:undefined;
  useEffect(()=>{
    if(!playing||loading||paused||step>=scenes.length-1)return;
    const timer=window.setTimeout(()=>setStep(s=>Math.min(s+1,scenes.length-1)),scene.ms);
    return()=>window.clearTimeout(timer);
  },[playing,loading,paused,step,scenes.length,scene.ms]);
  useEffect(()=>{if(audio.current)audio.current.volume=volume;},[volume]);
  useEffect(()=>{const a=audio.current;return()=>{requestVersion.current++;a?.pause();};},[]);
  function start(){
    const version=++requestVersion.current;
    setStep(0);setPaused(false);setPlaying(true);setAudioError(false);setPortraitError("");setPortraits([]);setLoading(true);
    if(audio.current){audio.current.currentTime=0;audio.current.volume=volume;void audio.current.play().catch(()=>setAudioError(true));}
    void action({action:"connections.finale.assets"}).then(result=>{
      if(version!==requestVersion.current)return;
      const data=result as {portraits?:FinalePortrait[]};
      if(!Array.isArray(data.portraits)||!data.portraits.length)throw new Error("The archive portraits could not be loaded.");
      setPortraits(data.portraits);
    }).catch(error=>{if(version===requestVersion.current)setPortraitError(error instanceof Error?error.message:"Portraits unavailable.");}).finally(()=>{if(version===requestVersion.current)setLoading(false);});
  }
  function close(){requestVersion.current++;audio.current?.pause();setPlaying(false);setLoading(false);setPortraits([]);}
  useEffect(()=>{
    if(!playing)return;
    const prior=document.body.style.overflow; document.body.style.overflow="hidden";
    const handler=(e:KeyboardEvent)=>{if(e.key==="Escape"){requestVersion.current++;audio.current?.pause();setPlaying(false);setLoading(false);setPortraits([]);}};
    window.addEventListener("keydown",handler);
    return()=>{document.body.style.overflow=prior;window.removeEventListener("keydown",handler);};
  },[playing]);
  return <section className="c2-card"><h3>{preview?"PREVIEW FINAL TRANSMISSION":"FINAL TRANSMISSION"}</h3><p>{preview?"This is an organiser-only preview. It does not release anything.":"Open it when you have a moment to yourself, or together with the group."}</p><button className="primary-button" onClick={start}>PLAY FINAL TRANSMISSION</button>
    <audio ref={audio} src="/music/vienna.mp3" preload="none" controls={playing} className={playing?"c2-audio":"c2-hidden"} onError={()=>setAudioError(true)}/>
    {playing&&<div className={"c2-cinema f26 f27"+(paused?" f27-paused":"")} role="dialog" aria-modal="true" aria-label="Final transmission">
      <FinaleAtmosphere key={loading?"atmosphere-loading":"atmosphere-"+step} portrait={loading?undefined:scenePortrait}/><div className="c2-cinema-top"><span>{preview?"ORGANISER PREVIEW":"SANTA OS 2000"} / CHRISTMAS ARCHIVE</span><button onClick={close} autoFocus>CLOSE [ESC]</button></div>
      <div className="f26-stage" key={loading?"stage-loading":"stage-"+step} aria-live="polite">
        {loading?<div className="f26-text"><small>CONNECTING TO THE ARCHIVE</small><h2>Some memories take a moment.</h2></div>:
          scene.kind==="text"?<div className="f26-text">{scene.sub&&<small>{scene.sub}</small>}<h2>{scene.line}</h2></div>:
          scene.kind==="portrait"?<div className="f26-cast f27-credit"><div className="f26-photo"><img src={scene.portrait.image} alt={scene.portrait.name+" — original archive portrait"}/></div><div className="f27-copy"><small>{scene.portrait.caption}</small><h2>{scene.portrait.name}</h2><p>{scene.portrait.tagline}</p><small>CHRISTMAS ARCHIVE · 2025</small></div></div>:
          scene.kind==="group"?<div className="f26-group"><small>CHRISTMAS 2025 / CHRISTMAS 2026</small><h2>Ten different lives. One familiar story.</h2>{portraits.length>0&&<div className="f26-tiles">{portraits.map(p=><figure key={p.name}><img src={p.image} alt={p.name}/><figcaption>{p.name}</figcaption></figure>)}</div>}<p>However our lives change, may we keep making room for one another.</p></div>:
          scene.kind==="personal"?<div className="f26-cast f27-letter">{portrait&&<div className="f26-photo"><img src={portrait.image} alt={portrait.name+" — archive portrait"}/></div>}<div className="f27-copy"><small>A LETTER FOR {viewer?.name.toUpperCase()}</small><h2>Dear {viewer?.name},</h2><p className="f27-note">{portrait?.note??"May the coming year bring you something beautiful to remember, and another reason to return."}</p><p className="f27-sign">With love, Kamaljeet.</p>{report?.categories.length?<div className="f26-report"><small>FROM YOUR CONNECTIONS REPORT</small><b>{report.title}</b><p>{report.categories.map(c=>c.label).join(" · ")}</p></div>:<p>Your place in our story is not something a vote can measure.</p>}</div></div>:
          <div className="f26-text"><h2>Until next Christmas.</h2><p>Different lives. Same friends.</p><span className="f26-signature">We will make another memory.</span></div>}
      </div>
      <div className="c2-cinema-controls">
        <div className="f26-progress"><span style={{width:loading?"0%":((step+1)/scenes.length*100)+"%"}}/></div>
        <small>{loading?"Opening archive…":(step+1)+"/"+scenes.length} · Vienna — Billy Joel</small>
        {portraitError&&<small role="status">Portrait archive unavailable. The text ending will continue. {portraitError}</small>}
        {audioError&&<small>Audio unavailable or blocked. The ending can continue silently; retry below.</small>}
        <label>Music <input type="range" aria-label="Music volume" min={0} max={1} step={0.05} value={volume} onChange={e=>setVolume(Number(e.target.value))}/><span>{Math.round(volume*100)}%</span></label>
        <div className="c2-actions"><button onClick={()=>{setAudioError(false);void audio.current?.play().catch(()=>setAudioError(true));}}>PLAY MUSIC</button><button onClick={()=>audio.current?.pause()}>PAUSE MUSIC</button><button onClick={()=>setVolume(0)}>MUTE</button><button disabled={loading} onClick={()=>setPaused(p=>!p)}>{paused?"RESUME STORY":"PAUSE STORY"}</button><button disabled={loading||step===0} onClick={()=>setStep(s=>Math.max(s-1,0))}>BACK</button><button disabled={loading||step===scenes.length-1} onClick={()=>setStep(s=>Math.min(s+1,scenes.length-1))}>NEXT</button><button disabled={loading} onClick={()=>setStep(scenes.length-1)}>SKIP TO END</button></div>
      </div>
    </div>}
  </section>;
}
function FinaleAdminPreview({people,view,action}:Pick<Props,"people"|"view"|"action">) {
  const [selected,setSelected]=useState("");
  const viewer=people.find(p=>p.id===selected);
  const report=view.reportsReleased?view.reportPreviews?.find(r=>r.participantId===selected):undefined;
  return <div className="f26-preview"><label>Preview as <select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Group ending only</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <Finale key={selected} action={action} viewer={viewer} report={report} preview/></div>;
}
export function ConnectionsV2({view,questions,answers,people,me,action}:Props&{me:Person}) {
  const [tab,setTab]=useState<"rounds"|"report"|"capsule"|"finale">("rounds");
  const [roundNo,setRoundNo]=useState(()=>view.rounds.find(r=>r.status==="open")?.roundNo??1);
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const {busy,notice,send}=useCommand(action);
  const round=view.rounds.find(r=>r.roundNo===roundNo)??view.rounds[0];
  const list=questions.filter(q=>(q.roundNo??1)===round?.roundNo&&q.active);
  const editable=list.filter(q=>round.status==="open"&&!q.closed);
  const savedVotes=questions.filter(q=>answers[q.id]?.[me.id]).length;
  const score=questions.filter(q=>q.closed&&q.correctId&&answers[q.id]?.[me.id]===q.correctId).length;
  async function saveVotes(){
    const payload=Object.fromEntries(editable.filter(q=>drafts[q.id]&&drafts[q.id]!==answers[q.id]?.[me.id]).map(q=>[q.id,drafts[q.id]]));
    if(!Object.keys(payload).length)return;
    if(await send({action:"connections.submit",answers:payload},"Votes saved. You can change them until the round locks."))setDrafts(current=>Object.fromEntries(Object.entries(current).filter(([id])=>!(id in payload))));
  }
  return <div className="c2-shell"><header className="c2-header"><div><small>NORTH POLE NETWORK // C2.0</small><h2>CONNECTIONS</h2><p>Five rounds. Ten friends. One more story to keep.</p></div><div className="c2-totals"><b>{savedVotes}</b> saved votes <b>{score}</b> correct picks <small>Compare your picks with released group answers.</small></div></header>
    <nav className="c2-tabs" aria-label="Connections sections">{(["rounds","report","capsule","finale"] as const).map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t==="report"?"MY REPORT":t==="capsule"?"TIME CAPSULE":t==="finale"?"FINAL TRANSMISSION":"ROUNDS"}</button>)}</nav>
    <p role="status" className="c2-notice">{notice}</p>
    {tab==="rounds"&&<><div className="c2-rounds">{view.rounds.map(r=><button key={r.roundNo} aria-pressed={r.roundNo===round.roundNo} onClick={()=>setRoundNo(r.roundNo)}><small>ROUND {r.roundNo}</small><b>{r.title}</b><small>{statusLabel[r.status]} · {r.myAnswered}/{r.total}</small></button>)}</div>
      <h3>{round.title}</h3><p>{round.status==="open"?"Choose another member for each prompt. Your individual ballot is visible only to you and the organiser.":round.status==="scheduled"?"The organiser has not opened this round yet.":round.status==="closed"?"The voting window has closed. Results will arrive when the organiser releases them.":"The results of this round are now available."}</p>
      {round.status!=="scheduled"&&<div className="c2-list">{list.map((q,i)=><article className="c2-card" key={q.id}><small>QUESTION {i+1}</small><b>{q.prompt}</b>
        <select aria-label={q.prompt} value={(round.status==="open"&&!q.closed?drafts[q.id]:undefined)??answers[q.id]?.[me.id]??""} disabled={busy||round.status!=="open"||Boolean(q.closed)} onChange={e=>setDrafts(d=>({...d,[q.id]:e.target.value}))}><option value="" disabled>Choose someone…</option>{people.filter(p=>p.id!==me.id).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
        {q.closed&&<div className="c2-result"><b>{q.correctId?"Revealed answer: "+nameOf(people,q.correctId):"No single winner (tie or no votes)"}</b>{q.voteCounts&&Object.entries(q.voteCounts).sort((a,b)=>b[1]-a[1]).map(([id,n])=><small key={id}>{nameOf(people,id)} — {n} {n===1?"vote":"votes"}</small>)}</div>}
      </article>)}</div>}
      {round.status==="open"&&<button className="primary-button" disabled={busy||!editable.some(q=>drafts[q.id]&&drafts[q.id]!==answers[q.id]?.[me.id])} onClick={()=>void saveVotes()}>SAVE MY VOTES</button>}</>}
    {tab==="report"&&(view.reportsReleased&&view.report?<ReportCard report={view.report} person={me.name}/>:<div className="c2-card">Your personal report is sealed until the organiser releases all five rounds and opens reports.</div>)}
    {tab==="capsule"&&<><div className="c2-card"><h3>A LETTER TO THE FUTURE</h3><p>These responses are private by default. The organiser sees completion and consent counts, not private text. Shared responses become visible to the group only after release. You can withdraw consent even after release, but cannot undo copies someone already made.</p><small>CAPSULE: {view.capsuleStatus.toUpperCase()}</small></div>
      {prompts.map((_,i)=><CapsuleEntry key={i} index={i+1} saved={view.ownCapsule.find(c=>c.promptNo===i+1)} status={view.capsuleStatus} send={send} busy={busy}/>)}
      {view.capsuleStatus==="released"&&<section className="c2-card"><h3>SHARED TIME CAPSULE</h3>{view.sharedCapsule.length?view.sharedCapsule.map(c=><article className="c2-shared" key={c.participantId+":"+c.promptNo}><b>{nameOf(people,c.participantId)}</b><small>{prompts[c.promptNo-1]}</small><p>{c.answer}</p></article>):<p>No responses have been shared.</p>}</section>}</>}
    {tab==="finale"&&(view.finaleReleased?<Finale action={action} viewer={me} report={view.reportsReleased?view.report:undefined}/>:<div className="c2-card">The final transmission has not been released. Check back when the organiser sends the signal.</div>)}
  </div>;
}
export function AdminConnectionsV2({view,questions,answers,people,action}:Props) {
  const [roundNo,setRoundNo]=useState(1),[prompt,setPrompt]=useState("");
  const {busy,notice,send}=useCommand(action);
  const round=view.rounds.find(r=>r.roundNo===roundNo)??view.rounds[0];
  const allRevealed=view.rounds.length===5&&view.rounds.every(r=>r.status==="revealed");
  const roundCommand=(command:string)=>void send({action:"admin.connections.round",roundNo:round.roundNo,command},"Round updated.");
  const release=(command:string)=>void send({action:"admin.connections.release",command},"Release settings updated.");
  return <div className="c2-shell"><header className="c2-header"><div><small>ORGANISER CONSOLE</small><h2>CONNECTIONS 2.0</h2><p>Remote and in-person participants use the same saved rounds.</p></div></header><p className="c2-notice" role="status">{notice}</p>
    <div className="c2-rounds">{view.rounds.map(r=><button key={r.roundNo} aria-pressed={round.roundNo===r.roundNo} onClick={()=>setRoundNo(r.roundNo)}><small>ROUND {r.roundNo}</small><b>{r.title}</b><small>{statusLabel[r.status]}</small><small>{r.completed??0}/{people.length} complete</small></button>)}</div>
    <section className="c2-card"><h3>{round.title}</h3><p>{round.completed??0}/{people.length} members completed all active questions. {round.incomplete?.length?"Still waiting for: "+round.incomplete.map(id=>nameOf(people,id)).join(", "):"Everyone is complete."}</p>
      <div className="c2-actions">{(round.status==="scheduled"||round.status==="closed")&&<button className="primary-button" disabled={busy} onClick={()=>roundCommand("open")}>{round.status==="closed"?"REOPEN UNREVEALED QUESTIONS":"OPEN ROUND"}</button>}
      {round.status==="open"&&<button className="secondary-button" disabled={busy} onClick={()=>{if(window.confirm("Lock voting for this round? You can reopen before final reveal."))roundCommand("close");}}>LOCK VOTING</button>}
      {round.status==="closed"&&<button className="primary-button" disabled={busy} onClick={()=>{if(window.confirm("Reveal all unresolved results by majority? Ties/no votes have no winner. The round cannot be reopened afterwards."))roundCommand("reveal");}}>REVEAL ROUND</button>}</div>
      {(round.status==="scheduled"||round.status==="open")&&<form className="c2-actions" onSubmit={async e=>{e.preventDefault();if(await send({action:"admin.question.add",prompt,roundNo:round.roundNo},"Question added."))setPrompt("");}}><input aria-label="New question" value={prompt} onChange={e=>setPrompt(e.target.value)} maxLength={300} placeholder="Add a question to this round" required/><button className="secondary-button" disabled={busy||!prompt.trim()}>ADD QUESTION</button></form>}
      {questions.filter(q=>(q.roundNo??1)===round.roundNo).map(q=><article key={q.id} className="c2-question-admin"><b>{q.prompt}</b><small>{Object.keys(answers[q.id]??{}).length}/{people.length} response(s){q.closed?" · individually revealed":""}</small>
        <details><summary>Inspect participant answers</summary>{people.map(p=><div className="c2-admin-row" key={p.id}><span>{p.name}</span><span>{answers[q.id]?.[p.id]?nameOf(people,answers[q.id][p.id]):"Not submitted"}</span></div>)}</details>
        {round.status==="closed"&&<div className="c2-actions"><button className="secondary-button" disabled={busy} onClick={()=>{if(window.confirm("Publish the majority answer for this question now?"))void send({action:"admin.question.reveal",questionId:q.id,majority:true},"Question revealed.");}}>REVEAL MAJORITY</button><label>Manual winner <select aria-label={"Winner: "+q.prompt} disabled={busy} value={q.correctId??""} onChange={e=>{if(window.confirm("Change the published answer for this question?"))void send({action:"admin.question.reveal",questionId:q.id,correctId:e.target.value},"Question updated.");}}><option value="">Unresolved</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>}
      </article>)}
    </section>
    <section className="c2-card"><h3>PERSONALISED REPORTS</h3><p>Positive nominations only, based on actual ballots from released rounds. Individual reports are private to their owner and visible to the organiser for preview.</p><button className="primary-button" disabled={busy||!allRevealed||view.reportsReleased} onClick={()=>{if(window.confirm("Release personal reports to every member?"))release("reports.release");}}>{view.reportsReleased?"REPORTS RELEASED":"RELEASE REPORTS"}</button>
      <details><summary>Preview reports (revealed rounds only)</summary>{view.reportPreviews?.map(r=><ReportCard key={r.participantId} report={r} person={nameOf(people,r.participantId)}/>)}</details></section>
    <section className="c2-card"><h3>TIME CAPSULE // {view.capsuleStatus.toUpperCase()}</h3><p>Response text remains private unless its author opts in and the capsule is released. Keep it open until remote members are ready.</p>{view.capsuleProgress?.map(p=><div key={p.participantId} className="c2-admin-row"><span>{nameOf(people,p.participantId)}</span><span>{p.submitted}/3 saved · {p.consented} shareable</span></div>)}
      <div className="c2-actions">{view.capsuleStatus==="open"&&<button className="secondary-button" disabled={busy} onClick={()=>{if(window.confirm("Lock new capsule edits? Consent can still be withdrawn."))release("capsule.close");}}>LOCK CAPSULE</button>}{view.capsuleStatus==="closed"&&<><button className="secondary-button" disabled={busy} onClick={()=>release("capsule.open")}>REOPEN</button><button className="primary-button" disabled={busy} onClick={()=>{if(window.confirm("Publish only explicitly consented answers? This cannot be undone for already viewed copies."))release("capsule.release");}}>RELEASE SHARED ANSWERS</button></>}</div>
      {view.capsuleStatus==="released"&&view.sharedCapsule.map(c=><article className="c2-shared" key={c.participantId+":"+c.promptNo}><b>{nameOf(people,c.participantId)}</b><small>{prompts[c.promptNo-1]}</small><p>{c.answer}</p></article>)}</section>
    <section className="c2-card"><h3>FINAL TRANSMISSION</h3><p>Release the cinematic ending after reports and the consented capsule are released. Each participant plays it on their own device.</p><button className="primary-button" disabled={busy||!view.reportsReleased||view.capsuleStatus!=="released"||view.finaleReleased} onClick={()=>{if(window.confirm("Release the final broadcast to all participants?"))release("finale.release");}}>{view.finaleReleased?"FINAL TRANSMISSION RELEASED":"RELEASE FINALE"}</button><FinaleAdminPreview people={people} view={view} action={action}/></section>
  </div>;
}
