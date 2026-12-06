import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const migrationId = '0001_initial';
const journal = 'quizmint_schema_migrations';

export async function initialSchema() {
  const sql = await readFile(new URL('../migrations/mariadb/0001_initial.sql', import.meta.url), 'utf8');
  // This checked-in migration contains only CREATE TABLE statements, no routines/strings
  // containing semicolons. Never use this parser for arbitrary imported SQL.
  const statements = sql.replace(/^--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean);
  if (!statements.length || statements.some(s => !/^CREATE TABLE `[a-z_]+` \(/.test(s))) {
    throw new Error('Schema migration contains unsupported SQL.');
  }
  return {
    checksum: createHash('sha256').update(sql).digest('hex'), statements,
    tables: statements.map(s => /^CREATE TABLE `([a-z_]+)`/.exec(s)[1]),
  };
}

const upgrades = {
  '0002_surveys': {
    surveys: ['id', 'owner_id', 'survey', 'active', 'created', 'updated'],
    survey_responses: ['id', 'survey_id', 'identifier', 'answers', 'seen', 'created'],
  },
  '0003_admin_users': {
    creator_users: ['suspended_at', 'suspension_reason'],
    admin_audit_log: ['id', 'admin_id', 'target_user_id', 'action', 'detail', 'created'],
  },
};

async function migrateUpgrades(connection, apply) {
  const pending = [];
  for (const [id, required] of Object.entries(upgrades)) {
    const sql = await readFile(new URL(`../migrations/mariadb/${id}.sql`, import.meta.url), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const [[entry]] = await connection.execute(`SELECT checksum, status FROM \`${journal}\` WHERE id=?`, [id]);
    if (entry && entry.checksum !== checksum) throw new Error(`Migration checksum differs for ${id}.`);
    if (entry?.status === 'complete') {
      await verifyUpgrade(connection, id, required);
      continue;
    }
    pending.push(id);
    if (!apply) continue;

    // These upgrades are idempotent because MariaDB commits each DDL statement.
    if (!entry) await connection.execute(`INSERT INTO \`${journal}\` (id,checksum,status,created) VALUES(?,?,'applying',?)`, [id, checksum, Date.now()]);
    for (const statement of sql.split(';').map(part => part.trim()).filter(Boolean)) {
      await connection.query(statement);
    }
    await verifyUpgrade(connection, id, required);
    await connection.execute(`UPDATE \`${journal}\` SET status='complete' WHERE id=?`, [id]);
  }
  return pending;
}

async function verifyUpgrade(connection, id, required) {
  for (const [table, columns] of Object.entries(required)) {
    const [rows] = await connection.execute('SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?', [table]);
    const present = new Set(rows.map(row => row.name));
    if (columns.some(column => !present.has(column))) {
      throw new Error(`An expected column is missing from ${table}. Inspect before retrying.`);
    }
  }

  if (id === '0002_surveys') {
    for (const [table, column, parent, deleteRule] of [
      ['surveys', 'owner_id', 'creator_users', null],
      ['survey_responses', 'survey_id', 'surveys', 'CASCADE'],
    ]) {
      const [keys] = await connection.execute(
        'SELECT k.REFERENCED_TABLE_NAME AS parent, k.REFERENCED_COLUMN_NAME AS parent_column, r.DELETE_RULE AS delete_rule FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME=? AND k.COLUMN_NAME=?',
        [table, column],
      );
      if (!keys.some(key => key.parent === parent && key.parent_column === 'id' && (!deleteRule || key.delete_rule === deleteRule))) {
        throw new Error(`An expected foreign key is missing from ${table}. Inspect before retrying.`);
      }
    }
  }
}

export async function setupSchema(pool, { apply = false, database } = {}) {
  const schema = await initialSchema();
  const connection = await pool.getConnection();
  let locked = false;
  try {
    if (database !== undefined) {
      const [[selected]] = await connection.execute('SELECT DATABASE() AS name');
      if (!database || selected?.name !== database) throw new Error('The selected database does not match --database.');
    }
    // Per-database advisory lock serializes setup processes; no application data locks.
    const [lock] = await connection.execute("SELECT GET_LOCK(CONCAT('quizmint:', LEFT(SHA2(DATABASE(),256),40)), 10) AS acquired");
    locked = Number(lock[0]?.acquired) === 1;
    if (!locked) throw new Error('Another schema setup is running. Try again later.');
    const [rows] = await connection.execute('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()');
    const tables = rows.map(row => row.name);
    if (tables.includes(journal)) {
      const [entries] = await connection.execute(`SELECT checksum, status FROM \`${journal}\` WHERE id=?`, [migrationId]);
      const entry = entries[0];
      if (!entry || entry.status !== 'complete') throw new Error('An incomplete setup exists. Stop and inspect it before retrying; no tables were removed.');
      if (entry.checksum !== schema.checksum) throw new Error('Migration checksum differs. Stop and inspect the deployed migration.');
      if (schema.tables.some(table => !tables.includes(table))) throw new Error('An expected table is missing. Stop and inspect the database.');
      return { state: 'already-complete', tables: schema.tables.length, ...(database && { upgrades: await migrateUpgrades(connection, apply) }) };
    }
    if (tables.length) throw new Error('Database is not empty. Setup refused to protect existing data.');
    if (!apply) return { state: 'ready', tables: schema.tables.length, ...(database && { upgrades: Object.keys(upgrades) }) };

    // MariaDB DDL commits implicitly. Journal before creating tables, fail closed on
    // partial setup, and never claim this work can be rolled back as a transaction.
    await connection.query(`CREATE TABLE \`${journal}\` (id VARCHAR(64) PRIMARY KEY, checksum CHAR(64) NOT NULL, status VARCHAR(16) NOT NULL, created BIGINT NOT NULL) ENGINE=InnoDB`);
    await connection.execute(`INSERT INTO \`${journal}\` (id,checksum,status,created) VALUES(?,?,'applying',?)`, [migrationId, schema.checksum, Date.now()]);
    for (const statement of schema.statements) await connection.query(statement);
    await connection.execute(`UPDATE \`${journal}\` SET status='complete' WHERE id=?`, [migrationId]);
    return { state: 'created', tables: schema.tables.length, ...(database && { upgrades: await migrateUpgrades(connection, apply) }) };
  } finally {
    let reusable = true;
    if (locked) {
      try { await connection.execute("SELECT RELEASE_LOCK(CONCAT('quizmint:', LEFT(SHA2(DATABASE(),256),40)))"); }
      catch { connection.destroy(); reusable = false; }
    }
    if (reusable) connection.release();
  }
}
