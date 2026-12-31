import { readFile } from 'node:fs/promises';
import { namecheapDatabase, closeNamecheapDatabase } from '../db/namecheap.mjs';

try {
  const [target, apply, extra] = process.argv.slice(2);
  if (!target?.startsWith('--database=') || !process.env.DB_NAME || target.slice(11) !== process.env.DB_NAME || (apply && apply !== '--apply') || extra) {
    throw new Error('Usage: npm run db:migrate:google:namecheap -- --database=DB_NAME [--apply]');
  }

  const pool = await namecheapDatabase();
  const [[selected]] = await pool.execute('SELECT DATABASE() AS name');
  if (selected.name !== process.env.DB_NAME) throw new Error('The selected database differs from DB_NAME.');
  const [[base]] = await pool.execute("SELECT COUNT(*) AS present FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('creator_users','creator_sessions') AND ENGINE='InnoDB'");
  if (Number(base.present) !== 2) throw new Error('QuizMint account tables are missing.');

  if (apply) {
    const sql = await readFile(new URL('../migrations/mariadb/0004_google_identities.sql', import.meta.url), 'utf8');
    await pool.query(sql);
  }

  const [columns] = await pool.execute("SELECT COLUMN_NAME AS name, COLUMN_KEY AS key_type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='creator_google_identities' ORDER BY ORDINAL_POSITION");
  if (!columns.length && !apply) {
    console.log('Google sign-in migration is pending. Run again with --apply.');
  } else {
    const [[fk]] = await pool.execute("SELECT COUNT(*) AS present FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='creator_google_identities' AND COLUMN_NAME='user_id' AND REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='creator_users' AND REFERENCED_COLUMN_NAME='id'");
    if (columns.map(row => row.name + ':' + row.key_type).join(',') !== 'google_subject:PRI,user_id:UNI' || Number(fk.present) !== 1) {
      throw new Error('The Google identity table has an unexpected schema.');
    }
    console.log('Google sign-in schema verified on ' + selected.name + '.');
  }
} catch (error) {
  console.error(error.code ? 'Google migration failed: ' + error.code : error.message);
  process.exitCode = 1;
} finally {
  await closeNamecheapDatabase();
}
