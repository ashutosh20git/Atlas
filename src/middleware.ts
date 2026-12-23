import { NextRequest, NextResponse } from 'next/server';

export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/api/assignments')) {
    return NextResponse.json({ error: 'Assignments are no longer available' }, { status: 410 });
  }
  return NextResponse.redirect(new URL('/', request.url));
}

export const config = { matcher: ['/assignments/:path*', '/api/assignments/:path*'] };
