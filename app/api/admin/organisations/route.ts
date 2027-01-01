import {administrator,body,response,sameOrigin} from '../../../../lib/server';
import {digest,emailAddress,throttle} from '../../../../lib/accounts';
import {organisationStore} from '../../../../lib/organisation-store';
export const dynamic='force-dynamic';
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
export async function GET(req:Request){if(!await administrator(req))return response({error:'Administrator access required.'},403);return response({pending:await (await organisationStore()).pending()});}
export async function POST(req:Request){
 if(!sameOrigin(req))return response({error:'Invalid origin.'},403);
 const admin=await administrator(req);if(!admin)return response({error:'Administrator access required.'},403);
 try{
  if(!await throttle('organisation-provision:'+admin.id,20))return response({error:'Please wait before creating more organisations.'},429);
  const input=await body(req,2000);if(typeof input.name!=='string'||!input.name.trim()||input.name.trim().length>120)throw Error('Enter an organisation name of up to 120 characters.');
  const email=emailAddress(input.email),id=crypto.randomUUID().replaceAll('-',''),secret=token(),now=Date.now(),expires=now+7*24*60*60*1000;
  await (await organisationStore()).provision(id,input.name.trim(),email,await digest(secret),now,expires);
  return response({id,token:secret,expires},201);
 }catch(e){return response({error:e instanceof Error&&(/^(Enter |Please )/.test(e.message))?e.message:'Unable to create organisation.'},400);}
}
export async function PATCH(req:Request){
 if(!sameOrigin(req))return response({error:'Invalid origin.'},403);
 const admin=await administrator(req);if(!admin)return response({error:'Administrator access required.'},403);
 try{if(!await throttle('organisation-provision:'+admin.id,20))return response({error:'Please wait before creating more claim links.'},429);
  const input=await body(req,2000);if(!validId(input.id))return response({error:'Invalid organisation.'},400);
  const secret=token(),expires=Date.now()+7*24*60*60*1000;
  if(!await (await organisationStore()).renew(input.id,await digest(secret),expires))return response({error:'Pending organisation not found.'},404);
  return response({token:secret,expires});
 }catch{return response({error:'Unable to create a claim link.'},400);}
}
