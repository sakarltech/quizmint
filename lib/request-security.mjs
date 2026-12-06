/** Validate browser-origin evidence for state-changing application requests. */
export function sameOrigin(req, trustedOrigin) {
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const expected = trustedOrigin ? new URL(trustedOrigin).origin : new URL(req.url).origin;
  const origin = req.headers.get('origin');
  if (origin !== null) return origin === expected;
  const referer = req.headers.get('referer');
  if (!referer) return false;
  try { return new URL(referer).origin === expected; } catch { return false; }
}

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

export function securityHeaders({ development = false, https = false } = {}) {
  return {
    ...(!development && { 'Content-Security-Policy': contentSecurityPolicy }),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    ...(https && { 'Strict-Transport-Security': 'max-age=31536000' }),
  };
}

/** Preserve response-specific policies, such as the stricter image CSP. */
export function secureResponse(request, response, development = false) {
  // Cloudflare WebSocket upgrade responses carry a socket outside the body.
  if (response.status === 101) return response;
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(securityHeaders({ development, https: new URL(request.url).protocol === 'https:' }))) {
    if (name !== 'Content-Security-Policy' || !headers.has(name)) headers.set(name, value);
  }
  return new Response(response.body, {status: response.status, statusText: response.statusText, headers});
}
