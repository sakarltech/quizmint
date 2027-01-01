import {requireChatGPTUser} from '../../chatgpt-auth';
import {env} from 'cloudflare:workers';
import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {creator} from '../../../lib/accounts';
import {admin} from '../../../lib/server';
import Provision from './provision';
export const dynamic='force-dynamic';
export default async function Page(){
 if((env as unknown as {QUIZMINT_RUNTIME?:string}).QUIZMINT_RUNTIME==='namecheap'){
  const h=await headers();if(!await creator(h.get('cookie')))redirect('/login?next=admin');
  if(!await admin(new Request('https://quizmint.internal/admin/organisations',{headers:new Headers(h)})))return <main className="student-shell"><h1>Admin access required.</h1></main>;
  return <Provision/>;
 }
 const user=await requireChatGPTUser('/admin/organisations');if(user.email.toLowerCase()!==((env as unknown as {QUIZ_TEACHER_EMAIL?:string}).QUIZ_TEACHER_EMAIL||'').toLowerCase())return <main className="student-shell"><h1>Admin access required.</h1></main>;
 return <Provision/>;
}
