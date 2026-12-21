import {arenaAvatars} from '../../../../lib/arena-identity';
import {encodeArenaAnswer,decodeArenaAnswer} from '../../../../lib/arena-answer.mjs';
import {matchesAnswer,validAnswer} from '../../../../lib/quiz';
import {nativeArenaStore} from '../../../../lib/arena-store';
import {body,db,response,sameOrigin,clientIp} from '../../../../lib/server';
import {digest,throttle} from '../../../../lib/accounts';
import {invalidateArena,ARENA_LIMIT,arenaOwner,arenaState,nickname,participant,room,transition} from '../../../../lib/arena';
type Context={params:Promise<{code:string}>};
export const dynamic='force-dynamic';
export async function GET(req:Request,{params}:Context){const {code}=await params;const r=await room(code);if(!r)return response({error:'Room not found or expired.'},404);
 const host=new URL(req.url).searchParams.get('host')==='1';if(host){const owner=await arenaOwner(req);if(!owner||owner.id!==r.owner_id)return response({error:'Only the organiser can open host controls.'},403);}
 const player=await participant(req,code);if(req.headers.has('x-arena-token')&&!player)return response({error:'Your entry is unavailable. Rejoin the room.'},401);return response(await arenaState(r,player,host));}
export async function PATCH(req:Request,{params}:Context){if(!sameOrigin(req))return response({error:'Invalid origin.'},403);const {code}=await params;const r=await room(code);if(!r)return response({error:'Room not found or expired.'},404);const owner=await arenaOwner(req);if(!owner||owner.id!==r.owner_id)return response({error:'Only the organiser can control this room.'},403);
 try{const x=await body(req);if(x.version!==r.version)return response({error:'Room changed. Refresh before trying again.'},409);
 const native=await nativeArenaStore();
 if(x.action==='remove'){if(r.status!=='lobby'||typeof x.playerId!=='string')throw Error('Players can only be removed in the lobby.');if(native){if(!await native.remove({code,ownerId:owner.id,version:r.version,playerId:x.playerId}))return response({error:'Room changed. Refresh before trying again.'},409);}else await db().prepare("DELETE FROM arena_players WHERE room_code=? AND id=? AND EXISTS(SELECT 1 FROM arena_rooms WHERE code=? AND status='lobby' AND version=?)").bind(code,x.playerId,code,r.version).run();invalidateArena(code);return response({ok:true});}
 const next=transition(r,x.action);if(native){if(!await native.change({code,ownerId:owner.id,version:r.version,next}))return response({error:'Room changed. Refresh before trying again.'},409);invalidateArena(code);return response({ok:true});}const changed=await db().prepare('UPDATE arena_rooms SET status=?,question_index=?,deadline=?,remaining=?,version=version+1 WHERE code=? AND version=?').bind(next.status,next.index,next.deadline,next.remaining,code,r.version).run();if(!((changed as any).meta?.changes||(changed as any).changes))return response({error:'Room changed. Refresh before trying again.'},409);invalidateArena(code);return response({ok:true});
 }catch(e){return response({error:e instanceof Error?e.message:'Unable to control room.'},400);}}
export async function POST(req:Request,{params}:Context){if(!sameOrigin(req))return response({error:'Invalid origin.'},403);const {code}=await params;const r=await room(code);if(!r)return response({error:'Room not found or expired.'},404);
 try{const x=await body(req);
 if(x.action==='join'){
  if(r.status!=='lobby')return response({error:'This competition has started. Existing players can reconnect on their original device.'},409);
  if(!await throttle('arena-join:'+code+':'+clientIp(req),120))return response({error:'Too many join attempts. Please wait.'},429);
  const nicknameValue=nickname(x.name);if(x.avatar!==undefined&&x.avatar!==''&&!arenaAvatars.some(a=>a.emoji===x.avatar))throw Error('Choose a valid avatar.');const name=x.avatar?x.avatar+' '+nicknameValue:nicknameValue;const nameKey=nicknameValue.toLowerCase();if(typeof x.token!=='string'||!/^[a-f0-9]{64}$/.test(x.token))throw Error('Unable to register this device. Please retry.');const hash=await digest(x.token);
  const native=await nativeArenaStore();if(native){const joined=await native.join({code,id:crypto.randomUUID(),tokenHash:hash,name,nameKey,limit:ARENA_LIMIT});if(!joined)return response({error:'That name is taken, the room is full, or the competition has started. Choose another name or check with the host.'},409);invalidateArena(code);return response({player:joined.player},joined.created?201:200);}
  const previous=await db().prepare('SELECT id,name FROM arena_players WHERE room_code=? AND token_hash=?').bind(code,hash).first<any>();if(previous)return response({player:previous});
  const id=crypto.randomUUID();const saved=await db().prepare("INSERT OR IGNORE INTO arena_players(id,room_code,token_hash,name,name_key,joined) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM arena_rooms WHERE code=? AND status='lobby' AND expires>?) AND (SELECT COUNT(*) FROM arena_players WHERE room_code=?)<?").bind(id,code,hash,name,nameKey,Date.now(),code,Date.now(),code,ARENA_LIMIT).run();
  if(!((saved as any).meta?.changes||(saved as any).changes))return response({error:'That name is taken, the room is full, or the competition has started. Choose another name or check with the host.'},409);invalidateArena(code);return response({player:{id,name}},201);
 }
 if(x.action==='answer'){
  const player=await participant(req,code);if(!player)return response({error:'Rejoin the room before answering.'},401);
  if(!Number.isInteger(x.index)||x.index!==r.question_index)throw Error('Invalid answer or question.');
  const q=JSON.parse(r.questions)[x.index];if(!q)throw Error('Question not found.');
  if(!validAnswer(x.selected,Array.isArray(q.correct)))throw Error('Invalid answer or question.');
  const choice=encodeArenaAnswer(x.selected);
  const native=await nativeArenaStore();if(native){const answer=await native.answer({code,playerId:player.id,index:x.index,version:r.version,choice});if(!answer)return response({error:'Answers are closed or paused. Wait for the host.'},409);return response({selected:decodeArenaAnswer(answer.selected)});}
  const previous=await db().prepare('SELECT selected FROM arena_answers WHERE room_code=? AND player_id=? AND question_index=?').bind(code,player.id,x.index).first<any>();if(previous)return response({selected:decodeArenaAnswer(previous.selected)});
  // State and deadline checked in the write itself: no late answer can race a host reveal.
  const saved=await db().prepare("INSERT OR IGNORE INTO arena_answers(room_code,player_id,question_index,selected,points,created) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM arena_rooms WHERE code=? AND status='question' AND question_index=? AND version=? AND deadline>? AND expires>?) AND EXISTS(SELECT 1 FROM arena_players WHERE id=? AND room_code=?)").bind(code,player.id,x.index,choice,matchesAnswer(q.correct,x.selected)?1000:0,Date.now(),code,x.index,r.version,Date.now(),Date.now(),player.id,code).run();
  const persisted=await db().prepare('SELECT selected FROM arena_answers WHERE room_code=? AND player_id=? AND question_index=?').bind(code,player.id,x.index).first<any>();if(!persisted)return response({error:'Answers are closed or paused. Wait for the host.'},409);return response({selected:decodeArenaAnswer(persisted.selected)});
 }
 throw Error('Unknown competition action.');
 }catch(e){return response({error:e instanceof Error?e.message:'Unable to update competition.'},400);}}
export async function DELETE(req:Request,{params}:Context){if(!sameOrigin(req))return response({error:'Invalid origin.'},403);const {code}=await params;const native=await nativeArenaStore();if(native){const owner=await arenaOwner(req);if(!owner||!await native.delete(code,owner.id))return response({error:'Only the organiser can delete this room.'},403);invalidateArena(code);return response({ok:true});}const r=await db().prepare('SELECT owner_id FROM arena_rooms WHERE code=?').bind(code).first<{owner_id:string}>();const owner=await arenaOwner(req);if(!owner||owner.id!==r?.owner_id)return response({error:'Only the organiser can delete this room.'},403);await db().batch([db().prepare('DELETE FROM arena_answers WHERE room_code=?').bind(code),db().prepare('DELETE FROM arena_players WHERE room_code=?').bind(code),db().prepare('DELETE FROM arena_rooms WHERE code=?').bind(code)]);invalidateArena(code);return response({ok:true});}
