// The sign-in. The host (Vercel) runs this before it sends any file,
// so nobody sees the tool without the shared username and password.
//
// The username and password are NOT written here. They live in the host's
// settings as SITE_USER and SITE_PASSWORD. If either one is missing, the
// tool stays open with no sign-in, so a fresh copy works straight away.

// Check every address on the site.
export const config = { matcher: '/:path*' };

// How long someone stays signed in on the same browser.
const DAYS_SIGNED_IN = 30;
// The name of the small note (cookie) the browser keeps to say "already signed in".
const COOKIE = 'vf_signed_in';
// The address the sign-in form sends the username and password to.
const SIGN_IN_PATH = '/__signin';

// Tells the host "carry on and send the file".
const carryOn = () => new Response(null, { headers: { 'x-middleware-next': '1' } });

// Compares two pieces of text without stopping early at the first
// difference, so the time it takes gives no hint about the password.
function same(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return diff === 0;
}

// Stamps a piece of text with a seal only this site can make, because the
// seal is built from the username and password. Change the password and
// every old seal stops working, which signs everyone out.
async function seal(text, user, password) {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', bytes.encode(user + '\n' + password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const out = new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes.encode(text)));
  return [...out].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Is the browser's "already signed in" note real and still in date?
async function signedIn(request, user, password) {
  const all = request.headers.get('cookie') || '';
  const found = all.split(';').map((c) => c.trim()).find((c) => c.startsWith(COOKIE + '='));
  if (!found) return false;
  const [until, stamp] = found.slice(COOKIE.length + 1).split('.');
  if (!until || !stamp || !/^\d+$/.test(until)) return false;
  if (Number(until) < Date.now()) return false;
  return same(stamp, await seal(until, user, password));
}

// The sign-in screen. Everything it needs is in this one page.
function signInScreen(wrong) {
  const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Sign in - Video Feedback</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px;
    font: 16px/1.4 system-ui, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f3f5f9; }
  form { width: 100%; max-width: 380px; background: #fff; border: 1px solid #dbe1ea;
    border-radius: 16px; padding: 28px; }
  h1 { margin: 0 0 4px; font-size: 24px; }
  p { margin: 0 0 20px; color: #64748b; }
  label { display: block; font-weight: 600; margin: 14px 0 6px; }
  input { width: 100%; height: 48px; padding: 0 12px; font: inherit; color: inherit;
    border: 1px solid #94a3b8; border-radius: 10px; background: #fff; }
  input:focus-visible, button:focus-visible { outline: 3px solid #93c5fd; outline-offset: 2px; }
  button { width: 100%; height: 52px; margin-top: 22px; font: 600 17px system-ui, "Segoe UI", Roboto, sans-serif;
    color: #fff; background: #1d4ed8; border: 0; border-radius: 10px; cursor: pointer; }
  button:hover { background: #1e40af; }
  .wrong { margin: 0 0 4px; padding: 10px 12px; border-radius: 10px; background: #fef2f2; color: #991b1b; }
  small { display: block; margin-top: 14px; color: #64748b; text-align: center; }
</style>
</head>
<body>
<form method="post" action="${SIGN_IN_PATH}">
  <h1>Video Feedback</h1>
  <p>Sign in to continue.</p>
  ${wrong ? '<div class="wrong" role="alert">That username or password is not right. Please try again.</div>' : ''}
  <label for="user">Username</label>
  <input id="user" name="user" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus>
  <label for="password">Password</label>
  <input id="password" name="password" type="password" autocomplete="current-password" required>
  <button type="submit">Sign in</button>
  <small>You stay signed in on this browser for ${DAYS_SIGNED_IN} days.</small>
</form>
</body>
</html>`;
  return new Response(page, {
    status: 401,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export default async function middleware(request) {
  const user = process.env.SITE_USER;
  const password = process.env.SITE_PASSWORD;
  if (!user || !password) return carryOn();

  const url = new URL(request.url);

  // Someone pressed "Sign in": check what they typed.
  if (url.pathname === SIGN_IN_PATH && request.method === 'POST') {
    let typedUser = '';
    let typedPassword = '';
    try {
      const form = await request.formData();
      typedUser = String(form.get('user') || '');
      typedPassword = String(form.get('password') || '');
    } catch { /* an unreadable form counts as a wrong sign-in */ }

    // Both are always checked, so a wrong username takes as long as a wrong password.
    const userOk = same(typedUser, user);
    const passwordOk = same(typedPassword, password);
    if (userOk && passwordOk) {
      // Right: give the browser its "already signed in" note and open the tool.
      const until = String(Date.now() + DAYS_SIGNED_IN * 24 * 60 * 60 * 1000);
      const note = `${COOKIE}=${until}.${await seal(until, user, password)}`;
      return new Response(null, {
        status: 303,
        headers: {
          Location: '/',
          'Set-Cookie': `${note}; Path=/; Max-Age=${DAYS_SIGNED_IN * 24 * 60 * 60}; HttpOnly; Secure; SameSite=Lax`,
          'Cache-Control': 'no-store',
        },
      });
    }
    // Wrong: wait a moment (slows down guessing), then show the screen again.
    await new Promise((done) => setTimeout(done, 600));
    return signInScreen(true);
  }

  // Already signed in: send the file. The sign-in address itself goes to the tool.
  if (await signedIn(request, user, password)) {
    if (url.pathname === SIGN_IN_PATH) {
      return new Response(null, { status: 303, headers: { Location: '/' } });
    }
    return carryOn();
  }

  // Not signed in: the sign-in screen is the first thing they see.
  return signInScreen(false);
}
