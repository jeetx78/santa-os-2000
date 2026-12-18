"use client";
import {useEffect,useRef,useState} from "react";
const TRACKS = [
 ["If I Didn't Care","The Ink Spots","if-i-didnt-care"],
 ["We'll Meet Again","Vera Lynn","well-meet-again"],
 ["I Don't Want to Set the World on Fire","The Ink Spots","world-on-fire"],
 ["Dream a Little Dream of Me","Ella Fitzgerald & Louis Armstrong","dream-a-little-dream"],
 ["Smoke Gets in Your Eyes","The Platters","smoke-gets-in-your-eyes"],
 ["Stand by Me","Ben E. King","stand-by-me"],
 ["The End of the World","Skeeter Davis","the-end-of-the-world"],
 ["The Sound of Silence","Simon & Garfunkel","sound-of-silence"],
 ["Strangers in the Night","Frank Sinatra","strangers-in-the-night"],
 ["Hey Jude","The Beatles","hey-jude"],
 ["The Windmills of Your Mind","Noel Harrison","windmills-of-your-mind"],
 ["Vincent","Don McLean","vincent"],
 ["Hotel California","Eagles","hotel-california"],
 ["Summer of '69","Bryan Adams","summer-of-69"],
 ["Something in the Way","Nirvana","something-in-the-way"],
 ["Never Enough","Loren Allred","never-enough"],
] as const;
const SPECIAL = {ending:["Vienna","Billy Joel","vienna"],letter:["The Night We Met","Lord Huron","the-night-we-met"]} as const;
export default function RadioMonsoon({mode,onSecret}:{mode:"radio"|"ending"|"letter";onSecret:()=>void}) {
 const audio=useRef<HTMLAudioElement>(null);
 const [volume,setVolume]=useState(25);
 const [playing,setPlaying]=useState(false);
 const [message,setMessage]=useState("");
 const [index,setIndex]=useState(0);
 const [ready,setReady]=useState(false);
 const [retry,setRetry]=useState(0);
 const [preventPlay,setPreventPlay]=useState(false);
 const [history,setHistory]=useState<number[]>([]);
 const [secretClicks,setSecretClicks]=useState(0);
 const track=mode==="radio"?TRACKS[index]:SPECIAL[mode];
 useEffect(()=>{try{const saved=localStorage.getItem("monsoon-radio-volume");if(saved!==null)setVolume(Math.max(0,Math.min(100,Number(saved)||0)));}catch{}setReady(true);},[]);
 useEffect(()=>{if(!ready)return;try{localStorage.setItem("monsoon-radio-volume",String(volume));}catch{}if(audio.current)audio.current.volume=volume/100;},[volume,ready]);
 useEffect(()=>{
  if(!ready||!audio.current)return;
  const el=audio.current;let live=true;
  setMessage("");el.volume=volume/100;
  if(preventPlay){el.pause();return;}
  el.play().catch(()=>{if(live)setMessage("Press Play to start the radio (or add the missing MP3).");});
  return()=>{live=false;};
 // Source changes always trigger playback after the user's initial interaction.
 },[track[2],ready,retry,preventPlay]);
 function next(){
  if(mode!=="radio")return;
  const remaining=TRACKS.map((_,i)=>i).filter(i=>i!==index&&!history.includes(i));
  const pool=remaining.length?remaining:TRACKS.map((_,i)=>i).filter(i=>i!==index);
  setHistory(remaining.length?[...history,index]:[index]);setIndex(pool[Math.floor(Math.random()*pool.length)]);
 }
 function toggle(){const el=audio.current;if(!el)return;if(!el.paused){setPreventPlay(true);el.pause();}else{setPreventPlay(false);setRetry(v=>v+1);el.play().catch(()=>setMessage("Track unavailable or playback blocked. Check the MP3."));}}
 return <div className="monsoon-radio">
  <audio ref={audio} src={"/music/"+track[2]+".mp3"} preload="metadata" onPlay={()=>{setPlaying(true);setMessage("");}} onPause={()=>setPlaying(false)} onEnded={()=>{setPlaying(false);if(mode==="radio")next();}} onError={()=>{setPlaying(false);setMessage("Missing audio: "+track[2]+".mp3");}}/>
  <button className="radio-station" type="button" title="Radio Monsoon" onClick={()=>{setSecretClicks(v=>v+1);if(secretClicks===4)onSecret();}}>◉ RADIO MONSOON 98.7 FM</button>
  <span className="radio-track">{track[0]} — {track[1]}</span>
  <button type="button" onClick={toggle}>{playing?"Pause":"Play"}</button>
  {mode==="radio"&&<><button type="button" onClick={()=>{setIndex(i=>(i+TRACKS.length-1)%TRACKS.length);}}>Prev</button><button type="button" onClick={next}>Next</button></>}
  <button type="button" onClick={()=>setVolume(v=>v===0?25:0)}>{volume===0?"Unmute":"Mute"}</button>
  <label>Volume <input type="range" min="0" max="100" value={volume} onChange={e=>setVolume(Number(e.target.value))} aria-label="Music volume"/> {volume}%</label>
  {message&&<small role="status">{message}</small>}
 </div>;
}
