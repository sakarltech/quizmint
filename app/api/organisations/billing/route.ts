import {creator,throttle} from '../../../../lib/accounts';
import {appOrigin,body,response,sameOrigin} from '../../../../lib/server';
import {organisationStore} from '../../../../lib/organisation-store';
import {settings,stripe} from '../../../../lib/ai-server';
import {enterprisePilot,enterpriseEntitlement,enterpriseMonthlyAmount} from '../../../../lib/enterprise-plan';
import {ENTERPRISE_PLAN,assertEnterprisePrice} from '../../../../lib/enterprise-billing';
export const dynamic='force-dynamic';
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{32}$/.test(value);
async function access(req:Request,id:string){const user=await creator(req.headers.get('cookie'));if(!user)return null;const store=await organisationStore();const org=await store.detail(id,user.id);return org?{user,org,store}:null;}
export async function GET(req:Request){
 const id=new URL(req.url).searchParams.get('id');if(!validId(id))return response({error:'Organisation not found.'},404);
 const found=await access(req,id);if(!found)return response({error:'Organisation not found or access denied.'},404);
 const now=Date.now(),sub=await found.store.subscription(id),used=await found.store.seatsUsed(id,now);
 return response({billing:enterpriseEntitlement(sub,used,now),role:found.org.role,pricing:{monthlyAmount:enterprisePilot.monthlyAmount,includedSeats:enterprisePilot.teacherSeats,additionalSeatAmount:enterprisePilot.additionalSeatAmount}});
}
export async function POST(req:Request){
 if(!sameOrigin(req))return response({error:'Invalid origin.'},403);
 try{
  const input=await body(req,2000);if(!validId(input.id))return response({error:'Organisation not found.'},404);
  const found=await access(req,input.id);if(!found)return response({error:'Organisation not found or access denied.'},404);
  if(found.org.role!=='owner')return response({error:'Only the organisation owner can manage billing.'},403);
  if(!settings().STRIPE_SECRET_KEY||!settings().STRIPE_WEBHOOK_SECRET)return response({error:'Payments are not yet enabled. No charge has been made.'},503);
  if(!await throttle('organisation-checkout:'+found.user.id,10))return response({error:'Please wait before requesting another checkout.'},429);
  const now=Date.now(),sub=await found.store.subscription(input.id),used=await found.store.seatsUsed(input.id,now),entitlement=enterpriseEntitlement(sub,used,now);
  const back=appOrigin(req)+'/organisations';
  if(input.portal){if(!sub?.stripe_customer_id)throw Error('No billing account yet.');const session=await stripe('billing_portal/sessions',new URLSearchParams({customer:sub.stripe_customer_id,return_url:back}));return response({url:session.url});}
  if(entitlement.active)throw Error('This organisation already has an active subscription. Use Manage subscription to change seats.');
  const seats=input.seats===undefined?Math.max(enterprisePilot.teacherSeats,used):Number(input.seats);
  if(!Number.isInteger(seats)||seats<enterprisePilot.teacherSeats||seats>500)throw Error('Choose between '+enterprisePilot.teacherSeats+' and 500 teacher seats.');
  if(seats<used)throw Error('Choose at least '+used+' seats to cover current members and pending invitations.');
  const prices=await stripe('prices?active=true&expand[]=data.tiers&lookup_keys[]='+encodeURIComponent(enterprisePilot.lookupKey));
  const priceId=assertEnterprisePrice(prices.data?.[0]);
  const params=new URLSearchParams({mode:'subscription',success_url:back+'?billing=success',cancel_url:back+'?billing=cancelled',client_reference_id:input.id,'line_items[0][price]':priceId,'line_items[0][quantity]':String(seats),'metadata[organisation_id]':input.id,'metadata[plan]':ENTERPRISE_PLAN,'subscription_data[metadata][organisation_id]':input.id,'subscription_data[metadata][plan]':ENTERPRISE_PLAN});
  if(sub?.stripe_customer_id)params.set('customer',sub.stripe_customer_id);else params.set('customer_email',found.user.email);
  const session=await stripe('checkout/sessions',params);
  return response({url:session.url,monthlyAmount:enterpriseMonthlyAmount(seats)});
 }catch(error){return response({error:error instanceof Error?error.message:'Unable to start checkout.'},400);}
}
