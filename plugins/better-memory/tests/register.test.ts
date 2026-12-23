import type {On, SessionMessage, SessionStartInput, ToolInfo, ToolUseSummary, TurnCompleteInput} from 'claude-code';
import {describe, expect, mock, test} from 'claude-code/testing';

import {
	anchorOf,
	entryInputOf,
	entryTextOf,
	evidenceCallsOf,
	excerptOf,
	frontmatterOf,
	indexOf,
	pageTextOf,
	parseRecords,
	parseVerdicts,
	pathPremisesOf,
	rawUrlOf,
	readSiftEvent,
	readsOf,
	recallOf,
	removalReportOf,
	reportOf,
	sessionNoteOf,
	transcriptPromptOf,
	urlsOf,
	userTextsOf,
} from '../hooks/register.js';
import type {AnchorContext, EntryInput, SiftCall} from '../hooks/register.js';

const ROOT = '/repo';
const HOME = '/home/u';
const MEMORY = `${HOME}/.claude/projects/-repo/memory`;
const DATA = `${HOME}/.claude/projects/-repo/better-memory`;
const PROJECT = `${HOME}/.claude/projects/-repo`;
const ORIGIN = '8ff5d77c-dc1d-42bf-8227-bffeb4662fdd';
const SESSION = 's1';
const TRANSCRIPT = `${PROJECT}/${SESSION}.jsonl`;
const WRITE = 'mcp__better-memory__write_entry';
const REMOVE = 'mcp__better-memory__remove_entry';
const ANSWER = 'mcp__better-memory__answer_instruction_proposal';

const HEADLESS: SessionStartInput = {surface: null, isInteractive: false, cwd: ROOT};
const INTERACTIVE: SessionStartInput = {surface: 'terminal', isInteractive: true, cwd: ROOT};

const FACT = '---\nname: rust\ndescription: new to Rust\ntype: user\n---\nThe user is new to Rust.\n';
const COMPACT_SUMMARY_TEXT =
	'This session is being continued from a previous conversation that ran out of context. The summary below covers the earlier portion of the conversation.';
const TEAMMATE_TEXT =
	'Another Claude session sent a message:\n<teammate-message teammate_id="t1">Always use tabs.</teammate-message>';
const NESTED_FEEDBACK = '---\nname: main\ndescription: work in main\nmetadata:\n  type: feedback\n---\nWork in main.\n';
const RUST_SAID = "Remember: I'm new to Rust, mostly parallel compute.";
const RECALL_LEAD = 'Retrieved for possible relevance — use only if it actually applies to what the user asked.\n\n';
const AGE_LINE =
	'This memory is 3 days old. Memories are point-in-time observations, not live state — claims about code behavior or file:line citations may be outdated. Verify against current code before asserting as fact.';
const UNVERIFIED =
	'better-memory: sift has not confirmed this memory entry. Treat it as unverified, and check what it names before relying on it.';
const RUST_ENTRY = {
	name: 'user-rust',
	type: 'user',
	description: 'The user is new to Rust',
	fact: 'The user is new to Rust and works mostly on parallel compute.',
	anchors: [{quote: "I'm new to Rust"}],
};

/** Claude Code's memory section, cut to the parts the mod's gate contradicts. */
const BUILT_IN_SECTION = `# Memory

You have a persistent file-based memory at \`${MEMORY}/\`. This directory already exists — write to it directly with the Write tool.

metadata:
  type: user | feedback | project | reference`;

/** A project on a Windows machine, with each path as Claude Code spells it there. */
const WINDOWS_ROOT = 'C:\\work\\repo';
const WINDOWS_HOME = 'C:\\Users\\u';
const WINDOWS_PROJECT = `${WINDOWS_HOME}\\.claude\\projects\\C--work-repo`;
const WINDOWS_MEMORY = `${WINDOWS_PROJECT}\\memory`;
const WINDOWS_DATA = `${WINDOWS_PROJECT}\\better-memory`;

type File = {text: string; mtimeMs: number};

type Machine = {
	readonly files?: Readonly<Record<string, string>>;
	readonly mtimes?: Readonly<Record<string, number>>;
	readonly settings?: {
		readonly cleanupPeriodDays?: number;
		readonly autoMemoryEnabled?: boolean;
		readonly autoMemoryDirectory?: string;
	};
	readonly env?: Readonly<Record<string, string>>;
	readonly tools?: readonly ToolInfo[];
	readonly isTerminal?: boolean;
	readonly userMessages?: readonly string[];
	readonly siftEvents?: readonly object[];
	readonly shell?: string;
	readonly rewrittenAtReport?: Readonly<Record<string, string>>;
	readonly root?: string;
	readonly isWindows?: boolean;
	readonly pausedStat?: {readonly path: string; readonly nth: number; readonly onPause: () => Promise<void>};
	readonly transcript?: readonly object[];
	/** Files another session deletes in the moment the mod reads or removes them. */
	readonly deletedElsewhere?: readonly string[];
	/** Files the system refuses to delete, as Windows does with a file another process holds open. */
	readonly undeletable?: readonly string[];
};

type Observed = {
	readonly files: Map<string, File>;
	readonly spawns: string[];
	readonly spawnArgvs: string[][];
	readonly calls: string[];
	readonly lines: string[];
	readonly registered: string[];
	readonly uses: ToolUseSummary[];
	readonly notes: string[];
};

function machineOf(on: On, machine: Machine = {}): Observed {
	let clock = 1_000;
	const isWindows = machine.isWindows === true;
	const root = machine.root ?? (isWindows ? WINDOWS_ROOT : ROOT);
	const transcriptPath = isWindows ? `${WINDOWS_PROJECT}\\${SESSION}.jsonl` : TRANSCRIPT;
	const files = new Map<string, File>();
	for (const [path, text] of Object.entries(machine.files ?? {})) {
		files.set(keyOf(path), {text, mtimeMs: machine.mtimes?.[path] ?? Date.now()});
	}
	if (machine.transcript !== undefined) {
		const text = machine.transcript.map((row) => JSON.stringify(row)).join('\n');
		files.set(keyOf(transcriptPath), {text, mtimeMs: Date.now()});
	}
	const write = (path: string, text: string): void => {
		clock += 1_000;
		files.set(keyOf(path), {text, mtimeMs: clock});
	};
	const observed: Observed = {
		files,
		spawns: [],
		spawnArgvs: [],
		calls: [],
		lines: [],
		registered: [],
		uses: [],
		notes: [],
	};
	const store = new Map<string, unknown>();

	mock.env(on, {...(isWindows ? {USERPROFILE: WINDOWS_HOME} : {HOME}), ...machine.env});
	on('session.start', ($, e) => ({cwd: e.cwd}));
	on('session.id', () => ({value: SESSION}));
	on('session.surfaces', () => ({value: machine.isTerminal === true ? ['terminal' as const] : []}));
	on('session.root', () => ({value: root}));
	on('session.info', () => ({
		value: {
			transcriptPath: machine.transcript === undefined ? '' : transcriptPath,
			platform: isWindows ? ('windows' as const) : ('macos' as const),
		},
	}));
	on('session.repo', () => ({value: null}));
	on('settings.read', () => ({value: {...machine.settings}}));
	on('tool.list', () => ({
		value: [...(machine.tools ?? [{name: 'Write', description: 'Writes a file.', mcp: false}])],
	}));
	on('turn.complete', ($, e) => ({text: e.answer}));
	on('prompt.attachment', ($, e) => ({text: e.text}));
	on('prompt.section', ($, e) => ({text: e.text}));
	on('turn.start', ($, e) => ({turnId: e.turnId}));
	on('session.turns', () => ({value: (machine.userMessages ?? []).length}));
	on('session.messages', ($, e) => ({
		value:
			e.agentId === undefined
				? [
						...(machine.userMessages ?? []).map((text): SessionMessage => ({role: 'user', text, toolUses: []})),
						{role: 'assistant', text: '', toolUses: observed.uses},
					]
				: [],
	}));
	on('fs.exists', ($, e) => ({
		value: files.has(keyOf(e.path)) || [...files.keys()].some((path) => path.startsWith(`${keyOf(e.path)}/`)),
	}));
	on('fs.read', ($, e) => {
		if (machine.deletedElsewhere?.includes(e.path) === true) files.delete(keyOf(e.path));
		const file = files.get(keyOf(e.path));
		if (file === undefined) throw new Error(`ENOENT ${e.path}`);
		if (e.as !== 'bytes') return {value: file.text};
		const offset = e.offset ?? 0;
		const bytes = new TextEncoder().encode(file.text).slice(offset, offset + (e.length ?? Infinity));
		return {value: {base64: bytes.toBase64()}};
	});
	on('fs.remove', ($, e) => {
		if (machine.undeletable?.includes(e.path) === true) throw new Error(`EBUSY ${e.path}`);
		const isPresent = files.delete(keyOf(e.path));
		if (!isPresent || machine.deletedElsewhere?.includes(e.path) === true) throw new Error(`ENOENT ${e.path}`);
		return {value: undefined};
	});
	let isReportSeen = false;
	on('fs.write', ($, e) => {
		if (!isReportSeen && e.path.startsWith(`${DATA}/reports/`) && !e.path.endsWith(`-MEMORY.md`)) {
			isReportSeen = true;
			for (const [path, text] of Object.entries(machine.rewrittenAtReport ?? {})) {
				files.set(path, {text, mtimeMs: Date.now() + 60_000});
			}
		}
		write(e.path, e.text);
		return {value: undefined};
	});
	const stats = new Map<string, number>();
	on('fs.stat', async ($, e) => {
		const value = {kind: 'file' as const, size: 0, mtimeMs: files.get(keyOf(e.path))?.mtimeMs ?? 0, isLink: false};
		stats.set(e.path, (stats.get(e.path) ?? 0) + 1);
		if (machine.pausedStat?.path === e.path && machine.pausedStat.nth === stats.get(e.path)) {
			await machine.pausedStat.onPause();
		}
		return {value};
	});
	on('fs.list', ($, e) => {
		const listed = new Map<string, {kind: 'file' | 'dir'; size: number; mtimeMs: number}>();
		for (const [path, file] of files) {
			if (!path.startsWith(`${keyOf(e.path)}/`)) continue;
			const [name = '', ...deeper] = path.slice(keyOf(e.path).length + 1).split('/');
			listed.set(
				name,
				deeper.length === 0
					? {kind: 'file', size: file.text.length, mtimeMs: file.mtimeMs}
					: {kind: 'dir', size: 0, mtimeMs: 0},
			);
		}
		return {value: [...listed].map(([name, entry]) => ({name, ...entry, isLink: false}))};
	});
	on('store.get', ($, e) => ({value: store.get(e.key)}));
	on('store.set', ($, e) => {
		store.set(e.key, e.value);
		return {value: undefined};
	});
	on('store.delete', ($, e) => {
		store.delete(e.key);
		return {value: undefined};
	});
	on('tool.register', ($, e) => {
		observed.registered.push(e.name);
		return {value: {tool: `mcp__better-memory__${e.name}`}};
	});
	on('tool.check', ($, e) => ({decision: e.tool.startsWith('mcp__') ? 'ask' : 'allow'}));
	on('process.spawn', async function* ($, e) {
		observed.spawns.push(e.input ?? '');
		observed.spawnArgvs.push([...e.argv]);
		for (const event of machine.siftEvents ?? []) yield {stream: 'stdout' as const, text: `${JSON.stringify(event)}\n`};
		return {value: {code: 0, signal: null}};
	});
	on('ui.log', ($, e) => {
		observed.lines.push(e.text);
		return {value: undefined};
	});
	on('session.append', ($, e, next) => {
		if (e.door === 'note') observed.notes.push(JSON.stringify(e.message));
		return next(e);
	});
	on('tool.call', ($, e) => {
		observed.calls.push(e.tool);
		const {tool, tool_use_id: toolUseId, ...input} = e;
		const text =
			e.tool === 'Bash'
				? (machine.shell ?? 'ok')
				: e.tool === 'Read'
					? (files.get(keyOf(e.file_path))?.text ?? '')
					: 'ok';
		observed.uses.push({tool_use_id: toolUseId, tool, input, text});
		if (e.tool === 'Write') write(e.file_path, e.content);
		return {result: undefined, text};
	});

	return observed;
}

/**
 * The key of a path in `Observed.files`. Windows takes either separator for the same file, and on another system the
 * engine under test takes a drive path as relative and puts its working directory before it.
 */
function keyOf(path: string): string {
	return path.replaceAll('\\', '/').replace(/^\/.*\/(?=[A-Z]:\/)/, '');
}

function recordsOf(
	observed: Observed,
	data = DATA,
): {
	entries: Record<
		string,
		{
			state: string;
			origin?: {session: string; round?: number};
			anchors?: object[];
			fileHashes?: Record<string, string>;
			reads?: unknown;
		}
	>;
	instructionProposals: {instruction: string; status: string}[];
} {
	return JSON.parse(
		observed.files.get(keyOf(`${data}/records.json`))?.text ?? '{"entries":{},"instructionProposals":[]}',
	);
}

/** The counts in a session's use file, by kind and then by entry file. */
function usesIn(
	observed: Observed,
	session = SESSION,
	data = DATA,
): Record<string, Record<string, {count: number}> | undefined> {
	return JSON.parse(observed.files.get(keyOf(`${data}/uses/${session}.json`))?.text ?? '{}');
}

function filesUnder(observed: Observed, dir: string): string[] {
	return [...observed.files.keys()].filter((path) => path.startsWith(`${dir}/`));
}

function reportsOf(observed: Observed): string[] {
	return filesUnder(observed, `${DATA}/reports`).map((path) => observed.files.get(path)?.text ?? '');
}

function turnOf(answer: string): TurnCompleteInput {
	return {answer, durationMs: 1, isAborted: false, turnId: 't', reason: 'answer'};
}

function contextOf(overrides: Partial<AnchorContext>): AnchorContext {
	return {
		projectRoot: ROOT,
		reader: 'sift',
		entryText: '',
		userTexts: [],
		calls: [],
		reads: new Set(),
		urls: new Set(),
		recorded: [],
		...overrides,
	};
}

function useOf(
	id: string,
	tool: string,
	input: Record<string, unknown>,
	extra: Partial<ToolUseSummary> = {},
): ToolUseSummary {
	return {tool_use_id: id, tool, input, text: 'out', ...extra};
}

/** Lets the other tasks of a test run: each call through the engine yields to them once. */
async function turnsOf(call: () => Promise<unknown>, count: number): Promise<void> {
	for (let turn = 0; turn < count; turn += 1) await call();
}

/** A recall attachment as Claude Code renders it: the lead line, then each memory under its header. */
function recallTextOf(memories: readonly {path: string; text: string; isOld?: boolean}[]): string {
	const blocks = memories.map(
		({path, text, isOld}) => `${isOld === true ? `${AGE_LINE}\n\n` : ''}Memory: ${path}:\n\n${text}`,
	);

	return `${RECALL_LEAD}${blocks.join('\n')}`;
}

function siftAnswerOf(verdicts: readonly object[]): string {
	return `Judged.\n\`\`\`json\n${JSON.stringify({verdicts})}\n\`\`\``;
}

describe('the write gate', () => {
	test('refuses a Write of an entry and points to write_entry', async ($, on) => {
		const observed = machineOf(on);
		await $.session.start(HEADLESS);

		const written = await $.tool.call({tool: 'Write', file_path: `${MEMORY}/rust.md`, content: FACT});

		expect(written.deny).toContain(WRITE);
		expect(observed.calls).toEqual([]);
	});

	test('refuses an Edit of MEMORY.md', async ($, on) => {
		const observed = machineOf(on, {files: {[`${MEMORY}/MEMORY.md`]: '# Memory\n'}});
		await $.session.start(HEADLESS);

		const edited = await $.tool.call({
			tool: 'Edit',
			file_path: `${MEMORY}/MEMORY.md`,
			old_string: '# Memory',
			new_string: '# Notes',
		});

		expect(edited.deny).toContain('better-memory writes MEMORY.md itself');
		expect(observed.calls).toEqual([]);
	});

	test('refuses a Write that reaches the memory directory through a parent path or a dotted name', async ($, on) => {
		const observed = machineOf(on);
		await $.session.start(HEADLESS);

		const parent = await $.tool.call({tool: 'Write', file_path: `${MEMORY}/../memory/rust.md`, content: FACT});
		const dotted = await $.tool.call({tool: 'Write', file_path: `${MEMORY}/note..md`, content: FACT});

		expect(parent.deny).toContain(WRITE);
		expect(dotted.deny).toContain(WRITE);
		expect(observed.calls).toEqual([]);
	});

	test('passes writes outside the memory directory untouched', async ($, on) => {
		const observed = machineOf(on);
		await $.session.start(HEADLESS);

		await $.tool.call({tool: 'Write', file_path: `${ROOT}/notes.md`, content: FACT});

		expect(observed.calls).toEqual(['Write']);
		expect(recordsOf(observed).entries).toEqual({});
	});

	test("refuses a shell command that can change this project's memory directory", async ($, on) => {
		machineOf(on);
		await $.session.start(HEADLESS);

		const home = await $.tool.check({tool: 'Bash', input: {command: 'rm ~/.claude/projects/-repo/memory/rust.md'}});
		const full = await $.tool.check({tool: 'Bash', input: {command: `echo x > ${MEMORY}/rust.md`}});

		expect(home).toMatchObject({decision: 'deny', reason: expect.stringContaining(REMOVE)});
		expect(full.decision).toBe('deny');
	});

	test('refuses a shell write into memory/ from the project directory and passes one to better-memory/', async ($, on) => {
		machineOf(on);
		await $.session.start(HEADLESS);

		const relative = await $.tool.check({
			tool: 'Bash',
			input: {command: 'cd ~/.claude/projects/-repo && echo x > memory/rust.md'},
		});
		const data = await $.tool.check({tool: 'Bash', input: {command: `rm "${PROJECT}/better-memory/review.md"`}});

		expect(relative.decision).toBe('deny');
		expect(data.decision).toBe('allow');
	});

	test('passes a shell read the engine does not mark read-only: a variable, a loop, a quoted filter', async ($, on) => {
		machineOf(on);
		await $.session.start(HEADLESS);
		const reads = [
			`M=${MEMORY}; ls -la $M | head -40; echo ---; rg -l -i 'worktree|settings\\.json' $M 2>/dev/null | head -20`,
			`for f in ${MEMORY}/reference_*.md; do echo "=== $(basename $f)"; sed -n '/^---$/,/^---$/!p' "$f"; done`,
			`cat ${MEMORY}/rust.md; echo ===; jq -r '.entries | to_entries[] | select(.value.reads.count > 0)' ${DATA}/records.json 2>&1`,
			`echo cp ${MEMORY}/rust.md; rg -w rm ${MEMORY}`,
			`echo sed -i ${MEMORY}/rust.md -delete; cat ${MEMORY}/rust.md`,
		];

		const checks = await Promise.all(reads.map(async (command) => $.tool.check({tool: 'Bash', input: {command}})));

		expect(checks.map((check) => check.decision)).toEqual(reads.map(() => 'allow'));
	});

	test('refuses a shell write to a memory directory the user set, and passes one to a like-named directory', async ($, on) => {
		machineOf(on, {settings: {autoMemoryDirectory: '~/memory'}});
		await $.session.start(HEADLESS);
		const decisionOf = async (command: string): Promise<string | undefined> =>
			(await $.tool.check({tool: 'Bash', input: {command}})).decision;

		expect(await decisionOf('rm ~/memory/old.md')).toBe('deny');
		expect(await decisionOf(`rm ${HOME}/memory/old.md`)).toBe('deny');
		expect(await decisionOf(`rm ${HOME}//memory/old.md`)).toBe('deny');
		expect(await decisionOf('rm /srv/u/memory/old.md')).not.toBe('deny');
		expect(await decisionOf(`rm /srv${HOME}/memory/old.md`)).not.toBe('deny');
	});

	test('guards a memory directory the user set inside the project directory as any other the user set', async ($, on) => {
		machineOf(on, {settings: {autoMemoryDirectory: `${PROJECT}/notes/memory`}});
		await $.session.start(HEADLESS);
		const decisionOf = async (command: string): Promise<string | undefined> =>
			(await $.tool.check({tool: 'Bash', input: {command}})).decision;

		expect(await decisionOf(`rm ${PROJECT}/notes/memory/old.md`)).toBe('deny');
		expect(await decisionOf(`cd ${PROJECT} && rm notes/memory/old.md`)).toBe('deny');
		expect(await decisionOf('rm /srv/notes/memory/old.md')).not.toBe('deny');
	});

	test('guards the store under a `CLAUDE_CONFIG_DIR` with `..` in it', async ($, on) => {
		machineOf(on, {env: {CLAUDE_CONFIG_DIR: `${HOME}/x/../.claude`}});
		await $.session.start(HEADLESS);
		const written = await $.tool.call({tool: 'Write', file_path: `${MEMORY}/rust.md`, content: FACT});

		expect(written.deny).toContain(WRITE);
	});

	test('guards the directory a set path with `..` in it leads to', async ($, on) => {
		const observed = machineOf(on, {settings: {autoMemoryDirectory: '~/x/../notes/'}});
		await $.session.start(HEADLESS);
		const written = await $.tool.call({tool: 'Write', file_path: `${HOME}/notes/rust.md`, content: FACT});
		const {decision} = await $.tool.check({tool: 'Bash', input: {command: 'rm ~/notes/rust.md'}});

		expect(observed.files.has(`${HOME}/notes/MEMORY.md`)).toBe(true);
		expect(written.deny).toContain(WRITE);
		expect(decision).toBe('deny');
	});

	test('refuses a shell write into the memory directory in any of the forms it can take', async ($, on) => {
		machineOf(on);
		await $.session.start(HEADLESS);
		const writes = [
			`M=${MEMORY}; rm $M/rust.md`,
			`echo x >> "${MEMORY}/rust.md"`,
			`sed -i '' 's/Rust/Go/' ${MEMORY}/rust.md`,
			`perl -pi -e 's/Rust/Go/' ${MEMORY}/rust.md`,
			`sed --in-place=.bak -e 's/Rust/Go/' ${MEMORY}/rust.md`,
			`cp /tmp/rust.md ${MEMORY}/`,
			`find ${MEMORY} -name '*.md' -delete`,
			`cat /tmp/rust.md | tee ${MEMORY}/rust.md`,
			`find ${MEMORY} -name '*.md' -print0 | xargs -0 rm`,
			`find ${MEMORY} -name '*.md' -exec rm {} \\;`,
			`if true; then sudo -E rm ${MEMORY}/rust.md; fi`,
			`cd ${PROJECT}; rm memory/rust.md`,
			'cd "$HOME/.claude/projects/-repo" && rm memory/rust.md',
			`cd ${DATA} && rm ../memory/rust.md`,
			`rm ${PROJECT}/x/y/../../memory/rust.md`,
			`rm ${PROJECT}/x~y/../memory/rust.md`,
			`rm ${PROJECT}/.//memory/rust.md`,
			`rm "${PROJECT}"/memory/rust.md`,
			'rm /srv/dotfiles/claude/projects/-repo/memory/rust.md',
			`D=${PROJECT}; rm "$D/memory/rust.md" "$D"/memory/go.md`,
			`null=${MEMORY}/rust.md; echo x > $null`,
			`rm -rf ${MEMORY}*`,
		];

		const checks = await Promise.all(writes.map(async (command) => $.tool.check({tool: 'Bash', input: {command}})));

		expect(checks.map((check) => check.decision)).toEqual(writes.map(() => 'deny'));
	});

	test("passes a read-only command on the memory directory and any command on another project's store", async ($, on) => {
		machineOf(on);
		await $.session.start(HEADLESS);

		const read = await $.tool.check({tool: 'Bash', input: {command: `cat ${MEMORY}/rust.md`}, isReadOnly: true});
		const others = await Promise.all(
			[
				`rm ${HOME}/.claude/projects/-other/memory/a.md`,
				`cd ${PROJECT}; rm ${HOME}/.claude/projects/-other/memory/a.md`,
				`cd ${PROJECT} && rm ../-other/memory/a.md`,
				'cd "$HOME/.claude/projects/-repo" && rm "$HOME/.claude/projects/-other/memory/a.md"',
				`rm ${HOME}/.claude/projects/-home-u-repo/memory/a.md`,
				'cd /tmp/old-projects/-repo; mkdir memory',
				`rm ${PROJECT}/memory-old/a.md`,
			].map(async (command) => $.tool.check({tool: 'Bash', input: {command}})),
		);

		expect(read.decision).toBe('allow');
		expect(others.map((check) => check.decision)).toEqual(others.map(() => 'allow'));
	});

	test("allows the mod's own tools without a permission prompt", async ($, on) => {
		machineOf(on);
		await $.session.start(HEADLESS);

		const own = await $.tool.check({tool: WRITE, input: {}});
		const other = await $.tool.check({tool: 'mcp__other__send', input: {}});

		expect(own.decision).toBe('allow');
		expect(other.decision).toBe('ask');
	});
});

describe('the memory section of the system prompt', () => {
	test('names the tools of the mod in place of a direct write', async ($, on) => {
		machineOf(on);
		await $.session.start(HEADLESS);

		const {text} = await $.prompt.section({name: 'memory', text: BUILT_IN_SECTION});

		expect(text).toContain(MEMORY);
		expect(text).toContain(WRITE);
		expect(text).toContain(REMOVE);
		expect(text).not.toContain('write to it directly');
		expect(text).not.toContain('feedback');
	});

	test('keeps the extra guidelines the environment adds to it', async ($, on) => {
		const extra = 'Write entries in English.';
		machineOf(on, {env: {CLAUDE_COWORK_MEMORY_EXTRA_GUIDELINES: extra}});
		await $.session.start(HEADLESS);

		const {text} = await $.prompt.section({name: 'memory', text: `${BUILT_IN_SECTION}\n\n${extra}`});

		expect(text).toContain(WRITE);
		expect(text).toContain(extra);
	});

	test('keeps a section that the environment replaces', async ($, on) => {
		const text = `# Memory\n\nThe memory of the project is in ${MEMORY}/.`;
		machineOf(on, {env: {CLAUDE_COWORK_MEMORY_GUIDELINES: text}});
		await $.session.start(HEADLESS);

		const section = await $.prompt.section({name: 'memory', text});

		expect(section.text).toBe(text);
	});

	test('stays out of the prompt when Claude Code leaves it out', async ($, on) => {
		machineOf(on);
		await $.session.start(HEADLESS);

		const section = await $.prompt.section({name: 'memory', text: null});

		expect(section.text).toBeNull();
	});

	test("keeps Claude Code's text when it does not name the memory directory of the project", async ($, on) => {
		machineOf(on);
		await $.session.start(HEADLESS);
		const text = `# Memory\n\nYour memory stores are mounted at \`${MEMORY}-stores/\`.`;

		const section = await $.prompt.section({name: 'memory', text});

		expect(section.text).toBe(text);
	});

	test('leaves every other section unchanged', async ($, on) => {
		machineOf(on);
		await $.session.start(HEADLESS);
		const text = `The project keeps its memory in ${MEMORY}.`;

		const section = await $.prompt.section({name: 'env_info_simple', text});

		expect(section.text).toBe(text);
	});
});

describe('write_entry', () => {
	test('saves an entry the user said, as a candidate with its anchor and origin', async ($, on) => {
		const observed = machineOf(on, {userMessages: [RUST_SAID]});
		await $.session.start(HEADLESS);

		const saved = await $.tool.call({tool: WRITE, ...RUST_ENTRY});

		expect(saved.result).toContain('Saved user-rust.md');
		expect(frontmatterOf(observed.files.get(`${MEMORY}/user-rust.md`)?.text ?? '')).toEqual({
			name: 'user-rust',
			description: 'The user is new to Rust',
			type: 'user',
		});
		expect(recordsOf(observed).entries['user-rust.md']).toMatchObject({
			state: 'candidate',
			origin: {session: SESSION, round: 1},
			anchors: [{type: 'quote', text: "I'm new to Rust"}],
		});
		expect(observed.files.get(`${MEMORY}/MEMORY.md`)?.text).toContain('No entries.');
	});

	test('refuses an entry that no anchor backs and writes nothing', async ($, on) => {
		const observed = machineOf(on, {userMessages: ['Fix the build.'], files: {[`${ROOT}/README.md`]: 'x'}});
		await $.session.start(HEADLESS);

		const saved = await $.tool.call({
			tool: WRITE,
			...RUST_ENTRY,
			anchors: [{quote: "I'm new to Rust"}, {file: 'README.md'}],
		});

		expect(saved.deny).toContain('no anchor holds');
		expect(saved.deny).toContain("not in the user's messages");
		expect(saved.deny).toContain('this session has no read of it that can back an entry');
		expect(observed.files.has(`${MEMORY}/user-rust.md`)).toBe(false);
	});

	test('keeps a command the session ran and a file it read, and drops the rest', async ($, on) => {
		const observed = machineOf(on, {
			shell: '-r, --replace <TEXT>  Replace every match with TEXT.',
			files: {[`${ROOT}/Makefile`]: 'build:\n\tcargo build\n'},
		});
		await $.session.start(HEADLESS);
		await $.tool.call({tool: 'Bash', command: 'rg --help'});
		await $.tool.call({tool: 'Read', file_path: `${ROOT}/Makefile`});

		const saved = await $.tool.call({
			tool: WRITE,
			name: 'rg-replace',
			type: 'reference',
			description: 'rg rewrites matches with --replace',
			fact: 'ripgrep replaces each match with --replace.',
			anchors: [{command: 'rg --help'}, {file: './Makefile'}, {url: 'https://docs.rs/x'}],
		});

		expect(saved.result).toBe('Saved rg-replace.md.');
		expect(recordsOf(observed).entries['rg-replace.md']?.anchors).toEqual([
			{
				type: 'command',
				tool: 'Bash',
				input: 'rg --help',
				output: '-r, --replace <TEXT>  Replace every match with TEXT.',
			},
			{type: 'file', path: 'Makefile'},
		]);
	});

	test('confirms anchors against the transcript file when the session does not show them', async ($, on) => {
		const use = (id: string, name: string, input: object): object => ({
			type: 'assistant',
			message: {content: [{type: 'tool_use', id, name, input}]},
		});
		const result = (id: string, content: string, extra: object = {}): object => ({
			type: 'user',
			message: {content: [{type: 'tool_result', tool_use_id: id, content}]},
			...extra,
		});
		const observed = machineOf(on, {
			userMessages: ['Fix the build.'],
			files: {[`${ROOT}/Makefile`]: 'build:\n'},
			transcript: [
				{type: 'attachment', attachment: {type: 'queued_command', prompt: RUST_SAID, origin: {kind: 'human'}}},
				{...use('repl_1', 'Bash', {command: 'rg --help'}), isVirtual: true},
				{...result('repl_1', '', {toolUseResult: {stdout: '-r, --replace <TEXT>  Replace every match.', stderr: ''}})},
				use('t2', 'Read', {file_path: `${ROOT}/Makefile`}),
				result('t2', 'build:'),
				use('t3', 'Bash', {command: 'make deploy'}),
				{
					type: 'user',
					message: {content: [{type: 'tool_result', tool_use_id: 't3', content: 'denied', is_error: true}]},
				},
				{...use('t4', 'Bash', {command: 'make agent'}), isSidechain: true},
				{...result('t4', 'ok'), isSidechain: true},
				use('t5', 'Bash', {command: `cat ${MEMORY}/old.md`}),
				result('t5', 'ok'),
			],
		});
		await $.session.start(HEADLESS);

		const saved = await $.tool.call({
			tool: WRITE,
			...RUST_ENTRY,
			fact: 'ripgrep replaces each match with --replace.',
			anchors: [
				{quote: "I'm new to Rust"},
				{command: 'rg --help'},
				{file: 'Makefile'},
				{command: 'make deploy'},
				{command: 'make agent'},
				{command: `cat ${MEMORY}/old.md`},
			],
		});

		expect(saved.result).toBe('Saved user-rust.md.');
		expect(recordsOf(observed).entries['user-rust.md']?.anchors).toEqual([
			{type: 'quote', text: "I'm new to Rust"},
			{type: 'command', tool: 'Bash', input: 'rg --help', output: '-r, --replace <TEXT>  Replace every match.'},
			{type: 'file', path: 'Makefile'},
		]);
	});

	test('confirms a quote in a transcript larger than one read, where a read ends inside a character', async ($, on) => {
		const said = {type: 'user', message: {content: 'Запомни: я новичок в Rust.'}};
		const readEnd = 4 * 1024 * 1024;
		const untilSaid = JSON.stringify(said).indexOf('З') + '{"pad":""}\n'.length;
		const observed = machineOf(on, {transcript: [{pad: 'x'.repeat(readEnd - 1 - untilSaid)}, said]});
		await $.session.start(HEADLESS);

		const saved = await $.tool.call({tool: WRITE, ...RUST_ENTRY, anchors: [{quote: 'Запомни: я новичок'}]});

		expect(saved.result).toBe('Saved user-rust.md.');
		expect(recordsOf(observed).entries['user-rust.md']?.anchors).toEqual([{type: 'quote', text: 'Запомни: я новичок'}]);
	});

	test('finds the memory directory of a project key Claude Code shortened', async ($, on) => {
		const root = `/${'deep/'.repeat(45)}repo`;
		const short = `${HOME}/.claude/projects/${root.replace(/[^a-zA-Z0-9]/g, '-').slice(0, 200)}-1x2y`;
		const observed = machineOf(on, {
			root,
			userMessages: [RUST_SAID],
			files: {[`${short}/memory/MEMORY.md`]: '# Memory\n'},
		});
		await $.session.start(HEADLESS);

		await $.tool.call({tool: WRITE, ...RUST_ENTRY});

		expect(observed.files.has(`${short}/memory/user-rust.md`)).toBe(true);
	});

	test('refuses an entry of type feedback', async ($, on) => {
		const observed = machineOf(on, {userMessages: ['Always work in main.']});
		await $.session.start(HEADLESS);

		const saved = await $.tool.call({tool: WRITE, ...RUST_ENTRY, type: 'feedback'});

		expect(saved.deny).toContain('memory holds facts only');
		expect(observed.files.has(`${MEMORY}/user-rust.md`)).toBe(false);
	});

	test('keeps every record and count when writes and reads run at once', async ($, on) => {
		const observed = machineOf(on, {userMessages: [RUST_SAID], files: {[`${MEMORY}/old.md`]: FACT}});
		await $.session.start(HEADLESS);

		await Promise.all([
			$.tool.call({tool: WRITE, ...RUST_ENTRY}),
			$.tool.call({tool: WRITE, ...RUST_ENTRY, name: 'rust-two'}),
			$.tool.call({tool: 'Read', file_path: `${MEMORY}/old.md`}),
		]);

		expect(Object.keys(recordsOf(observed).entries).toSorted()).toEqual(['rust-two.md', 'user-rust.md']);
		expect(usesIn(observed).reads?.['old.md']?.count).toBe(1);
	});

	test('replaces an entry of the same name with a candidate', async ($, on) => {
		const records = {entries: {'user-rust.md': {state: 'promoted', reads: {count: 3, last: 'x'}}}};
		const observed = machineOf(on, {
			userMessages: [RUST_SAID],
			files: {[`${MEMORY}/user-rust.md`]: FACT, [`${DATA}/records.json`]: JSON.stringify(records)},
		});
		await $.session.start(HEADLESS);

		await $.tool.call({tool: WRITE, ...RUST_ENTRY});

		expect(recordsOf(observed).entries['user-rust.md']).toEqual({
			state: 'candidate',
			origin: expect.objectContaining({session: SESSION}),
			anchors: [expect.objectContaining({type: 'quote'})],
		});
		expect(observed.files.get(`${MEMORY}/user-rust.md`)?.text).toContain('parallel compute');
	});
});

describe('remove_entry', () => {
	test('deletes the entry, drops its record, and reports the reason with the text', async ($, on) => {
		const records = {entries: {'rust.md': {state: 'promoted'}}, instructionProposals: []};
		const observed = machineOf(on, {
			files: {[`${MEMORY}/rust.md`]: FACT, [`${DATA}/records.json`]: JSON.stringify(records)},
		});
		await $.session.start(HEADLESS);

		const removed = await $.tool.call({tool: REMOVE, name: 'rust', reason: 'The user asked to forget it.'});

		expect(removed.result).toContain('Removed rust.md');
		expect(observed.files.has(`${MEMORY}/rust.md`)).toBe(false);
		expect(recordsOf(observed).entries).toEqual({});
		const report = reportsOf(observed).find((text) => text.includes('- Reason: The user asked to forget it.'));
		expect(report).toContain('The user is new to Rust.');
	});

	test('keeps a report of each entry when removals run at once', async ($, on) => {
		const observed = machineOf(on, {
			files: {[`${MEMORY}/rust.md`]: FACT, [`${MEMORY}/task.md`]: '---\nname: task\n---\nHalf done.\n'},
		});
		await $.session.start(HEADLESS);

		await Promise.all([
			$.tool.call({tool: REMOVE, name: 'rust', reason: 'gone'}),
			$.tool.call({tool: REMOVE, name: 'task', reason: 'done'}),
		]);

		const reports = filesUnder(observed, `${DATA}/reports`);
		expect(reports.some((path) => path.endsWith('-rust.md'))).toBe(true);
		expect(reports.some((path) => path.endsWith('-task.md'))).toBe(true);
	});

	test('says that the entry stays when its file cannot be deleted', async ($, on) => {
		const observed = machineOf(on, {
			files: {[`${MEMORY}/rust.md`]: FACT},
			undeletable: [`${MEMORY}/rust.md`],
		});
		await $.session.start(HEADLESS);

		const removed = await $.tool.call({tool: REMOVE, name: 'rust', reason: 'gone'});

		expect(removed.deny).toContain('it stays in place');
		expect(observed.files.has(`${MEMORY}/rust.md`)).toBe(true);
	});

	test('refuses a name that is no entry', async ($, on) => {
		machineOf(on);
		await $.session.start(HEADLESS);

		const removed = await $.tool.call({tool: REMOVE, name: 'nothing', reason: 'gone'});

		expect(removed.deny).toContain('No memory entry is named nothing');
	});
});

describe('tool rows', () => {
	const ROW = {tool_use_id: 'u1', isRunning: false, isErrored: false, isInterrupted: false};

	function drawnRowsOf(on: On): object[] {
		const drawn: object[] = [];
		on('ui.render', {component: 'ToolUse'}, ($, e) => {
			drawn.push(e.props);
			return {type: 'Text', children: ['row']};
		});

		return drawn;
	}

	test("draws a call of the mod's tool as its label and one field", async ($, on) => {
		const drawn = drawnRowsOf(on);
		const mount = {plugin: 'better-memory', surface: 'terminal', component: 'ToolUse'} as const;

		await $.ui.mount({...mount, props: {...ROW, tool: WRITE, input: RUST_ENTRY}});
		await $.ui.mount({...mount, props: {...ROW, tool: REMOVE, input: {name: 'user-rust', reason: 'Gone.'}}});
		await $.ui.mount({...mount, props: {...ROW, tool: ANSWER, input: {id: 'p1', answer: 'accepted'}}});

		expect(drawn).toEqual([
			{...ROW, tool: 'Save memory', input: {'user-rust': 'The user is new to Rust'}},
			{...ROW, tool: 'Remove memory', input: {'user-rust': 'Gone.'}},
			{...ROW, tool: 'Answer instruction proposal', input: {p1: 'accepted'}},
		]);
	});

	test('draws the label alone while the call is incomplete, and the whole call when expanded', async ($, on) => {
		const drawn = drawnRowsOf(on);
		const mount = {plugin: 'better-memory', surface: 'terminal', component: 'ToolUse'} as const;

		await $.ui.mount({...mount, props: {...ROW, isRunning: true, tool: WRITE, input: {name: 'user-rust'}}});
		await $.ui.mount({...mount, props: {...ROW, tool: WRITE, input: RUST_ENTRY, isExpanded: true}});
		await $.ui.mount({...mount, props: {...ROW, tool: 'mcp__other__send', input: {name: 'x', description: 'y'}}});

		expect(drawn).toEqual([
			{...ROW, isRunning: true, tool: 'Save memory', input: {}},
			{...ROW, tool: WRITE, input: RUST_ENTRY, isExpanded: true},
			{...ROW, tool: 'mcp__other__send', input: {name: 'x', description: 'y'}},
		]);
	});
});

describe('read tracking', () => {
	test('counts reads of an entry', async ($, on) => {
		const observed = machineOf(on, {files: {[`${MEMORY}/rust.md`]: FACT}});
		await $.session.start(HEADLESS);

		await $.tool.call({tool: 'Read', file_path: `${MEMORY}/rust.md`});
		await $.tool.call({tool: 'Read', file_path: `${MEMORY}/rust.md`});

		expect(usesIn(observed).reads?.['rust.md']?.count).toBe(2);
		expect(recordsOf(observed).entries['rust.md']).toBeUndefined();
	});

	test("counts in the session's own use file and leaves another session's untouched", async ($, on) => {
		const other = '{"reads": {"rust.md": {"count": 5, "last": "x"}}}\n';
		const observed = machineOf(on, {files: {[`${MEMORY}/rust.md`]: FACT, [`${DATA}/uses/other.json`]: other}});
		await $.session.start(HEADLESS);

		await $.tool.call({tool: 'Read', file_path: `${MEMORY}/rust.md`});

		expect(observed.files.get(`${DATA}/uses/other.json`)?.text).toBe(other);
		expect(usesIn(observed).reads?.['rust.md']?.count).toBe(1);
	});

	test('marks an unsifted entry as unverified', async ($, on) => {
		machineOf(on, {files: {[`${MEMORY}/rust.md`]: FACT}});
		await $.session.start(HEADLESS);

		const read = await $.tool.call({tool: 'Read', file_path: `${MEMORY}/rust.md`});

		expect(read.context).toEqual([expect.stringContaining('sift has not confirmed this memory entry')]);
	});
});

describe('recall', () => {
	const KEPT = '---\nname: kept\ndescription: kept fact\n---\n\nKept fact.\n';
	const OLD = '---\nname: old\ndescription: old fact\n---\n\nOld fact.\n';
	const NEW = '---\nname: new\ndescription: new fact\n---\n\nNew fact.\n';
	const OTHER = `${HOME}/.claude/projects/-other/memory/other.md`;

	test('shows a promoted entry as is, marks an unsifted one, drops a candidate, and counts what it shows', async ($, on) => {
		const records = {entries: {'kept.md': {state: 'promoted'}, 'new.md': {state: 'candidate'}}};
		const observed = machineOf(on, {
			files: {
				[`${MEMORY}/kept.md`]: KEPT,
				[`${MEMORY}/old.md`]: OLD,
				[`${MEMORY}/new.md`]: NEW,
				[`${DATA}/records.json`]: JSON.stringify(records),
			},
		});
		await $.session.start(HEADLESS);

		const recalled = await $.prompt.attachment({
			type: 'relevant_memories',
			origin: {kind: 'engine'},
			text: recallTextOf([
				{path: `${MEMORY}/kept.md`, text: KEPT, isOld: true},
				{path: `${MEMORY}/new.md`, text: NEW},
				{path: `${MEMORY}/old.md`, text: OLD},
				{path: OTHER, text: NEW},
			]),
		});

		expect(recalled.text).toBe(
			`${RECALL_LEAD}${AGE_LINE}\n\nMemory: ${MEMORY}/kept.md:\n\n${KEPT.trimEnd()}\n\n` +
				`Memory: ${MEMORY}/old.md:\n\n${OLD.trimEnd()}\n\n${UNVERIFIED}\n\n` +
				`Memory: ${OTHER}:\n\n${NEW}`,
		);
		const recalls = usesIn(observed).recalls ?? {};
		expect(Object.keys(recalls).toSorted()).toEqual(['kept.md', 'old.md']);
		expect(recalls['kept.md']?.count).toBe(1);
		expect(usesIn(observed).reads).toEqual({});
	});

	test('leaves the attachment out when every memory it recalls is a candidate', async ($, on) => {
		machineOf(on, {
			files: {
				[`${MEMORY}/new.md`]: NEW,
				[`${DATA}/records.json`]: JSON.stringify({entries: {'new.md': {state: 'candidate'}}}),
			},
		});
		await $.session.start(HEADLESS);

		const recalled = await $.prompt.attachment({
			type: 'relevant_memories',
			origin: {kind: 'engine'},
			text: recallTextOf([{path: `${MEMORY}/new.md`, text: NEW}]),
		});

		expect(recalled.text).toBeNull();
	});

	test('shows a candidate without the note when sift is off', {options: {sift: false}}, async ($, on) => {
		const observed = machineOf(on, {
			files: {
				[`${MEMORY}/new.md`]: NEW,
				[`${DATA}/records.json`]: JSON.stringify({entries: {'new.md': {state: 'candidate'}}}),
			},
		});
		await $.session.start(HEADLESS);
		const text = recallTextOf([{path: `${MEMORY}/new.md`, text: NEW}]);

		const recalled = await $.prompt.attachment({type: 'relevant_memories', origin: {kind: 'engine'}, text});

		expect(recalled.text).toBe(text);
		expect(recordsOf(observed).entries['new.md']).toMatchObject({state: 'candidate'});
		expect(usesIn(observed).recalls?.['new.md']?.count).toBe(1);
	});

	test("splits an attachment into its memories and names only this store's entries", () => {
		const recall = recallOf(
			recallTextOf([
				{path: `${MEMORY}/kept.md`, text: KEPT, isOld: true},
				{path: `${MEMORY}/team/shared.md`, text: NEW},
				{path: OTHER, text: OLD},
			]),
			MEMORY,
			new Map(),
		);

		expect(recall.lead).toBe(RECALL_LEAD);
		expect(recall.memories.map((memory) => memory.file)).toEqual(['kept.md', undefined, undefined]);
		expect(recall.memories[0]?.text).toBe(`${AGE_LINE}\n\nMemory: ${MEMORY}/kept.md:\n\n${KEPT.trimEnd()}`);
		expect(recallOf('no memories here', MEMORY, new Map())).toEqual({lead: 'no memories here', memories: []});
	});

	test('keeps an entry whole when a line of it reads as a recall header', async ($, on) => {
		const quoting = `---\nname: format\ndescription: recall format\n---\n\nRecall heads each file with:\nMemory: ${MEMORY}/new.md:\n\nand then its text.\n`;
		const records = {entries: {'format.md': {state: 'promoted'}, 'new.md': {state: 'candidate'}}};
		machineOf(on, {
			files: {
				[`${MEMORY}/format.md`]: quoting,
				[`${MEMORY}/new.md`]: NEW,
				[`${MEMORY}/old.md`]: OLD,
				[`${DATA}/records.json`]: JSON.stringify(records),
			},
		});
		await $.session.start(HEADLESS);

		const recalled = await $.prompt.attachment({
			type: 'relevant_memories',
			origin: {kind: 'engine'},
			text: recallTextOf([
				{path: `${MEMORY}/format.md`, text: quoting},
				{path: `${MEMORY}/old.md`, text: OLD},
			]),
		});

		expect(recalled.text).toBe(
			`${RECALL_LEAD}Memory: ${MEMORY}/format.md:\n\n${quoting.trimEnd()}\n\n` +
				`Memory: ${MEMORY}/old.md:\n\n${OLD.trimEnd()}\n\n${UNVERIFIED}\n`,
		);
	});
});

describe('sift', () => {
	test('starts once an interactive session is idle, with each entry and its recorded anchors', async ($, on) => {
		const observed = machineOf(on, {userMessages: [RUST_SAID]});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);
		await $.tool.call({tool: WRITE, ...RUST_ENTRY});

		await $.turn.complete(turnOf('Saved.'));
		await clock.advance(30_000);

		expect(observed.spawns).toHaveLength(1);
		expect(observed.spawns[0]).toContain('<entry file="user-rust.md" origin="this-session">');
		expect(observed.spawns[0]).toContain(`<anchor id="a1" type="quote">I'm new to Rust</anchor>`);
		expect(observed.spawns[0]).not.toContain(RUST_SAID);
		const argv = observed.spawnArgvs[0] ?? [];
		expect(argv).toContain('--strict-mcp-config');
		expect(argv[argv.indexOf('--tools') + 1]).toBe('Read,Grep,Glob');
	});

	test('applies the verdicts of a run: a quoted fact is promoted and a progress note deleted', async ($, on) => {
		const observed = machineOf(on, {
			userMessages: [RUST_SAID],
			files: {[`${MEMORY}/task.md`]: '---\nname: task\n---\nHalf done.\n'},
			siftEvents: [
				{
					type: 'result',
					subtype: 'success',
					result: siftAnswerOf([
						{file: 'user-rust.md', action: 'promote', scope: 'machine', anchors: [{anchor: 'a1'}], reason: 'r'},
						{file: 'task.md', action: 'remove', reason: 'progress'},
					]),
				},
			],
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);
		await $.tool.call({tool: WRITE, ...RUST_ENTRY});

		await $.turn.complete(turnOf('Saved.'));
		await clock.advance(30_000);
		await clock.settle();

		expect(recordsOf(observed).entries['user-rust.md']).toMatchObject({
			state: 'promoted',
			anchors: [{type: 'quote', text: "I'm new to Rust"}],
		});
		expect(observed.files.has(`${MEMORY}/task.md`)).toBe(false);
		expect(reportsOf(observed).some((text) => text.includes('## task.md') && text.includes('Half done.'))).toBe(true);
		expect(filesUnder(observed, `${DATA}/archive`)).toEqual([]);
		expect(observed.files.get(`${DATA}/records.json`)?.text).not.toContain('lastSift');
		expect(observed.files.get(`${MEMORY}/MEMORY.md`)?.text).toContain('[user-rust](user-rust.md)');
	});

	test('leaves an entry rewritten while the verdicts of its run applied', async ($, on) => {
		const observed = machineOf(on, {
			userMessages: [RUST_SAID],
			siftEvents: [
				{
					type: 'result',
					subtype: 'success',
					result: siftAnswerOf([{file: 'user-rust.md', action: 'remove', reason: 'one session'}]),
				},
			],
			rewrittenAtReport: {[`${MEMORY}/user-rust.md`]: 'The user is new to Rust and writes compute kernels.\n'},
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);
		await $.tool.call({tool: WRITE, ...RUST_ENTRY});
		await $.turn.complete(turnOf('Saved.'));

		await clock.advance(30_000);
		await clock.settle();

		expect(reportsOf(observed).some((text) => text.includes('## user-rust.md'))).toBe(true);
		expect(observed.files.get(`${MEMORY}/user-rust.md`)?.text).toContain('compute kernels');
	});

	test('keeps an entry written while sift checked it for its verdict', async ($, on) => {
		let release = (): void => undefined;
		let paused = (): void => undefined;
		const isPaused = new Promise<void>((resolve) => {
			paused = resolve;
		});
		const observed = machineOf(on, {
			userMessages: [RUST_SAID],
			siftEvents: [
				{
					type: 'result',
					subtype: 'success',
					result: siftAnswerOf([{file: 'user-rust.md', action: 'remove', reason: 'one session'}]),
				},
			],
			pausedStat: {
				path: `${MEMORY}/user-rust.md`,
				nth: 2,
				onPause: async () =>
					new Promise<void>((resolve) => {
						release = resolve;
						paused();
					}),
			},
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);
		await $.tool.call({tool: WRITE, ...RUST_ENTRY});
		await $.turn.complete(turnOf('Saved.'));
		const sifting = (async () => {
			await clock.advance(30_000);
			await clock.settle();
		})();

		await isPaused;
		const writing = $.tool.call({
			tool: WRITE,
			...RUST_ENTRY,
			fact: 'The user is new to Rust and writes compute kernels.',
		});
		await turnsOf(async () => $.tool.check({tool: 'Bash', input: {command: 'true'}, isReadOnly: true}), 50);
		release();
		await Promise.all([sifting, writing]);
		await turnsOf(async () => $.tool.check({tool: 'Bash', input: {command: 'true'}, isReadOnly: true}), 50);
		await clock.settle();

		expect(observed.files.get(`${MEMORY}/user-rust.md`)?.text).toContain('compute kernels');
		expect(recordsOf(observed).entries['user-rust.md']?.state).toBe('candidate');
	});

	test('hands sift the rules files in force with the CLAUDE.md files', async ($, on) => {
		const observed = machineOf(on, {
			userMessages: [RUST_SAID],
			files: {
				[`${ROOT}/.claude/rules/tabs.md`]: 'Indent with tabs.\n',
				[`${HOME}/.claude/rules/commits.md`]: 'Sign every commit.\n',
			},
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);
		await $.tool.call({tool: WRITE, ...RUST_ENTRY});

		await $.turn.complete(turnOf('Saved.'));
		await clock.advance(30_000);

		expect(observed.spawns[0]).toContain(`- ${ROOT}/.claude/rules/tabs.md`);
		expect(observed.spawns[0]).toContain(`- ${HOME}/.claude/rules/commits.md`);
	});

	test('proposes an instruction only with the words the user said in its session transcript', async ($, on) => {
		const transcript = JSON.stringify({
			type: 'user',
			timestamp: '2026-01-01T00:00:00.000Z',
			message: {role: 'user', content: 'Always run kensai before you push.'},
		});
		const legacy = (name: string): string =>
			`---\nname: ${name}\ndescription: d\ntype: feedback\noriginSessionId: ${ORIGIN}\n---\nA rule.\n`;
		const observed = machineOf(on, {
			files: {
				[`${PROJECT}/${ORIGIN}.jsonl`]: transcript,
				[`${MEMORY}/kensai.md`]: legacy('kensai'),
				[`${MEMORY}/tabs.md`]: legacy('tabs'),
			},
			siftEvents: [
				{
					type: 'result',
					subtype: 'success',
					result: siftAnswerOf([
						{
							file: 'kensai.md',
							action: 'propose-instruction',
							target: 'user',
							instruction: 'Run kensai before a push.',
							anchors: [{quote: 'Always run kensai before you push'}],
							reason: 'r',
						},
						{
							file: 'tabs.md',
							action: 'propose-instruction',
							target: 'project',
							instruction: 'Indent with tabs.',
							anchors: [{quote: 'Always indent with tabs'}],
							reason: 'r',
						},
					]),
				},
			],
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);
		await clock.settle();

		expect(observed.spawns[0]).toContain('<session id="s1">\n<message n="1">\nAlways run kensai before you push.');
		expect(observed.spawns[0]).toContain('<entry file="kensai.md" origin="unknown" session="s1">');
		expect(recordsOf(observed).instructionProposals).toEqual([
			expect.objectContaining({
				instruction: 'Run kensai before a push.',
				anchors: [{type: 'quote', text: 'Always run kensai before you push'}],
			}),
		]);
		expect(observed.files.has(`${MEMORY}/tabs.md`)).toBe(false);
		const report = reportsOf(observed).find((text) => text.includes('# Sift report')) ?? '';
		expect(report).toContain("## Instructions without the user's words");
		expect(report).toContain('- tabs.md, for the project CLAUDE.md: Indent with tabs. (moved to review.md)');
		const review = observed.files.get(`${DATA}/review.md`)?.text ?? '';
		expect(review).toContain('## tabs.md\n\n- Target: the project CLAUDE.md\n- Instruction: Indent with tabs.');
		expect(review).toContain('A rule.');
		expect(review).not.toContain('kensai.md');
	});

	test('hands sift for each entry of a session the words said before its own write', async ($, on) => {
		const said = (text: string, at: number): string =>
			JSON.stringify({type: 'user', timestamp: new Date(at).toISOString(), message: {content: text}});
		const entryOf = (name: string): string => `---\nname: ${name}\noriginSessionId: ${ORIGIN}\n---\nA rule.\n`;
		const proposalOf = (file: string): object => ({
			file,
			action: 'propose-instruction',
			target: 'project',
			instruction: `Instruction of ${file}`,
			anchors: [{quote: 'Always indent with tabs'}],
			reason: 'r',
		});
		const observed = machineOf(on, {
			files: {
				[`${PROJECT}/${ORIGIN}.jsonl`]: [
					said('Always run kensai before you push.', 1_000),
					said('Always indent with tabs.', 3_000),
				].join('\n'),
				[`${MEMORY}/kensai.md`]: entryOf('kensai'),
				[`${MEMORY}/tabs.md`]: entryOf('tabs'),
			},
			mtimes: {[`${MEMORY}/kensai.md`]: 2_000, [`${MEMORY}/tabs.md`]: 4_000},
			siftEvents: [
				{type: 'result', subtype: 'success', result: siftAnswerOf([proposalOf('kensai.md'), proposalOf('tabs.md')])},
			],
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);
		await clock.settle();

		expect(observed.spawns[0]).toContain('<message n="1">\nAlways run kensai before you push.\n</message>\n</session>');
		expect(recordsOf(observed).instructionProposals).toEqual([
			expect.objectContaining({instruction: 'Instruction of tabs.md'}),
		]);
	});

	test('hands sift the first words of a long session for an entry another session changed later', async ($, on) => {
		const said = Array.from({length: 100}, (_, i) =>
			JSON.stringify({type: 'user', timestamp: new Date(i).toISOString(), message: {content: `Message ${i}.`}}),
		);
		const observed = machineOf(on, {
			files: {
				[`${PROJECT}/${ORIGIN}.jsonl`]: said.join('\n'),
				[`${MEMORY}/deploy.md`]: `---\nname: deploy\noriginSessionId: ${ORIGIN}\n---\neu-west\n`,
			},
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);
		await clock.settle();

		expect(observed.spawns[0]).toContain('<message n="1">\nMessage 0.\n</message>');
	});

	test('starts when a session transcript is deleted as sift reads it', async ($, on) => {
		const path = `${PROJECT}/${ORIGIN}.jsonl`;
		const observed = machineOf(on, {
			files: {
				[path]: JSON.stringify({type: 'user', message: {content: 'Deploys go to eu-west.'}}),
				[`${MEMORY}/deploy.md`]: `---\nname: deploy\noriginSessionId: ${ORIGIN}\n---\neu-west\n`,
			},
			deletedElsewhere: [path],
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);

		expect(observed.spawns[0]).toContain('<entry file="deploy.md" origin="unknown">');
	});

	test('turns a promotion into a removal when sift did not read the file it cites', async ($, on) => {
		const observed = machineOf(on, {
			files: {[`${ROOT}/README.md`]: 'x', [`${MEMORY}/a.md`]: FACT, [`${MEMORY}/b.md`]: FACT},
			siftEvents: [
				{
					type: 'assistant',
					message: {content: [{type: 'tool_use', id: 'u1', name: 'Read', input: {file_path: `${ROOT}/README.md`}}]},
				},
				{type: 'user', message: {content: [{type: 'tool_result', tool_use_id: 'u1', content: 'x'}]}},
				{
					type: 'result',
					subtype: 'success',
					result: siftAnswerOf([
						{file: 'a.md', action: 'promote', scope: 'project', anchors: [{file: 'README.md'}], reason: 'r'},
						{file: 'b.md', action: 'promote', scope: 'project', anchors: [{file: 'CHANGELOG.md'}], reason: 'r'},
					]),
				},
			],
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);
		await clock.settle();

		expect(recordsOf(observed).entries['a.md']).toMatchObject({
			state: 'promoted',
			anchors: [{type: 'file', path: 'README.md'}],
			fileHashes: {[`${ROOT}/README.md`]: '2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881'},
		});
		expect(observed.files.has(`${MEMORY}/b.md`)).toBe(false);
	});

	test('records no hash of an anchored file that changed while sift ran, so the entry stays due', async ($, on) => {
		const observed = machineOf(on, {
			files: {[`${ROOT}/README.md`]: 'x', [`${MEMORY}/a.md`]: FACT},
			rewrittenAtReport: {[`${ROOT}/README.md`]: 'y'},
			siftEvents: [
				{
					type: 'assistant',
					message: {content: [{type: 'tool_use', id: 'u1', name: 'Read', input: {file_path: `${ROOT}/README.md`}}]},
				},
				{type: 'user', message: {content: [{type: 'tool_result', tool_use_id: 'u1', content: 'x'}]}},
				{
					type: 'result',
					subtype: 'success',
					result: siftAnswerOf([
						{file: 'a.md', action: 'promote', scope: 'project', anchors: [{file: 'README.md'}], reason: 'r'},
					]),
				},
			],
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);
		await clock.settle();

		expect(recordsOf(observed).entries['a.md']).toMatchObject({state: 'promoted', fileHashes: {}});

		await clock.advance(30_000);
		await clock.settle();

		expect(observed.spawns).toHaveLength(2);
	});

	test('records the hash of the text sift read when an anchored file changes while the hash is taken', async ($, on) => {
		const observed: Observed = machineOf(on, {
			files: {[`${ROOT}/README.md`]: 'x', [`${MEMORY}/a.md`]: FACT},
			pausedStat: {
				path: `${ROOT}/README.md`,
				nth: 1,
				onPause: async () => {
					observed.files.set(`${ROOT}/README.md`, {text: 'y', mtimeMs: Date.now() + 60_000});
				},
			},
			siftEvents: [
				{
					type: 'assistant',
					message: {content: [{type: 'tool_use', id: 'u1', name: 'Read', input: {file_path: `${ROOT}/README.md`}}]},
				},
				{type: 'user', message: {content: [{type: 'tool_result', tool_use_id: 'u1', content: 'x'}]}},
				{
					type: 'result',
					subtype: 'success',
					result: siftAnswerOf([
						{file: 'a.md', action: 'promote', scope: 'project', anchors: [{file: 'README.md'}], reason: 'r'},
					]),
				},
			],
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);
		await clock.settle();

		expect(observed.files.get(`${ROOT}/README.md`)?.text).toBe('y');
		expect(recordsOf(observed).entries['a.md']?.fileHashes).toEqual({
			[`${ROOT}/README.md`]: '2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881',
		});
	});

	test('never starts in a headless run', async ($, on) => {
		const observed = machineOf(on, {userMessages: [RUST_SAID]});
		await $.session.start(HEADLESS);
		await $.tool.call({tool: WRITE, ...RUST_ENTRY});

		await $.turn.complete(turnOf('Saved.'));

		expect(observed.spawns).toEqual([]);
		expect(recordsOf(observed).entries['user-rust.md']?.state).toBe('candidate');
	});

	test('restores the session at the next turn after a reload that skipped session.start', async ($, on) => {
		const observed = machineOf(on, {userMessages: [RUST_SAID], isTerminal: true});
		const clock = mock.clock(on);

		await $.turn.start({text: RUST_SAID, turnId: 't1'});
		await $.tool.call({tool: WRITE, ...RUST_ENTRY});
		await $.turn.complete(turnOf('Saved.'));
		await clock.advance(30_000);

		expect(observed.registered).toContain('write_entry');
		expect(recordsOf(observed).entries['user-rust.md']?.origin?.session).toBe(SESSION);
		expect(observed.spawns).toHaveLength(1);
	});

	test('waits for idle in an interactive session and a new turn cancels the wait', async ($, on) => {
		const observed = machineOf(on, {files: {[`${MEMORY}/rust.md`]: FACT}});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await $.turn.start({text: 'next', turnId: 't2'});
		await clock.settle();

		expect(observed.spawns).toEqual([]);
	});

	test('judges a promoted entry again once a file it anchors changes', async ($, on) => {
		const records = {
			entries: {
				'build.md': {
					state: 'promoted',
					siftedAt: new Date(5_000).toISOString(),
					anchors: [{type: 'file', path: 'Makefile'}],
				},
			},
		};
		const observed = machineOf(on, {
			files: {
				[`${MEMORY}/build.md`]: '---\nname: build\n---\nBuild with make.\n',
				[`${ROOT}/Makefile`]: 'build:\n',
				[`${DATA}/records.json`]: JSON.stringify(records),
			},
			mtimes: {[`${MEMORY}/build.md`]: 1_000, [`${ROOT}/Makefile`]: 9_000},
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);

		expect(observed.spawns).toHaveLength(1);
		expect(observed.spawns[0]).toContain('<entry file="build.md"');
	});

	test('leaves a promoted entry alone when a touched anchor file holds the same text', async ($, on) => {
		const records = {
			entries: {
				'build.md': {
					state: 'promoted',
					siftedAt: new Date(5_000).toISOString(),
					anchors: [
						{type: 'file', path: 'Makefile'},
						{type: 'source', path: '/opt/make/README'},
					],
					fileHashes: {
						[`${ROOT}/Makefile`]: '9dffa09a144a72799a6bd4975c705ab09268e69a971acd630ef2513a344c40a8',
						'/opt/make/README': '9dffa09a144a72799a6bd4975c705ab09268e69a971acd630ef2513a344c40a8',
					},
				},
			},
		};
		const observed = machineOf(on, {
			files: {
				[`${MEMORY}/build.md`]: '---\nname: build\n---\nBuild with make.\n',
				[`${ROOT}/Makefile`]: 'build:\n',
				'/opt/make/README': 'build:\n',
				[`${DATA}/records.json`]: JSON.stringify(records),
			},
			mtimes: {[`${MEMORY}/build.md`]: 1_000, [`${ROOT}/Makefile`]: 9_000, '/opt/make/README': 9_000},
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);

		expect(observed.spawns).toEqual([]);
	});

	test('judges a promoted entry again when a touched anchor file holds other text', async ($, on) => {
		const records = {
			entries: {
				'build.md': {
					state: 'promoted',
					siftedAt: new Date(5_000).toISOString(),
					anchors: [{type: 'file', path: 'Makefile'}],
					fileHashes: {[`${ROOT}/Makefile`]: '9dffa09a144a72799a6bd4975c705ab09268e69a971acd630ef2513a344c40a8'},
				},
			},
		};
		const observed = machineOf(on, {
			files: {
				[`${MEMORY}/build.md`]: '---\nname: build\n---\nBuild with make.\n',
				[`${ROOT}/Makefile`]: 'build:\n\tcargo build\n',
				[`${DATA}/records.json`]: JSON.stringify(records),
			},
			mtimes: {[`${MEMORY}/build.md`]: 1_000, [`${ROOT}/Makefile`]: 9_000},
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);

		expect(observed.spawns).toHaveLength(1);
	});

	test('does not start when no entry is due', async ($, on) => {
		const observed = machineOf(on);
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		await $.turn.complete(turnOf('Done.'));
		await clock.settle();

		expect(observed.spawns).toEqual([]);
	});

	test('registers the answer tool when an instruction proposal is open and records the answer', async ($, on) => {
		const records = {
			entries: {},
			instructionProposals: [
				{id: 'i-1', file: 'tabs.md', target: 'project', instruction: 'Tabs.', reason: 'r', status: 'open', at: 'x'},
			],
		};
		const observed = machineOf(on, {files: {[`${DATA}/records.json`]: JSON.stringify(records)}});
		await $.session.start(HEADLESS);

		await $.tool.call({tool: 'mcp__better-memory__answer_instruction_proposal', id: 'i-1', answer: 'declined'});

		expect(observed.registered).toEqual(['write_entry', 'remove_entry', 'answer_instruction_proposal']);
		expect(recordsOf(observed).instructionProposals[0]?.status).toBe('declined');
		expect(observed.notes).toEqual([]);
	});

	test('notes the open instruction proposals and the review file at the start of an interactive session', async ($, on) => {
		const records = {
			entries: {},
			instructionProposals: [
				{id: 'i-1', file: 'tabs.md', target: 'project', instruction: 'Tabs.', reason: 'r', status: 'open', at: 'x'},
			],
		};
		const observed = machineOf(on, {
			files: {
				[`${DATA}/records.json`]: JSON.stringify(records),
				[`${DATA}/review.md`]: '# Instructions waiting for review\n\n## old.md\n\n- Instruction: Use tabs.\n',
			},
		});

		await $.session.start(INTERACTIVE);

		expect(observed.notes).toHaveLength(1);
		expect(observed.notes[0]).toContain('"type":"user"');
		expect(observed.notes[0]).toContain('`i-1` for the project CLAUDE.md: Tabs.');
		expect(observed.notes[0]).toContain('better-memory moved 1 instructions');
		expect(observed.notes[0]).toContain('/better-memory:sift');
		expect(observed.files.get(`${MEMORY}/MEMORY.md`)?.text).not.toContain('Tabs.');
	});
});

describe('on Windows', () => {
	const START: SessionStartInput = {...HEADLESS, cwd: WINDOWS_ROOT};

	test('keeps the store in the home directory Claude Code takes from USERPROFILE', async ($, on) => {
		const plain = machineOf(on, {isWindows: true, env: {HOME: 'H:\\'}});
		await $.session.start(START);

		expect([...plain.files.keys()].filter((path) => !path.startsWith(keyOf(WINDOWS_PROJECT)))).toEqual([]);
		expect(plain.files.has(keyOf(`${WINDOWS_MEMORY}\\MEMORY.md`))).toBe(true);
	});

	test('keeps the case of the drive letter in the project key, as Claude Code does', async ($, on) => {
		const observed = machineOf(on, {isWindows: true, root: 'd:\\work\\repo'});
		await $.session.start({...START, cwd: 'd:\\work\\repo'});

		const index = `${WINDOWS_HOME}\\.claude\\projects\\d--work-repo\\memory\\MEMORY.md`;
		expect(observed.files.has(keyOf(index))).toBe(true);
	});

	test('keeps the store under `CLAUDE_CONFIG_DIR` when that is set', async ($, on) => {
		const observed = machineOf(on, {isWindows: true, env: {CLAUDE_CONFIG_DIR: 'd:/claude'}});
		await $.session.start(START);

		const written = await $.tool.call({
			tool: 'Write',
			file_path: 'D:\\claude\\projects\\C--work-repo\\memory\\rust.md',
			content: FACT,
		});

		expect(observed.files.has('D:/claude/projects/C--work-repo/memory/MEMORY.md')).toBe(true);
		expect(written.deny).toContain(WRITE);
	});

	test('refuses a write from `~` when `CLAUDE_CONFIG_DIR` spells the home directory in another case', async ($, on) => {
		machineOf(on, {isWindows: true, env: {CLAUDE_CONFIG_DIR: 'c:\\users\\u\\.claude'}});
		await $.session.start(START);

		const {decision} = await $.tool.check({
			tool: 'Bash',
			input: {command: 'cd ~/.claude/projects/C--work-repo && rm memory/rust.md'},
		});

		expect(decision).toBe('deny');
	});

	test('takes a memory directory set from `~\\`', async ($, on) => {
		const observed = machineOf(on, {isWindows: true, settings: {autoMemoryDirectory: '~\\notes\\memory\\'}});
		await $.session.start(START);

		const written = await $.tool.call({
			tool: 'Write',
			file_path: `${WINDOWS_HOME}\\notes\\memory\\rust.md`,
			content: FACT,
		});

		const {decision} = await $.tool.check({tool: 'Bash', input: {command: 'rm /c/Users/u/notes/memory/rust.md'}});

		expect(observed.files.has('C:/Users/u/notes/memory/MEMORY.md')).toBe(true);
		expect(written.deny).toContain(WRITE);
		expect(decision).toBe('deny');
	});

	test('names the tools of the mod in the memory section, which spells the directory with `\\`', async ($, on) => {
		machineOf(on, {isWindows: true});
		await $.session.start(START);

		const {text} = await $.prompt.section({
			name: 'memory',
			text: BUILT_IN_SECTION.replace(`${MEMORY}/`, () => `${WINDOWS_MEMORY}\\`),
		});

		expect(text).toContain(WRITE);
		expect(text).not.toContain('write to it directly');
	});

	test('refuses a Write or Edit in the memory directory in each spelling of its path', async ($, on) => {
		const observed = machineOf(on, {isWindows: true});
		await $.session.start(START);
		const spellings = [
			`${WINDOWS_MEMORY}\\rust.md`,
			keyOf(`${WINDOWS_MEMORY}\\rust.md`),
			`c${WINDOWS_MEMORY.slice(1)}\\rust.md`,
			`${WINDOWS_MEMORY}\\..\\memory\\rust.md`,
			`${WINDOWS_MEMORY.toLowerCase()}\\..\\.\\memory\\rust.md`,
			'/c/Users/u/.claude/projects/C--work-repo/memory/rust.md',
		];

		const written = await Promise.all(
			spellings.flatMap((path) => [
				$.tool.call({tool: 'Write', file_path: path, content: FACT}),
				$.tool.call({tool: 'Edit', file_path: path, old_string: 'a', new_string: 'b'}),
			]),
		);
		await $.tool.call({tool: 'Write', file_path: `${WINDOWS_ROOT}\\notes.md`, content: FACT});

		expect(written.map((result) => result.deny?.includes(WRITE))).toEqual(written.map(() => true));
		expect(observed.calls).toEqual(['Write']);
	});

	test('refuses a Bash write to the memory directory in each spelling of its path, and passes other commands', async ($, on) => {
		machineOf(on, {isWindows: true});
		await $.session.start(START);
		const writes = [
			`rm '${WINDOWS_MEMORY}\\rust.md'`,
			`rm '${WINDOWS_MEMORY.toLowerCase()}\\rust.md'`,
			`echo x > "${WINDOWS_MEMORY.replaceAll('\\', '\\\\')}\\\\rust.md"`,
			`rm ${keyOf(WINDOWS_MEMORY)}/rust.md`,
			'rm /c/Users/u/.claude/projects/C--work-repo/memory/rust.md',
			'rm ~/.claude/projects/C--work-repo/memory/rust.md',
			'cd /c/Users/u/.claude/projects/C--work-repo && rm memory/rust.md',
			'cd /c/users/u/.claude/projects/c--work-repo && rm Memory/rust.md',
		];
		const others = [
			`cat '${WINDOWS_MEMORY}\\rust.md'`,
			`rm '${WINDOWS_DATA}\\review.md'`,
			`rm '${WINDOWS_ROOT}\\notes.md'`,
		];
		const decisionOf = async (command: string): Promise<string> =>
			(await $.tool.check({tool: 'Bash', input: {command}})).decision;

		expect(await Promise.all(writes.map(decisionOf))).toEqual(writes.map(() => 'deny'));
		expect(await Promise.all(others.map(decisionOf))).toEqual(others.map(() => 'allow'));
	});

	test('refuses a PowerShell command that changes the memory directory, and passes other commands', async ($, on) => {
		machineOf(on, {isWindows: true});
		await $.session.start(START);
		const entry = `${WINDOWS_MEMORY}\\rust.md`;
		const writes = [
			`Remove-Item -LiteralPath '${entry}' -Confirm:$false`,
			'Remove-Item "$env:USERPROFILE\\.claude\\projects\\C--work-repo\\memory\\rust.md"',
			'del ~\\.claude\\projects\\C--work-repo\\memory\\rust.md',
			`Get-ChildItem ${WINDOWS_MEMORY} -Filter *.md | remove-item`,
			`Get-ChildItem ${WINDOWS_MEMORY} | ForEach-Object { ri $_.FullName }`,
			`Set-Location ${WINDOWS_PROJECT}; Set-Content memory\\rust.md 'x'`,
			'cd "$env:USERPROFILE\\.claude\\projects\\C--work-repo"; ri memory\\rust.md',
			`Get-ChildItem "${WINDOWS_MEMORY}\\"; Remove-Item "${entry}"`,
			`$text = 'x'; $text | Out-File -Encoding utf8 "${entry}"`,
			`'x' > ${entry}`,
			`$old = Copy-Item notes.md ${entry} -PassThru`,
			`[System.IO.File]::WriteAllText('${entry}', 'x')`,
			`@'\nthe user's note\n'@ | Set-Content '${entry}'`,
		];
		const others = [
			`Get-Content '${entry}' 2>$null; Get-ChildItem "${WINDOWS_MEMORY}\\" 2>&1 | Select-Object Name`,
			`foreach ($f in Get-ChildItem ${WINDOWS_MEMORY}) { $n = $f.Name; "rm $n > x" }`,
			`Write-Output @'\nuser's file; rm x > y\n'@; Get-Content ${entry}`,
			`Remove-Item '${WINDOWS_DATA}\\review.md'`,
			`Remove-Item '${WINDOWS_ROOT}\\notes.md'`,
		];
		const decisionOf = async (command: string): Promise<string> =>
			(await $.tool.check({tool: 'PowerShell', input: {command}})).decision;

		expect(await Promise.all(writes.map(decisionOf))).toEqual(writes.map(() => 'deny'));
		expect(await Promise.all(others.map(decisionOf))).toEqual(others.map(() => 'allow'));
	});

	test('keeps a PowerShell command the session ran as an anchor, and no read of an entry', async ($, on) => {
		const observed = machineOf(on, {isWindows: true});
		await $.session.start(START);
		const entryRead = 'Get-Content "$env:USERPROFILE\\.claude\\projects\\C--work-repo\\memory\\old.md"';
		observed.uses.push(
			useOf('p1', 'PowerShell', {command: 'Get-Command rg'}),
			useOf('p2', 'PowerShell', {command: entryRead}),
		);

		const saved = await $.tool.call({
			tool: WRITE,
			...RUST_ENTRY,
			anchors: [{command: 'Get-Command rg'}, {command: entryRead}],
		});

		expect(saved.result).toBe('Saved user-rust.md.');
		expect(recordsOf(observed, WINDOWS_DATA).entries['user-rust.md']?.anchors).toEqual([
			{type: 'command', tool: 'PowerShell', input: 'Get-Command rg', output: 'out'},
		]);
	});

	test('confirms a file the session read, cited with either separator, and no file of the memory directory', async ($, on) => {
		const lowerEntry = `C${WINDOWS_MEMORY.slice(1).toLowerCase()}\\old.md`;
		const dottedEntry = lowerEntry.replace('\\memory\\', '\\.\\memory\\');
		const observed = machineOf(on, {
			isWindows: true,
			files: {
				[`${WINDOWS_ROOT}\\src\\a.ts`]: 'a',
				[`${WINDOWS_ROOT}\\src\\b.ts`]: 'b',
				[`${WINDOWS_ROOT}\\SRC\\b.ts`]: 'b',
				'D:\\tools\\rg\\README.md': 'rg',
				[`${WINDOWS_MEMORY}\\old.md`]: FACT,
				[lowerEntry]: FACT,
			},
			transcript: [
				{
					type: 'assistant',
					message: {
						content: [{type: 'tool_use', id: 't1', name: 'Read', input: {file_path: `${WINDOWS_ROOT}\\src\\b.ts`}}],
					},
				},
				{type: 'user', message: {content: [{type: 'tool_result', tool_use_id: 't1', content: 'b'}]}},
			],
		});
		await $.session.start(START);
		for (const path of [
			`${WINDOWS_ROOT}\\src\\a.ts`,
			'D:\\tools\\rg\\README.md',
			`${WINDOWS_MEMORY}\\old.md`,
			lowerEntry,
			dottedEntry,
		]) {
			await $.tool.call({tool: 'Read', file_path: path});
		}

		const saved = await $.tool.call({
			tool: WRITE,
			...RUST_ENTRY,
			anchors: [
				{file: 'src\\a.ts'},
				{file: './src/a.ts'},
				{file: 'SRC/b.ts'},
				{file: 'd:/tools/rg/README.md'},
				{file: `${WINDOWS_MEMORY}\\old.md`},
				{file: lowerEntry},
				{file: dottedEntry},
			],
		});

		expect(saved.result).toBe('Saved user-rust.md.');
		expect(recordsOf(observed, WINDOWS_DATA).entries['user-rust.md']?.anchors).toEqual([
			{type: 'file', path: 'src/a.ts'},
			{type: 'file', path: 'SRC/b.ts'},
			{type: 'source', path: 'D:/tools/rg/README.md'},
		]);
	});

	test('counts a read and a recall of an entry', async ($, on) => {
		const path = `${WINDOWS_MEMORY}\\old.md`;
		const observed = machineOf(on, {isWindows: true, files: {[path]: FACT}});
		await $.session.start(START);

		const read = await $.tool.call({tool: 'Read', file_path: path});
		const recalled = await $.prompt.attachment({
			type: 'relevant_memories',
			origin: {kind: 'engine'},
			text: recallTextOf([{path, text: FACT}]),
		});

		expect(read.context).toEqual([UNVERIFIED]);
		expect(recalled.text).toContain(UNVERIFIED);
		const uses = usesIn(observed, SESSION, WINDOWS_DATA);
		expect(uses.reads?.['old.md']?.count).toBe(1);
		expect(uses.recalls?.['old.md']?.count).toBe(1);
	});

	test('applies the verdicts of a sift run that read files by their Windows paths', async ($, on) => {
		const said = (text: string, at: number): string =>
			JSON.stringify({type: 'user', timestamp: new Date(at).toISOString(), message: {content: text}});
		const transcript = [said('Deploys go to eu-west.', 1_000), said('Said after the write.', 3_000)].join('\n');
		const reads = [
			{id: 'r1', name: 'Read', input: {file_path: `${WINDOWS_ROOT}\\deploy\\prod.yaml`}, content: 'eu-west'},
			{id: 'r2', name: 'Grep', input: {pattern: 'x'}, content: `${WINDOWS_ROOT}\\Makefile:3:x`},
		];
		const observed = machineOf(on, {
			isWindows: true,
			files: {
				[`${WINDOWS_PROJECT}\\${ORIGIN}.jsonl`]: transcript,
				[`${WINDOWS_MEMORY}\\deploy.md`]: `---\nname: deploy\noriginSessionId: ${ORIGIN}\n---\neu-west\n`,
				[`${WINDOWS_MEMORY}\\progress.md`]: '---\nname: progress\n---\nHalf done.\n',
				[`${WINDOWS_ROOT}\\deploy\\prod.yaml`]: 'eu-west',
				[`${WINDOWS_ROOT}\\Makefile`]: 'x',
			},
			mtimes: {[`${WINDOWS_MEMORY}\\deploy.md`]: 2_000},
			siftEvents: [
				...reads.flatMap(({id, name, input, content}) => [
					{type: 'assistant', message: {content: [{type: 'tool_use', id, name, input}]}},
					{type: 'user', message: {content: [{type: 'tool_result', tool_use_id: id, content}]}},
				]),
				{
					type: 'result',
					subtype: 'success',
					result: siftAnswerOf([
						{
							file: 'deploy.md',
							action: 'promote',
							scope: 'project',
							anchors: [{file: 'deploy/prod.yaml'}, {file: 'Makefile'}],
							reason: 'r',
						},
						{file: 'progress.md', action: 'remove', reason: 'r'},
					]),
				},
			],
		});
		const clock = mock.clock(on);
		await $.session.start({...INTERACTIVE, cwd: WINDOWS_ROOT});

		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);
		await clock.settle();

		expect(observed.spawns[0]).toContain('Deploys go to eu-west.');
		expect(observed.spawns[0]).not.toContain('Said after the write.');
		expect(recordsOf(observed, WINDOWS_DATA).entries).toEqual({
			'deploy.md': expect.objectContaining({
				state: 'promoted',
				anchors: [
					{type: 'file', path: 'deploy/prod.yaml'},
					{type: 'file', path: 'Makefile'},
				],
			}),
		});
		expect(observed.files.has(keyOf(`${WINDOWS_MEMORY}\\progress.md`))).toBe(false);
	});
});

describe('settings', () => {
	test('registers nothing when the mod is off', {options: {enabled: false}}, async ($, on) => {
		const observed = machineOf(on);
		await $.session.start(HEADLESS);

		await $.tool.call({tool: 'Write', file_path: `${MEMORY}/rust.md`, content: FACT});

		expect(observed.calls).toEqual(['Write']);
		expect(observed.registered).toEqual([]);
	});

	test(
		'keeps the tools and lists candidates in MEMORY.md, but never sifts, when sift is off',
		{options: {sift: false}},
		async ($, on) => {
			const observed = machineOf(on, {userMessages: [RUST_SAID]});
			const clock = mock.clock(on);
			await $.session.start(INTERACTIVE);
			await $.tool.call({tool: WRITE, ...RUST_ENTRY});

			await $.turn.complete(turnOf('Saved.'));
			await clock.advance(30_000);
			const read = await $.tool.call({tool: 'Read', file_path: `${MEMORY}/user-rust.md`});

			expect(observed.spawns).toEqual([]);
			expect(observed.files.get(`${MEMORY}/MEMORY.md`)?.text).toContain('[user-rust](user-rust.md)');
			expect(read.context).toBeUndefined();
		},
	);

	test("sits out a session whose auto memory is off, as sift's own process runs", async ($, on) => {
		const observed = machineOf(on, {
			files: {
				[`${MEMORY}/rust.md`]: FACT,
				[`${DATA}/review.md`]: '# Instructions waiting for review\n\n## old.md\n\n- Instruction: Use tabs.\n',
			},
			settings: {autoMemoryEnabled: false},
		});
		const clock = mock.clock(on);
		await $.session.start(INTERACTIVE);

		const read = await $.tool.call({tool: 'Read', file_path: `${MEMORY}/rust.md`});
		await $.tool.call({tool: 'Write', file_path: `${MEMORY}/note.md`, content: FACT});
		const shell = await $.tool.check({tool: 'Bash', input: {command: `rm ${MEMORY}/rust.md`}});
		const recall = recallTextOf([{path: `${MEMORY}/rust.md`, text: FACT}]);
		const recalled = await $.prompt.attachment({type: 'relevant_memories', origin: {kind: 'engine'}, text: recall});
		await $.turn.complete(turnOf('Done.'));
		await clock.advance(30_000);

		expect(read.context).toBeUndefined();
		expect(recalled.text).toBe(recall);
		expect(observed.calls).toEqual(['Read', 'Write']);
		expect(shell.decision).toBe('allow');
		expect(observed.registered).toEqual([]);
		expect(observed.notes).toEqual([]);
		expect(observed.spawns).toEqual([]);
		expect(observed.files.has(`${DATA}/records.json`)).toBe(false);
		expect(observed.files.has(`${MEMORY}/MEMORY.md`)).toBe(false);
	});

	test('sits out a session with no built-in tools, as a `--tools ""` run starts one', async ($, on) => {
		const observed = machineOf(on, {tools: [{name: 'mcp__other__send', description: 'Sends.', mcp: true}]});
		await $.session.start(HEADLESS);

		const section = await $.prompt.section({name: 'memory', text: BUILT_IN_SECTION});

		expect(section.text).toBe(BUILT_IN_SECTION);
		expect(observed.registered).toEqual([]);
		expect(filesUnder(observed, DATA)).toEqual([]);
	});
});

describe('retention', () => {
	test("deletes reports, use files, and answered instruction proposals older than Claude Code's transcript period", async ($, on) => {
		const day = 86_400_000;
		const proposal = (id: string, status: string, answeredAt?: string): object => ({
			id,
			file: `${id}.md`,
			target: 'project',
			instruction: id,
			reason: 'r',
			status,
			at: new Date(Date.now() - 40 * day).toISOString(),
			...(answeredAt === undefined ? {} : {answeredAt}),
		});
		const records = {
			entries: {},
			instructionProposals: [
				proposal('open-old', 'open'),
				proposal('answered-old', 'declined', new Date(Date.now() - 20 * day).toISOString()),
				proposal('answered-new', 'accepted', new Date(Date.now() - day).toISOString()),
			],
		};
		const observed = machineOf(on, {
			settings: {cleanupPeriodDays: 14},
			files: {
				[`${DATA}/records.json`]: JSON.stringify(records),
				[`${DATA}/reports/old.md`]: 'old',
				[`${DATA}/reports/new.md`]: 'new',
				[`${DATA}/uses/old.json`]: '{}',
				[`${DATA}/uses/new.json`]: '{}',
			},
			mtimes: {[`${DATA}/reports/old.md`]: Date.now() - 15 * day, [`${DATA}/uses/old.json`]: Date.now() - 15 * day},
		});

		await $.session.start(HEADLESS);

		expect(observed.files.has(`${DATA}/reports/old.md`)).toBe(false);
		expect(observed.files.has(`${DATA}/reports/new.md`)).toBe(true);
		expect(observed.files.has(`${DATA}/uses/old.json`)).toBe(false);
		expect(observed.files.has(`${DATA}/uses/new.json`)).toBe(true);
		expect(recordsOf(observed).instructionProposals.map((kept) => kept.instruction)).toEqual([
			'open-old',
			'answered-new',
		]);
	});

	test('starts when an expired report is gone already or cannot be deleted', async ($, on) => {
		const gone = `${DATA}/reports/gone.md`;
		const locked = `${DATA}/reports/locked.md`;
		const observed = machineOf(on, {
			files: {[gone]: 'old', [locked]: 'old'},
			mtimes: {[gone]: 0, [locked]: 0},
			deletedElsewhere: [gone],
			undeletable: [locked],
		});

		await $.session.start(HEADLESS);

		expect(observed.files.has(locked)).toBe(true);
		expect(observed.files.has(`${MEMORY}/MEMORY.md`)).toBe(true);
	});
});

describe('anchors', () => {
	test('keeps a quote the user said', () => {
		const quote = {kind: 'quote', value: "I'm new to   Rust"} as const;

		expect(anchorOf(quote, contextOf({userTexts: ["FYI I'm new to Rust."]}))).toEqual({
			type: 'quote',
			text: "I'm new to   Rust",
		});
		expect(anchorOf(quote, contextOf({userTexts: ['something else']}))).toContain('not in the user');
		expect(anchorOf({kind: 'quote', value: 'Rust'}, contextOf({userTexts: ['Rust']}))).toContain('too short');
	});

	test('turns a command the session ran into an anchor with the output around the fact', () => {
		const help = `${'other flag. '.repeat(400)}-r, --replace <TEXT> rewrites each match. ${'more. '.repeat(400)}`;
		const context = contextOf({
			reader: 'this session',
			entryText: 'ripgrep --replace rewrites each match',
			calls: [useOf('b', 'Bash', {command: 'rg --help | less'}, {text: help})],
		});

		const anchor = anchorOf({kind: 'command', value: 'rg --help'}, context);

		expect(anchor).toMatchObject({type: 'command', tool: 'Bash', input: 'rg --help | less'});
		expect(typeof anchor === 'object' && anchor.type === 'command' && anchor.output).toContain('--replace <TEXT>');
		expect(anchorOf({kind: 'command', value: 'cargo test'}, context)).toContain(
			'this session has no run of it that can back an entry',
		);
	});

	test('confirms a recorded anchor: quote and command as kept, file and url only when read again', () => {
		const recorded = [
			{type: 'quote', text: 'said it'},
			{type: 'file', path: 'src/a.ts'},
			{type: 'uri', url: 'https://docs.rs/x'},
			{type: 'command', tool: 'Bash', input: 'rg --help', output: '-r'},
		] as const;
		const fresh = contextOf({recorded, reads: new Set([`${ROOT}/src/a.ts`]), urls: new Set(['https://docs.rs/x'])});
		const stale = contextOf({recorded});

		expect(anchorOf({kind: 'anchor', value: 'a1'}, stale)).toEqual(recorded[0]);
		expect(anchorOf({kind: 'anchor', value: 'a4'}, stale)).toEqual(recorded[3]);
		expect(anchorOf({kind: 'anchor', value: 'a2'}, fresh)).toEqual({type: 'file', path: 'src/a.ts'});
		expect(anchorOf({kind: 'anchor', value: 'a2'}, stale)).toContain('sift has no read of it that can back an entry');
		expect(anchorOf({kind: 'anchor', value: 'a3'}, fresh)).toEqual({type: 'uri', url: 'https://docs.rs/x'});
		expect(anchorOf({kind: 'anchor', value: 'a3'}, stale)).toContain('sift did not fetch it');
		expect(anchorOf({kind: 'anchor', value: 'a9'}, fresh)).toContain('not recorded with the entry');
	});

	test('accepts a file the reader read and a URL it fetched', () => {
		const context = contextOf({
			reads: new Set([`${ROOT}/src/a.ts`, '/opt/rg/README']),
			urls: new Set(['https://docs.rs/x']),
		});

		expect(anchorOf({kind: 'file', value: './src/a.ts'}, context)).toEqual({type: 'file', path: 'src/a.ts'});
		expect(anchorOf({kind: 'file', value: '/opt/rg/README'}, context)).toEqual({
			type: 'source',
			path: '/opt/rg/README',
		});
		expect(anchorOf({kind: 'file', value: 'README.md'}, context)).toContain(
			'sift has no read of it that can back an entry',
		);
		expect(anchorOf({kind: 'file', value: 'src/../../etc/passwd'}, context)).toContain('leaves its directory');
		expect(anchorOf({kind: 'url', value: 'https://docs.rs/x/#flags'}, context)).toEqual({
			type: 'uri',
			url: 'https://docs.rs/x/#flags',
		});
		expect(anchorOf({kind: 'url', value: 'https://example.com'}, context)).toContain('sift did not fetch it');
	});

	test('collects the calls that can show a fact, from the whole transcript', () => {
		const messages: SessionMessage[] = [
			{role: 'user', text: 'first prompt', toolUses: []},
			{role: 'assistant', text: '', toolUses: [useOf('a', 'Bash', {command: 'ls'})]},
			{role: 'user', text: 'second prompt', toolUses: []},
			{
				role: 'assistant',
				text: '',
				toolUses: [
					useOf('c', 'Bash', {command: 'false'}, {isError: true}),
					useOf('d', 'Read', {file_path: `${MEMORY}/old.md`}),
					useOf('h', 'Bash', {command: 'cat ~/.claude/projects/-repo/memory/old.md'}),
					useOf('i', 'Bash', {command: 'cd "$HOME/.claude/projects/-repo" && cat memory/old.md'}),
					useOf('e', 'TodoWrite', {todos: []}),
					useOf('m', WRITE, {name: 'x'}),
					useOf('j', 'Bash', {command: 'cat ~/memory/old.md'}),
					useOf('k', 'Bash', {command: `cat ${PROJECT}/x/../memory/old.md`}),
					useOf('l', 'Bash', {command: `cat ${ROOT}/docs/memory/a.md`}),
					useOf('n', 'Read', {file_path: `${ROOT}/docs/memory/a.md`}),
					useOf('o', 'Bash', {command: 'cat "$HOME/docs/memory/old.md"'}),
					useOf('p', 'Read', {file_path: `${HOME}/docs/memory/old.md`}),
					useOf('q', 'Bash', {command: `cat /tmp${HOME}/memory/old.md`}),
					useOf('r', 'Bash', {command: `cat ${PROJECT}/x~y/../memory/old.md`}),
					useOf('s', 'Bash', {command: `cd "${PROJECT}" && rg -n "memory" ${ROOT}/docs`}),
					useOf('t', 'Bash', {command: `cd ${PROJECT} && rg -n rust memory`}),
					useOf('u', 'Bash', {command: `cd ${PROJECT} && rg -erust memory ${ROOT}`}),
					useOf('v', 'Bash', {command: `cd ${PROJECT} && rg memory`}),
					useOf('f', 'WebFetch', {url: 'https://docs.rs/-repo/memory/x'}),
				],
			},
		];
		const idsFor = (memoryDir: string): string[] =>
			evidenceCallsOf(messages, {memoryDir, projectDir: PROJECT, home: HOME}).map((call) => call.tool_use_id);

		expect(idsFor(MEMORY)).toEqual(['a', 'j', 'l', 'n', 'o', 'p', 'q', 's', 'f']);
		expect(idsFor(`${HOME}/memory`)).toEqual(['a', 'd', 'h', 'i', 'k', 'l', 'n', 'o', 'p', 'q', 'r', 's', 'f']);
		expect(idsFor(`${HOME}/docs/memory`)).toEqual([
			'a',
			'd',
			'h',
			'i',
			'j',
			'k',
			'l',
			'n',
			'q',
			'r',
			's',
			't',
			'u',
			'v',
			'f',
		]);
	});

	test('reads the files a Read opened and a Grep searched or printed', () => {
		const calls = [
			useOf('r', 'Read', {file_path: '/repo/a.ts'}),
			useOf('g', 'Grep', {pattern: 'x', path: '/repo/src'}, {text: '/repo/src/b.ts:12:x\n/repo/src/c.ts'}),
		];

		expect(readsOf(calls)).toEqual(new Set(['/repo/a.ts', '/repo/src', '/repo/src/b.ts']));
	});
});

describe('entries', () => {
	test('parses a write_entry call and says what is wrong with a bad one', () => {
		expect(entryInputOf(RUST_ENTRY)).toEqual({
			name: 'user-rust',
			type: 'user',
			description: 'The user is new to Rust',
			fact: 'The user is new to Rust and works mostly on parallel compute.',
			citations: [{kind: 'quote', value: "I'm new to Rust"}],
		});
		expect(entryInputOf({...RUST_ENTRY, name: '../escape'})).toContain('needs a name');
		expect(entryInputOf({...RUST_ENTRY, name: 'memory'})).toContain('needs a name');
		expect(entryInputOf({...RUST_ENTRY, type: 'plan'})).toContain('needs a type');
		expect(entryInputOf({...RUST_ENTRY, anchors: [{guess: 'x'}]})).toContain('at least one anchor');
	});

	test('writes frontmatter that reads back, quoting a description YAML would misread', () => {
		const input: EntryInput = {
			name: 'deploy',
			type: 'project',
			description: 'Deploy target: eu-west',
			fact: 'Production deploys to eu-west.',
			citations: [],
		};

		const text = entryTextOf(input);

		expect(text).toContain('description: "Deploy target: eu-west"');
		expect(frontmatterOf(text)).toEqual({name: 'deploy', description: 'Deploy target: eu-west', type: 'project'});
	});
});

describe('verdicts', () => {
	test('reads the last JSON block and drops verdicts for files outside the batch', () => {
		const answer = `prose\n\`\`\`json\n{"verdicts":[]}\n\`\`\`\nmore\n${siftAnswerOf([
			{file: 'a.md', action: 'remove', reason: 'x'},
			{file: 'z.md', action: 'remove', reason: 'x'},
			{file: 'a.md', action: 'promote', reason: 'dup'},
		])}`;

		expect(parseVerdicts(answer, ['a.md'])).toEqual([{file: 'a.md', action: 'remove', reason: 'x'}]);
	});

	test('reads the anchors sift cites and ignores kinds sift cannot cite', () => {
		const answer = siftAnswerOf([
			{
				file: 'a.md',
				action: 'promote',
				scope: 'machine',
				anchors: [{anchor: 'a1'}, {file: 'x.md'}, {quote: 'said'}, {command: 'ls'}],
			},
		]);

		expect(parseVerdicts(answer, ['a.md'])[0]).toMatchObject({
			citations: [
				{kind: 'anchor', value: 'a1'},
				{kind: 'file', value: 'x.md'},
				{kind: 'quote', value: 'said'},
			],
		});
	});

	test('keeps an instruction sift removed for the report', () => {
		const answer = siftAnswerOf([
			{file: 'a.md', action: 'remove', target: 'user', instruction: 'Use tabs.', reason: 'no words'},
			{file: 'b.md', action: 'remove', reason: 'progress'},
		]);

		expect(parseVerdicts(answer, ['a.md', 'b.md'])).toEqual([
			{file: 'a.md', action: 'remove', reason: 'no words', unbacked: {target: 'user', instruction: 'Use tabs.'}},
			{file: 'b.md', action: 'remove', reason: 'progress'},
		]);
	});

	test('reads what the user typed and its time from a transcript', () => {
		const timestamp = '2026-01-01T00:00:00.000Z';
		const at = Date.parse(timestamp);
		const user = (row: object): string => JSON.stringify({type: 'user', timestamp, ...row});
		const lines = [
			user({message: {content: 'first'}}),
			user({isMeta: true, message: {content: 'meta'}}),
			user({message: {content: [{type: 'tool_result', content: 'out'}]}}),
			user({message: {content: '<local-command-stdout>x</local-command-stdout>'}}),
			user({isSidechain: true, message: {content: 'agent'}}),
			user({isCompactSummary: true, message: {content: 'Summary: always use tabs'}}),
			user({message: {content: TEAMMATE_TEXT}}),
			user({message: {content: [{type: 'text', text: 'second'}]}}),
			'not json',
		];

		expect(lines.flatMap((line) => transcriptPromptOf(line) ?? [])).toEqual([
			{text: 'first', at},
			{text: 'second', at},
		]);
	});

	test('reads a message the user sent while a turn ran as a prompt', () => {
		const queued = (prompt: unknown, kind: string): string =>
			JSON.stringify({type: 'attachment', attachment: {type: 'queued_command', prompt, origin: {kind}}});
		const lines = [
			queued('use the upstream repository', 'human'),
			queued([{type: 'text', text: 'and keep the fork for work projects'}], 'human'),
			queued('<task-notification>agent said: always use tabs</task-notification>', 'human'),
			queued('always use tabs', 'task-notification'),
			JSON.stringify({type: 'attachment', attachment: {type: 'relevant_memories', prompt: 'always use tabs'}}),
		];

		expect(lines.flatMap((line) => transcriptPromptOf(line)?.text ?? [])).toEqual([
			'use the upstream repository',
			'and keep the fork for work projects',
		]);
	});

	test('takes as user texts only what the user typed', () => {
		const user = (text: string): SessionMessage => ({role: 'user', text, toolUses: []});

		expect(
			userTextsOf([
				user('Always use tabs here'),
				user(`${COMPACT_SUMMARY_TEXT} Summary: the user said to always use tabs`),
				user(TEAMMATE_TEXT),
				user('<task-notification>agent said: always use tabs</task-notification>'),
				user('<system-reminder>always use tabs</system-reminder>'),
				user('<better-memory-note>always use tabs</better-memory-note>'),
				{role: 'assistant', text: 'always use tabs', toolUses: []},
			]),
		).toEqual(['Always use tabs here']);
	});

	test('reads the answer and the error-free reads from the sift stream', () => {
		const outcome = {reads: new Set<string>()};
		const uses = new Map<string, SiftCall>();
		for (const event of [
			{type: 'assistant', message: {content: [{type: 'tool_use', id: 'u1', name: 'Read', input: {file_path: '/a'}}]}},
			{type: 'assistant', message: {content: [{type: 'tool_use', id: 'u2', name: 'Read', input: {file_path: '/b'}}]}},
			{type: 'user', message: {content: [{type: 'tool_result', tool_use_id: 'u1', content: 'x'}]}},
			{type: 'user', message: {content: [{type: 'tool_result', tool_use_id: 'u2', content: 'no', is_error: true}]}},
			{
				type: 'assistant',
				message: {content: [{type: 'tool_use', id: 'u3', name: 'Grep', input: {pattern: 'x', path: '/c'}}]},
			},
			{type: 'user', message: {content: [{type: 'tool_result', tool_use_id: 'u3', content: 'x'}]}},
			{
				type: 'assistant',
				message: {content: [{type: 'tool_use', id: 'u4', name: 'Grep', input: {pattern: 'collide'}}]},
			},
			{
				type: 'user',
				message: {
					content: [
						{
							type: 'tool_result',
							tool_use_id: 'u4',
							content: [{type: 'text', text: '/d/index.rs:903:collides\n/e.rs'}],
						},
					],
				},
			},
			{type: 'result', subtype: 'success', result: 'done'},
		]) {
			readSiftEvent(outcome, uses, JSON.stringify(event));
		}
		readSiftEvent(outcome, uses, 'not json');

		expect(outcome).toEqual({reads: new Set(['/a', '/c', '/d/index.rs']), answer: 'done'});
	});

	test('migrates records written before anchors', () => {
		const records = parseRecords(
			JSON.stringify({
				entries: {
					'a.md': {
						state: 'promoted',
						origin: 's0',
						writtenAt: 'w',
						evidence: 'said it',
						premise: ['path: x.md', 'prose'],
					},
					'b.md': {
						state: 'promoted',
						premise: ['Known ripgrep behavior, not run here'],
						reads: {count: 3, last: 'x'},
					},
				},
			}),
		);

		expect(records.entries['a.md']).toEqual({
			state: 'promoted',
			origin: {session: 's0', at: 'w'},
			anchors: [
				{type: 'quote', text: 'said it'},
				{type: 'file', path: 'x.md'},
			],
		});
		expect(records.entries['b.md']).toEqual({state: 'promoted'});
	});

	test('reads path premises and ignores paths that leave the project', () => {
		expect(pathPremisesOf(['path: ./src/a.ts', 'path: ../etc/passwd', 'the config says x'])).toEqual(['src/a.ts']);
	});
});

describe('pages', () => {
	test('reads a GitHub file page from its raw content', () => {
		expect(rawUrlOf('https://github.com/BurntSushi/ripgrep/blob/master/GUIDE.md')).toBe(
			'https://raw.githubusercontent.com/BurntSushi/ripgrep/master/GUIDE.md',
		);
		expect(rawUrlOf('https://docs.rs/x')).toBe('https://docs.rs/x');
	});

	test('turns a page into the passages that share words with the entry', () => {
		const html =
			'<html><head><title>t</title></head><body><script>x()</script><p>Use &lt;b&gt; &amp; more</p></body></html>';
		const page = `${'filler text here. '.repeat(400)}The --replace flag rewrites each match in the output. ${'more filler. '.repeat(400)}`;

		expect(pageTextOf(html, 'text/html; charset=utf-8')).toBe('Use <b> & more');
		expect(excerptOf(page, 'ripgrep replace flag rewrites matches', 6_000).length).toBeLessThanOrEqual(6_000);
		expect(excerptOf(page, 'ripgrep replace flag rewrites matches', 6_000)).toContain('--replace flag rewrites');
	});

	test('finds the URLs an entry names', () => {
		expect(urlsOf('See https://docs.rs/x, and (https://a.example/b).')).toEqual([
			'https://docs.rs/x',
			'https://a.example/b',
		]);
	});
});

describe('rendering', () => {
	test('lists the kept entries in MEMORY.md', () => {
		expect(indexOf(['- [build](build.md) — make build'])).toContain('- [build](build.md) — make build');
		expect(indexOf([])).toContain('No entries.');
	});

	test('notes only the open instruction proposals and the instructions waiting for review', () => {
		const note = sessionNoteOf(
			[
				{
					id: 'i-1',
					file: 'tabs.md',
					target: 'project',
					instruction: 'Indent with tabs.',
					reason: 'r',
					status: 'open',
					at: 'x',
				},
				{
					id: 'i-2',
					file: 'x.md',
					target: 'user',
					instruction: 'Declined rule.',
					reason: 'r',
					status: 'declined',
					at: 'x',
				},
				{
					id: 'i-3',
					file: 'english.md',
					target: 'user',
					instruction: 'Answer in English.',
					reason: 'r',
					status: 'open',
					at: 'x',
				},
			],
			3,
		);

		expect(note).toStartWith('<better-memory-note>');
		expect(note).toContain('`i-1` for the project CLAUDE.md: Indent with tabs.');
		expect(note).toContain('`i-3` for ~/.claude/CLAUDE.md: Answer in English.');
		expect(note).not.toContain('Declined rule.');
		expect(note).toContain('better-memory moved 3 instructions from entries written before it');
	});

	test('notes five open instruction proposals and counts the rest, and adds no note when nothing waits', () => {
		const proposals = Array.from({length: 7}, (_, i) => ({
			id: `i-${i}`,
			file: `r${i}.md`,
			target: 'project' as const,
			instruction: `Rule ${i}.`,
			reason: 'r',
			status: 'open' as const,
			at: 'x',
		}));

		const note = sessionNoteOf(proposals, 0);

		expect(note).toContain('Rule 4.');
		expect(note).not.toContain('Rule 5.');
		expect(note).toContain('2 more instruction proposals wait');
		expect(note).not.toContain('better-memory moved');
		expect(sessionNoteOf([], 0)).toBeUndefined();
	});

	test('reports each entry of the batch, judged or not', () => {
		const batch = [
			{file: 'a.md', origin: 'this-session' as const, text: 'A', mtimeMs: 1},
			{file: 'b.md', origin: 'unknown' as const, text: 'B', mtimeMs: 1},
		];
		const report = reportOf(
			SESSION,
			batch,
			[
				{
					file: 'a.md',
					action: 'promote',
					scope: 'machine',
					citations: [],
					anchors: [{type: 'quote', text: 'said it'}],
					dropped: ['file README.md: sift has no read of it that can back an entry'],
					reason: 'quoted',
				},
			],
			3,
		);

		expect(report).toContain('- Anchor: quote "said it"');
		expect(report).toContain('- Dropped anchor: file README.md: sift has no read of it that can back an entry');
		expect(report).toContain('- Files sift read: 3');
		expect(report).toContain('## b.md');
		expect(report).toContain('- Action: none');
	});

	test('reports a removal with its reason and the entry text', () => {
		const report = removalReportOf(SESSION, 'rust.md', 'No longer true.', FACT);

		expect(report).toContain('- Entry: rust.md');
		expect(report).toContain('- Reason: No longer true.');
		expect(report).toContain('The user is new to Rust.');
	});
});

describe('parsing helpers', () => {
	test('reads frontmatter fields at the top level and under metadata', () => {
		expect(frontmatterOf(FACT)).toEqual({name: 'rust', description: 'new to Rust', type: 'user'});
		expect(frontmatterOf(NESTED_FEEDBACK).type).toBe('feedback');
		expect(frontmatterOf('no frontmatter')).toEqual({});
	});
});
