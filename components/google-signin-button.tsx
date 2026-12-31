'use client';

import { useState } from 'react';

export default function GoogleSignInButton({ link = false }: { link?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function start() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/google/start' + (link ? '?mode=link' : ''), { method: 'POST' });
      const data = await response.json() as { url?: string; error?: string };
      if (!response.ok || !data.url) throw new Error(data.error || "Google sign-in could not start.");
      window.location.assign(data.url);
    } catch (error) {
      setError(error instanceof Error && error.message ? error.message : 'Google sign-in could not start.');
      setBusy(false);
    }
  }

  return <>
    <button className="btn outline" type="button" disabled={busy} onClick={start}>
      {link ? 'Connect Google' : 'Continue with Google'}
    </button>
    {error && <p className="alert" role="alert">{error}</p>}
  </>;
}
