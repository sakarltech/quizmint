import { namecheapDatabase, closeNamecheapDatabase } from '../db/namecheap.mjs';
import { setupSchema } from '../db/namecheap-schema.mjs';

try {
  const args = process.argv.slice(2);
  const database = args.find(arg => arg.startsWith('--database='))?.slice('--database='.length);
  const apply = args.includes('--apply');
  if (!database || args.length !== (apply ? 2 : 1) || database !== process.env.DB_NAME) {
    throw new Error('Usage: pnpm db:setup:namecheap --database=YOUR_DB_NAME [--apply]. The database must match DB_NAME.');
  }
  const result = await setupSchema(await namecheapDatabase(), { apply, database });
  if (result.state === 'ready') console.log('Empty database. Pending: 0001_initial.');
  if (result.state === 'created') console.log('Installed 0001_initial.');
  console.log(result.upgrades.length
    ? `${apply ? 'Applied and verified' : 'Pending'}: ${result.upgrades.join(', ')}.`
    : 'All migrations verified. No schema changes needed.');
  if (!apply) console.log('Preview only. No schema changes made.');
} catch (error) {
  const code = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : null;
  if (code) console.error(`Schema migration failed (${code}). Inspect the database before retrying.`);
  else if (/^(Database is not empty|Another schema|An incomplete|Migration checksum|An expected|Schema migration|The selected database|Usage:|Set DB_|Invalid DB_|DB_CONNECTION_LIMIT)/.test(error?.message || '')) console.error(error.message);
  else console.error('Schema migration failed. Inspect the database before retrying.');
  process.exitCode = 1;
} finally {
  await closeNamecheapDatabase();
}
