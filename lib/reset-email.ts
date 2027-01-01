import {accountStore} from './account-store';
import {smtpEnabled,smtpMailer} from './mail/smtp.mjs';
import {applicationOrigin,securityTemplate} from './mail/security-template.mjs';
import {env} from 'cloudflare:workers';
import {db} from './server';
import {digest} from './accounts';
export function emailOrigin(){return applicationOrigin(env,(env as any).QUIZMINT_RUNTIME==='namecheap');}
export function resetEmailEnabled(){try{emailOrigin();}catch{return false;}const config=env as any;if(config.QUIZMINT_RUNTIME==='namecheap')return smtpEnabled(config);return !!config.RESEND_API_KEY&&typeof config.EMAIL_FROM==='string'&&/^[^\r\n]+@[^\r\n]+$/.test(config.EMAIL_FROM);}
async function sendAccountEmail(to:string,subject:string,text:string,id:string,category:'password'|'organisation'|'assignment',actionUrl?:string){
 if(!resetEmailEnabled())throw Error('Email service unavailable.');
 const config=env as any,day=Math.floor(Date.now()/86400000),key=await digest(category==='password'?'password-email-global':category==='organisation'?'organisation-email-global':'assignment-email-global');
 const configured=Number(config.PASSWORD_RESET_DAILY_EMAIL_LIMIT);const limit=category==='password'&&Number.isInteger(configured)&&configured>0?Math.min(configured,100000):category==='assignment'?1000:100;
 if(config.QUIZMINT_RUNTIME==='namecheap'){
  if(!await (await accountStore()).admit({keyHash:key,limit,windowMs:86400000}))throw Error('Email daily limit reached.');
  const mailer=await smtpMailer(config);
  await mailer.send({to,subject,text,id,html:securityTemplate(subject,text,emailOrigin(),actionUrl)});
  return;
 }
 const admitted=await db().prepare('INSERT INTO auth_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET window=excluded.window,count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END WHERE window!=excluded.window OR count<? RETURNING count').bind(key,day,limit).first();
 if(!admitted)throw Error('Email daily limit reached.');
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+config.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':id},signal:AbortSignal.timeout(15000),body:JSON.stringify({from:config.EMAIL_FROM,to:[to],subject,text})});
 if(!r.ok)throw Error('Email could not be delivered.');
}
export function sendResetEmail(to:string,subject:string,text:string,id:string){return sendAccountEmail(to,subject,text,id,'password');}
export function sendOrganisationInvitation(to:string,text:string,id:string,actionUrl:string){return sendAccountEmail(to,'Your QuizMint organisation invitation',text,id,'organisation',actionUrl);}

export function sendAssignmentEmail(to:string,text:string,id:string,actionUrl:string){return sendAccountEmail(to,'Your QuizMint assignment',text,id,'assignment',actionUrl);}
