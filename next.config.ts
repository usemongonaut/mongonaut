import type { NextConfig } from 'next';
import { normalizeBasePath } from './scripts/base-path.mjs';

// React dev mode needs eval() for callstack reconstruction. Never in production.
const isDev = process.env.NODE_ENV !== 'production';

const securityHeaders = [
	{ key: 'X-Frame-Options', value: 'DENY' },
	{ key: 'X-Content-Type-Options', value: 'nosniff' },
	{ key: 'Referrer-Policy', value: 'no-referrer' },
	{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive, nosnippet, noimageindex' },
	{
		key: 'Permissions-Policy',
		value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
	},
	{
		key: 'Content-Security-Policy',
		value: [
			"default-src 'self'",
			`script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
			"style-src 'self' 'unsafe-inline'",
			"img-src 'self' data: blob:",
			"font-src 'self' data:",
			"connect-src 'self'",
			"object-src 'none'",
			"base-uri 'self'",
			"form-action 'self'",
			"frame-ancestors 'none'",
		].join('; '),
	},
];

// Path prefix to serve Mongonaut under, e.g. /mongonaut. The Docker image is built with a
// placeholder that scripts/start.mjs replaces at startup with MONGONAUT_BASE_PATH.
const basePath = normalizeBasePath(process.env.MONGONAUT_BASE_PATH);

const nextConfig: NextConfig = {
	basePath: basePath || undefined,
	env: { NEXT_PUBLIC_BASE_PATH: basePath },
	output: 'standalone',
	reactCompiler: true,
	poweredByHeader: false,
	async headers() {
		return [{ source: '/:path*', headers: securityHeaders }];
	},
};

export default nextConfig;
