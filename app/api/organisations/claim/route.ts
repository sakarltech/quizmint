import {creator,digest,throttle} from '../../../../lib/accounts';
import {body,response,sameOrigin} from '../../../../lib/server';
import {organisationStore} from '../../../../lib/organisation-store';
export const dynamic='force-dynamic';
export async function POST(req:Request){
 if(!sameOrigin(req))return response({error:'Invalid origin.'},403);
 const user=await creator(req.headers.get('cookie'));if(!user)return response({error:'Sign in to the creator account for the invited email, then reopen the claim link.'},401);
 try{
  if(!await throttle('organisation-claim:'+user.id,15))return response({error:'Please wait before trying again.'},429);
  const input=await body(req,2000);if(typeof input.token!=='string'||!/^[a-f0-9]{64}$/.test(input.token))return response({error:'This link is invalid or expired.'},400);
  const claimed=await (await organisationStore()).claim(await digest(input.token),user.email.toLowerCase(),user.id,Date.now());
  return claimed?response({ok:true}):response({error:'This link is invalid, expired, already used, or belongs to a different email address.'},400);
 }catch{return response({error:'Unable to claim this organisation.'},400);}
}
