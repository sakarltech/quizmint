'use client';
import {useState} from 'react';
import Brand from '../../../components/brand';
export default function AcceptInvitation(){
 const [error,setError]=useState(''),[done,setDone]=useState(false),[busy,setBusy]=useState(false);
 async function accept(){setBusy(true);setError('');try{const token=window.location.hash.slice(1);if(!/^[a-f0-9]{64}$/.test(token))throw Error('This invitation link is invalid. Ask your organisation admin for another.');const r=await fetch('/api/organisations/invitations/accept',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});const body=await r.json() as {error?:string};if(!r.ok)throw Error(body.error||'Unable to accept this invitation.');window.history.replaceState(null,'',window.location.pathname);setDone(true);}catch(e){setError(e instanceof Error?e.message:'Unable to accept this invitation.');}finally{setBusy(false);}}
 return <><header className="header"><Brand/></header><main className="student-shell"><section className="start-card"><h1>Join your organisation</h1>{done?<><p>You have joined the organisation.</p><a className="btn" href="/organisations">Open organisation</a></>:<><p>Sign in to the QuizMint account with the email address that received the invitation. Then return to this link to join.</p>{error&&<p className="alert" role="alert">{error}</p>}<button className="btn" disabled={busy} onClick={accept}>{busy?'Joining…':'Accept invitation'}</button><p><a href="/login" target="_blank" rel="noreferrer">Sign in or create an account in a new tab</a></p></>}</section></main></>;
}
