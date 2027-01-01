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
