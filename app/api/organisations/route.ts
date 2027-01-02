import {creator,throttle} from '../../../lib/accounts';
import {maxOwnedOrganisations} from '../../../lib/enterprise-plan';
import {body,response,sameOrigin} from '../../../lib/server';
import {organisationStore} from '../../../lib/organisation-store';
export const dynamic='force-dynamic';
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const validUser=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=191;
function name(value:unknown){if(typeof value!=='string'||!value.trim()||value.trim().length>120)throw Error('Enter an organisation name of up to 120 characters.');return value.trim();}
async function account(req:Request){return creator(req.headers.get('cookie'));}
export async function GET(req:Request){
 const user=await account(req);if(!user)return response({error:'Sign in to your creator account.'},401);
 const store=await organisationStore(),id=new URL(req.url).searchParams.get('id');
 if(id===null)return response({organisations:await store.list(user.id,Date.now())});
 if(!validId(id))return response({error:'Organisation not found.'},404);
 const organisation=await store.detail(id,user.id);if(!organisation)return response({error:'Organisation not found.'},404);
 const members=organisation.role==='teacher'?[]:await store.members(id,user.id);
 return response({organisation,members});
}
export async function POST(req:Request){
 if(!sameOrigin(req))return response({error:'Invalid origin.'},403);
 const user=await account(req);if(!user)return response({error:'Sign in to your creator account.'},401);
 try{
  if(!await throttle('organisation-create:'+user.id,10))return response({error:'Please wait before creating more organisations.'},429);
  const input=await body(req,2000),organisationName=name(input.name),id=crypto.randomUUID().replaceAll('-',''),now=Date.now();
  const created=await (await organisationStore()).create(id,organisationName,user.id,now,maxOwnedOrganisations);
  if(!created)return response({error:`You already own ${maxOwnedOrganisations} organisations, the most one account can own. Contact QuizMint if you need more.`},409);
  return response({organisation:{id,name:organisationName,created:now,role:'owner'}},201);
 }catch(error){if(error instanceof Error&&error.message.startsWith('Enter an organisation name'))return response({error:error.message},400);return response({error:'Unable to create organisation.'},400);}
}
export async function PATCH(req:Request){
 if(!sameOrigin(req))return response({error:'Invalid origin.'},403);
 const user=await account(req);if(!user)return response({error:'Sign in to your creator account.'},401);
 try{
  const input=await body(req,2000);if(!validId(input.id))return response({error:'Invalid organisation.'},400);
  const store=await organisationStore();let updated=false;
  if(input.action==='rename')updated=await store.rename(input.id,user.id,name(input.name));
  else if(input.action==='role'&&validUser(input.userId)&&(input.role==='admin'||input.role==='teacher'))updated=await store.setRole(input.id,user.id,input.userId,input.role);
  else return response({error:'Invalid action.'},400);
  return updated?response({ok:true}):response({error:'Organisation or member not found, or access denied.'},404);
 }catch(error){if(error instanceof Error&&error.message.startsWith('Enter an organisation name'))return response({error:error.message},400);return response({error:'Unable to update organisation.'},400);}
}
export async function DELETE(req:Request){
 if(!sameOrigin(req))return response({error:'Invalid origin.'},403);
 const user=await account(req);if(!user)return response({error:'Sign in to your creator account.'},401);
 try{const input=await body(req,2000);if(!validId(input.id)||!validUser(input.userId))return response({error:'Invalid member.'},400);
  const removed=await (await organisationStore()).remove(input.id,user.id,input.userId);
  return removed?response({ok:true}):response({error:'Organisation or member not found, or access denied.'},404);
 }catch{return response({error:'Unable to remove member.'},400);}
}
