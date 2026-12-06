// Uses a disposable local MariaDB server and creates two isolated schemas.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createConnection, createPool } from 'mysql2/promise';
import { databaseOptions } from '../db/namecheap.mjs';
import { setupSchema } from '../db/namecheap-schema.mjs';

if (process.env.DB_HOST !== '127.0.0.1') {
  throw new Error('Use a disposable MariaDB server on 127.0.0.1.');
}
const options = databaseOptions({
  ...process.env, DB_NAME: 'quizmint_migration_test',
});
const admin = await createConnection({ ...options, database: undefined });
try {
  for (const legacy of [false, true]) {
    const database = 'quizmint_migration_test_' + randomBytes(8).toString('hex');
    await admin.query('CREATE DATABASE ??', [database]);
    const pool = createPool({ ...options, database });
    try {
      if (legacy) {
        await setupSchema(pool, { apply: true });
        await pool.execute("INSERT INTO creator_users (id,email,password_hash,salt,created) VALUES ('keep','test@example.test','fixture','fixture','now')");
        const surveySql = await readFile(new URL('../migrations/mariadb/0002_surveys.sql', import.meta.url), 'utf8');
        for (const statement of surveySql.split(';').map(part => part.trim()).filter(Boolean)) {
          await pool.query(statement);
        }
        // Simulate a database where a previous operator applied part of the admin schema.
        await pool.query('ALTER TABLE creator_users ADD COLUMN suspended_at BIGINT NULL');
      }

      await assert.rejects(setupSchema(pool, { database: 'wrong', apply: true }), /does not match/);
      const expected = ['0002_surveys', '0003_admin_users'];
      const before = await setupSchema(pool, { database });
      assert.equal(before.state, legacy ? 'already-complete' : 'ready');
      assert.deepEqual(before.upgrades, expected);
      assert.deepEqual((await setupSchema(pool, { database, apply: true })).upgrades, expected);
      assert.deepEqual((await setupSchema(pool, { database, apply: true })).upgrades, []);
      const [journal] = await pool.execute('SELECT id,status FROM quizmint_schema_migrations ORDER BY id');
      assert.deepEqual(journal.map(row => [row.id, row.status]), ['0001_initial', ...expected].map(id => [id, 'complete']));
      const [creators] = await pool.execute('SELECT id,suspended_at,suspension_reason FROM creator_users');
      assert.deepEqual(creators, legacy ? [{ id: 'keep', suspended_at: null, suspension_reason: null }] : []);
      console.log(`${legacy ? 'Legacy upgrade' : 'Fresh setup'} verified on MariaDB.`);
    } finally {
      await pool.end();
      await admin.query('DROP DATABASE ??', [database]);
    }
  }
} finally {
  await admin.end();
}
