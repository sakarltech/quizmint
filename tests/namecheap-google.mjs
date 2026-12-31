import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { googleAccount } from '../db/namecheap-google.mjs';

test('Google sign-in creates an account, requires explicit linking and respects suspensions', async () => {
  const sql = new DatabaseSync(':memory:');
  try {
    sql.exec(`
      CREATE TABLE creator_users (id TEXT PRIMARY KEY, email TEXT UNIQUE, password_hash TEXT, salt TEXT, created TEXT, suspended_at INTEGER);
      CREATE TABLE creator_google_identities (google_subject TEXT PRIMARY KEY, user_id TEXT UNIQUE);
      CREATE TABLE creator_sessions (token_hash TEXT PRIMARY KEY, user_id TEXT, expires INTEGER);
      INSERT INTO creator_users (id,email,password_hash) VALUES ('existing','existing@example.com','existing-password-hash');
    `);
    const pool = {
      getConnection: async () => ({
        beginTransaction: async () => sql.exec('BEGIN'),
        commit: async () => sql.exec('COMMIT'),
        rollback: async () => sql.exec('ROLLBACK'),
        release() {},
        async execute(query, params) {
          const statement = sql.prepare(query.replace(/ FOR UPDATE$/, ''));
          try {
            return [query.startsWith('SELECT') ? statement.all(...params) : statement.run(...params)];
          } catch (error) {
            if (String(error.message).includes('UNIQUE constraint failed')) error.code = 'ER_DUP_ENTRY';
            throw error;
          }
        },
      }),
    };
    const existing = { subject: 'sub-a', email: 'existing@example.com', tokenHash: 'token-a' };
    assert.equal(await googleAccount(pool, existing), 'email-in-use');
    assert.equal(await googleAccount(pool, { ...existing, linkUserId: 'wrong' }), 'link-failed');
    assert.equal(await googleAccount(pool, { ...existing, linkUserId: 'existing' }), 'linked');
    assert.equal(await googleAccount(pool, { ...existing, linkUserId: 'existing' }), 'linked');
    assert.equal(await googleAccount(pool, { ...existing, email: 'changed@example.com' }), 'signed-in');
    assert.equal(sql.prepare("SELECT password_hash FROM creator_users WHERE id='existing'").get().password_hash, 'existing-password-hash');
    sql.exec("UPDATE creator_users SET suspended_at=1 WHERE id='existing'");
    assert.equal(await googleAccount(pool, { ...existing, tokenHash: 'token-b' }), 'unavailable');
    const fresh = { subject: 'sub-b', email: 'fresh@example.com', tokenHash: 'token-c' };
    assert.equal(await googleAccount(pool, fresh), 'created');
    assert.equal(await googleAccount(pool, { ...fresh, tokenHash: 'token-d' }), 'signed-in');
    assert.equal(sql.prepare('SELECT COUNT(*) AS count FROM creator_users').get().count, 2);
    assert.equal(sql.prepare('SELECT COUNT(*) AS count FROM creator_sessions').get().count, 3);
  } finally {
    sql.close();
  }
});
