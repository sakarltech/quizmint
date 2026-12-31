import Login from './login-form';
import { googleSettings } from '../../lib/google-signin';

const googleMessages: Record<string, string> = {
  'email-in-use': 'An account already uses this email. Sign in with your password, then connect Google in your profile.',
  expired: 'Your Google sign-in expired. Please try again.',
  failed: 'Google sign-in could not complete. Please try again.',
  unavailable: 'This account cannot sign in.',
};

export default async function Page({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const { google } = await searchParams;
  const notice = google && Object.hasOwn(googleMessages, google) ? googleMessages[google] : undefined;
  return <Login googleEnabled={Boolean(googleSettings())} googleNotice={notice}/>;
}
