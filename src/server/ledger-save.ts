import answerKey from "@/server/answer-key.json";
import type { PlayerSave, Placement } from "@/lib/types";

const arrayFields = ["discoveredIds","recentIds","searchHistory","collectedPhotoIds","collectedTextIds","collectedMiscIds","unlockedPersonIds","unlockedOccupationIds","verifiedSlotIds"] as const;
const mapFields = ["unlockedPersonNames","unlockedOccupationValues"] as const;
function object(value:unknown):value is Record<string,unknown> { return !!value && typeof value==="object" && !Array.isArray(value); }
function string(value:unknown,max:number):value is string { return typeof value==="string" && value.length<=max; }
function valid(condition:unknown):asserts condition { if(!condition) throw new Error("Invalid research save. Your local copy is unchanged."); }
export function validateCloudSave(raw:unknown):{save:PlayerSave;verifiedCount:number} {
  valid(object(raw)); valid(JSON.stringify(raw).length<=250000);
  const save = {} as PlayerSave;
  for(const key of arrayFields){const values=raw[key];valid(Array.isArray(values)&&values.length<=5000&&values.every(x=>string(x,1000)));save[key]=values;}
  for(const key of mapFields){const value=raw[key];valid(object(value)&&Object.keys(value).length<=100&&Object.entries(value).every(([id,text])=>/^P\d{3}$/.test(id)&&string(text,500)));save[key]=value as Record<string,string>;}
  const items=raw.collectedTextItems;valid(Array.isArray(items)&&items.length<=5000&&items.every(x=>object(x)&&string(x.id,500)&&string(x.text,20000)&&string(x.sourceId,500)&&string(x.sourceTitle,500)));
  save.collectedTextItems=items.map(x=>({id:x.id,text:x.text,sourceId:x.sourceId,sourceTitle:x.sourceTitle}));
  valid(string(raw.notesText,100000));save.notesText=raw.notesText;
  valid(typeof raw.successionResolved==="boolean");save.successionResolved=raw.successionResolved;
  valid(object(raw.placements));save.placements={};
  const key=answerKey as Record<string,{personId:string;occupation:string;validPhotoIds:string[]}>;
  for(const [slot,placement] of Object.entries(raw.placements)){
    valid(Object.hasOwn(key,slot)&&object(placement)&&["personId","portraitId","occupation"].every(field=>placement[field]===null||string(placement[field],500)));
    save.placements[slot]={personId:placement.personId,portraitId:placement.portraitId,occupation:placement.occupation} as Placement;
  }
  // Validate only the slots the game has already marked verified; never emit correctness feedback to the player.
  save.verifiedSlotIds=[...new Set(save.verifiedSlotIds)].filter(slot=>{
    const p=save.placements[slot], e=key[slot];
    return Object.hasOwn(key,slot)&&!!p&&p.personId===e.personId&&p.occupation===e.occupation&&!!p.portraitId&&e.validPhotoIds.includes(p.portraitId);
  });
  return {save,verifiedCount:save.verifiedSlotIds.length};
}
