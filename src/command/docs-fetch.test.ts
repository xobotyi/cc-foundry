import {runCommand} from 'citty';
import {once} from 'node:events';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {expect, test} from 'vite-plus/test';
import docsFetch from './docs-fetch.ts';

type Response = {readonly type: string; readonly body: string};

const PAGE = `<html><head><title>Guide</title></head><body><article><h2>Setup</h2><p>${'Install the tool. '.repeat(40)}</p></article></body></html>`;

/** Serves `response` at `urlPath`, fetches it as the source "Source", and returns the saved files by name. */
async function fetchOne(urlPath: string, response: Response): Promise<Map<string, string>> {
	await using cleanup = new AsyncDisposableStack();

	const server = http.createServer((req, res) => {
		res.writeHead(req.url === urlPath ? 200 : 404, {'content-type': response.type});
		res.end(response.body);
	});
	cleanup.defer(async () => {
		server.closeAllConnections();
		server.close();
		await once(server, 'close');
	});
	server.listen(0, '127.0.0.1');
	await once(server, 'listening');
	const address = server.address();
	if (address === null || typeof address === 'string') throw new TypeError('the server has no port');

	const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'docs-fetch-'));
	cleanup.defer(async () => fs.rm(dir, {recursive: true, force: true}));
	const inventory = path.join(dir, 'reference-inventory.json');
	await fs.writeFile(
		inventory,
		JSON.stringify({sources: {Source: `http://127.0.0.1:${String(address.port)}${urlPath}`}}),
	);

	await runCommand(docsFetch, {rawArgs: [inventory]});

	const referenceDir = path.join(dir, 'reference');
	const names = await fs.readdir(referenceDir);
	return new Map(
		await Promise.all(
			names.map(async (name) => [name, await fs.readFile(path.join(referenceDir, name), 'utf8')] as const),
		),
	);
}

test.for([
	['/schema.cue', 'text/plain; charset=utf-8', 'source.cue'],
	['/NEWS', 'text/plain', 'source.txt'],
	['/guide.md?plain=1', 'text/markdown', 'source.md'],
	['/releases/tags/v6.2', 'application/json; charset=utf-8', 'source.json'],
] as const)('saves %s of type %s as received', async ([urlPath, type, name]) => {
	const body = 'a: {\n\tb:  1\n}\n\n\n<c>\n';

	const files = await fetchOne(urlPath, {type, body});

	expect([...files.keys()]).toStrictEqual([name]);
	expect(files.get(name)).toMatch(/^---\nurl: /);
	expect(files.get(name)?.endsWith(`---\n\n${body}`)).toBe(true);
});

test.for([
	['/guide', 'text/html; charset=utf-8'],
	['/guide.md', 'text/html'],
	['/guide', 'application/xhtml+xml'],
] as const)('converts the page at %s of type %s to markdown', async ([urlPath, type]) => {
	const files = await fetchOne(urlPath, {type, body: PAGE});

	expect([...files.keys()]).toStrictEqual(['source.md']);
	expect(files.get('source.md')).toContain('## Setup');
	expect(files.get('source.md')).not.toContain('<article>');
});

test('skips a source that is neither text nor JSON', async () => {
	const files = await fetchOne('/paper.pdf', {type: 'application/pdf', body: '%PDF-1.7'});

	expect(files.size).toBe(0);
});
