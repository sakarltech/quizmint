import {env} from 'cloudflare:workers';
import {db} from './server';
export type OrganisationRole = 'owner' | 'admin' | 'teacher';
export type Organisation={id:string;name:string;created:number;role:OrganisationRole};
export type OrganisationMember={user_id:string;email:string;role:OrganisationRole;joined:number};
export type OrganisationInvitation={id:string;email:string;created:number;expires:number};
export interface OrganisationStore {
 list(userId:string):Promise<Organisation[]>;
 invitations(id:string,userId:string):Promise<OrganisationInvitation[]>;
 invite(id:string,userId:string,invitationId:string,email:string,hash:string,now:number,expires:number):Promise<boolean>;
 revokeInvite(id:string,userId:string,invitationId:string):Promise<boolean>;
 invalidateInvite(hash:string):Promise<void>;
 acceptInvite(hash:string,email:string,userId:string,now:number):Promise<boolean>;
 provision(id:string,name:string,email:string,hash:string,now:number,expires:number):Promise<void>;
 claim(hash:string,email:string,userId:string,now:number):Promise<boolean>;
 pending():Promise<{id:string;name:string;email:string;expires:number}[]>;
 renew(id:string,hash:string,expires:number):Promise<boolean>;
 detail(id:string,userId:string):Promise<Organisation|null>;
 members(id:string,userId:string):Promise<OrganisationMember[]>;
 rename(id:string,userId:string,name:string):Promise<boolean>;
 setRole(id:string,userId:string,target:string,role:'admin'|'teacher'):Promise<boolean>;
 remove(id:string,userId:string,target:string):Promise<boolean>;
}
const changed=(result:{meta?:{changes?:number};changes?:number})=>Number(result?.meta?.changes ?? result?.changes ?? 0)>0;
const worker:OrganisationStore={
 async list(userId){return (await db().prepare('SELECT o.id,o.name,o.created,m.role FROM organisations o JOIN organisation_members m ON m.organisation_id=o.id WHERE m.user_id=? ORDER BY o.name,o.id LIMIT 100').bind(userId).all<Organisation>()).results;},
 async invitations(id,userId){return (await db().prepare("SELECT i.id,i.email,i.created,i.expires FROM organisation_invitations i WHERE i.organisation_id=? AND i.used_at IS NULL AND EXISTS(SELECT 1 FROM organisation_members sender WHERE sender.organisation_id=i.organisation_id AND sender.user_id=i.invited_by AND sender.role IN ('owner','admin')) AND EXISTS(SELECT 1 FROM organisation_members m WHERE m.organisation_id=i.organisation_id AND m.user_id=? AND m.role IN ('owner','admin')) ORDER BY i.created DESC LIMIT 500").bind(id,userId).all<OrganisationInvitation>()).results;},
 async invite(id,userId,invitationId,email,hash,now,expires){return changed(await db().prepare("INSERT INTO organisation_invitations(id,organisation_id,email,token_hash,invited_by,created,expires) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM organisation_members WHERE organisation_id=? AND user_id=? AND role IN ('owner','admin')) AND NOT EXISTS(SELECT 1 FROM organisation_members m JOIN creator_users u ON u.id=m.user_id WHERE m.organisation_id=? AND u.email=?) ON CONFLICT(organisation_id,email) DO UPDATE SET token_hash=excluded.token_hash,invited_by=excluded.invited_by,created=excluded.created,expires=excluded.expires,used_at=NULL").bind(invitationId,id,email,hash,userId,now,expires,id,userId,id,email).run());},
 async revokeInvite(id,userId,invitationId){return changed(await db().prepare("DELETE FROM organisation_invitations WHERE organisation_id=? AND id=? AND used_at IS NULL AND EXISTS(SELECT 1 FROM organisation_members m WHERE m.organisation_id=organisation_invitations.organisation_id AND m.user_id=? AND m.role IN ('owner','admin'))").bind(id,invitationId,userId).run());},
 async invalidateInvite(hash){await db().prepare('DELETE FROM organisation_invitations WHERE token_hash=? AND used_at IS NULL').bind(hash).run();},
 async acceptInvite(hash,email,userId,now){const results=await db().batch([db().prepare("INSERT OR IGNORE INTO organisation_members(organisation_id,user_id,role,joined) SELECT i.organisation_id,?,'teacher',? FROM organisation_invitations i WHERE i.token_hash=? AND i.email=? AND i.expires>? AND i.used_at IS NULL AND EXISTS(SELECT 1 FROM organisation_members sender WHERE sender.organisation_id=i.organisation_id AND sender.user_id=i.invited_by AND sender.role IN ('owner','admin'))").bind(userId,now,hash,email,now),db().prepare("UPDATE organisation_invitations SET used_at=? WHERE token_hash=? AND email=? AND expires>? AND used_at IS NULL AND EXISTS(SELECT 1 FROM organisation_members m WHERE m.organisation_id=organisation_invitations.organisation_id AND m.user_id=? AND m.role='teacher' AND m.joined=?)").bind(now,hash,email,now,userId,now)]);return changed(results[0]);},
 async provision(id,name,email,hash,now,expires){await db().batch([db().prepare('INSERT INTO organisations(id,name,created) VALUES(?,?,?)').bind(id,name,now),db().prepare('INSERT INTO organisation_claims(organisation_id,email,token_hash,expires) VALUES(?,?,?,?)').bind(id,email,hash,expires)]);},
 async claim(hash,email,userId,now){const results=await db().batch([db().prepare("INSERT INTO organisation_members(organisation_id,user_id,role,joined) SELECT organisation_id,?,'owner',? FROM organisation_claims c WHERE c.token_hash=? AND c.email=? AND c.expires>? AND c.claimed_at IS NULL AND NOT EXISTS(SELECT 1 FROM organisation_members m WHERE m.organisation_id=c.organisation_id AND m.role='owner')").bind(userId,now,hash,email,now),db().prepare("UPDATE organisation_claims SET claimed_at=? WHERE token_hash=? AND email=? AND expires>? AND claimed_at IS NULL AND EXISTS(SELECT 1 FROM organisation_members m WHERE m.organisation_id=organisation_claims.organisation_id AND m.user_id=? AND m.role='owner' AND m.joined=?)").bind(now,hash,email,now,userId,now)]);return changed(results[0]);},
 async pending(){return (await db().prepare('SELECT o.id,o.name,c.email,c.expires FROM organisations o JOIN organisation_claims c ON c.organisation_id=o.id WHERE c.claimed_at IS NULL ORDER BY o.created DESC LIMIT 100').all<{id:string;name:string;email:string;expires:number}>()).results;},
 async renew(id,hash,expires){return changed(await db().prepare('UPDATE organisation_claims SET token_hash=?,expires=? WHERE organisation_id=? AND claimed_at IS NULL').bind(hash,expires,id).run());},
 detail(id,userId){return db().prepare('SELECT o.id,o.name,o.created,m.role FROM organisations o JOIN organisation_members m ON m.organisation_id=o.id WHERE o.id=? AND m.user_id=?').bind(id,userId).first<Organisation>();},
 async members(id,userId){return (await db().prepare("SELECT m.user_id,u.email,m.role,m.joined FROM organisation_members m JOIN creator_users u ON u.id=m.user_id WHERE m.organisation_id=? AND EXISTS(SELECT 1 FROM organisation_members actor WHERE actor.organisation_id=m.organisation_id AND actor.user_id=? AND actor.role IN ('owner','admin')) ORDER BY m.joined,m.user_id LIMIT 500").bind(id,userId).all<OrganisationMember>()).results;},
 async rename(id,userId,name){return changed(await db().prepare("UPDATE organisations SET name=? WHERE id=? AND EXISTS(SELECT 1 FROM organisation_members WHERE organisation_id=organisations.id AND user_id=? AND role='owner')").bind(name,id,userId).run());},
 async setRole(id,userId,target,role){const results=await db().batch([db().prepare("UPDATE organisation_members SET role=? WHERE organisation_id=? AND user_id=? AND role IN ('admin','teacher') AND EXISTS(SELECT 1 FROM organisation_members actor WHERE actor.organisation_id=organisation_members.organisation_id AND actor.user_id=? AND actor.role='owner')").bind(role,id,target,userId),db().prepare("DELETE FROM organisation_invitations WHERE organisation_id=? AND invited_by=? AND used_at IS NULL AND NOT EXISTS(SELECT 1 FROM organisation_members WHERE organisation_id=? AND user_id=? AND role IN ('owner','admin'))").bind(id,target,id,target)]);return changed(results[0]);},
 async remove(id,userId,target){const results=await db().batch([db().prepare("DELETE FROM organisation_members WHERE organisation_id=? AND user_id=? AND role IN ('admin','teacher') AND EXISTS(SELECT 1 FROM organisation_members actor WHERE actor.organisation_id=organisation_members.organisation_id AND actor.user_id=? AND (actor.role='owner' OR (actor.role='admin' AND organisation_members.role='teacher')))").bind(id,target,userId),db().prepare("DELETE FROM organisation_invitations WHERE organisation_id=? AND invited_by=? AND used_at IS NULL AND NOT EXISTS(SELECT 1 FROM organisation_members WHERE organisation_id=? AND user_id=? AND role IN ('owner','admin'))").bind(id,target,id,target)]);return changed(results[0]);},
};
let maria:Promise<OrganisationStore>|undefined;
export function organisationStore():Promise<OrganisationStore>{
 if((env as unknown as {QUIZMINT_RUNTIME?:string}).QUIZMINT_RUNTIME!=='namecheap')return Promise.resolve(worker);
 if(!maria)maria=Promise.all([import('../db/namecheap.mjs'),import('../db/namecheap-organisations.mjs')]).then(async ([database,repo])=>repo.organisationRepository(await database.namecheapDatabase()) as OrganisationStore).catch(error=>{maria=undefined;throw error;});
 return maria;
}
