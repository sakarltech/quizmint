import {env} from 'cloudflare:workers';
import {db} from './server';
import {classAccess} from './class-access.mjs';
export type ClassRow={id:string;organisation_id:string;name:string;created:number};
export type Learner={id:string;name:string;email:string;created:number};
export interface ClassStore {
 list(org:string,user:string):Promise<ClassRow[]>;
 create(id:string,org:string,user:string,name:string,now:number):Promise<boolean>;
 get(id:string,user:string):Promise<ClassRow|null>;
 learners(id:string,user:string):Promise<Learner[]>;
 addLearner(id:string,user:string,learner:string,email:string,name:string,now:number):Promise<boolean>;
 removeLearner(id:string,user:string,learner:string):Promise<boolean>;
 removeClass(id:string,user:string):Promise<boolean>;
}
const changed=(r:{meta?:{changes?:number};changes?:number})=>Number(r.meta?.changes??r.changes??0)>0;
const worker:ClassStore={
 async list(org,user){return (await db().prepare(`SELECT c.id,c.organisation_id,c.name,c.created FROM organisation_classes c WHERE c.organisation_id=? AND ${classAccess('c')} ORDER BY c.created DESC,c.id LIMIT 100`).bind(org,user).all<ClassRow>()).results;},
 async create(id,org,user,name,now){return changed(await db().prepare('INSERT INTO organisation_classes(id,organisation_id,teacher_id,name,created) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM organisation_members WHERE organisation_id=? AND user_id=?) AND (SELECT COUNT(*) FROM organisation_classes WHERE organisation_id=? AND teacher_id=?)<100').bind(id,org,user,name,now,org,user,org,user).run());},
 get(id,user){return db().prepare(`SELECT c.id,c.organisation_id,c.name,c.created FROM organisation_classes c WHERE c.id=? AND ${classAccess('c')}`).bind(id,user).first<ClassRow>();},
 async learners(id,user){return (await db().prepare(`SELECT l.id,l.name,l.email,l.created FROM class_learners l JOIN organisation_classes c ON c.id=l.class_id WHERE c.id=? AND ${classAccess('c')} ORDER BY l.name,l.email LIMIT 500`).bind(id,user).all<Learner>()).results;},
 async addLearner(id,user,learner,email,name,now){return changed(await db().prepare(`INSERT INTO class_learners(id,class_id,email,name,created) SELECT ?,c.id,?,?,? FROM organisation_classes c WHERE c.id=? AND ${classAccess('c')} AND (SELECT COUNT(*) FROM class_learners WHERE class_id=c.id)<500`).bind(learner,email,name,now,id,user).run());},
 async removeClass(id,user){return changed(await db().prepare(`DELETE FROM organisation_classes WHERE id=? AND ${classAccess('organisation_classes')}`).bind(id,user).run());},
 async removeLearner(id,user,learner){return changed(await db().prepare(`DELETE FROM class_learners WHERE id=? AND class_id=? AND EXISTS(SELECT 1 FROM organisation_classes c WHERE c.id=class_learners.class_id AND ${classAccess('c')})`).bind(learner,id,user).run());},
};
let maria:Promise<ClassStore>|undefined;
export function classStore():Promise<ClassStore>{if((env as unknown as {QUIZMINT_RUNTIME?:string}).QUIZMINT_RUNTIME!=='namecheap')return Promise.resolve(worker);if(!maria)maria=Promise.all([import('../db/namecheap.mjs'),import('../db/namecheap-classes.mjs')]).then(async([database,repo])=>repo.classRepository(await database.namecheapDatabase()) as ClassStore).catch(error=>{maria=undefined;throw error;});return maria;}
