import { useEffect, useState } from 'react';
import type { GameLobby } from '../shared/games';
import type { MovePreview, Placement } from '../shared/match';
import { GameApiError, gameRequest } from './games-api';

export function useMovePreview(code: string, version: number | undefined, placements: Placement[], enabled: boolean, onRefresh: (lobby: GameLobby) => void) {
  const key=JSON.stringify([code,version,placements]);
  const [result,setResult]=useState<{key:string;preview?:MovePreview;failed?:boolean}|null>(null);
  useEffect(()=>{
    if(!enabled||version===undefined||!placements.length)return;
    const controller=new AbortController();let active=true;
    const timer=setTimeout(async()=>{
      try{
        const response=await gameRequest<{preview:MovePreview}>(`/${encodeURIComponent(code)}/validate`,'POST',{version,placements},controller.signal);
        if(active&&response.preview.version===version)setResult({key,preview:response.preview});
      }catch(error){
        if(!active)return;
        if(error instanceof GameApiError&&error.lobby)onRefresh(error.lobby);
        setResult({key,failed:true});
      }
    },400);
    return()=>{active=false;clearTimeout(timer);controller.abort();};
  },[code,version,placements,enabled,key,onRefresh]);
  if(!enabled||!placements.length)return {preview:undefined,checking:false,failed:false};
  const current=result?.key===key?result:undefined;
  return {preview:current?.preview,checking:!current,failed:Boolean(current?.failed)};
}
