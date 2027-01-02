'use client';

import { useState } from 'react';
import {handoverKind} from '../lib/organisation-handover';
import {safeReturnTo} from '../lib/return-to';

export default function GoogleSignInButton({ link = false, compact = false, returnTo }: { link?: boolean; compact?: boolean; returnTo?: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function start() {
    setBusy(true);
    setError('');
    try {
      const params=new URLSearchParams(window.location.search),next=params.get('next'),destination=safeReturnTo(returnTo??params.get('returnTo'));
      const query=link?'?mode=link':(handoverKind(next)||next==='pricing'||destination)?'?'+new URLSearchParams({...(handoverKind(next)||next==='pricing'?{next:next!}:{}),...(destination?{returnTo:destination}:{})}):'';
      const response = await fetch('/api/auth/google/start' + query, { method: 'POST' });
      const data = await response.json() as { url?: string; error?: string };
      if (!response.ok || !data.url) throw new Error(data.error || "Google sign-in could not start.");
      window.location.assign(data.url);
    } catch (error) {
      setError(error instanceof Error && error.message ? error.message : 'Google sign-in could not start.');
      setBusy(false);
    }
  }

  return <>
    <button className={'btn outline google-signin' + (compact ? ' small' : '')} type="button" disabled={busy} onClick={start}>
      <svg className="google-signin-icon" width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.66-.35-3.93H24v7.44h11a9.4 9.4 0 0 1-4.08 6.17v5.13h6.61c3.87-3.56 6.08-8.8 6.08-14.81Z"/>
        <path fill="#34A853" d="M24 44c5.51 0 10.13-1.83 13.5-4.73l-6.61-5.13c-1.83 1.23-4.17 1.96-6.89 1.96-5.33 0-9.85-3.6-11.47-8.45H5.72v5.29A20 20 0 0 0 24 44Z"/>
        <path fill="#FBBC05" d="M12.53 27.65a12 12 0 0 1 0-7.3v-5.29H5.72a20 20 0 0 0 0 17.88l6.81-5.29Z"/>
        <path fill="#EA4335" d="M24 11.9c3 0 5.69 1.03 7.82 3.06l5.86-5.86C34.12 5.79 29.5 4 24 4A20 20 0 0 0 5.72 15.06l6.81 5.29C14.15 15.5 18.67 11.9 24 11.9Z"/>
      </svg>
      {link ? 'Connect Google' : 'Continue with Google'}
    </button>
    {error && <p className="alert google-signin-error" role="alert">{error}</p>}
  </>;
}
