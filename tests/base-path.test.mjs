import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
	applyBasePath,
	normalizeBasePath,
	PLACEHOLDER,
	prepareBasePath,
	replacePlaceholder,
} from '../scripts/base-path.mjs';

test('normalizeBasePath', () => {
	assert.equal(normalizeBasePath(undefined), '');
	assert.equal(normalizeBasePath(''), '');
	assert.equal(normalizeBasePath('/'), '');
	assert.equal(normalizeBasePath(' /mongonaut/ '), '/mongonaut');
	assert.equal(normalizeBasePath('/tools/mongo-naut_1.0~a'), '/tools/mongo-naut_1.0~a');
	assert.throws(() => normalizeBasePath('mongonaut'), /Invalid MONGONAUT_BASE_PATH/);
	assert.throws(() => normalizeBasePath('/a//b'), /Invalid MONGONAUT_BASE_PATH/);
	assert.throws(() => normalizeBasePath('/a b'), /Invalid MONGONAUT_BASE_PATH/);
	assert.throws(() => normalizeBasePath('/a?b'), /Invalid MONGONAUT_BASE_PATH/);
	assert.throws(() => normalizeBasePath('/a"b'), /Invalid MONGONAUT_BASE_PATH/);
});

test('replacePlaceholder in URLs', () => {
	const html = `<script src="${PLACEHOLDER}/_next/static/a.js"></script><a href="${PLACEHOLDER}">`;
	assert.equal(
		replacePlaceholder(html, '/tools/mongo'),
		'<script src="/tools/mongo/_next/static/a.js"></script><a href="/tools/mongo">',
	);
	assert.equal(
		replacePlaceholder(html, ''),
		'<script src="/_next/static/a.js"></script><a href="">',
	);
});

test('replacePlaceholder in route matchers keeps their escaping', () => {
	// Middleware matcher as serialized in JSON by Next.js: "^\\/__MONGONAUT_BASE_PATH__(?:\\/..."
	const json = JSON.stringify({ regexp: `^\\/__MONGONAUT_BASE_PATH__(?:\\/(.*))$` });
	const matcher = basePath => new RegExp(JSON.parse(replacePlaceholder(json, basePath)).regexp);

	assert.ok(matcher('/tools/mongo.1').test('/tools/mongo.1/db/coll'));
	assert.ok(!matcher('/tools/mongo.1').test('/tools/mongox1/db/coll'));
	assert.ok(!matcher('/tools/mongo.1').test('/db/coll'));
	assert.ok(matcher('').test('/db/coll'));
});

test('prepareBasePath and applyBasePath', () => {
	const appDir = mkdtempSync(join(tmpdir(), 'mongonaut-base-path-'));
	try {
		const write = (path, content) => {
			mkdirSync(dirname(join(appDir, path)), { recursive: true });
			writeFileSync(join(appDir, path), content);
		};
		const read = path => readFileSync(join(appDir, path), 'utf8');
		write('server.js', `const config = { basePath: "${PLACEHOLDER}" };`);
		write('.next/server/app/index.html', `<a href="${PLACEHOLDER}/about">`);
		write('.next/static/chunks/a.js', 'no base path here');

		assert.equal(prepareBasePath(appDir), 2);
		assert.equal(read('server.js'), 'const config = { basePath: "" };');
		assert.equal(read('.next/server/app/index.html'), '<a href="/about">');
		assert.ok(!existsSync(join(appDir, '.base-path/templates/.next/static/chunks/a.js')));

		assert.equal(applyBasePath(appDir, '/mongonaut'), true);
		assert.equal(read('server.js'), 'const config = { basePath: "/mongonaut" };');
		assert.equal(read('.next/server/app/index.html'), '<a href="/mongonaut/about">');

		// Unchanged base path: nothing is written (read-only file systems).
		assert.equal(applyBasePath(appDir, '/mongonaut'), false);

		// Applied from the pristine copies, so the base path can change between two starts.
		assert.equal(applyBasePath(appDir, '/tools/mongo'), true);
		assert.equal(read('.next/server/app/index.html'), '<a href="/tools/mongo/about">');
		assert.equal(applyBasePath(appDir, ''), true);
		assert.equal(read('.next/server/app/index.html'), '<a href="/about">');
	} finally {
		rmSync(appDir, { recursive: true, force: true });
	}
});

test('prepareBasePath fails when the build does not contain the placeholder', () => {
	const appDir = mkdtempSync(join(tmpdir(), 'mongonaut-base-path-'));
	try {
		writeFileSync(join(appDir, 'server.js'), 'const config = { basePath: "" };');
		assert.throws(() => prepareBasePath(appDir), /No file of .* contains the placeholder/);
	} finally {
		rmSync(appDir, { recursive: true, force: true });
	}
});
