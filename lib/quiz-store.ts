import { env } from 'cloudflare:workers';
import { db } from './server';
import {quizAccess,quizAccessArgs} from './quiz-access.mjs';
import type { validateQuiz } from './quiz';
type Quiz = ReturnType<typeof validateQuiz>;

export type QuizOwner = { id: string | null; isAdmin: boolean };
type QuizRow = { id: string; title: string; subject: string; description: string; questions: string; active: number; created: string; owner_id: string | null; time_limit_minutes: number; [key: string]: any };
type AttemptResult = { student: string; score: number; total: number; created: string; [key: string]: any };
export interface QuizStore {
  get(id: string): Promise<QuizRow | null>;
  owns(id: string, owner: QuizOwner): Promise<boolean>;
  list(owner: QuizOwner, offset: number): Promise<any[]>;
  attempts(id: string, offset: number, owner: QuizOwner): Promise<any[]>;
  create(input: { id: string; quiz: Quiz; ownerId: string | null; created: string; organisationId?: string | null }): Promise<boolean>;
  setActive(id: string, active: boolean, owner: QuizOwner): Promise<void>;
  setTheme(id: string, theme: string, owner: QuizOwner): Promise<void>;
  remove(id: string, owner: QuizOwner): Promise<boolean>;
  attempt(id: string, quizId: string): Promise<{ result: string } | null>;
  saveAttempt(input: { id: string; quizId: string; result: AttemptResult }): Promise<{ result: string } | null>;
}

const workerStore: QuizStore = {
  get(id) { return db().prepare('SELECT q.*,(SELECT organisation_id FROM organisation_quizzes WHERE quiz_id=q.id) organisation_id FROM quizzes q WHERE q.id=?').bind(id).first<QuizRow>(); },
  async owns(id, owner) { return Boolean(await db().prepare(`SELECT q.id FROM quizzes q WHERE q.id=? AND ${quizAccess('q')}`).bind(id,...quizAccessArgs(owner)).first()); },
  async list(owner, offset) {
    const filter = quizAccess('q');
    const bindings = quizAccessArgs(owner);
    return (await db().prepare(`WITH page AS (SELECT q.* FROM quizzes q WHERE ${filter} ORDER BY q.created DESC,q.id DESC LIMIT 26 OFFSET ?) SELECT q.*,(SELECT o.name FROM organisation_quizzes oq JOIN organisations o ON o.id=oq.organisation_id WHERE oq.quiz_id=q.id) organisation_name,(SELECT organisation_id FROM organisation_quizzes WHERE quiz_id=q.id) organisation_id,(SELECT COUNT(*) FROM attempts a WHERE a.quiz_id=q.id) submissions,(SELECT AVG(100.0*a.score/a.total) FROM attempts a WHERE a.quiz_id=q.id) average,COALESCE((SELECT published FROM public_quizzes p WHERE p.id=q.id),0) libraryPublished FROM page q ORDER BY q.created DESC,q.id DESC`).bind(...bindings, offset).all()).results;
  },
  async attempts(id, offset, owner) { return (await db().prepare(`SELECT a.id,a.student,a.score,a.total,a.created,a.result FROM attempts a JOIN quizzes q ON q.id=a.quiz_id WHERE a.quiz_id=? AND ${quizAccess('q')} AND (?=1 OR q.owner_id=?) ORDER BY a.created DESC,a.id DESC LIMIT 101 OFFSET ?`).bind(id,...quizAccessArgs(owner),owner.isAdmin?1:0,owner.id,offset).all()).results; },
  async create({ id, quiz, ownerId, created, organisationId }) {
    const values=[id,quiz.title,quiz.subject,quiz.description,JSON.stringify(quiz.questions),created,ownerId,quiz.timeLimitMinutes,quiz.theme||'secondary'];
    if(!organisationId){await db().prepare('INSERT INTO quizzes(id,title,subject,description,questions,created,owner_id,time_limit_minutes,theme) VALUES(?,?,?,?,?,?,?,?,?)').bind(...values).run();return true;}
    const results=await db().batch([db().prepare('INSERT INTO quizzes(id,title,subject,description,questions,created,owner_id,time_limit_minutes,theme) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM organisation_members WHERE organisation_id=? AND user_id=?)').bind(...values,organisationId,ownerId),db().prepare('INSERT INTO organisation_quizzes(quiz_id,organisation_id) SELECT ?,? WHERE EXISTS(SELECT 1 FROM quizzes WHERE id=?)').bind(id,organisationId,id)]);
    return Number(results[0]?.meta?.changes ?? (results[0] as unknown as {changes?:number})?.changes ?? 0)>0;
  },
  async setActive(id, active, owner) { await db().prepare(`UPDATE quizzes AS q SET active=? WHERE q.id=? AND ${quizAccess('q')}`).bind(active ? 1 : 0,id,...quizAccessArgs(owner)).run(); },
  async setTheme(id, theme, owner) { await db().prepare(`UPDATE quizzes AS q SET theme=? WHERE q.id=? AND ${quizAccess('q')}`).bind(theme,id,...quizAccessArgs(owner)).run(); },
  async remove(id, owner) {
    const guard=`EXISTS(SELECT 1 FROM quizzes q WHERE q.id=? AND ${quizAccess('q')})`;
    const args=[id,...quizAccessArgs(owner)];
    const results=await db().batch([db().prepare(`DELETE FROM attempts WHERE quiz_id=? AND ${guard}`).bind(id,...args),db().prepare(`DELETE FROM quiz_sessions WHERE quiz_id=? AND ${guard}`).bind(id,...args),db().prepare(`DELETE FROM public_quizzes WHERE id=? AND ${guard}`).bind(id,...args),db().prepare(`DELETE FROM quizzes AS q WHERE q.id=? AND ${quizAccess('q')}`).bind(id,...quizAccessArgs(owner)),db().prepare('DELETE FROM organisation_quizzes WHERE quiz_id=? AND NOT EXISTS(SELECT 1 FROM quizzes WHERE id=?)').bind(id,id)]);
    return Number(results[3]?.meta?.changes ?? (results[3] as unknown as {changes?:number})?.changes ?? 0)>0;
  },
  attempt(id, quizId) { return db().prepare('SELECT result FROM attempts WHERE id=? AND quiz_id=?').bind(id, quizId).first<{ result: string }>(); },
  async saveAttempt({ id, quizId, result }) {
    await db().prepare('INSERT OR IGNORE INTO attempts(id,quiz_id,student,score,total,result,created) VALUES(?,?,?,?,?,?,?)').bind(id, quizId, result.student, result.score, result.total, JSON.stringify(result), result.created).run();
    return workerStore.attempt(id, quizId);
  },
};
let mariaStore: Promise<QuizStore> | undefined;
export function quizStore(): Promise<QuizStore> {
  if ((env as any).QUIZMINT_RUNTIME !== 'namecheap') return Promise.resolve(workerStore);
  if (!mariaStore) mariaStore = Promise.all([import('../db/namecheap.mjs'), import('../db/namecheap-quizzes.mjs')])
    .then(async ([database, quizzes]) => quizzes.quizRepository(await database.namecheapDatabase()) as QuizStore)
    .catch(error => { mariaStore = undefined; throw error; });
  return mariaStore;
}
