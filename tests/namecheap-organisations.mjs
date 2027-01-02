import test from 'node:test';
import assert from 'node:assert/strict';
import {organisationRepository} from '../db/namecheap-organisations.mjs';
function fixture(){
 const members=new Map([['owner','owner'],['admin','admin'],['teacher','teacher']]);
 const connection={async beginTransaction(){},async commit(){},async rollback(){},release(){},async execute(query,args){
  if(query.startsWith('SELECT id FROM organisations'))return [[{id:args[0]}]];
  if(query.startsWith('SELECT user_id,role FROM organisation_members'))return [[...new Set(args.slice(1))].filter(id=>members.has(id)).map(id=>({user_id:id,role:members.get(id)}))];
  if(query.startsWith('UPDATE organisation_members')){members.set(args[2],args[0]);return [{affectedRows:1}];}
  if(query.startsWith('DELETE FROM organisation_invitations'))return [{affectedRows:0}];
  if(query.startsWith('DELETE FROM organisation_members')){members.delete(args[1]);return [{affectedRows:1}];}
  throw Error('Unexpected query: '+query);
 }};
 return {members,repo:organisationRepository({getConnection:async()=>connection})};
}
test('MariaDB membership mutations enforce owner and admin roles inside a transaction',async()=>{
 const {repo,members}=fixture();
 assert.equal(await repo.setRole('org','admin','teacher','admin'),false);
 assert.equal(await repo.setRole('org','owner','owner','teacher'),false);
 assert.equal(await repo.setRole('org','owner','teacher','admin'),true);
 assert.equal(await repo.remove('org','admin','teacher'),false);
 assert.equal(await repo.setRole('org','owner','teacher','teacher'),true);
 assert.equal(await repo.remove('org','admin','teacher'),true);
 assert.equal(await repo.remove('org','admin','owner'),false);
 assert.equal(members.has('teacher'),false);
});
test('MariaDB handover is single use and bound to the designated account email',async()=>{
 let claim={organisation_id:'org',email:'owner@example.test',expires:2000,claimed_at:null},owner=null;
 const connection={async beginTransaction(){},async commit(){},async rollback(){},release(){},async execute(query,args){
  if(query.startsWith('SELECT organisation_id,email,expires,claimed_at'))return [claim&&args[0]==='hash'?[{...claim}]:[]];
  if(query.startsWith('SELECT user_id FROM organisation_members'))return [owner?[{user_id:owner}]:[]];
  if(query.startsWith('INSERT INTO organisation_members')){owner=args[1];return [{affectedRows:1}];}
  if(query.startsWith('UPDATE organisation_claims')){claim.claimed_at=args[0];return [{affectedRows:1}];}
  throw Error('Unexpected query: '+query);
 }};
 const repo=organisationRepository({getConnection:async()=>connection});
 assert.equal(await repo.claim('hash','other@example.test','other',1000),false);
 assert.equal(await repo.claim('hash','owner@example.test','owner',2000),false);
 assert.equal(await repo.claim('hash','owner@example.test','owner',1000),true);
 assert.equal(owner,'owner');
 assert.equal(await repo.claim('hash','owner@example.test','owner',1001),false);
});
test('MariaDB invitations require a current manager and cannot be reused',async()=>{
 let invite={organisation_id:'org',email:'teacher@example.test',invited_by:'admin',expires:2000,used_at:null},sender=true,member=false;
 const connection={async beginTransaction(){},async commit(){},async rollback(){},release(){},async execute(query,args){
  if(query.startsWith('SELECT organisation_id FROM organisation_invitations'))return [invite&&args[0]==='hash'?[{organisation_id:'org'}]:[]];
  if(query.startsWith('SELECT id FROM organisations'))return [[{id:'org'}]];
  if(query.startsWith('SELECT organisation_id,email,invited_by'))return [invite&&args[0]==='hash'?[{...invite}]:[]];
  if(query.startsWith('SELECT role FROM organisation_members'))return [sender?[{role:'admin'}]:[]];
  if(query.startsWith('SELECT user_id FROM organisation_members'))return [member?[{user_id:'teacher'}]:[]];
  if(query.startsWith('SELECT status,seat_limit'))return [[]];
  if(query.startsWith('INSERT INTO organisation_members')){member=true;return [{affectedRows:1}];}
  if(query.startsWith('UPDATE organisation_invitations')){invite.used_at=args[0];return [{affectedRows:1}];}
  throw Error('Unexpected query: '+query);
 }};
 const repo=organisationRepository({getConnection:async()=>connection});
 assert.equal(await repo.acceptInvite('hash','other@example.test','other',1000),false);
 assert.equal(await repo.acceptInvite('hash','teacher@example.test','teacher',2000),false);
 sender=false;assert.equal(await repo.acceptInvite('hash','teacher@example.test','teacher',1000),false);
 sender=true;assert.equal(await repo.acceptInvite('hash','teacher@example.test','teacher',1000),true);
 assert.equal(await repo.acceptInvite('hash','teacher@example.test','teacher',1001),false);
});

test('MariaDB enterprise seats are enforced on invite and accept, and released on lapse',async()=>{
 let sub={status:'active',seat_limit:2,current_period_end:9000},members=1,pending=1,stored=null;
 const connection={async beginTransaction(){},async commit(){},async rollback(){},release(){},async execute(query,args){
  if(query.startsWith('SELECT id FROM organisations'))return [[{id:'org'}]];
  if(query.startsWith('SELECT role FROM organisation_members'))return [[{role:'owner'}]];
  if(query.startsWith('SELECT m.user_id FROM organisation_members'))return [[]];
  if(query.startsWith('SELECT status,seat_limit'))return [sub?[{...sub}]:[]];
  if(query.startsWith('SELECT (SELECT COUNT(*) FROM organisation_members'))return [[{members,pending}]];
  if(query.startsWith('INSERT INTO organisation_invitations')){pending++;return [{affectedRows:1}];}
  if(query.startsWith('INSERT INTO organisation_subscriptions')){stored=args;return [{affectedRows:1}];}
  throw Error('Unexpected query: '+query);
 }};
 const pool={getConnection:async()=>connection,async execute(query,args){
  if(query.startsWith('SELECT * FROM organisation_subscriptions'))return [stored?[{organisation_id:stored[0],stripe_customer_id:stored[1],stripe_subscription_id:stored[2],status:stored[3],seat_limit:String(stored[4]),current_period_end:String(stored[5]),cancel_at_period_end:stored[6],updated_at:String(stored[7])}]:[]];
  if(query.startsWith('SELECT (SELECT COUNT(*)'))return [[{used:members+pending}]];
  throw Error('Unexpected query: '+query);
 }};
 const repo=organisationRepository(pool);
 // 1 member + 1 pending = 2 seats: another invite is refused.
 assert.equal(await repo.invite('org','owner','inv2','new@example.test','hash',1000,8000),false);
 // Lapsed subscription releases enforcement (free pilot behaviour).
 sub={status:'canceled',seat_limit:2,current_period_end:500};
 assert.equal(await repo.invite('org','owner','inv2','new@example.test','hash',1000,8000),true);
 // Upsert + read back with numeric coercion; seatsUsed counts members+pending.
 assert.equal(await repo.upsertSubscription({organisation_id:'org',stripe_customer_id:'cus_1',stripe_subscription_id:'sub_1',status:'active',seat_limit:5,current_period_end:9000,cancel_at_period_end:0,updated_at:1000}),true);
 const read=await repo.subscription('org');
 assert.equal(read.seat_limit,5);assert.equal(read.current_period_end,9000);
 assert.equal(await repo.seatsUsed('org',1000),members+pending);
});

test('MariaDB self-serve creation makes the creator owner and enforces the owned limit',async()=>{
 const orgs=new Map(),owned=[];
 const connection={async beginTransaction(){},async commit(){},async rollback(){},release(){},async execute(query,args){
  if(query.startsWith('SELECT id FROM creator_users'))return [args[0]==='user'?[{id:'user'}]:[]];
  if(query.startsWith('SELECT organisation_id FROM organisation_members'))return [owned.map(id=>({organisation_id:id}))];
  if(query.startsWith('INSERT INTO organisations')){orgs.set(args[0],args[1]);return [{affectedRows:1}];}
  if(query.startsWith('INSERT INTO organisation_members')){assert.equal(args[1],'user');owned.push(args[0]);return [{affectedRows:1}];}
  throw Error('Unexpected query: '+query);
 }};
 const repo=organisationRepository({getConnection:async()=>connection});
 assert.equal(await repo.create('org0','Ghost','missing-user',1000,5),false,'Unknown users cannot create');
 for(let n=1;n<=5;n++)assert.equal(await repo.create('org'+n,'Owned '+n,'user',1000+n,5),true);
 assert.equal(await repo.create('org6','One too many','user',2000,5),false,'Sixth owned organisation is refused');
 assert.equal(orgs.size,5);assert.deepEqual(owned,['org1','org2','org3','org4','org5']);
});
