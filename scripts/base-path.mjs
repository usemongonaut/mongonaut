// Sets the base path of a built Mongonaut at startup, so that one image can be served under any
// path prefix (MONGONAUT_BASE_PATH), e.g. https://example.com/mongonaut behind a reverse proxy.
//
// Next.js fixes its basePath at build time. The image is therefore built with a placeholder base
// path, and `prepare` keeps a pristine copy of every built file containing it. At startup, `apply`
// rewrites those files from their copy with the configured base path. Without MONGONAUT_BASE_PATH,
// the image is prepared for the root path and nothing is written at startup.
//
//   node scripts/base-path.mjs prepare <app dir>   at image build time, after `next build`
//   applyBasePath(<app dir>, <base path>)          at startup (scripts/start.mjs)

import {
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Base path the image is built with (MONGONAUT_BASE_PATH in the Dockerfile).
export const PLACEHOLDER = '/__MONGONAUT_BASE_PATH__';

const STATE_DIR = '.base-path';
const TEMPLATES_DIR = join(STATE_DIR, 'templates');
const CURRENT_FILE = join(STATE_DIR, 'current');

// The placeholder, possibly preceded by the backslashes escaping its "/" in a regular expression
// (route matchers), themselves doubled when serialized in a string or in JSON.
const PLACEHOLDER_PATTERN = /(\\*)\/__MONGONAUT_BASE_PATH__/g;

// Normalizes and validates a base path: "" (root) or "/segment[/segment...]", no trailing slash.
export function normalizeBasePath(value) {
	const basePath = (value ?? '').trim().replace(/\/+$/, '');
	if (basePath === '') return '';
	if (!/^(\/[A-Za-z0-9._~-]+)+$/.test(basePath)) {
		throw new Error(
			`Invalid MONGONAUT_BASE_PATH "${value}": expected a path such as /mongonaut, made of ` +
				'letters, digits and . _ ~ - characters',
		);
	}
	return basePath;
}

// Replaces the placeholder with the base path, keeping the escaping of each occurrence: Next.js
// escapes "/" and "." in its route matchers.
export function replacePlaceholder(content, basePath) {
	return content.replace(PLACEHOLDER_PATTERN, (_, escape) =>
		escape ? basePath.replace(/[/.]/g, c => escape + c) : basePath,
	);
}

function* builtFiles(appDir) {
	const serverFile = join(appDir, 'server.js');
	if (existsSync(serverFile)) yield serverFile;
	yield* walk(join(appDir, '.next'));
}

function* walk(path) {
	if (!existsSync(path)) return;
	if (statSync(path).isDirectory()) {
		for (const entry of readdirSync(path)) {
			if (entry !== 'node_modules') yield* walk(join(path, entry));
		}
	} else {
		yield path;
	}
}

// Keeps a copy of every built file containing the placeholder, then sets up the root path.
export function prepareBasePath(appDir) {
	let count = 0;
	for (const file of builtFiles(appDir)) {
		if (!readFileSync(file, 'utf8').includes(PLACEHOLDER)) continue;
		const template = join(appDir, TEMPLATES_DIR, relative(appDir, file));
		mkdirSync(dirname(template), { recursive: true });
		cpSync(file, template);
		count++;
	}
	if (count === 0) {
		throw new Error(`No file of ${appDir} contains the placeholder base path ${PLACEHOLDER}`);
	}
	writeFileSync(join(appDir, CURRENT_FILE), PLACEHOLDER);
	applyBasePath(appDir, '');
	return count;
}

// Rewrites the built files for the base path, from their pristine copy. Does nothing when the
// base path is already set, so a read-only file system works as long as it does not change.
export function applyBasePath(appDir, basePath) {
	const currentFile = join(appDir, CURRENT_FILE);
	if (!existsSync(currentFile)) return false;
	if (readFileSync(currentFile, 'utf8') === basePath) return false;

	const templatesDir = join(appDir, TEMPLATES_DIR);
	for (const template of walk(templatesDir)) {
		const content = readFileSync(template, 'utf8');
		writeFileSync(
			join(appDir, relative(templatesDir, template)),
			replacePlaceholder(content, basePath),
		);
	}
	writeFileSync(currentFile, basePath);
	return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [command, appDir] = process.argv.slice(2);
	if (command !== 'prepare' || !appDir) {
		console.error('Usage: node scripts/base-path.mjs prepare <app dir>');
		process.exit(1);
	}
	const count = prepareBasePath(appDir);
	console.log(`Prepared ${count} files of ${appDir} for MONGONAUT_BASE_PATH`);
}
