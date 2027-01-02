import { NextRequest, NextResponse } from 'next/server';
import * as oidc from 'openid-client';
import {isAdminCreator} from '../../../../../lib/server';
import { creator, digest, emailAddress, SESSION_COOKIE } from '../../../../../lib/accounts';
import {handoverKind} from '../../../../../lib/organisation-handover';
import { safeReturnTo } from '../../../../../lib/return-to';
import { googleClient, googleCookieOptions, googleFlowCookie, googleSettings } from '../../../../../lib/google-signin';
import { namecheapDatabase } from '../../../../../db/namecheap.mjs';
import { googleAccount } from '../../../../../db/namecheap-google.mjs';

export async function GET(request: NextRequest) {
  const settings = googleSettings();
  if (!settings) return new Response('Google sign-in is unavailable.', { status: 404 });

  function finish(path: string) {
    const result = NextResponse.redirect(new URL(path, settings!.origin), 303);
    result.headers.set('Cache-Control', 'no-store');
    result.cookies.set(googleFlowCookie, '', { ...googleCookieOptions, maxAge: 0 });
    return result;
  }

  let linking = false;
  let continuation = '';
  let returnTo: string | null = null;
  function loginFailure(reason:string){return '/login?google='+reason+(continuation?'&next='+continuation:'')+(returnTo?'&returnTo='+encodeURIComponent(returnTo):'');}
  try {
    const flow = JSON.parse(request.cookies.get(googleFlowCookie)?.value || 'null');
    if (!flow || !flow.verifier || !flow.state || !flow.nonce || !(flow.expires > Date.now())) {
      return finish('/login?google=expired');
    }
    linking = Boolean(flow.linkUserId);
    continuation = !linking&&(handoverKind(flow.next)||flow.next==='pricing')?flow.next:'';
    returnTo = linking ? null : safeReturnTo(flow.returnTo);
    if (linking && (await creator(request.headers.get('cookie')))?.id !== flow.linkUserId) {
      return finish('/login?google=expired');
    }
    if (request.nextUrl.searchParams.get('state') === flow.state && request.nextUrl.searchParams.get('error') === 'access_denied') {
      return finish(linking ? '/profile?google=cancelled' : loginFailure('cancelled'));
    }

    const callback = new URL(settings.redirectUri);
    callback.search = request.nextUrl.search;
    const tokens = await oidc.authorizationCodeGrant(await googleClient(settings), callback, {
      pkceCodeVerifier: flow.verifier,
      expectedState: flow.state,
      expectedNonce: flow.nonce,
      idTokenExpected: true,
    });
    const identity = tokens.claims();
    if (!identity || identity.email_verified !== true || !/^[\x21-\x7e]{1,255}$/.test(identity.sub)) {
      return finish(linking ? '/profile?google=failed' : loginFailure('failed'));
    }

    const token = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
    const outcome = await googleAccount(await namecheapDatabase(), {
      subject: identity.sub,
      email: emailAddress(identity.email),
      linkUserId: flow.linkUserId,
      tokenHash: await digest(token),
    });
    if (outcome === 'linked') return finish('/profile?google=linked');
    if (outcome === 'link-failed') return finish('/profile?google=link-failed');
    if (outcome !== 'created' && outcome !== 'signed-in') return finish(loginFailure(outcome));

    const signedInUser = await creator(SESSION_COOKIE+'='+token);
    const result = finish(returnTo ?? (signedInUser && isAdminCreator(signedInUser.id) ? '/admin' : continuation==='pricing' ? '/pricing' : continuation ? '/login?resume='+continuation : outcome === 'created' ? '/profile?welcome=1' : '/teacher'));
    result.cookies.set(SESSION_COOKIE, token, { ...googleCookieOptions, maxAge: 604800 });
    return result;
  } catch {
    console.error('Google sign-in could not complete.');
    return finish(linking ? '/profile?google=failed' : loginFailure('failed'));
  }
}
