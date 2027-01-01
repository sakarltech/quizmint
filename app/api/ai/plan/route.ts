import {aiUser,settings,stripe,wallet} from '../../../../lib/ai-server';
import {response} from '../../../../lib/server';
export const dynamic='force-dynamic';
type Subscription={id?:unknown;customer?:unknown;status?:unknown;metadata?:{user_id?:unknown;plan?:unknown};current_period_end?:unknown;items?:{data?:{current_period_end?:unknown}[]}};
export async function GET(req:Request){
 const user=await aiUser(req);if(!user)return response({error:'Creator sign-in required.'},401);
 const current=await wallet(user.id);
 if(current.subscription_end<=Date.now())return response({plans:[],known:true});
 if(!current.customer||!settings().STRIPE_SECRET_KEY)return response({plans:[],known:false});
 try{
  const plans=new Set<string>();let after:string|undefined;
  for(let page=0;page<5;page++){
   const params=new URLSearchParams({customer:current.customer,status:'all',limit:'100'});if(after)params.set('starting_after',after);
   const data=await stripe('subscriptions?'+params.toString()) as {data?:Subscription[];has_more?:boolean};
   if(!Array.isArray(data.data))throw Error('Invalid subscription response.');
   for(const subscription of data.data){const plan=subscription.metadata?.plan,ends=subscription.items?.data?.map(item=>Number(item.current_period_end)||0)||[],end=Number(subscription.current_period_end)||Math.max(0,...ends);
    if(subscription.customer===current.customer&&subscription.metadata?.user_id===user.id&&(plan==='monthly'||plan==='annual')&&['active','trialing'].includes(String(subscription.status))&&end*1000>Date.now())plans.add(plan);
   }
   if(!data.has_more)return response({plans:[...plans],known:plans.size>0});
   const last=data.data.at(-1)?.id;if(typeof last!=='string'||!last)throw Error('Invalid subscription page.');after=last;
  }
  return response({plans:[],known:false});
 }catch{return response({plans:[],known:false});}
}
