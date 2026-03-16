import { auth } from './auth.js';
import { NextResponse } from 'next/server';

export const middleware = auth(function middleware(req) {
  return NextResponse.next();
});

export const config = {
  matcher: ['/((?!api/auth|_next/static|_next/image|favicon.ico).*)'],
};
