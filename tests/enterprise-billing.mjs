import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHmac} from 'node:crypto';
const require=createRequire(import.meta.url),{build}=createRequire(require.resolve('wrangler/package.json'))('esbuild');
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
sql.exec(readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort().map(f=>readFileSync('drizzle/'+f,'utf8')).join('\n').replaceAll('--> statement-breakpoint',''));
class Statement{constructor(query){this.query=query;this.values=[];}bind(...v){this.values=v;return this;}async all(){return {results:sql.prepare(this.query).all(...this.values)};}async first(){return sql.prepare(this.query).get(...this.values)||null;}async run(){const r=sql.prepare(this.query).run(...this.values);return {meta:{changes:Number(r.changes)}};}}
const secret='whsec_test';
globalThis.__testEnv={APP_URL:'https://example.test',RESEND_API_KEY:'test-key',EMAIL_FROM:'hello@example.test',STRIPE_SECRET_KEY:'sk_test_synthetic',STRIPE_WEBHOOK_SECRET:secret,DB:{prepare:q=>new Statement(q),batch:async qs=>{sql.exec('BEGIN');try{const out=[];for(const q of qs)out.push(await q.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}}};
const plugin={name:'test-worker-env',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'env',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},()=>({contents:'export const env=globalThis.__testEnv',loader:'js'}));}};
async function bundle(entry){const r=await build({entryPoints:[entry],bundle:true,platform:'node',format:'esm',write:false,plugins:[plugin]});return import('data:text/javascript;base64,'+Buffer.from(r.outputFiles[0].text).toString('base64'));}
const billing=await bundle('app/api/organisations/billing/route.ts');
const webhook=await bundle('app/api/ai/webhook/route.ts');
const invitations=await bundle('app/api/organisations/invitations/route.ts');
const accept=await bundle('app/api/organisations/invitations/accept/route.ts');
const {organisationStore}=await bundle('lib/organisation-store.ts');
const store=await organisationStore();
const org='a'.repeat(32),now=Date.now();
const tokens={};
for(const [i,id] of ['owner','teacher','invitee'].entries()){
 const token=(i+1).toString(16).repeat(64),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,'0')).join('');
 sql.prepare('INSERT INTO creator_users(id,email,password_hash,salt,created) VALUES(?,?,?,?,?)').run(id,id+'@example.test','hash','salt','2027-01-01');
 sql.prepare('INSERT INTO creator_sessions(token_hash,user_id,expires) VALUES(?,?,?)').run(hash,id,now+3600000);tokens[id]=token;
}
sql.prepare('INSERT INTO organisations(id,name,created) VALUES(?,?,?)').run(org,'School',now);
sql.prepare("INSERT INTO organisation_members(organisation_id,user_id,role,joined) VALUES(?,'owner','owner',?)").run(org,now);
sql.prepare("INSERT INTO organisation_members(organisation_id,user_id,role,joined) VALUES(?,'teacher','teacher',?)").run(org,now);
const root='https://example.test';
const req=(user,method='GET',data,query='')=>new Request(root+'/api/organisations/billing'+query,{method,headers:{Origin:root,cookie:'__Host-quiz_session='+tokens[user],'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
// No subscription: entitlement inactive, seats counted, free pilot invites allowed.
let data=await (await billing.GET(req('owner','GET',null,'?id='+org))).json();
assert.equal(data.billing.active,false);assert.equal(data.billing.seatsUsed,2);
assert.equal(data.pricing.monthlyAmount,2999);assert.equal(data.pricing.additionalSeatAmount,500);
// Teacher cannot buy; owner checkout uses tiered price with quantity=seats.
assert.equal((await billing.POST(req('teacher','POST',{id:org,seats:5}))).status,403);
const calls=[];
globalThis.fetch=async(url,options={})=>{
 calls.push({url:String(url),body:String(options.body||'')});
 if(String(url).includes('/v1/prices?')){const tiers=String(url).includes('expand%5B%5D=data.tiers')||String(url).includes('expand[]=data.tiers')?[{up_to:5,flat_amount:2999,unit_amount:0},{up_to:null,flat_amount:null,unit_amount:500}]:undefined;return Response.json({data:[{id:'price_ent',currency:'gbp',recurring:{interval:'month'},...(tiers?{tiers}:{})}]});}
 if(String(url).endsWith('/v1/checkout/sessions'))return Response.json({id:'cs_ent',url:'https://checkout.stripe.com/test'});
 if(String(url).includes('/v1/subscriptions/sub_ent'))return Response.json({id:'sub_ent',customer:'cus_ent',status:'active',cancel_at_period_end:false,metadata:{plan:'enterprise-pilot',organisation_id:org},items:{data:[{quantity:5,current_period_end:Math.floor(now/1000)+2592000}]}});
 if(String(url).includes('api.resend.com'))return Response.json({id:'email'});
 throw Error('Unexpected fetch '+url);
};
// Simulate Passenger: internal req.url is localhost, APP_URL is the public origin.
const checkout=await billing.POST(new Request('http://localhost:3000/api/organisations/billing',{method:'POST',headers:{Origin:'http://localhost:3000',cookie:'__Host-quiz_session='+tokens.owner,'Content-Type':'application/json'},body:JSON.stringify({id:org,seats:7})}));
assert.equal(checkout.status,200);
const sessionCall=calls.find(c=>c.url.endsWith('/v1/checkout/sessions'));
assert.ok(calls.some(c=>c.url.includes('/v1/prices?')&&c.url.includes('expand[]=data.tiers')),'price lookup must expand tiers');
assert.ok(sessionCall.body.includes('line_items%5B0%5D%5Bquantity%5D=7'));
assert.ok(sessionCall.body.includes('subscription_data%5Bmetadata%5D%5Borganisation_id%5D='+org));
assert.ok(sessionCall.body.includes('success_url='+encodeURIComponent('https://example.test/organisations?billing=success')),'success_url must use APP_URL origin, not internal req origin');
assert.ok(!sessionCall.body.includes('localhost'),'checkout URLs must not leak internal origin');
// Webhook provisions idempotently; replay does not duplicate.
const hook=object=>{const raw=JSON.stringify({id:'evt',type:'checkout.session.completed',data:{object}}),ts=Math.floor(Date.now()/1000);const sig=createHmac('sha256',secret).update(ts+'.'+raw).digest('hex');return webhook.POST(new Request(root+'/api/ai/webhook',{method:'POST',headers:{'stripe-signature':`t=${ts},v1=${sig}`},body:raw}));};
assert.equal((await hook({mode:'subscription',subscription:'sub_ent',metadata:{plan:'enterprise-pilot',organisation_id:org}})).status,200);
assert.equal((await hook({mode:'subscription',subscription:'sub_ent',metadata:{plan:'enterprise-pilot',organisation_id:org}})).status,200);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM organisation_subscriptions').get().n,1);
data=await (await billing.GET(req('owner','GET',null,'?id='+org))).json();
assert.equal(data.billing.active,true);assert.equal(data.billing.seatLimit,5);
// Active subscription blocks a second checkout.
assert.equal((await billing.POST(req('owner','POST',{id:org,seats:5}))).status,400);
// Seat enforcement: 2 members, invite 3 fills 5; the next invite is refused.
const invite=email=>invitations.POST(new Request(root+'/api/organisations/invitations',{method:'POST',headers:{Origin:root,cookie:'__Host-quiz_session='+tokens.owner,'Content-Type':'application/json'},body:JSON.stringify({id:org,email})}));
for(const email of ['a@example.test','b@example.test','invitee@example.test'])assert.equal((await invite(email)).status,201,email);
const full=await invite('extra@example.test');assert.equal(full.status,400);
assert.match((await full.json()).error,/seats are in use/);
// Accepting a reserved seat works; then members=3 and pending=2 still fill 5.
// Recover the raw token from the captured email body instead of the hash.
const emailCall=calls.filter(c=>c.url.includes('api.resend.com')).at(-1);
const token=JSON.parse(emailCall.body).text.match(/invite#([a-f0-9]{64})/)[1];
const accepted=await accept.POST(new Request(root+'/api/organisations/invitations/accept',{method:'POST',headers:{Origin:root,cookie:'__Host-quiz_session='+tokens.invitee,'Content-Type':'application/json'},body:JSON.stringify({token})}));
assert.equal(accepted.status,200);
assert.equal(await store.seatsUsed(org,Date.now()),5);
// Lapsed subscription (canceled, period ended) releases seat enforcement.
await store.upsertSubscription({organisation_id:org,stripe_customer_id:'cus_ent',stripe_subscription_id:'sub_ent',status:'canceled',seat_limit:5,current_period_end:Date.now()-1000,cancel_at_period_end:1,updated_at:Date.now()});
data=await (await billing.GET(req('owner','GET',null,'?id='+org))).json();
assert.equal(data.billing.active,false);
assert.equal((await invite('extra@example.test')).status,201);
// Email failure keeps the pending invitation and returns a copyable link.
globalThis.fetch=async()=>Response.json({error:'rejected'},{status:550});
const undelivered=await invite('fail@example.test');assert.equal(undelivered.status,201);
const undeliveredBody=await undelivered.json();assert.equal(undeliveredBody.emailSent,false);
assert.match(undeliveredBody.link,/^https:\/\/example\.test\/organisations\/invite#[a-f0-9]{64}$/);
assert.equal(sql.prepare("SELECT COUNT(*) n FROM organisation_invitations WHERE email='fail@example.test'").get().n,1);
// Unknown organisation webhook event is ignored, not errored.
const unknown='b'.repeat(32);
globalThis.fetch=async()=>Response.json({id:'sub_x',customer:'cus_x',status:'active',metadata:{plan:'enterprise-pilot',organisation_id:unknown},items:{data:[{quantity:5,current_period_end:Math.floor(now/1000)+1000}]}});
assert.equal((await hook({mode:'subscription',subscription:'sub_x',metadata:{plan:'enterprise-pilot',organisation_id:unknown}})).status,200);
console.log('Enterprise billing checks passed: entitlement, owner-only tiered checkout, idempotent webhook provisioning, seat enforcement on invite/accept, lapse release, unknown-org ignore. No live Stripe calls.');
