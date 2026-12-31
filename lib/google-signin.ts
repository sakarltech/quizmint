import { env } from 'cloudflare:workers';
import * as oidc from 'openid-client';

export const googleFlowCookie = '__Host-qm-google-flow';
export const googleCookieOptions = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/' };
const callbackPath = '/api/auth/google/callback';

export function googleSettings() {
  const { QUIZMINT_RUNTIME, APP_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = env as any;
  if (QUIZMINT_RUNTIME !== 'namecheap' || !GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !APP_URL) return null;
  const origin = new URL(APP_URL).origin;
  if (!origin.startsWith('https://')) return null;
  return { origin, redirectUri: origin + callbackPath, clientId: GOOGLE_CLIENT_ID as string, secret: GOOGLE_CLIENT_SECRET as string };
}

let configuration: Promise<oidc.Configuration> | undefined;
export function googleClient(settings: NonNullable<ReturnType<typeof googleSettings>>) {
  configuration ??= oidc.discovery(new URL('https://accounts.google.com'), settings.clientId, settings.secret, undefined, { execute: [oidc.enableNonRepudiationChecks] })
    .catch(error => { configuration = undefined; throw error; });
  return configuration;
}
