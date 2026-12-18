"use client";
import {useEffect,useRef,useState} from "react";
import {arcadeAction,arcadeScope,SANTA_LIVE} from "@/lib/santa-arcade-client";
import type {PlayerSave} from "@/lib/types";
type CloudRecord={revision:number;save:PlayerSave|null;updated_at?:string;hint?:string};
type CloudMode="local"|"loading"|"ready"|"offline"|"saving"|"conflict";
function canonical(value:any):string {
 if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
 if(value&&typeof value==="object")return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+canonical(value[k])).join(",")+"}";
 return JSON.stringify(value)??"null";
}
function fingerprint(save:PlayerSave){const s=canonical(save);let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return s.length+":"+(h>>>0).toString(16);}
function empty(save:PlayerSave){return !save.discoveredIds.length&&!save.searchHistory.length&&!save.notesText&&!save.collectedPhotoIds.length&&!save.collectedTextIds.length&&!save.collectedTextItems.length&&!save.collectedMiscIds.length&&!save.unlockedPersonIds.length&&!save.unlockedOccupationIds.length&&!save.verifiedSlotIds.length&&!save.successionResolved&&!Object.values(save.placements).some(p=>p.personId||p.portraitId||p.occupation);}
export function useLedgerCloud(hydrated:boolean,snapshot:PlayerSave,apply:(save:PlayerSave)=>void){
 const [mode,setMode]=useState<CloudMode>(SANTA_LIVE?"loading":"local");
 const [hint,setHint]=useState("");const [error,setError]=useState("");const [conflict,setConflict]=useState<CloudRecord|null>(null);const [epoch,setEpoch]=useState(0);
 const current=useRef(snapshot);current.current=snapshot;
 const applyRef=useRef(apply);applyRef.current=apply;
 const revision=useRef(0),synced=useRef(""),alive=useRef(false),loaded=useRef(false);
 const marker=()=> "santa-ledger-cloud-synced-"+arcadeScope();
 function remember(save:PlayerSave){synced.current=fingerprint(save);try{localStorage.setItem(marker(),synced.current);}catch{}}
 function previous(){try{return localStorage.getItem(marker())||"";}catch{return "";}}
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
   if(!hydrated||!SANTA_LIVE)return;
   let active=true;
   setMode("loading");setError("");
   void arcadeAction({action:"ledger.load"},false).then((row:CloudRecord)=>{
     if(!active)return;setHint(row.hint??"");
     const priorRevision=revision.current;
     revision.current=row.revision;
     const local=current.current;
     if(row.save){
       const remoteHash=fingerprint(row.save),localHash=fingerprint(local),base=previous();
       if(localHash===remoteHash){remember(row.save);}
       else if(remoteHash===base || (loaded.current && row.revision===priorRevision)){
         // Only this device changed since the last shared copy; preserve dirty local work.
         remember(row.save);
       }else if(empty(local)||localHash===base){
         applyRef.current(row.save);remember(row.save);
       }else{
         setConflict(row);setMode("conflict");return;
       }
     }else synced.current="";
     loaded.current=true;setConflict(null);setMode("ready");
   }).catch(e=>{if(active){const message=e instanceof Error?e.message:"Cloud unavailable.";if(/Participant account required/.test(message)){setMode("local");return;}setError(message);setMode("offline");}});
   return()=>{active=false;};
 },[hydrated,epoch]);
 useEffect(()=>{
   if(!SANTA_LIVE||!hydrated||mode!=="ready"||!loaded.current||fingerprint(snapshot)===synced.current)return;
   const timer=window.setTimeout(()=>{
     setMode("saving");
     void arcadeAction({action:"ledger.save",revision:revision.current,save:snapshot},false).then(result=>{
       if(!alive.current)return;
       if(!result.ok){setConflict(result as CloudRecord);setMode("conflict");return;}
       revision.current=result.revision;remember(snapshot);setMode("ready");setError("");
     }).catch(e=>{if(alive.current){setError(e instanceof Error?e.message:"Cloud unavailable.");setMode("offline");}});
   },1800);
   return()=>window.clearTimeout(timer);
 },[mode,hydrated,snapshot]);
 function resolve(useCloud:boolean){
   if(!conflict)return;revision.current=conflict.revision;
   if(useCloud&&conflict.save){applyRef.current(conflict.save);remember(conflict.save);}
   else {synced.current="";if(useCloud&&!conflict.save)return;}
   loaded.current=true;setConflict(null);setMode("ready");
 }
 return {mode,hint,error,conflict,pending:mode==="ready"&&fingerprint(snapshot)!==synced.current,resolve,retry:()=>setEpoch(n=>n+1)};
}
export function LedgerCloudBar({cloud}:{cloud:ReturnType<typeof useLedgerCloud>}){
 const labels:Record<CloudMode,string>={local:"LOCAL SAVE",loading:"CONNECTING TO CLOUD",ready:"CLOUD SYNC ENABLED",saving:"SYNCING…",offline:"LOCAL SAVE · CLOUD OFFLINE",conflict:"TWO SAVE VERSIONS"};
 return <div className="ledger-cloud-bar"><div><strong>{cloud.pending?"CLOUD SAVE PENDING":labels[cloud.mode]}</strong>{(cloud.mode==="offline"||cloud.mode==="ready")&&<button onClick={cloud.retry}>{cloud.mode==="offline"?"Retry sync":"Refresh / check hint"}</button>}</div>{cloud.error&&<small role="status">{cloud.error} — keep playing locally.</small>}{cloud.hint&&<p className="ledger-hint"><b>Private note from organiser:</b> {cloud.hint}</p>}{cloud.conflict&&<div role="alert"><p>Two versions of your investigation exist. Choose which to keep; the other version will be replaced. Cloud save: {cloud.conflict.updated_at?new Date(cloud.conflict.updated_at).toLocaleString():"existing record"}.</p>{cloud.conflict.save&&<button onClick={()=>{if(window.confirm("Replace this device's investigation with the cloud copy?"))cloud.resolve(true);}}>Use cloud copy</button>}<button onClick={()=>{if(window.confirm("Replace the cloud investigation with this device's copy?"))cloud.resolve(false);}}>Keep this device</button></div>}</div>;
}
