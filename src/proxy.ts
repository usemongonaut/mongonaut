import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getAuthConfig, getPublicBaseURL } from '@/lib/auth/config';
import { readSessionToken, SESSION_COOKIE } from '@/lib/auth/session';
import { isBotBlockingEnabled, ROBOTS_DIRECTIVES, shouldBlockAsBot } from '@/lib/bots';
import { COOKIE_PATH, withBasePath } from '@/lib/base-path';

const PUBLIC_PREFIXES = ['/login', '/setup', '/api/auth/'];
const PUBLIC_FILES = ['/favicon.ico', '/robots.txt', '/api/health', '/api/ready'];

function isPublic(pathname: string): boolean {
	if (PUBLIC_FILES.includes(pathname)) return true;
	if (pathname.startsWith('/_next/')) return true;
	if (pathname.startsWith('/images/')) return true;
	for (const prefix of PUBLIC_PREFIXES) {
		if (pathname === prefix || pathname.startsWith(prefix)) return true;
	}
	return false;
}

export async function proxy(req: NextRequest) {
	const { pathname, search } = req.nextUrl;

	if (isBotBlockingEnabled() && shouldBlockAsBot(pathname, req.headers.get('user-agent'))) {
		return new NextResponse('Forbidden', {
			status: 403,
			headers: {
				'Content-Type': 'text/plain; charset=utf-8',
				'Cache-Control': 'no-store',
				'X-Robots-Tag': ROBOTS_DIRECTIVES,
			},
		});
	}

	const cfg = getAuthConfig();
	if (cfg.mode === 'NONE' || !cfg.secret) {
		return NextResponse.next();
	}

	if (isPublic(pathname)) {
		return NextResponse.next();
	}

	const token = req.cookies.get(SESSION_COOKIE)?.value;
	const session = await readSessionToken(cfg, token);
	if (session) {
		return NextResponse.next();
	}

	const loginUrl = new URL(withBasePath('/login'), getPublicBaseURL(req.url));
	const next = pathname + (search || '');
	if (next && next !== '/' && !next.startsWith('/login')) {
		loginUrl.searchParams.set('next', next);
	}

	if (req.cookies.get(SESSION_COOKIE)) {
		const res = NextResponse.redirect(loginUrl);
		res.cookies.set(SESSION_COOKIE, '', { path: COOKIE_PATH, maxAge: 0 });
		return res;
	}
	return NextResponse.redirect(loginUrl);
}

export const config = {
	// "/" is listed on its own: under a base path, the root URL ("/mongonaut", without a trailing
	// slash) reaches the proxy with an empty pathname, which the catch-all pattern does not match.
	matcher: ['/', '/((?!_next/static/|_next/image$|images/|favicon\\.ico$|robots\\.txt$).*)'],
};
