import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { creator } from '../../lib/accounts';
import { googleSettings } from '../../lib/google-signin';
import GoogleSignInButton from '../../components/google-signin-button';
import ProfileEditor from './profile-editor';

export const dynamic = 'force-dynamic';

const messages: Record<string, string> = {
  linked: 'Your Google account is connected.',
  'link-failed': 'Use a Google account with the same email as your QuizMint account. Each account can have one Google connection.',
  failed: 'Google could not connect. Please try again.',
};

export default async function Page({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  if (!await creator((await headers()).get('cookie'))) redirect('/login');
  const { google } = await searchParams;
  const message = google && Object.hasOwn(messages, google) ? messages[google] : undefined;
  return <>
    <ProfileEditor/>
    {googleSettings() && (
      <section className="student-shell">
        <div className="start-card">
          <h2>Google sign-in</h2>
          {message && <p role="status">{message}</p>}
          <GoogleSignInButton link/>
        </div>
      </section>
    )}
  </>;
}
