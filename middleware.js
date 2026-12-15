// The sign-in. The host (Vercel) runs this before it sends any file,
// so nobody sees the tool without the shared username and password.
//
// The username and password are NOT written here. They live in the host's
// settings as SITE_USER and SITE_PASSWORD. If either one is missing, the
// tool stays open with no sign-in, so a fresh copy works straight away.

// Check every address on the site.
export const config = { matcher: '/:path*' };

// Tells the host "carry on and send the file".
const carryOn = () => new Response(null, { headers: { 'x-middleware-next': '1' } });

// Compares two pieces of text without stopping early at the first
// difference, so the time it takes gives no hint about the password.
function same(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return diff === 0;
}

export default function middleware(request) {
  const user = process.env.SITE_USER;
  const password = process.env.SITE_PASSWORD;
  if (!user || !password) return carryOn();

  // The browser sends "Basic " followed by username:password in base64.
  const sent = request.headers.get('authorization') || '';
  if (sent.startsWith('Basic ')) {
    let typed = '';
    try { typed = atob(sent.slice(6)); } catch { typed = ''; }
    const colon = typed.indexOf(':');
    if (colon > -1) {
      // Both are always checked, so a wrong username takes as long as a wrong password.
      const userOk = same(typed.slice(0, colon), user);
      const passwordOk = same(typed.slice(colon + 1), password);
      if (userOk && passwordOk) return carryOn();
    }
  }

  // Wrong or missing: the browser shows its own sign-in box.
  return new Response('Sign in to use Video Feedback.', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="Video Feedback", charset="UTF-8"',
      'Cache-Control': 'no-store',
    },
  });
}
