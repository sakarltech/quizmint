import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enterpriseRepository} from '../db/namecheap-enterprise.mjs';
function fixture(){
 const seats=new Set(), members=new Set(['owner','teacher','other']);
 const connection={async beginTransaction(){},async commit(){},async rollback(){},release(){},async execute(sql,p){
  if(sql.startsWith('SELECT seat_limit'))return [[{seat_limit:1,status:'active',paid_until:2000}]];
  if(sql.startsWith('SELECT organisation_id'))return [[{organisation_id:'org'}]];
  if(sql.includes("role IN"))return [p[1]==='owner'?[{user_id:'owner'}]:[]];
  if(sql.startsWith('SELECT user_id FROM organisation_members'))return [members.has(p[1])?[{user_id:p[1]}]:[]];
  if(sql.startsWith('SELECT user_id FROM enterprise_teacher_seats'))return [[...seats].map(user_id=>({user_id}))];
  if(sql.startsWith('INSERT INTO enterprise_teacher_seats')){seats.add(p[1]);return [{}];}
  if(sql.startsWith('DELETE FROM enterprise_teacher_seats'))return [{affectedRows:seats.delete(p[1])?1:0}];
  throw Error('Unexpected query');
 }};
 return {repo:enterpriseRepository({async getConnection(){return connection;}}),seats};
}
test('seat assignments require an administrator, membership and available capacity',async()=>{
 const {repo}=fixture();
 assert.equal(await repo.assignSeat('org','teacher','teacher',1000),false);
 assert.equal(await repo.assignSeat('org','owner','unknown',1000),false);
 assert.equal(await repo.assignSeat('org','owner','teacher',1000),true);
 assert.equal(await repo.assignSeat('org','owner','teacher',1000),true);
 assert.equal(await repo.assignSeat('org','owner','other',1000),false);
 assert.equal(await repo.removeSeat('org','teacher','teacher'),false);
 assert.equal(await repo.removeSeat('org','owner','teacher'),true);
 assert.equal(await repo.assignSeat('org','owner','other',1000),true);
 assert.equal(await repo.assignSeat('org','owner','teacher',2000),false);
});
