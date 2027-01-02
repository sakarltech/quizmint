import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {namecheapDatabase,closeNamecheapDatabase} from '../db/namecheap.mjs';

const tables={enterprise_subscriptions:['organisation_id','owner_user_id','stripe_customer_id','stripe_subscription_id','stripe_price_id','seat_limit','status','paid_until','updated'],enterprise_teacher_seats:['organisation_id','user_id','assigned']};
try {
 const args=process.argv.slice(2),expected=args.find(a=>a.startsWith('--database='))?.slice(11),apply=args.includes('--apply');
 if(!expected||new Set(args).size!==args.length||args.length!==(apply?2:1))throw Error('Usage: node scripts/migrate-namecheap-enterprise.mjs --database=YOUR_DATABASE [--apply]');
 const connection=await (await namecheapDatabase()).getConnection();
 const lock='quizmint-ent:'+createHash('sha256').update(expected).digest('hex').slice(0,32);let acquired=false;
 try {
  const [[selected]]=await connection.execute('SELECT DATABASE() AS name');
  if(selected.name!==expected||process.env.DB_NAME!==expected)throw Error('Selected database does not match --database.');
  const [[lease]]=await connection.execute('SELECT GET_LOCK(?, 10) AS acquired',[lock]);acquired=Number(lease.acquired)===1;if(!acquired)throw Error('Could not acquire migration lock.');
  const [parents]=await connection.execute("SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('organisations','organisation_members','creator_users') AND ENGINE='InnoDB'");
  if(parents.length!==3)throw Error('Required organisation or account tables are missing.');
  async function check(table,columns){const [found]=await connection.execute('SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY ORDINAL_POSITION',[table]);if(!found.length)return false;if(found.map(row=>row.name).join(',')!==columns.join(','))throw Error('Unexpected schema for '+table);return true;}
  const present=[];for(const [table,columns] of Object.entries(tables))if(await check(table,columns))present.push(table);
  if(apply){const sql=await readFile(new URL('../migrations/mariadb/0006_enterprise_billing.sql',import.meta.url),'utf8');for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean))await connection.execute(statement);for(const [table,columns] of Object.entries(tables))if(!await check(table,columns))throw Error('Missing table '+table);console.log('Enterprise schema columns verified.');}
  else console.log('Preview only. Existing enterprise tables: '+(present.join(', ')||'none')+'.');
 } finally {try{if(acquired)await connection.execute('SELECT RELEASE_LOCK(?)',[lock]);}finally{connection.release();}}
} catch(error){console.error('Enterprise migration failed: '+(error?.code||error.message));process.exitCode=1;} finally {await closeNamecheapDatabase();}
