// The legacy command always applied changes to DB_NAME.
process.argv.push('--database=' + (process.env.DB_NAME || ''), '--apply');
await import('./setup-namecheap-db.mjs');
