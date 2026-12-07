import { useEffect, useRef, useState } from 'react';

// Browsers require a user gesture before audio can play. Keep one context per
// game page and retry a pending alert on the next gesture if audio is suspended.
export function useTurnAlert(turnKey: string | null) {
  const [enabled,setEnabled]=useState(()=>{try{return localStorage.getItem('scrabbai.turn-alerts')!=='off';}catch{return true;}});
  const context=useRef<AudioContext|null>(null);
  const pending=useRef<string|null>(null);
  const last=useRef<string|null>(null);
  const current=useRef(turnKey);
  const allowed=useRef(enabled);
  const playPending=useRef<()=>void>(()=>{});
  const unlockAudio=useRef<()=>void>(()=>{});
  useEffect(()=>{
    let disposed=false;
    async function play(){
      const key=pending.current;
      if(!key||key!==current.current||!allowed.current)return;
      const audio=context.current;
      if(!audio)return;
      try{
        if(audio.state==='suspended')await audio.resume();
        if(disposed||audio.state!=='running'||pending.current!==key||current.current!==key||!allowed.current)return;
        pending.current=null;
        const start=audio.currentTime;
        for(const [offset,frequency] of [[0,880],[.14,1174.66]]){
          const tone=audio.createOscillator();const volume=audio.createGain();
          tone.type='sine';tone.frequency.value=frequency;
          volume.gain.setValueAtTime(0,start+offset);
          volume.gain.linearRampToValueAtTime(.12,start+offset+.015);
          volume.gain.exponentialRampToValueAtTime(.001,start+offset+.28);
          tone.connect(volume);volume.connect(audio.destination);
          tone.onended=()=>{tone.disconnect();volume.disconnect();};
          tone.start(start+offset);tone.stop(start+offset+.3);
        }
      }catch{/* Audio may be blocked by browser or device settings. */}
    }
    function unlock(){
      if(!allowed.current)return;
      try{context.current??=new AudioContext();}catch{return;}
      // Resume on the gesture even when there is no pending turn yet.
      void context.current.resume().then(play).catch(()=>{});
    }
    playPending.current=()=>void play();unlockAudio.current=unlock;
    window.addEventListener('pointerdown',unlock);
    window.addEventListener('keydown',unlock);
    return()=>{
      disposed=true;playPending.current=()=>{};unlockAudio.current=()=>{};
      window.removeEventListener('pointerdown',unlock);window.removeEventListener('keydown',unlock);
      const audio=context.current;context.current=null;if(audio)void audio.close().catch(()=>{});
    };
  },[]);
  useEffect(()=>{
    current.current=turnKey;allowed.current=enabled;
    if(!enabled||!turnKey){pending.current=null;return;}
    if(last.current===turnKey)return;
    last.current=turnKey;pending.current=turnKey;
    try{navigator.vibrate?.([100,60,100]);}catch{/* Haptics are optional. */}
    playPending.current();
  },[turnKey,enabled]);
  function toggle(){const next=!enabled;allowed.current=next;try{localStorage.setItem('scrabbai.turn-alerts',next?'on':'off');}catch{/* Optional preference storage. */}setEnabled(next);if(next)unlockAudio.current();else pending.current=null;}
  return {enabled,toggle};
}
