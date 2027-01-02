import {creator,digest,emailAddress,throttle} from '../../../../lib/accounts';
import {body,response,sameOrigin} from '../../../../lib/server';
import {organisationStore} from '../../../../lib/organisation-store';
import {enterpriseEntitlement} from '../../../../lib/enterprise-plan';
import {emailOrigin,resetEmailEnabled,sendOrganisationInvitation} from '../../../../lib/reset-email';
export const dynamic='force-dynamic';
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{32}$/.test(value);
async function manager(req:Request,id:string){const user=await creator(req.headers.get('cookie'));if(!user)return null;const org=await (await organisationStore()).detail(id,user.id);return org&&(org.role==='owner'||org.role==='admin')?{user,org}:null;}
export async function GET(req:Request){const id=new URL(req.url).searchParams.get('id');if(!validId(id))return response({error:'Organisation not found.'},404);const access=await manager(req,id);if(!access)return response({error:'Organisation not found or access denied.'},404);return response({invitations:await (await organisationStore()).invitations(id,access.user.id)});}
export async function POST(req:Request){
 if(!sameOrigin(req))return response({error:'Invalid origin.'},403);
 try{
  const input=await body(req,2000);if(!validId(input.id))return response({error:'Organisation not found.'},404);
  const access=await manager(req,input.id);if(!access)return response({error:'Organisation not found or access denied.'},404);
  const email=emailAddress(input.email);if(!/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(email))throw Error('Enter a valid email address.');
  if(!await throttle('organisation-invite-user:'+access.user.id,20)||!await throttle('organisation-invite-target:'+input.id+':'+email,3))return response({error:'Please wait before sending more invitations.'},429);
  if(!resetEmailEnabled())return response({error:'Invitation email is not configured. Please contact QuizMint.'},503);
  const secret=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join(''),hash=await digest(secret),now=Date.now(),expires=now+7*86400000,invitationId=crypto.randomUUID().replaceAll('-','');
  const store=await organisationStore();const entitlement=enterpriseEntitlement(await store.subscription(input.id),await store.seatsUsed(input.id,now),now);
  if(entitlement.active&&entitlement.seatLimit!==null&&entitlement.seatsUsed>=entitlement.seatLimit)return response({error:'All '+entitlement.seatLimit+' teacher seats are in use. The organisation owner can add seats in Organisation billing (£5 per additional teacher per month).'},400);
  if(!await store.invite(input.id,access.user.id,invitationId,email,hash,now,expires))return response({error:'Unable to invite this email, or access has changed.'},400);
  const link=emailOrigin()+'/organisations/invite#'+secret;
  try{await sendOrganisationInvitation(email,`You have been invited to join ${access.org.name} on QuizMint.\n\nOpen this link to accept the invitation:\n${link}\n\nSign in or create a QuizMint account using this email address, then return to the link. It expires in seven days and can be used once. If you did not expect this invitation, ignore this email.`, 'organisation-invite/'+hash,link);}
  catch{/* Keep the invitation: email can fail for a bad address while the
   manager can still share the single-use link directly. */
   return response({ok:true,emailSent:false,link},201);}
  return response({ok:true,emailSent:true},201);
 }catch(error){if(error instanceof Error&&error.message==='Enter a valid email address.')return response({error:error.message},400);return response({error:'Unable to send invitation.'},400);}
}
export async function DELETE(req:Request){
 if(!sameOrigin(req))return response({error:'Invalid origin.'},403);
 try{const input=await body(req,2000);if(!validId(input.id)||!validId(input.invitationId))return response({error:'Invalid invitation.'},400);const access=await manager(req,input.id);if(!access)return response({error:'Organisation not found or access denied.'},404);return await (await organisationStore()).revokeInvite(input.id,access.user.id,input.invitationId)?response({ok:true}):response({error:'Invitation not found.'},404);}catch{return response({error:'Unable to revoke invitation.'},400);}
}
