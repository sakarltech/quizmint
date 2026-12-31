import { NextResponse } from 'next/server';
import * as oidc from 'openid-client';
import { creator, throttle } from '../../../../../lib/accounts';
import { clientIp, response, sameOrigin } from '../../../../../lib/server';
import { googleClient, googleCookieOptions, googleFlowCookie, googleSettings } from '../../../../../lib/google-signin';

export async function POST(request: Request) {
  const settings = googleSettings();
  if (!settings) return response({ error: 'Google sign-in is unavailable.' }, 404);
  if (!sameOrigin(request)) return response({ error: 'Invalid origin.' }, 403);

  try {
    if (!await throttle('google-signin:' + clientIp(request), 60)) {
      return response({ error: 'Too many attempts. Try again later.' }, 429);
    }
    const linking = new URL(request.url).searchParams.get('mode') === 'link';
    const user = linking ? await creator(request.headers.get('cookie')) : null;
    if (linking && !user) return response({ error: 'Sign in before connecting Google.' }, 401);

    const config = await googleClient(settings);
    const verifier = oidc.randomPKCECodeVerifier();
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    const url = oidc.buildAuthorizationUrl(config, {
      redirect_uri: settings.redirectUri,
      scope: 'openid email',
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: 'S256',
      state,
      nonce,
      prompt: 'select_account',
    });
    const result = NextResponse.json({ url: url.href }, { headers: { 'Cache-Control': 'no-store' } });
    result.cookies.set(googleFlowCookie, JSON.stringify({
      verifier, state, nonce, linkUserId: user?.id, expires: Date.now() + 600000,
    }), { ...googleCookieOptions, maxAge: 600 });
    return result;
  } catch {
    console.error('Google sign-in could not start.');
    return response({ error: 'Google sign-in could not start. Please try again.' }, 502);
  }
}
