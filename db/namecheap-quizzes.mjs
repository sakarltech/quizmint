import { transaction } from './namecheap.mjs';
import {quizAccess,quizAccessArgs} from '../lib/quiz-access.mjs';

export function quizRepository(pool) {
  return {
    async get(id) {
      const [rows] = await pool.execute('SELECT q.*,(SELECT organisation_id FROM organisation_quizzes WHERE quiz_id=q.id) organisation_id FROM quizzes q WHERE q.id=?', [id]);
      return rows[0] ?? null;
    },
    async owns(id, owner) {
      const [rows] = await pool.execute(`SELECT q.id FROM quizzes q WHERE q.id=? AND ${quizAccess('q')}`, [id,...quizAccessArgs(owner)]);
      return rows.length > 0;
    },
    async list(owner, offset) {
      const filter = quizAccess('q');
      const bindings = quizAccessArgs(owner);
      const [rows] = await pool.execute(`WITH page AS (SELECT q.* FROM quizzes q WHERE ${filter} ORDER BY q.created DESC,q.id DESC LIMIT 26 OFFSET ?) SELECT q.*,(SELECT o.name FROM organisation_quizzes oq JOIN organisations o ON o.id=oq.organisation_id WHERE oq.quiz_id=q.id) organisation_name,(SELECT organisation_id FROM organisation_quizzes WHERE quiz_id=q.id) organisation_id,(SELECT COUNT(*) FROM attempts a WHERE a.quiz_id=q.id) submissions,(SELECT AVG(100.0*a.score/a.total) FROM attempts a WHERE a.quiz_id=q.id) average,COALESCE((SELECT published FROM public_quizzes p WHERE p.id=q.id),0) libraryPublished FROM page q ORDER BY q.created DESC,q.id DESC`, [...bindings, offset]);
      // MySQL DECIMAL aggregate values may arrive as strings; preserve API numbers.
      return rows.map(row => ({ ...row, submissions: Number(row.submissions), average: row.average === null ? null : Number(row.average) }));
    },
    async attempts(id, offset, owner) {
      const [rows] = await pool.execute(`SELECT a.id,a.student,a.score,a.total,a.created,a.result FROM attempts a JOIN quizzes q ON q.id=a.quiz_id WHERE a.quiz_id=? AND ${quizAccess('q')} AND (?=1 OR q.owner_id=?) ORDER BY a.created DESC,a.id DESC LIMIT 101 OFFSET ?`, [id,...quizAccessArgs(owner),owner.isAdmin?1:0,owner.id,offset]);
      return rows;
    },
    async create({ id, quiz, ownerId, created, organisationId }) {
      const values=[id,quiz.title,quiz.subject,quiz.description,JSON.stringify(quiz.questions),created,ownerId,quiz.timeLimitMinutes,quiz.theme||'secondary'];
      if(!organisationId){await pool.execute('INSERT INTO quizzes(id,title,subject,description,questions,created,owner_id,time_limit_minutes,theme) VALUES(?,?,?,?,?,?,?,?,?)',values);return true;}
      return transaction(pool,async connection=>{const [org]=await connection.execute('SELECT id FROM organisations WHERE id=? FOR UPDATE',[organisationId]);if(!org.length)return false;const [members]=await connection.execute('SELECT user_id FROM organisation_members WHERE organisation_id=? AND user_id=? FOR UPDATE',[organisationId,ownerId]);if(!members.length)return false;await connection.execute('INSERT INTO quizzes(id,title,subject,description,questions,created,owner_id,time_limit_minutes,theme) VALUES(?,?,?,?,?,?,?,?,?)',values);await connection.execute('INSERT INTO organisation_quizzes(quiz_id,organisation_id) VALUES(?,?)',[id,organisationId]);return true;});
    },
    async setTheme(id, theme, owner) {
      await pool.execute(`UPDATE quizzes q SET theme=? WHERE q.id=? AND ${quizAccess('q')}`, [theme,id,...quizAccessArgs(owner)]);
    },
    async setActive(id, active, owner) {
      await pool.execute(`UPDATE quizzes q SET active=? WHERE q.id=? AND ${quizAccess('q')}`, [active ? 1 : 0,id,...quizAccessArgs(owner)]);
    },
    async remove(id, owner) {
      return transaction(pool, async connection => {
        const [org]=await connection.execute('SELECT organisation_id FROM organisation_quizzes WHERE quiz_id=?',[id]);
        if(org.length)await connection.execute('SELECT id FROM organisations WHERE id=? FOR UPDATE',[org[0].organisation_id]);
        const [rows] = await connection.execute(`SELECT q.id FROM quizzes q WHERE q.id=? AND ${quizAccess('q')} FOR UPDATE`, [id,...quizAccessArgs(owner)]);
        if (!rows.length) return false;
        for (const table of ['attempts', 'quiz_sessions']) await connection.execute(`DELETE FROM ${table} WHERE quiz_id=?`, [id]);
        await connection.execute('DELETE FROM public_quizzes WHERE id=?', [id]);
        await connection.execute('DELETE FROM organisation_quizzes WHERE quiz_id=?',[id]);
        await connection.execute('DELETE FROM quizzes WHERE id=?', [id]);
        return true;
      });
    },
    async attempt(id, quizId) {
      const [rows] = await pool.execute('SELECT result FROM attempts WHERE id=? AND quiz_id=?', [id, quizId]);
      return rows[0] ?? null;
    },
    async saveAttempt({ id, quizId, result }) {
      return transaction(pool, async connection => {
        // Serialize against closing/deleting the quiz and concurrent submissions.
        const [quizzes] = await connection.execute('SELECT id FROM quizzes WHERE id=? AND active=1 AND time_limit_minutes=0 FOR UPDATE', [quizId]);
        if (!quizzes.length) return null;
        // Ignore only a duplicate identifier; unlike INSERT IGNORE this does not
        // suppress invalid data, truncation or foreign-key failures.
        await connection.execute('INSERT INTO attempts(id,quiz_id,student,score,total,result,created) VALUES(?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=id', [id, quizId, result.student, result.score, result.total, JSON.stringify(result), result.created]);
        const [rows] = await connection.execute('SELECT result FROM attempts WHERE id=? AND quiz_id=?', [id, quizId]);
        return rows[0] ?? null;
      });
    },
  };
}
