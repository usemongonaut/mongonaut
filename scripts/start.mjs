// Entry point of the Docker image: sets the base path (MONGONAUT_BASE_PATH), then starts the
// Next.js standalone server.

import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyBasePath, normalizeBasePath } from './base-path.mjs';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');

try {
	const basePath = normalizeBasePath(process.env.MONGONAUT_BASE_PATH);
	if (applyBasePath(appDir, basePath)) {
		console.log(`[mongonaut] base path set to "${basePath || '/'}"`);
	}
} catch (error) {
	console.error(`[mongonaut] ${error instanceof Error ? error.message : error}`);
	process.exit(1);
}

createRequire(import.meta.url)(join(appDir, 'server.js'));
