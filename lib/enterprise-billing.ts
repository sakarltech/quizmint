import {enterprisePilot,type OrganisationSubscription} from './enterprise-plan';
export const ENTERPRISE_PLAN='enterprise-pilot';
// Build the stored record from a Stripe subscription object. Returns null
// when the subscription is not an enterprise one we recognise.
export function subscriptionRecord(sub:any,now:number):OrganisationSubscription|null{
 const organisationId=sub?.metadata?.organisation_id;
 if(sub?.metadata?.plan!==ENTERPRISE_PLAN||typeof organisationId!=='string'||!/^[a-f0-9]{32}$/.test(organisationId))return null;
 const items=Array.isArray(sub.items?.data)?sub.items.data:[];
 const quantity=items.reduce((sum:number,item:any)=>sum+(Number(item?.quantity)||0),0);
 const ends=items.map((item:any)=>Number(item?.current_period_end)||0);
 return {organisation_id:organisationId,stripe_customer_id:typeof sub.customer==='string'?sub.customer:sub.customer?.id||null,stripe_subscription_id:sub.id||null,status:String(sub.status||'incomplete'),seat_limit:Math.max(enterprisePilot.teacherSeats,quantity),current_period_end:(Number(sub.current_period_end)||Math.max(0,...ends))*1000,cancel_at_period_end:sub.cancel_at_period_end?1:0,updated_at:now};
}
// Assert the live Stripe price still matches the published pilot terms, so
// code and Stripe cannot drift silently.
export function assertEnterprisePrice(price:any){
 const tiers=Array.isArray(price?.tiers)?price.tiers:[];
 const base=tiers.find((t:any)=>Number(t.up_to)===enterprisePilot.teacherSeats);
 const extra=tiers.find((t:any)=>t.up_to===null);
 if(!price?.id||price.currency!=='gbp'||price.recurring?.interval!=='month'||Number(base?.flat_amount)!==enterprisePilot.monthlyAmount||Number(extra?.unit_amount)!==enterprisePilot.additionalSeatAmount)throw Error('Enterprise pricing is unavailable. Please contact QuizMint.');
 return price.id as string;
}
