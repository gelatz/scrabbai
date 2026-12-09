import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { analyzeMove, squareBonus, type LetterTile, type Placement, type StoredMatch } from '../shared/match.js';
import { summarizeDefinition } from '../shared/definitions.js';
import { GameChatStore } from '../server/game-chat.js';
import { VercelGameChatStore } from '../server/vercel-game-chat.js';
import { createApp } from '../server/app.js';
import { getDatabasePool,closeDatabasePool } from '../server/db.js';

test('Reference board premiums, coordinates, and matching scoring',()=>{
  const counts: Record<string,number> = {};
  for(let row=0;row<15;row++)for(let col=0;col<15;col++){
    const bonus=squareBonus(row,col); counts[bonus]=(counts[bonus]??0)+1;
    assert.equal(bonus,squareBonus(14-row,14-col),'Premiums have rotational symmetry.');
  }
  assert.deepEqual(counts, {TW:8,'':164,DL:24,DW:17,TL:12});
  for(const [row,col,expected] of [[0,7,'TW'],[7,7,'DW'],[1,5,'TL'],[0,3,'DL'],[7,3,'DL'],[6,6,'DL'],[5,5,'TL']] as const)assert.equal(squareBonus(row,col),expected);
  // An existing C connects to a newly placed A on each premium type.
  for(const [row,col,points] of [[0,7,12],[0,3,5],[1,5,6],[1,1,8]]){
    const board=Array(225).fill(null);board[row*15+col-1]={id:'old-c',letter:'C',value:3,blank:false,uid:1};
    assert.equal(analyzeMove(board,[{id:'new-a',letter:'A',value:1}],[{tileId:'new-a',row,col}],2,'English').score,points);
  }
});

test('Definition popups use short first meanings and bounded excerpts',()=>{
  assert.equal(summarizeDefinition('1. A small domesticated feline. Another meaning follows.'),'A small domesticated feline.');
  assert.equal(summarizeDefinition(' \n  '),'No definition has been supplied for this word.');
  assert.equal(summarizeDefinition('<p>Isang uri ng halamang namumulaklak.</p>\n Isa pang kahulugan.'),'Isang uri ng halamang namumulaklak.');
  const long=summarizeDefinition('A useful description '.repeat(100));assert(long.length<=170);assert(long.endsWith('…'));assert(!long.includes('\n'));
});

test('Chat memory is room-scoped, bounded, retry-safe, and disposable',()=>{
  const store=new GameChatStore();const expiresAt=new Date(Date.now()+60000);const author={uid:1,name:'Player'};
  const initial=store.read('room-a',expiresAt);
  for(let index=0;index<105;index++)store.append('room-a',expiresAt,author,`Message ${index}`,String(index));
  const populated=store.read('room-a',expiresAt);assert.equal(populated.messages.length,100);assert.equal(populated.messages[0].text,'Message 5');assert.equal(populated.revision,105);
  store.append('room-a',expiresAt,author,'Message 104','104');assert.equal(store.read('room-a',expiresAt).revision,105);
  assert.equal(store.read('room-b',expiresAt).messages.length,0);
  assert.equal(new GameChatStore().read('room-a',expiresAt).messages.length,0,'A new server has no chat history.');
  store.clear('room-a');const cleared=store.read('room-a',expiresAt);assert.equal(cleared.messages.length,0);assert.notEqual(cleared.id,initial.id);
});

test('Vercel chat shares temporary messages between function instances and clears them',async()=>{
  const values=new Map<string,unknown>();const ttls:number[]=[];
  const cache={get:async(key:string)=>structuredClone(values.get(key)??null),set:async(key:string,value:unknown,options?:{ttl?:number})=>{values.set(key,structuredClone(value));ttls.push(options?.ttl??0);},delete:async(key:string)=>{values.delete(key);}};
  const first=new VercelGameChatStore(cache);const second=new VercelGameChatStore(cache);const expires=new Date(Date.now()+60000);
  const initial=await first.read('room',expires);
  await first.append('room',expires,{uid:1,name:'Host'},'Hello','one');
  const read=await second.read('room',expires);assert.equal(read.id,initial.id);assert.equal(read.messages[0].text,'Hello');
  await second.append('room',expires,{uid:2,name:'Friend'},'Hi!','two');
  await first.append('room',expires,{uid:1,name:'Host'},'Hello','one');
  assert.equal((await first.read('room',expires)).messages.length,2);assert.equal((await second.read('another-room',expires)).messages.length,0);
  await second.clear('room');assert.equal((await first.read('room',expires)).messages.length,0);assert(ttls.every(ttl=>ttl>0&&ttl<=60));
});

test('Move geometry, reusable premiums, cross words, blanks, and seven-tile bonus',()=>{
  const rack:LetterTile[]=[{id:'c',letter:'C',value:3},{id:'a',letter:'A',value:1},{id:'t',letter:'T',value:1}];
  const placements:Placement[]=[{tileId:'c',row:7,col:6},{tileId:'a',row:7,col:7},{tileId:'t',row:7,col:8}];
  const empty=Array(225).fill(null);const cat=analyzeMove(empty,rack,placements,1,'English');assert.equal(cat.score,10);assert.deepEqual(cat.words,[{word:'CAT',points:10}]);assert.equal(empty.filter(Boolean).length,0);
  assert.throws(()=>analyzeMove(empty,rack,[{tileId:'c',row:0,col:0}],1,'English'),/center/);
  assert.throws(()=>analyzeMove(empty,rack,[{tileId:'c',row:7,col:7},{tileId:'a',row:8,col:8}],1,'English'),/single row or column/);
  assert.throws(()=>analyzeMove(empty,rack,[{tileId:'c',row:7,col:6},{tileId:'a',row:7,col:8}],1,'English'),/gap/);
  assert.throws(()=>analyzeMove(empty,rack,[{tileId:'c',row:7,col:7},{tileId:'c',row:7,col:8}],1,'English'),/only once/);
  const extended=analyzeMove(cat.board,[{id:'s',letter:'S',value:1}],[{tileId:'s',row:7,col:9}],2,'English');assert.equal(extended.words[0].word,'CATS');assert.equal(extended.score,6,'The old center premium must not apply again.');
  const cross=analyzeMove(cat.board,[{id:'h',letter:'H',value:4},{id:'t2',letter:'T',value:1}],[{tileId:'h',row:6,col:7},{tileId:'t2',row:8,col:7}],2,'English');assert.equal(cross.words[0].word,'HAT');assert.equal(cross.score,6);
  const blank=analyzeMove(empty,[rack[0],{id:'blank',letter:'?',value:0},rack[2]],[placements[0],{tileId:'blank',row:7,col:7,letter:'A'},placements[2]],1,'English');assert.equal(blank.score,8);assert.equal(blank.board[112]?.blank,true);
  const seven=[...'TRAINER'].map((letter,index)=>({id:String(index),letter,value:1}));assert.equal(analyzeMove(empty,seven,seven.map((tile,index)=>({tileId:tile.id,row:7,col:4+index})),1,'English').score,64);
  assert.throws(()=>analyzeMove(cat.board,[{id:'s',letter:'S',value:1}],[{tileId:'s',row:0,col:0}],2,'English'),/Connect/);
});

test('Authoritative match: racks, shuffle, rotation, play/definitions, pass, retries, races, and timer',async()=>{
  assert.equal(process.env.NEON_BRANCH,'scrabbai-auth-verification','Integration tests must use the isolated branch.');
  const {app,close}=await createApp(true);const server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));const address=server.address();assert(address&&typeof address!=='string');
  const base=`http://127.0.0.1:${address.port}`;const pool=getDatabasePool();const ids:number[]=[];const cookies:string[]=[];let code='';
  const prefix=`match_${randomUUID().replaceAll('-','').slice(0,12)}`;const password=`Test-${randomUUID()}`;const hash=await bcrypt.hash(password,12);
  const request=(path:string,who=0,body?:unknown)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','X-Scrabbai-Request':'1',Cookie:cookies[who]??''},body:JSON.stringify(body??{})});
  const sync=async(who=0)=>{const response=await request(`/api/games/${code}/sync`,who);assert.equal(response.status,200);return (await response.json()).lobby;};
  async function perform(kind:string,who=0,extra:Record<string,unknown>={}) {const lobby=await sync(who);return request(`/api/games/${code}/actions`,who,{kind,version:lobby.match.version,requestId:randomUUID(),...extra});}
  try{
    for(let index=0;index<3;index++){const row=await pool.query<{UID:number}>('INSERT INTO public.userinfo(first_name,last_name,username,password,roles) VALUES($1,$2,$3,$4,$5) RETURNING "UID"',[`Match${index}`,'Fixture',`${prefix}_${index}`,hash,'player']);ids.push(row.rows[0].UID);const login=await request('/api/auth/login',index,{username:`${prefix}_${index}`,password,rememberMe:false});assert.equal(login.status,200);cookies.push(login.headers.getSetCookie()[0].split(';')[0]);}
    code=(await (await request('/api/games/prepare')).json()).code;
    const settings={language:'English',players:4,timer:0,privateGame:true};assert.equal((await request('/api/games',0,{code,settings})).status,200);assert.equal((await request('/api/games/join',1,{code})).status,200);
    let lobby=await sync();assert.equal(lobby.match.rack.length,7);assert.equal(lobby.match.bagRemaining,86);assert(!('racks' in lobby.match));assert(!('bag' in lobby.match));assert.equal(lobby.match.phase,'waiting');
    const assignedColors={...lobby.match.colors};assert.equal(new Set(Object.values(assignedColors)).size,2);
    assert.deepEqual((await sync(1)).match.colors,assignedColors,'All players receive the same color assignment.');
    assert.equal((await request(`/api/games/${code}/rematch`)).status,409,'An unfinished room cannot be replayed.');
    assert.equal(lobby.chat,undefined,'Waiting rooms have no chat.');
    assert.equal((await request(`/api/games/${code}/chat`,0,{text:'Too soon',requestId:randomUUID()})).status,409);
    const guest=await sync(1);assert(guest.match.rack.every((tile:LetterTile)=>!lobby.match.rack.some((other:LetterTile)=>other.id===tile.id)));
    assert.equal((await request(`/api/games/${code}/sync`,2)).status,403);
    const before=lobby.match.rack.map((tile:LetterTile)=>tile.id);const shuffled=await perform('shuffle');assert.equal(shuffled.status,200);lobby=(await shuffled.json()).lobby;assert.deepEqual(lobby.match.rack.map((tile:LetterTile)=>tile.id).sort(),[...before].sort());assert.notDeepEqual(lobby.match.rack.map((tile:LetterTile)=>tile.id),before);
    const ordered=lobby.match.rack.map((tile:LetterTile)=>tile.id);const swapped=await perform('swap');assert.equal(swapped.status,200);lobby=(await swapped.json()).lobby;assert.deepEqual(lobby.match.rack.map((tile:LetterTile)=>tile.id),[...ordered.slice(1),ordered[0]]);
    assert.equal((await perform('start',1)).status,403);assert.equal((await perform('start')).status,200);
    const chatPayload={text:'Hello from transient chat <b>friends</b>',requestId:randomUUID(),uid:ids[1],name:'Forged name'};
    assert.equal((await request(`/api/games/${code}/chat`,2,chatPayload)).status,403,'Outsiders cannot send to a room.');
    assert.equal((await fetch(`${base}/api/games/${code}/chat`,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookies[0]},body:JSON.stringify(chatPayload)})).status,403);
    const sentChat=await request(`/api/games/${code}/chat`,0,chatPayload);assert.equal(sentChat.status,200);const chat=(await sentChat.json()).chat;
    assert.equal(chat.messages.length,1);assert.equal(chat.messages[0].uid,ids[0]);assert.equal(chat.messages[0].name,'Match0 Fixture');assert.equal(chat.messages[0].text,chatPayload.text);
    assert.equal((await request(`/api/games/${code}/chat`,0,chatPayload)).status,200);
    assert.equal((await sync(1)).chat.messages.length,1,'Other players see a single message after a retry.');
    assert.equal((await request(`/api/games/${code}/chat`,1,{text:'Hello back!',requestId:randomUUID()})).status,200);
    assert.equal((await sync()).chat.messages.length,2);
    assert.equal((await request(`/api/games/${code}/chat`,1,{text:'  ',requestId:randomUUID()})).status,400);
    assert.equal((await request(`/api/games/${code}/chat`,1,{text:'x'.repeat(501),requestId:randomUUID()})).status,400);
    const persistedChat=await pool.query('SELECT game_state FROM public.game_rooms WHERE code=$1',[code]);assert(!JSON.stringify(persistedChat.rows[0].game_state).includes(chatPayload.text),'Messages never enter the saved match.');
    assert.equal((await request(`/api/games/${code}/end`,2)).status,403,'An outsider cannot end a room.');
    assert.equal((await fetch(`${base}/api/games/${code}/end`,{method:'POST',headers:{Cookie:cookies[0]}})).status,403,'Ending requires same-origin request checks.');
    assert.equal((await request('/api/games/join',2,{code})).status,409);
    assert.equal((await perform('pass',1)).status,403);
    // Deal a deterministic test rack from the existing bag, keeping all 100 tile identities conserved.
    const stored=await pool.query<{id:string;game_state:StoredMatch}>('SELECT id,game_state FROM public.game_rooms WHERE code=$1',[code]);const state=stored.rows[0].game_state;
    state.bag.push(...state.racks[ids[0]],...state.racks[ids[1]]);state.racks[ids[0]]=[];state.racks[ids[1]]=[];
    for(const letter of 'CATESRO'){const index=state.bag.findIndex(tile=>tile.letter===letter);assert(index>=0);state.racks[ids[0]].push(...state.bag.splice(index,1));}
    for(const letter of 'CATESRO'){const index=state.bag.findIndex(tile=>tile.letter===letter);assert(index>=0);state.racks[ids[1]].push(...state.bag.splice(index,1));}
    state.version++;await pool.query('UPDATE public.game_rooms SET game_state=$1 WHERE code=$2',[JSON.stringify(state),code]);
    const owned=state.racks[ids[0]];
    const invalidWord='CAETSR';assert.equal((await pool.query("SELECT 1 FROM public.dictionary_words WHERE word=$1 AND language='English' AND status='active' AND deleted_at IS NULL",[invalidWord])).rowCount,0);
    const invalidPlacements=[...invalidWord].map((letter,index)=>({tileId:owned.find(tile=>tile.letter===letter)!.id,row:7,col:4+index}));
    const validationPath=`/api/games/${code}/validate`;
    const previewPayload={version:state.version,placements:invalidPlacements};
    assert.equal((await fetch(base+validationPath,{method:'POST',headers:{'Content-Type':'application/json','X-Scrabbai-Request':'1'},body:JSON.stringify(previewPayload)})).status,401);
    assert.equal((await fetch(base+validationPath,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookies[0]},body:JSON.stringify(previewPayload)})).status,403);
    assert.equal((await request(validationPath,2,previewPayload)).status,403,'Outsiders cannot check a room dictionary.');
    const foreignDraft=await request(validationPath,1,previewPayload);assert.equal(foreignDraft.status,200);assert.equal((await foreignDraft.json()).preview.valid,false,'Drafting still requires tiles from the caller own rack.');
    const previewInvalid=await request(validationPath,0,previewPayload);assert.equal(previewInvalid.status,200);
    assert.deepEqual((await previewInvalid.json()).preview,{version:state.version,valid:false,invalidWords:[invalidWord],message:`${invalidWord}: not in the active English dictionary.`});
    const stalePreview=await request(validationPath,0,{...previewPayload,version:state.version-1});assert.equal(stalePreview.status,409);assert.equal((await stalePreview.json()).lobby.match.version,state.version);
    const incomplete=await request(validationPath,0,{version:state.version,placements:[{...invalidPlacements[0],row:0,col:0}]});
    const incompleteResult=(await incomplete.json()).preview;assert.equal(incompleteResult.valid,false);assert.deepEqual(incompleteResult.invalidWords,[]);assert.match(incompleteResult.message,/center/,'Incomplete geometry is not marked as a dictionary rejection.');
    const forgedPreview=await request(validationPath,0,{version:state.version,placements:[{tileId:'not-your-tile',row:7,col:7}]});assert.equal((await forgedPreview.json()).preview.valid,false);
    // Language, status, and soft deletion use exactly the same rules as Play word.
    await pool.query("INSERT INTO public.dictionary_words(word,language,status,definition,created_by) VALUES($1,'English','inactive','Preview fixture',$2),($1,'Filipino','active','Preview fixture',$2)",[invalidWord,ids[0]]);
    assert.deepEqual((await (await request(validationPath,0,previewPayload)).json()).preview.invalidWords,[invalidWord]);
    await pool.query("UPDATE public.dictionary_words SET status='active' WHERE word=$1 AND language='English' AND created_by=$2",[invalidWord,ids[0]]);
    assert.equal((await (await request(validationPath,0,previewPayload)).json()).preview.valid,true);
    await pool.query("UPDATE public.dictionary_words SET deleted_at=now() WHERE word=$1 AND language='English' AND created_by=$2",[invalidWord,ids[0]]);
    assert.deepEqual((await (await request(validationPath,0,previewPayload)).json()).preview.invalidWords,[invalidWord]);
    const afterPreviews=await pool.query('SELECT game_state FROM public.game_rooms WHERE code=$1',[code]);assert.deepEqual(afterPreviews.rows[0].game_state,state,'Previews never commit tiles, draw tiles, advance the turn, or add scores.');
    const invalid=await perform('play',0,{placements:[...invalidWord].map((letter,index)=>({tileId:owned.find(tile=>tile.letter===letter)!.id,row:7,col:4+index}))});assert.equal(invalid.status,400);lobby=await sync();assert.equal(lobby.match.board.filter(Boolean).length,0);assert.equal(lobby.match.scores[ids[0]],0);assert.equal(lobby.match.rack.length,7);
    const existingCat=await pool.query<{definition:string}>("SELECT definition FROM public.dictionary_words WHERE word='CAT' AND language='English' AND deleted_at IS NULL AND status='active'");
    let definition=existingCat.rows[0]?.definition;
    if(definition===undefined){definition='A small domesticated feline.';await pool.query("INSERT INTO public.dictionary_words(word,language,status,definition,created_by) VALUES('CAT','English','active',$1,$2)",[definition,ids[0]]);}
    const placements=[...'CAT'].map((letter,index)=>({tileId:owned.find(tile=>tile.letter===letter)!.id,row:7,col:6+index}));
    const validPreview=await request(validationPath,0,{version:state.version,placements});assert.equal(validPreview.status,200);assert.equal((await validPreview.json()).preview.valid,true,'A real active Neon dictionary word is accepted before submitting it.');
    const guestDraft=[...'CAT'].map((letter,index)=>({tileId:state.racks[ids[1]].find(tile=>tile.letter===letter)!.id,row:7,col:6+index}));
    const guestPreview=await request(validationPath,1,{version:state.version,placements:guestDraft});assert.equal(guestPreview.status,200);const guestResult=(await guestPreview.json()).preview;assert.equal(guestResult.valid,true);assert.match(guestResult.message,/your turn/);
    const guestInvalid=await request(validationPath,1,{version:state.version,placements:[...invalidWord].map((letter,index)=>({tileId:state.racks[ids[1]].find(tile=>tile.letter===letter)!.id,row:7,col:4+index}))});assert.deepEqual((await guestInvalid.json()).preview.invalidWords,[invalidWord]);
    assert.equal((await perform('play',1,{placements:guestDraft})).status,403,'A waiting player can check a private draft but cannot submit it.');
    const afterGuestDraft=await sync();assert.equal(afterGuestDraft.match.board.filter(Boolean).length,0);assert.equal(afterGuestDraft.match.currentUid,ids[0]);assert.equal(afterGuestDraft.match.scores[ids[1]],0);assert.equal(afterGuestDraft.match.moves.some((move:{kind:string})=>move.kind==='play'),false);
    const snapshot=await sync();const requestId=randomUUID();const payload={kind:'play',version:snapshot.match.version,requestId,placements,score:99999};
    const played=await request(`/api/games/${code}/actions`,0,payload);assert.equal(played.status,200);lobby=(await played.json()).lobby;
    assert.equal(lobby.match.scores[ids[0]],10);assert.equal(lobby.match.currentUid,ids[1]);assert.equal(lobby.match.board.filter(Boolean).length,3);assert.equal(lobby.match.rack.length,7);assert.equal(lobby.match.bagRemaining,83);assert.equal(lobby.match.moves[0].words[0].word,'CAT');assert.equal(lobby.match.moves[0].words[0].definition,summarizeDefinition(definition));
    assert.deepEqual(lobby.match.colors,assignedColors);assert(lobby.match.board.filter(Boolean).every((tile:{uid:number})=>tile.uid===ids[0]));
    const repeat=await request(`/api/games/${code}/actions`,0,payload);assert.equal(repeat.status,200);assert.equal((await repeat.json()).lobby.match.scores[ids[0]],10);
    const forged=await perform('play',1,{placements:[{tileId:owned.find(tile=>tile.letter==='E')!.id,row:6,col:7}]});assert.equal(forged.status,400);
    assert.equal((await perform('pass',1)).status,200);lobby=await sync();assert.equal(lobby.match.currentUid,ids[0]);
    const pass={kind:'pass',version:lobby.match.version,requestId:randomUUID()};const raced=await Promise.all([request(`/api/games/${code}/actions`,0,pass),request(`/api/games/${code}/actions`,0,{...pass,requestId:randomUUID()})]);assert.deepEqual(raced.map(response=>response.status).sort(),[200,409]);
    // Retrying whichever pass won cannot advance the turn again.
    const winner=raced[0].status===200?pass:null;
    if(winner){const retry=await request(`/api/games/${code}/actions`,0,winner);assert.equal(retry.status,200);assert.equal((await retry.json()).lobby.match.currentUid,ids[1]);}
    assert.equal((await perform('pass',1)).status,200);
    const timed=await pool.query<{game_state:StoredMatch}>('SELECT game_state FROM public.game_rooms WHERE code=$1',[code]);timed.rows[0].game_state.turnStartedAt=new Date(Date.now()-31000).toISOString();await pool.query('UPDATE public.game_rooms SET turn_seconds=30,game_state=$1 WHERE code=$2',[JSON.stringify(timed.rows[0].game_state),code]);
    lobby=await sync();assert.equal(lobby.match.phase,'finished');assert.equal(lobby.match.moves[0].kind,'timeout');assert.equal((await perform('pass')).status,409);
    assert.equal(lobby.chat,undefined);assert.equal((await request(`/api/games/${code}/chat`,0,{text:'After the match',requestId:randomUUID()})).status,409);
    const complete=await pool.query<{game_state:StoredMatch}>('SELECT game_state FROM public.game_rooms WHERE code=$1',[code]);const final=complete.rows[0].game_state;assert.equal(final.board.filter(Boolean).length+final.bag.length+Object.values(final.racks).reduce((sum,rack)=>sum+rack.length,0),100);
    assert.equal((await request(`/api/games/${code}/rematch`,2)).status,403,'Outsiders cannot create a rematch from another room.');
    assert.equal((await fetch(`${base}/api/games/${code}/rematch`,{method:'POST',headers:{Cookie:cookies[0]}})).status,403);
    const rematches=await Promise.all([request(`/api/games/${code}/rematch`,0),request(`/api/games/${code}/rematch`,1)]);
    assert(rematches.every(response=>response.status===200));const rematchRooms=await Promise.all(rematches.map(async response=>(await response.json()).lobby));
    assert.equal(rematchRooms[0].code,rematchRooms[1].code,'Concurrent Play again clicks must share one fresh lobby.');
    const retriedRematch=await request(`/api/games/${code}/rematch`,0);assert.equal(retriedRematch.status,200);const rematch=(await retriedRematch.json()).lobby;
    assert.equal(rematch.code,rematchRooms[0].code);assert.deepEqual(rematch.settings,lobby.settings);assert.equal(rematch.players.length,2);assert.equal(rematch.match.phase,'waiting');assert.equal(rematch.match.board.filter(Boolean).length,0);assert.equal(rematch.match.bagRemaining,86);
    assert(Object.values(rematch.match.scores).every(score=>score===0));assert.equal(new Set(Object.values(rematch.match.colors)).size,2);
    const original=await sync();assert.equal(original.match.rematchCode,rematch.code);assert.deepEqual(original.match.board,final.board);assert.deepEqual(original.match.scores,final.scores);assert.deepEqual(original.match.colors,final.colors);assert.deepEqual(original.match.winners,final.winners);
    // A member can end a live room for everyone, independently of whose turn it is.
    code=(await (await request('/api/games/prepare')).json()).code;
    assert.equal((await request('/api/games',0,{code,settings})).status,200);
    assert.equal((await request('/api/games/join',1,{code})).status,200);
    assert.equal((await request('/api/games/join',2,{code})).status,200);
    assert.equal((await perform('start')).status,200);
    assert.equal((await sync()).chat.messages.length,0,'The new game cannot see another room\'s messages.');
    assert.equal((await request(`/api/games/${code}/chat`,2,{text:'Before leaving',requestId:randomUUID()})).status,200);
    assert.equal((await request(`/api/games/${code}/leave`,2)).status,200);
    assert.equal((await request(`/api/games/${code}/chat`,2,{text:'After leaving',requestId:randomUUID()})).status,403);
    assert.equal((await request(`/api/games/${code}/end`,1)).status,200);
    assert.equal((await request(`/api/games/${code}/chat`,0,{text:'After closure',requestId:randomUUID()})).status,404);
    for(const who of [0,1])assert.equal((await request(`/api/games/${code}/sync`,who)).status,404,'Every member observes closure and returns to setup.');
    assert.equal((await request('/api/games/join',2,{code})).status,404);
    assert.equal((await request(`/api/games/${code}/actions`,0,{kind:'pass',version:1,requestId:randomUUID()})).status,404);
    assert.equal((await request(`/api/games/${code}/end`,1)).status,404,'Retried closure cannot reopen the room.');
  }finally{
    if(ids.length){await pool.query('DELETE FROM public.game_room_members WHERE room_id IN(SELECT id FROM public.game_rooms WHERE host_uid=ANY($1::integer[]))',[ids]);await pool.query('DELETE FROM public.game_rooms WHERE host_uid=ANY($1::integer[])',[ids]);await pool.query('DELETE FROM public.dictionary_words WHERE created_by=ANY($1::integer[])',[ids]);await pool.query("DELETE FROM public.scrabbai_sessions WHERE (sess->>'userUid')::integer=ANY($1::integer[])",[ids]);await pool.query('DELETE FROM public.userinfo WHERE "UID"=ANY($1::integer[])',[ids]);}
    await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));await close();await closeDatabasePool();
  }
});
