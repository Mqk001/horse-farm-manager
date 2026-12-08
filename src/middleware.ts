import { validateRequestPayload, boundedBody, PayloadError } from '@/lib/request-limits';
import { verifySession } from '@/lib/session';
import { NextRequest, NextResponse } from 'next/server';

export async function middleware(request: NextRequest) {
  try {
    // Allow larger binary payloads only on the exact image routes.
    if (request.method === 'POST' && /^\/api\/horses\/[^/]+\/photo$/.test(request.nextUrl.pathname)) {
      if (request.headers.get('content-type')?.toLowerCase() !== 'image/jpeg') throw new PayloadError('Upload a cropped JPEG photo.', 415);
      await boundedBody(request.clone(), 256 * 1024);
    } else if (request.method === 'PUT' && request.nextUrl.pathname === '/api/farm-map/image') {
      const type = request.headers.get('content-type')?.toLowerCase();
      if (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp') throw new PayloadError('Choose a JPEG, PNG, or WebP image.', 415);
      await boundedBody(request.clone(), 2 * 1024 * 1024);
    } else await validateRequestPayload(request.clone(), request.nextUrl.pathname.startsWith('/api/'));
  }
  catch (error) {
    if (error instanceof PayloadError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Could not read request body.' }, { status: 400 });
  }
  // Cron authenticates its own bearer secret; unsubscribe verifies a scoped HMAC.
  const isPublic = ['/', '/login', '/signup', '/forgot-password', '/reset-password', '/verify-email', '/invite', '/terms', '/privacy', '/reminders/unsubscribe', '/api/cron/care-reminders'].includes(request.nextUrl.pathname) || request.nextUrl.pathname.startsWith('/api/auth');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const origin = request.headers.get('origin');
    if (origin) {
      try {
        if (new URL(origin).host !== request.headers.get('host') || new URL(origin).protocol !== request.nextUrl.protocol) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
      } catch { return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 }); }
    }
  }
  const valid = await verifySession(request.cookies.get('reinwell_session')?.value);
  if (!isPublic && !valid) {
    if (request.nextUrl.pathname.startsWith('/api/')) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
    return NextResponse.redirect(new URL('/login', request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next/static|_next/image|media/|favicon.ico).*)'] };
