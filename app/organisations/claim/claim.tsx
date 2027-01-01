'use client';
import {useState} from 'react';
import Brand from '../../../components/brand';
export default function Claim(){
 const [error,setError]=useState(''),[done,setDone]=useState(false),[busy,setBusy]=useState(false);
 async function claim(){setBusy(true);setError('');try{const token=window.location.hash.slice(1);if(!/^[a-f0-9]{64}$/.test(token))throw Error('This claim link is invalid. Ask QuizMint for a new link.');const r=await fetch('/api/organisations/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});const body=await r.json() as {error?:string};if(!r.ok)throw Error(body.error||'Unable to claim this organisation.');window.history.replaceState(null,'',window.location.pathname);setDone(true);}catch(e){setError(e instanceof Error?e.message:'Unable to claim this organisation.');}finally{setBusy(false);}}
 return <><header className="header"><Brand/></header><main className="student-shell"><section className="start-card"><h1>Claim your organisation</h1>{done?<><p>Your organisation is ready.</p><a className="btn" href="/organisations">Open organisation</a></>:<><p>Sign in to the creator account for the email address you gave QuizMint. Then return to this link to claim ownership.</p>{error&&<p className="alert" role="alert">{error}</p>}<button className="btn" disabled={busy} onClick={claim}>{busy?'Claiming…':'Claim organisation'}</button><p><a href="/login" target="_blank" rel="noreferrer">Sign in or create an account in a new tab</a></p></>}</section></main></>;
}
