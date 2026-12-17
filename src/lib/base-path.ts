// Path prefix Mongonaut is served under (Next.js basePath), e.g. "/mongonaut", or "" at the root.
// Set by MONGONAUT_BASE_PATH (next.config.ts, scripts/base-path.mjs).
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

// Cookie path matching the base path, so that instances sharing a host keep separate sessions.
export const COOKIE_PATH = BASE_PATH || '/';

// Prefixes an absolute internal path ("/login") with the base path. Only for raw URLs (fetch,
// <img>, <form action>, window.location, server redirects): next/link, the router and
// next/navigation's redirect() already add it.
export function withBasePath(path: string): string {
	return BASE_PATH + path;
}

// Removes the base path from a browser pathname (window.location.pathname), to hand it back to
// the Next.js router, which adds it again.
export function stripBasePath(pathname: string): string {
	if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(BASE_PATH + '/'))) {
		return pathname.slice(BASE_PATH.length) || '/';
	}
	return pathname;
}
