import { env } from 'cloudflare:workers';
export function db() {if(!env.DB) throw new Error('Database unavailable'); return env.DB;}
export function response(data:unknown,status=200) {return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
import {sameOrigin as checkOrigin} from './request-security.mjs';
export function sameOrigin(req:Request) {const trusted=(env as any).QUIZMINT_RUNTIME==='namecheap'&&(env as any).APP_URL;return checkOrigin(req,trusted||undefined);}
// Behind Passenger req.url is the internal localhost origin, so external
// redirects (Stripe success/cancel/portal) must use the configured APP_URL.
export function appOrigin(req:Request){const configured=(env as any).APP_URL;if(configured){try{return new URL(configured).origin;}catch{}}return new URL(req.url).origin;}
export function isAdminCreator(id:string) {return (env as any).QUIZMINT_RUNTIME==='namecheap' && typeof (env as any).QUIZMINT_ADMIN_USER_ID==='string' && !!(env as any).QUIZMINT_ADMIN_USER_ID && id===(env as any).QUIZMINT_ADMIN_USER_ID;}
export async function administrator(req:Request):Promise<{id:string;email:string}|null> {
 if((env as any).QUIZMINT_RUNTIME==='namecheap'){
  // Pin an explicitly provisioned account id. Public registration with a chosen
  // email can never grant administrator rights.
  const id=(env as any).QUIZMINT_ADMIN_USER_ID;
  if(typeof id!=='string'||!id)return null;
  const {creator}=await import('./accounts');
  const user=await creator(req.headers.get('cookie'));
  return user && isAdminCreator(user.id)?{id:'admin:'+user.id,email:user.email}:null;
 }
 const email=(env as any).QUIZ_TEACHER_EMAIL;
 return email&&req.headers.get('oai-authenticated-user-id')&&req.headers.get('oai-authenticated-user-email')?.toLowerCase()===email.toLowerCase()
  ?{id:'admin:'+req.headers.get('oai-authenticated-user-id'),email:req.headers.get('oai-authenticated-user-email')!}:null;
}
export async function admin(req:Request){return !!await administrator(req);}
export function clientIp(req:Request){return (env as any).QUIZMINT_RUNTIME==='namecheap'?(req.headers.get('x-quizmint-client-ip')||'unknown'):(req.headers.get('cf-connecting-ip')||'unknown');}
export async function body(req:Request,limit=120000) {const raw=await req.text();if(raw.length>limit)throw new Error('Request too large.');return JSON.parse(raw);}
