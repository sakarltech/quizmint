import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{build}=createRequire(require.resolve('wrangler/package.json'))('esbuild');
const sql=new DatabaseSync(':memory:');sql.exec(readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort().map(f=>readFileSync('drizzle/'+f,'utf8')).join('\n').replaceAll('--> statement-breakpoint',''));
class Statement{constructor(query){this.query=query;this.values=[];}bind(...v){this.values=v;return this;}async first(){return sql.prepare(this.query).get(...this.values)||null;}async all(){return {results:sql.prepare(this.query).all(...this.values)};}async run(){return sql.prepare(this.query).run(...this.values);}}
globalThis.__opsEnv={DB:{prepare:q=>new Statement(q),batch:async qs=>{sql.exec('BEGIN');try{const out=qs.map(q=>sql.prepare(q.query).run(...q.values));sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}},QUIZ_TEACHER_EMAIL:'admin@example.test',OPENAI_API_KEY:'test-only'};
const plugin={name:'test-env',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'env',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},()=>({contents:'export const env=globalThis.__opsEnv',loader:'js'}));}};
await build({entryPoints:['app/api/platform/route.ts','app/api/library/route.ts','app/api/account/route.ts','app/api/teacher/route.ts','app/api/ai/generate/route.ts','app/api/ai/billing/route.ts','lib/platform-controls.ts'],outbase:'.',outdir:'.sites-runtime/ops-tests',bundle:true,platform:'node',format:'esm',outExtension:{'.js':'.mjs'},plugins:[plugin]});
const platform=await import('../.sites-runtime/ops-tests/app/api/platform/route.mjs'),library=await import('../.sites-runtime/ops-tests/app/api/library/route.mjs'),account=await import('../.sites-runtime/ops-tests/app/api/account/route.mjs'),teacher=await import('../.sites-runtime/ops-tests/app/api/teacher/route.mjs');
const generation=await import('../.sites-runtime/ops-tests/app/api/ai/generate/route.mjs');
const {meteredAI,defaults,queueTicket,releaseTicket}=await import('../.sites-runtime/ops-tests/lib/platform-controls.mjs');
const root='https://quiz.test',admin={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'admin@example.test'};
const request=(path,method='GET',data,headers={},origin=root)=>new Request(root+path,{method,headers:{...headers,Origin:origin,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
assert.equal((await platform.GET(request('/api/platform'))).status,403);
assert.equal((await platform.PATCH(request('/api/platform','PATCH',defaults,admin,'https://evil.test'))).status,403);
assert.equal((await platform.PATCH(request('/api/platform','PATCH',{...defaults,monthlyBudgetCents:-1},admin))).status,400);
let calls=0;const realFetch=globalThis.fetch;globalThis.fetch=async()=>{calls++;return Response.json({usage:{input_tokens:100,output_tokens:100},output:[]});};
const aiInit={method:'POST',body:JSON.stringify({model:'gpt-4.1-mini',input:'Topic',max_output_tokens:2000})};
await platform.PATCH(request('/api/platform','PATCH',{...defaults,monthlyBudgetCents:0},admin));await assert.rejects(meteredAI('quiz','user','responses',aiInit,1000),/budget/);assert.equal(calls,0,'Budget blocks before provider traffic');
await platform.PATCH(request('/api/platform','PATCH',{...defaults,monthlyBudgetCents:1},admin));
const burst=await Promise.allSettled(Array.from({length:10},()=>meteredAI('quiz','user','responses',aiInit,1000)));assert.equal(burst.filter(r=>r.status==='fulfilled').length,2,'Atomic reservations admit only affordable calls');assert.equal(calls,2);
let ledger=sql.prepare('SELECT SUM(cost_micro) cost FROM ai_usage').get();let counter=sql.prepare('SELECT SUM(cost_micro) cost,SUM(reserved_micro) reserved FROM ai_budgets').get();assert.equal(ledger.cost,counter.cost);assert.equal(counter.reserved,0);
await platform.PATCH(request('/api/platform','PATCH',{...defaults,aiPaused:true},admin));await assert.rejects(meteredAI('quiz','user','responses',aiInit,1000),/paused/);assert.equal(calls,2);
await platform.PATCH(request('/api/platform','PATCH',{...defaults,maxConcurrent:2},admin));
for(let i=0;i<5;i++)await queueTicket('queued-'+i,'ticket-'+i);
assert.equal(sql.prepare("SELECT COUNT(*) n FROM ai_queue WHERE status='ready'").get().n,2);assert.equal((await queueTicket('queued-2','ticket-2')).ready,false);
await assert.rejects(queueTicket('intruder','ticket-0'));
await releaseTicket('queued-0','ticket-0');assert.equal((await queueTicket('queued-2','ticket-2')).ready,true,'FIFO capacity released to next creator');
const quiz={title:'AWS IAM basics',subject:'Cloud',description:'Learn IAM',questions:[{prompt:'What is least privilege?',options:['Only needed access','All access','No passwords','Shared users'],correct:0,explanation:'Grant only the access needed.'}]};
const register=await account.POST(request('/api/account','POST',{action:'register',email:'creator@example.test',password:'secure-test-password-123'}));const cookie=register.headers.get('set-cookie').split(';')[0];
const second=await account.POST(request('/api/account','POST',{action:'register',email:'other@example.test',password:'secure-test-password-456'}));const otherCookie=second.headers.get('set-cookie').split(';')[0];
sql.exec('DELETE FROM ai_queue');await platform.PATCH(request('/api/platform','PATCH',{...defaults,monthlyBudgetCents:0},admin));
const form=new FormData();form.set('requestId',crypto.randomUUID());form.set('count','1');form.set('sourceType','topic');form.set('source','AWS IAM least privilege concepts');const beforeBlocked=calls;const deniedGeneration=await generation.POST(new Request(root+'/api/ai/generate',{method:'POST',headers:{Origin:root,cookie},body:form}));assert.equal(deniedGeneration.status,400);assert.equal(calls,beforeBlocked);assert.equal(sql.prepare('SELECT free_remaining FROM ai_wallets WHERE user_id=(SELECT id FROM creator_users WHERE email=?)').get('creator@example.test').free_remaining,20,'Budget rejection refunds all question credits');
await platform.PATCH(request('/api/platform','PATCH',defaults,admin));
const created=await teacher.POST(request('/api/teacher','POST',quiz,{cookie}));const {id}=await created.json();
assert.equal((await library.GET(request('/api/library?id='+id))).status,404,'Private quizzes are absent');
assert.equal((await library.PATCH(request('/api/library','PATCH',{id,published:true,consent:true},{cookie:otherCookie}))).status,404);
assert.equal((await library.PATCH(request('/api/library','PATCH',{id,published:true},{cookie}))).status,400,'Explicit sharing consent required');
assert.equal((await library.PATCH(request('/api/library','PATCH',{id,published:true,consent:true},{cookie}))).status,200);
const search=await (await library.GET(request('/api/library?search=AWS'))).json();assert.equal(search.quizzes.length,1);assert.ok(!('owner_id'in search.quizzes[0]));
assert.equal((await library.POST(request('/api/library','POST',{id}))).status,401);
const copied=await library.POST(request('/api/library','POST',{id},{cookie:otherCookie}));assert.equal(copied.status,201);const copyId=(await copied.json()).id;assert.notEqual(copyId,id);assert.notEqual(sql.prepare('SELECT owner_id FROM quizzes WHERE id=?').get(copyId).owner_id,sql.prepare('SELECT owner_id FROM quizzes WHERE id=?').get(id).owner_id);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM attempts WHERE quiz_id=?').get(copyId).n,0);
assert.equal((await library.PATCH(request('/api/library','PATCH',{id,published:false},admin))).status,200,'Admin moderation works');assert.equal((await library.GET(request('/api/library?id='+id))).status,404);assert.ok(sql.prepare('SELECT id FROM quizzes WHERE id=?').get(copyId),'Existing independent copies survive unpublishing');
// Ensure page boundaries are stable when quizzes share timestamps.
const owner=sql.prepare('SELECT owner_id FROM quizzes WHERE id=?').get(id).owner_id;
for(let i=0;i<30;i++)sql.prepare('INSERT INTO quizzes(id,title,subject,description,questions,created,owner_id) VALUES(?,?,?,?,?,?,?)').run('paged-'+String(i).padStart(3,'0'),quiz.title,quiz.subject,quiz.description,JSON.stringify(quiz.questions),'2027-01-01',owner);
const p1=await (await teacher.GET(request('/api/teacher','GET',null,{cookie}))).json(),p2=await (await teacher.GET(request('/api/teacher?offset=25','GET',null,{cookie}))).json();assert.equal(p1.quizzes.length,25);assert.equal(p1.nextOffset,25);assert.ok(p2.quizzes.length>0);assert.ok(p2.quizzes.every(q=>!p1.quizzes.some(a=>a.id===q.id)));
for(let i=0;i<250;i++)sql.prepare('INSERT INTO attempts(id,quiz_id,student,score,total,result,created) VALUES(?,?,?,?,?,?,?)').run('result-'+String(i).padStart(3,'0'),id,'synthetic@example.test',1,1,'{}','2027-01-01');
const resultsFirst=await (await teacher.GET(request('/api/teacher?results='+id,'GET',null,{cookie}))).json(),resultsLast=await (await teacher.GET(request('/api/teacher?results='+id+'&resultOffset=200','GET',null,{cookie}))).json();assert.equal(resultsFirst.attempts.length,100);assert.equal(resultsFirst.nextResultOffset,100);assert.equal(resultsLast.attempts.length,50);assert.equal(resultsLast.nextResultOffset,null);
const health=await (await platform.GET(request('/api/platform','GET',null,admin))).json();assert.equal(health.config.monthlyBudgetCents,5000);assert.ok(!JSON.stringify(health).includes('creator@example.test'),'Health records expose no creator emails');
await platform.PATCH(request('/api/platform','PATCH',defaults,admin));
const warnings = [], warn = console.warn;
try {
  console.warn = (...args) => warnings.push(args);
  for (const [status, code, expected] of [
    [401, 'invalid_api_key', /API key/],
    [429, 'insufficient_quota', /billing/],
    [429, 'rate_limit_exceeded', /too many requests/],
    [404, 'model_not_found', /model permissions/],
    [400, 'invalid_json_schema', /rejected/],
    [503, null, /temporarily unavailable/],
  ]) {
    globalThis.fetch = async () => new Response(code ? JSON.stringify({error:{code,message:'private-data'}}) : 'private-data', {status,headers:{'x-request-id':'req_test'}});
    await assert.rejects(meteredAI('quiz-generation',null,'responses',aiInit,90000), error => {
      assert.match(error.message, expected);
      assert.doesNotMatch(error.message, /private-data/);
      return true;
    });
    assert.equal(warnings.at(-1)[1].status,status);
    assert.equal(warnings.at(-1)[1].requestId,'req_test');
  }
  assert.doesNotMatch(JSON.stringify(warnings), /private-data/);
} finally {
  console.warn = warn;
}
globalThis.fetch=realFetch;sql.close();console.log('Passed: admin/CSRF guards, budget stop, atomic spend reservations, pause, queue capacity/FIFO/ownership, explicit public sharing, search, safe cloning, moderation and pagination.');
