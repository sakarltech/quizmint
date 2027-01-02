// Enterprise: £29.99/month covers the first five teacher seats; each
// additional teacher seat is £5/month (Stripe tiered price, tax inclusive;
// Sakarltech is not VAT registered, so these are the final prices).
export const maxOwnedOrganisations=5;
export const enterprisePilot = { monthlyAmount:2999, teacherSeats:5, additionalSeatAmount:500, lookupKey:'quizmint_enterprise_seats_monthly_v1' } as const;
export type OrganisationSubscription={organisation_id:string;stripe_customer_id:string|null;stripe_subscription_id:string|null;status:string;seat_limit:number;current_period_end:number;cancel_at_period_end:number;updated_at:number};
export type OrganisationEntitlement={active:boolean;status:string|null;seatLimit:number|null;seatsUsed:number;currentPeriodEnd:number|null;cancelAtPeriodEnd:boolean;hasCustomer:boolean};
export function subscriptionActive(status:string|null|undefined,periodEnd:number,now:number){return status==='trialing'||status==='active'||((status==='past_due'||status==='canceled')&&periodEnd>now);}
export function enterpriseEntitlement(sub:OrganisationSubscription|null,seatsUsed:number,now:number):OrganisationEntitlement{
 if(!sub)return {active:false,status:null,seatLimit:null,seatsUsed,currentPeriodEnd:null,cancelAtPeriodEnd:false,hasCustomer:false};
 return {active:subscriptionActive(sub.status,Number(sub.current_period_end),now),status:sub.status,seatLimit:Number(sub.seat_limit),seatsUsed,currentPeriodEnd:Number(sub.current_period_end)||null,cancelAtPeriodEnd:!!Number(sub.cancel_at_period_end),hasCustomer:!!sub.stripe_customer_id};
}
export function enterpriseMonthlyAmount(seats:number){return enterprisePilot.monthlyAmount+Math.max(0,seats-enterprisePilot.teacherSeats)*enterprisePilot.additionalSeatAmount;}
