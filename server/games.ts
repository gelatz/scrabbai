import { Router } from 'express';
import { randomInt } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import type { PoolClient } from 'pg';
import { getDatabasePool } from './db.js';
import { findSessionUser, requireSameOrigin } from './auth.js';
import type { AuthUser } from '../shared/auth.js';
import type { GameLobby, GameSettings, LobbyPlayer } from '../shared/games.js';
import { analyzeMove, type Placement, type StoredMatch } from '../shared/match.js';
import { commitPlay, makeMatch, passTurn, publicMatch, reconcilePlayers, shuffle, startMatch, syncClock } from './match-engine.js';
import { GameChatStore } from './game-chat.js';
import { VercelGameChatStore } from './vercel-game-chat.js';

interface RoomRow {
  id: string; code: string; host_uid: number; state: 'setup' | 'lobby' | 'closed'; language: GameSettings['language'];
  max_players: number; turn_seconds: number; private_game: boolean; expires_at: Date;
  game_state: StoredMatch | null;
}
class RoomError extends Error { constructor(public status: number, message: string) { super(message); } }
export function generateGameCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code: string;
  do { code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(''); } while (!/[A-Z]/.test(code) || !/[0-9]/.test(code));
  return code;
}
function validSettings(value: unknown): value is GameSettings {
  if (!value || typeof value !== 'object') return false;
  const settings = value as GameSettings;
  return ['English', 'Filipino'].includes(settings.language) && [2, 3, 4].includes(settings.players)
    && [0, 30, 60, 120].includes(settings.timer) && typeof settings.privateGame === 'boolean';
}
async function transaction<T>(uid: number, action: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getDatabasePool().connect();
  try {
    await client.query('BEGIN');
    const user = await client.query(`SELECT 1 FROM public.userinfo WHERE "UID"=$1 AND status='active' AND deleted_at IS NULL FOR SHARE`, [uid]);
    if (!user.rowCount) throw new RoomError(401, 'Please log in to continue.');
    const result = await action(client); await client.query('COMMIT'); return result;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
async function draft(client: PoolClient, uid: number): Promise<RoomRow> {
  await client.query('SELECT pg_advisory_xact_lock($1,$2)', [73105, uid]);
  await client.query("UPDATE public.game_rooms SET state='closed' WHERE host_uid=$1 AND state='setup' AND expires_at<=now()", [uid]);
  const found = await client.query<RoomRow>("SELECT * FROM public.game_rooms WHERE host_uid=$1 AND state='setup' FOR UPDATE", [uid]);
  if (found.rows[0]) return found.rows[0];
  for (let attempt = 0; attempt < 10; attempt++) {
    const inserted = await client.query<RoomRow>("INSERT INTO public.game_rooms(code,host_uid) VALUES($1,$2) ON CONFLICT(code) DO NOTHING RETURNING *", [generateGameCode(), uid]);
    if (inserted.rows[0]) return inserted.rows[0];
  }
  throw new RoomError(503, 'We couldn’t generate a game code. Please try again.');
}
async function roomForUpdate(client: PoolClient, code: string): Promise<RoomRow> {
  const result = await client.query<RoomRow>('SELECT * FROM public.game_rooms WHERE code=$1 FOR UPDATE', [code]);
  const room = result.rows[0];
  if (!room || room.state === 'closed' || room.expires_at.getTime() <= Date.now()) throw new RoomError(404, 'That game code is unavailable or has expired.');
  const host = await client.query(`SELECT 1 FROM public.userinfo WHERE "UID"=$1 AND status='active' AND deleted_at IS NULL`, [room.host_uid]);
  if (!host.rowCount) throw new RoomError(404, 'This game is no longer available.');
  return room;
}
async function lobby(client: Pick<PoolClient, 'query'>, room: RoomRow, viewerUid?: number): Promise<GameLobby> {
  const players = await client.query<LobbyPlayer>(`SELECT u."UID" AS uid,coalesce(nullif(trim(concat_ws(' ',u.first_name,u.last_name)),''),u.username) AS name,
    u.username,(u."UID"=$2) AS host FROM public.game_room_members m JOIN public.userinfo u ON u."UID"=m.user_uid
    WHERE m.room_id=$1 AND m.left_at IS NULL AND u.status='active' AND u.deleted_at IS NULL ORDER BY (u."UID"=$2) DESC,m.joined_at,u."UID"`, [room.id, room.host_uid]);
  return { code: room.code, hostUid: room.host_uid, expiresAt: room.expires_at.toISOString(), players: players.rows,
    ...(room.game_state && viewerUid !== undefined ? {match:publicMatch(room.game_state,viewerUid,Date.now())} : {}),
    settings: { language: room.language, players: room.max_players, timer: room.turn_seconds, privateGame: room.private_game } };
}
async function saveMatch(client: PoolClient, room: RoomRow, state: StoredMatch) {
  await client.query('UPDATE public.game_rooms SET game_state=$1 WHERE id=$2',[JSON.stringify(state),room.id]); room.game_state=state;
}
async function syncMatch(client: PoolClient, room: RoomRow, players: LobbyPlayer[]) {
  const original=JSON.stringify(room.game_state ?? null); const state=room.game_state ? structuredClone(room.game_state) : makeMatch(room.language);
  reconcilePlayers(state,players,Date.now()); syncClock(state,room.turn_seconds,Date.now());
  if (JSON.stringify(state)!==original) await saveMatch(client,room,state); else room.game_state=state;
  return state;
}
function normalizeCode(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Z0-9]{6}$/.test(value.trim().toUpperCase())) throw new RoomError(400, 'Enter a six-character game code.');
  return value.trim().toUpperCase();
}
async function lookupWords(client: PoolClient, words: {word:string}[], language: string, includeDefinitions=true) {
  const columns=includeDefinitions?'word,definition':"word,''::text AS definition";
  const result=await client.query<{word:string;definition:string}>(`SELECT ${columns} FROM public.dictionary_words WHERE word=ANY($1::text[]) AND language=$2 AND status=$3 AND deleted_at IS NULL`,[words.map(item=>item.word),language,'active']);
  return new Map(result.rows.map(row=>[row.word,row.definition]));
}
export function createGamesRouter() {
  const router = Router();
  const chats = process.env.VERCEL === '1' ? new VercelGameChatStore() : new GameChatStore();
  async function playerLobby(client: Pick<PoolClient, 'query'>, room: RoomRow, uid: number): Promise<GameLobby> {
    const result = await lobby(client, room, uid);
    if (room.game_state?.phase === 'finished') await chats.clear(room.id);
    else if (room.game_state?.phase === 'playing' && result.players.some(player => player.uid === uid)) result.chat = await chats.read(room.id, room.expires_at);
    return result;
  }
  router.use(async (req, res, next) => {
    const user = await findSessionUser(req);
    if (!user) { res.status(401).json({ message: 'Please log in to join a game.' }); return; }
    res.locals.gameUser = user; next();
  });
  const writes = rateLimit({ windowMs: 15 * 60 * 1000, limit: 90, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { message: 'Too many game requests. Please wait a few minutes and try again.' } });
  router.post('/prepare', requireSameOrigin, writes, async (_req, res) => {
    const user = res.locals.gameUser as AuthUser;
    const room = await transaction(user.uid, client => draft(client, user.uid));
    res.json({ code: room.code, expiresAt: room.expires_at.toISOString() });
  });
  router.post('/', requireSameOrigin, writes, async (req, res) => {
    if (!validSettings(req.body?.settings)) throw new RoomError(400, 'Choose a valid language, player count, timer, and access setting.');
    const settings: GameSettings = req.body.settings; const code = normalizeCode(req.body.code); const user = res.locals.gameUser as AuthUser;
    const result = await transaction(user.uid, async client => {
      let room = await roomForUpdate(client, code);
      if (room.host_uid !== user.uid) throw new RoomError(403, 'Only the host can create this game.');
      if (room.state === 'setup') {
        const updated = await client.query<RoomRow>(`UPDATE public.game_rooms SET state='lobby',language=$1,max_players=$2,turn_seconds=$3,private_game=$4,expires_at=now()+interval '24 hours' WHERE id=$5 RETURNING *`, [settings.language, settings.players, settings.timer, settings.privateGame, room.id]);
        room = updated.rows[0];
        await client.query('INSERT INTO public.game_room_members(room_id,user_uid) VALUES($1,$2) ON CONFLICT DO NOTHING', [room.id, user.uid]);
      }
      const members=await lobby(client,room); await syncMatch(client,room,members.players);
      return playerLobby(client, room, user.uid);
    });
    res.json({ lobby: result });
  });
  router.post('/join', requireSameOrigin, writes, async (req, res) => {
    const code = normalizeCode(req.body?.code); const user = res.locals.gameUser as AuthUser;
    const result = await transaction(user.uid, async client => {
      const room = await roomForUpdate(client, code);
      if (room.state !== 'lobby') throw new RoomError(409, 'The host hasn’t created this game yet. Try again after they click Create game.');
      const current = await lobby(client, room);
      if (current.players.some(player => player.uid === user.uid)) { await syncMatch(client,room,current.players); return playerLobby(client,room,user.uid); }
      if (room.game_state && room.game_state.phase!=='waiting') throw new RoomError(409, 'This match has already started. Join a new game instead.');
      await client.query(`UPDATE public.game_room_members m SET left_at=now() FROM public.userinfo u
        WHERE m.room_id=$1 AND m.user_uid=u."UID" AND m.left_at IS NULL AND (u.status<>'active' OR u.deleted_at IS NOT NULL)`, [room.id]);
      const occupied = await client.query<{ count: number }>('SELECT count(*)::int AS count FROM public.game_room_members WHERE room_id=$1 AND left_at IS NULL', [room.id]);
      if (occupied.rows[0].count >= room.max_players) throw new RoomError(409, `This game is full (${room.max_players} players).`);
      await client.query('INSERT INTO public.game_room_members(room_id,user_uid) VALUES($1,$2) ON CONFLICT(room_id,user_uid) DO UPDATE SET left_at=NULL,joined_at=now()', [room.id, user.uid]);
      const members=await lobby(client,room); await syncMatch(client,room,members.players);
      return playerLobby(client, room, user.uid);
    });
    res.json({ lobby: result });
  });
  router.get('/:code', async (req, res) => {
    const code = normalizeCode(req.params.code); const user = res.locals.gameUser as AuthUser;
    const result = await transaction(user.uid, async client => {
      const room = await roomForUpdate(client, code);
      if (room.state !== 'lobby') throw new RoomError(404, 'This lobby has closed or expired.');
      const members = await lobby(client, room);
      if (!members.players.some(player => player.uid === user.uid)) throw new RoomError(403, 'Join this game using its code first.');
      await syncMatch(client, room, members.players);
      return playerLobby(client, room, user.uid);
    });
    res.json({ lobby: result });
  });
  const matchRequests = rateLimit({windowMs:60000,limit:360,standardHeaders:'draft-8',legacyHeaders:false,message:{message:'Too many game updates. Please wait a moment.'}});
  router.post('/:code/sync', requireSameOrigin, matchRequests, async (req,res) => {
    const code=normalizeCode(req.params.code); const user=res.locals.gameUser as AuthUser;
    const result=await transaction(user.uid,async client=>{
      const room=await roomForUpdate(client,code); if(room.state!=='lobby') throw new RoomError(404,'Create this game before opening the board.');
      const members=await lobby(client,room); if(!members.players.some(player=>player.uid===user.uid)) throw new RoomError(403,'Join this game using its code first.');
      await syncMatch(client,room,members.players); return playerLobby(client,room,user.uid);
    });
    res.json({lobby:result});
  });
  const previewRequests=rateLimit({windowMs:60000,limit:120,standardHeaders:'draft-8',legacyHeaders:false,
    keyGenerator:(_req,res)=>String((res.locals.gameUser as AuthUser).uid),message:{message:'Please wait a moment before checking another word.'}});
  router.post('/:code/validate',requireSameOrigin,previewRequests,async(req,res)=>{
    const {version,placements}=req.body??{};
    if(!Number.isSafeInteger(version))throw new RoomError(400,'Refresh the match before checking your word.');
    const code=normalizeCode(req.params.code);const user=res.locals.gameUser as AuthUser;
    const result=await transaction(user.uid,async client=>{
      const room=await roomForUpdate(client,code);
      if(room.state!=='lobby')throw new RoomError(404,'This game is not open.');
      const members=await lobby(client,room);
      if(!members.players.some(player=>player.uid===user.uid))throw new RoomError(403,'Join this game first.');
      const state=await syncMatch(client,room,members.players);
      // A preview never consumes tiles or changes scores. Clock transitions still apply.
      if(state.version!==version)return {stale:true,lobby:await playerLobby(client,room,user.uid)};
      if(state.phase!=='playing')throw new RoomError(403,'Draft words during an active match.');
      let plan;
      try{plan=analyzeMove(state.board,state.racks[user.uid],placements as Placement[],user.uid,room.language);}
      catch(error){return {preview:{version:state.version,valid:false,invalidWords:[],message:(error as Error).message}};}
      const dictionary=await lookupWords(client,plan.words,room.language,false);
      const invalidWords=[...new Set(plan.words.filter(word=>!dictionary.has(word.word)).map(word=>word.word))];
      return {preview:{version:state.version,valid:!invalidWords.length,invalidWords,
        message:invalidWords.length?`${invalidWords.join(', ')}: not in the active ${room.language} dictionary.`:state.currentUid===user.uid?'Word checked. Ready to play.':'Draft checked. Ready when it is your turn.'}};
    });
    res.status('stale' in result?409:200).json('stale' in result?{lobby:result.lobby,message:'The match changed. Checking the updated board.'}:result);
  });
  router.post('/:code/actions', requireSameOrigin, matchRequests, async (req,res)=>{
    const {kind,requestId,version,placements}=req.body??{};
    if(!['start','shuffle','swap','pass','play'].includes(kind) || typeof requestId!=='string' || !/^[a-f0-9-]{36}$/i.test(requestId) || !Number.isSafeInteger(version)) throw new RoomError(400,'Refresh the match and try your action again.');
    const code=normalizeCode(req.params.code); const user=res.locals.gameUser as AuthUser;
    const result=await transaction(user.uid,async client=>{
      const room=await roomForUpdate(client,code); if(room.state!=='lobby') throw new RoomError(404,'This game is not open.');
      const members=await lobby(client,room); if(!members.players.some(player=>player.uid===user.uid)) throw new RoomError(403,'Join this game first.');
      const state=await syncMatch(client,room,members.players);
      if(state.processed.includes(requestId)) return {lobby:await playerLobby(client,room,user.uid),failure:null};
      let failure: {status:number;message:string}|null=null;
      try {
        if(!['shuffle','swap'].includes(kind) && version!==state.version) throw new RoomError(409,'The match changed. Your board has been refreshed; please try again.');
        if(state.phase==='finished') throw new RoomError(409,'This match has finished.');
        if(kind==='start') {
          if(room.host_uid!==user.uid) throw new RoomError(403,'Only the host can start the match.');
          try {startMatch(state,user.uid,Date.now());} catch(error) {throw new RoomError(409,(error as Error).message);}
        } else if(kind==='shuffle' || kind==='swap') {
          const rack=state.racks[user.uid];
          if(kind==='swap') state.racks[user.uid]=rack.length ? [...rack.slice(1),rack[0]] : [];
          else {let mixed=shuffle(rack);if(mixed.length>1 && mixed.every((tile,index)=>tile.id===rack[index].id)) mixed=[...mixed.slice(1),mixed[0]];state.racks[user.uid]=mixed;}
          state.version++;
        } else {
          if(state.phase!=='playing') throw new RoomError(409,'Wait for the host to start the match.');
          if(state.currentUid!==user.uid) throw new RoomError(403,'It is another player’s turn.');
          if(kind==='pass') passTurn(state,Date.now());
          else {
            let plan;
            try {plan=analyzeMove(state.board,state.racks[user.uid],placements as Placement[],user.uid,room.language);} catch(error) {throw new RoomError(400,(error as Error).message);}
            const dictionary=await lookupWords(client,plan.words,room.language);
            const invalid=plan.words.filter(word=>!dictionary.has(word.word));
            if(invalid.length) throw new RoomError(400,`${invalid.map(word=>word.word).join(', ')} ${invalid.length===1?'is':'are'} not active in the ${room.language} dictionary.`);
            commitPlay(state,user.uid,plan,plan.words.map(word=>({...word,definition:dictionary.get(word.word)!})),Date.now());
          }
        }
        state.processed=[requestId,...state.processed].slice(0,64); await saveMatch(client,room,state);
      } catch(error) {if(error instanceof RoomError)failure={status:error.status,message:error.message};else throw error;}
      return {lobby:await playerLobby(client,room,user.uid),failure};
    });
    res.status(result.failure?.status??200).json({lobby:result.lobby,...(result.failure?{message:result.failure.message}:{})});
  });
  const chatRequests = rateLimit({windowMs:60000,limit:30,standardHeaders:'draft-8',legacyHeaders:false,
    keyGenerator: (_req, res) => String((res.locals.gameUser as AuthUser).uid),
    message:{message:'Please slow down. You can send up to 30 messages per minute.'}});
  router.post('/:code/chat', requireSameOrigin, chatRequests, async (req, res) => {
    const { text: rawText, requestId } = req.body ?? {};
    if (typeof rawText !== 'string' || typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestId)) throw new RoomError(400, 'Enter a chat message and try again.');
    const text = rawText.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
    if (!text || text.length > 500) throw new RoomError(400, 'Messages must contain 1 to 500 characters.');
    const code = normalizeCode(req.params.code); const user = res.locals.gameUser as AuthUser;
    const result = await transaction(user.uid, async client => {
      const room = await roomForUpdate(client, code);
      const members = await lobby(client, room);
      const author = members.players.find(player => player.uid === user.uid);
      if (!author) throw new RoomError(403, 'Only players in this room can use its chat.');
      await syncMatch(client, room, members.players);
      if (room.game_state?.phase !== 'playing') { await chats.clear(room.id); return null; }
      return chats.append(room.id, room.expires_at, {uid:author.uid,name:author.name}, text, requestId);
    });
    if (!result) { res.status(409).json({message:'Chat is only available while the match is in progress.'}); return; }
    res.json({chat:result});
  });
  router.post('/:code/end', requireSameOrigin, writes, async (req, res) => {
    const code = normalizeCode(req.params.code); const user = res.locals.gameUser as AuthUser;
    const roomId = await transaction(user.uid, async client => {
      const room = await roomForUpdate(client, code);
      const members = await lobby(client, room);
      if (!members.players.some(player => player.uid === user.uid)) throw new RoomError(403, 'Only a player in this room can end the game.');
      await client.query("UPDATE public.game_rooms SET state='closed' WHERE id=$1", [room.id]);
      return room.id;
    });
    await chats.clear(roomId);
    res.json({ message: 'Game ended. Return to game setup.' });
  });
  router.post('/:code/rematch',requireSameOrigin,writes,async(req,res)=>{
    const code=normalizeCode(req.params.code);const user=res.locals.gameUser as AuthUser;
    const result=await transaction(user.uid,async client=>{
      const previous=await roomForUpdate(client,code);
      const members=await lobby(client,previous);
      if(!members.players.some(player=>player.uid===user.uid))throw new RoomError(403,'Only players from this room can join its rematch.');
      const state=await syncMatch(client,previous,members.players);
      if(state.phase!=='finished')throw new RoomError(409,'Finish this match before playing again.');
      let room:RoomRow|undefined;
      if(state.rematchCode){
        const existing=await client.query<RoomRow>("SELECT r.* FROM public.game_rooms r JOIN public.userinfo u ON u.\"UID\"=r.host_uid WHERE r.code=$1 AND r.state='lobby' AND r.expires_at>now() AND u.status='active' AND u.deleted_at IS NULL FOR UPDATE OF r",[state.rematchCode]);
        room=existing.rows[0];
      }
      if(!room){
        // The old room lock makes concurrent Play again clicks share one lobby.
        for(let attempt=0;attempt<10&&!room;attempt++){
          const inserted=await client.query<RoomRow>("INSERT INTO public.game_rooms(code,host_uid,state,language,max_players,turn_seconds,private_game,expires_at) VALUES($1,$2,'lobby',$3,$4,$5,$6,now()+interval '24 hours') ON CONFLICT(code) DO NOTHING RETURNING *",[generateGameCode(),user.uid,previous.language,previous.max_players,previous.turn_seconds,previous.private_game]);
          room=inserted.rows[0];
        }
        if(!room)throw new RoomError(503,'Could not create a rematch. Try again.');
        state.rematchCode=room.code;state.version++;await saveMatch(client,previous,state);
      }
      const joined=await lobby(client,room);
      if(!joined.players.some(player=>player.uid===user.uid)){
        if(room.game_state&&room.game_state.phase!=='waiting')throw new RoomError(409,'The rematch has already started. Open game setup to create another room.');
        if(joined.players.length>=room.max_players)throw new RoomError(409,'The rematch lobby is full.');
        await client.query('INSERT INTO public.game_room_members(room_id,user_uid) VALUES($1,$2) ON CONFLICT(room_id,user_uid) DO UPDATE SET left_at=NULL,joined_at=now()',[room.id,user.uid]);
      }
      const players=await lobby(client,room);await syncMatch(client,room,players.players);
      return playerLobby(client,room,user.uid);
    });
    res.json({lobby:result});
  });
  router.post('/:code/leave', requireSameOrigin, async (req, res) => {
    const code = normalizeCode(req.params.code); const user = res.locals.gameUser as AuthUser;
    const endedRoomId = await transaction(user.uid, async client => {
      const room = await roomForUpdate(client, code);
      if (room.host_uid === user.uid) {
        await client.query("UPDATE public.game_rooms SET state='closed' WHERE id=$1", [room.id]);
        return room.id;
      }
      else {
        const left=await client.query('UPDATE public.game_room_members SET left_at=now() WHERE room_id=$1 AND user_uid=$2 AND left_at IS NULL RETURNING user_uid', [room.id, user.uid]);
        if(!left.rowCount) throw new RoomError(403,'You are not a member of this room.');
        const members=await lobby(client,room);await syncMatch(client,room,members.players);
        return room.game_state?.phase === 'playing' ? null : room.id;
      }
    });
    if (endedRoomId) await chats.clear(endedRoomId);
    res.json({ message: 'You have left the game.' });
  });
  router.use(((error, _req, res, next) => {
    if (error instanceof RoomError) { res.status(error.status).json({ message: error.message }); return; } next(error);
  }) as import('express').ErrorRequestHandler);
  return router;
}
