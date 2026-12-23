# better-memory Plugin

A Claude Code mod that keeps auto memory to facts that still hold: the model writes and removes auto-memory entries only
through the mod's tools, which save an entry only when an anchor the session shows backs it, and sift, a separate
judging run, takes candidates, older entries, and entries whose anchors broke when an interactive session goes idle. The
`sift` skill runs the same pass by hand with the user, and works with the mod off. The design and what is deferred:
[design-docs/01-memory-maintenance.alignment.md](/design-docs/01-memory-maintenance.alignment.md).

## Skills

- **`sift`** — review and prune the auto-memory store with the user: judge every entry, consolidate instructions into
  CLAUDE.md lines the user approves, and work off `better-memory/review.md`. It writes through the mod's tools when they
  are present and edits the files directly when the mod is off.

## Mod

Run every command in this file from the repository root.

- **`hooks/register.ts`** — the mod, loaded through `modules` in `hooks/hooks.json`.
  `claude plugin validate plugins/better-memory` lists its hooks.
- **`tests/register.test.ts`** — the test-kit suite. Run `claude plugin test plugins/better-memory` after any change to
  the module.
- **`types/tools.d.ts`** — declares the inputs of the mod's three tools and the base64 methods of `Uint8Array` for the
  type checker. `claude plugin validate` checks a mod against the `es2023` library, which lacks these methods.
- **`tsconfig.json`** — extends `.claude-plugin/types/tsconfig.json`, which Claude Code generates for its own version
  and gitignores. Start `claude --plugin-dir plugins/better-memory` interactively once to generate it, then type-check
  with `yarn dlx -p typescript tsc -p plugins/better-memory`.

## How It Works

- Two `userConfig` booleans, both on by default, arrive as `register`'s `options`. `enabled` off registers no hook at
  all, so Claude Code's own memory runs unchanged and only the skill remains. `sift` off keeps the tools and the gate,
  never starts sift, lists candidates in `MEMORY.md` because nothing would promote them, and drops the "unverified"
  note.
- The mod sits out a session whose auto memory is off and a session with no built-in tools: it registers no tool, gates
  no call, counts no read, adds no note, and starts no sift. A plugin that managed settings enable loads in every Claude
  Code process, `--setting-sources ""` included (verified on 2.1.319), so sift's own process, which runs with auto
  memory off, would otherwise count its reads and mark the entries it judges as unverified. A `--tools ""` session
  refuses every tool a plugin registers.
- The memory directory is the `autoMemoryDirectory` setting, else `<config dir>/projects/<key>/memory`. The key is the
  git root (the main worktree's for a worktree) with every non-alphanumeric character replaced by `-`. A key over 200
  characters is matched by prefix among the existing project directories, because Claude Code suffixes a hash that no
  plugin API exposes.
- The project directory is `<config dir>/projects/<key>`, where Claude Code keeps the project's transcripts as
  `<session id>.jsonl`.
- On Windows the default config directory is under `USERPROFILE`, because a session started outside Git Bash has no
  `HOME`. The mod spells each of its own paths `C:/dir/file` there, in the texts it shows the model too. Claude Code, a
  shell command, and a transcript spell the same path `C:\dir\file`, `C:\\dir\\file`, or `/c/dir/file`, in any letter
  case, so `register.ts` passes both sides through `comparableOf` before it compares such a path or text with a path of
  the mod.
- Plugin data sits beside the memory directory in `better-memory/`: `records.json` (each entry's state, origin anchor,
  evidence anchors, and the hash of each anchored file the mod could read, plus instruction proposals), `uses/`,
  `reports/`, and `errors.log` for headless failures. `parseRecords` migrates records that hold the older `evidence` and
  `premise` fields, and drops the read counts records once held.
- `uses/<session id>.json` counts the session's uses of each entry: its reads, and its recalls apart from them. Each
  session writes only its own file, because sessions on one store rewrite `records.json` whole and would lose each
  other's counts.
- Retention follows Claude Code's `cleanupPeriodDays` (30 days when unset): at session start the mod deletes reports and
  use files older than it and drops instruction proposals answered before it. A report is the only copy of a deleted
  entry's text, so a wrong removal stays recoverable for as long as the transcripts that could show it is wrong.
- The mod registers its tools at session start, schemas in the tool list rather than behind ToolSearch, and answers
  `tool.check` with `allow` for all three, so none raises a permission prompt in any mode but plan mode.
  - `write_entry` takes a name, a type of `user`, `project`, or `reference`, a one-line description, the fact, and at
    least one anchor: a quote of the user's words, a file the session read with Read or Grep, a page it fetched with
    WebFetch, or a command it ran. The mod confirms each anchor against `$.session.messages()`, the subagent's own
    transcript included, and against the session's transcript file, `transcriptPath` of `$.session.info()`, and refuses
    the entry when none holds. The file keeps rows the check needs: a call a REPL script made, stored as an `isVirtual`
    row whose output is in `toolUseResult`, a message the user sent while a turn ran, and the rows a compaction
    replaced. Whether an anchor shows the fact is sift's judgment, never the write's. A saved entry is a candidate, with
    the anchors that held and its origin anchor: the session id, the round from `$.session.turns()`, the call's
    `tool_use_id`, and the `agentId` when a subagent wrote it. A command anchor keeps the call's input and the passages
    of its output that share the most words with the fact.
  - A type of `feedback` is refused with a pointer to CLAUDE.md.
  - `remove_entry` writes a report with the reason and the entry's text, then deletes the entry.
  - A `ui.render` hook on `ToolUse` draws a collapsed row of each of the three tools as a label and one field,
    `Save memory(<name>: "<description>")`. It rewrites the row's `tool` and `input` props and lets the engine draw
    the row, which keeps its status dot, spinner, and error states; an expanded row (ctrl+o) draws the call as made.
- The gate:
  - A Write or Edit whose path as written is in the memory directory, `MEMORY.md` included, is refused with a pointer
    to the tools.

  - A `tool.check` hook, the one event that carries the engine's read-only verdict before a call runs, refuses a Bash or
    PowerShell command when all three hold:
    - it names the memory directory, or names the project directory beside a relative `memory` path, as a `cd` into it
      does;
    - the engine does not mark it `isReadOnly`;
    - `isShellWrite`, or `isPowerShellWrite` for PowerShell, finds a write in it.

    The engine leaves a read with a variable, a loop, or a `;` unmarked, so these two functions, not that verdict, tell
    such a read from a write. `better-memory/` is no `memory` segment, so the `sift` skill can delete `review.md` from
    the shell. Any command on another project's store passes, apart from the false refusals under Known Limits: that
    project's next session reconciles its records and sift judges the changed files. On a machine with managed settings,
    `cc-plugin-sec-default` announces the refusal of a mod outside the managed tier as a skipped `tool.check` hook in
    the session, while the refusal stands (verified on 2.1.319).

  - A Read of an entry counts as a read in the session's use file; an entry that sift has not promoted gets an
    "unverified" note after the result.

  - Claude Code's memory recall puts up to five entries in a `relevant_memories` attachment and makes no tool call, so
    the Read hook never sees them. A `prompt.attachment` hook shows only what `MEMORY.md` lists: it drops an entry the
    index leaves out, adds the "unverified" note to an entry sift has not promoted, and counts each entry left in as a
    recall in the session's use file. `recallOf` splits the attachment at the `Memory: <path>:` header Claude Code
    writes above each entry, and a body that matches its entry's file ends only past that file's text, so a line of an
    entry that reads as a header does not split it. Claude Code adds a recall only after a tool round, so a turn
    answered without a tool call gets none (verified on 2.1.319).

  - A failure inside the gate refuses a memory write and passes any other call.
- The write rules are the `write_entry` description; Write and Edit carry a one-line pointer to the tools through
  `tool.describe`. A Code Mode session shows the model no tool description before it asks for one, so a `prompt.section`
  hook replaces the `memory` section of the system prompt, which tells the model to write the files itself and names a
  `feedback` type. `memorySectionOf` names the two tools, says what to save, and keeps the text of
  `CLAUDE_COWORK_MEMORY_EXTRA_GUIDELINES`. The hook leaves the section unchanged when `CLAUDE_COWORK_MEMORY_GUIDELINES`
  replaces it, and when its text does not name the session's memory directory, because it then describes another store.
- Sift is a child `claude -p` process the mod starts with `$.process.spawn`: no setting sources, no MCP servers, auto
  memory off, Read, Grep, and Glob as its only tools under `bypassPermissions`, Opus at medium effort, a $5 budget, and
  `SIFT_PROMPT` as its whole system prompt. It is not an agent of the session because Claude Code runs a mod's agent
  under the mod's origin: the mod's own hooks never see its calls, and its completion notice starts a main-loop turn the
  model answers to the user (verified on 2.1.319). The child's stream-json output gives the answer and every path it
  read.
  - Due entries: no record, a candidate, a promoted entry changed since its sift, a promoted entry with no anchor, or a
    promoted entry whose file or source anchor is missing, or has a newer mtime than the start of its sift and a hash
    that differs from the one recorded at the promotion. A promotion records no hash for a file `$.fs.read` gives no
    text of, or for one that changed while its sift ran; such a file makes the entry due on the mtime alone.
  - Only an interactive session starts sift, 30 seconds after a main-loop turn ends; the next turn cancels the wait. A
    headless run never does: a mod's child process ends when its module unloads, and a headless run unloads with its
    turn.
  - A run takes up to 12 entries, and a session chains up to 6 runs. A lock in `$.store`, keyed by the memory directory
    and stale after 20 minutes, keeps two sessions from sifting one store at once.
  - The task message carries the CLAUDE.md and rules files in force, the kept entries, the user prompts before each
    entry's write, the pages the entries link, and the entries, each with the anchors recorded with it. Sift answers
    one JSON verdict per entry: promote, propose-instruction, or remove.
  - The writing session is the record's origin, else the `originSessionId` Claude Code stamps in an entry's frontmatter.
    The mod reads that session's transcript by ranges, because `$.fs.read` refuses an answer over 4 MiB, and keeps the
    last 200 user prompts stored before the time of the entry's file, each cut to 4,000 characters. The file's time
    tells the last write whichever tool made it. A session whose transcript Claude Code has deleted gives none.
  - A user prompt, here and in the quote check at a write, is only what the user typed. Claude Code stores compaction
    summaries, messages from other Claude sessions, task notifications, and reminders as user messages too, and
    `$.session.messages()` flags none of them, so `NOT_TYPED` matches their opening text; the transcript also marks a
    summary with `isCompactSummary`. A message the user sends while a turn runs is a `queued_command` attachment of
    origin `human` in the transcript, and no user message holds it; the transcript readers count it as a prompt.
    Model-written text that passed as the user's words would back any instruction.
  - The mod fetches the pages itself with `$.http.fetch`, at most 6 a run, a GitHub file page from its raw content, and
    hands sift the passages that share the most words with the entry. Sift has no network, so an entry's text cannot
    make it send data out.
- The mod confirms each anchor a promotion cites and drops the rest; a promotion with no anchor left becomes a removal.
  A recorded quote or command anchor holds as recorded. A cited quote must appear in the prompts of the entry's session.
  A file, cited or recorded, must be one sift opened with Read, searched with Grep, or saw lines of in Grep's output in
  its run, and a URL, cited or recorded, one of the run's pages. A file or source anchor must exist.
- An instruction proposal needs the user's words: a quote anchor, recorded or cited, that holds. One without becomes a
  removal, and the report lists its instruction under "Instructions without the user's words", so the user answers no
  question for an instruction nothing shows they gave. When the entry is legacy (no record, or `unsifted`: written
  before the plugin or while it was off), the mod first appends the instruction and the entry's text to
  `better-memory/review.md`, which never expires and which the session note points the agent to until the `sift`
  skill works it off. A legacy store's first run would otherwise drop rules the user relies on whose transcripts
  are already gone.
- The mod applies every verdict and writes a report of the run to `reports/`, with the full text of each entry. A
  promotion is recorded. A removal deletes the entry. An instruction proposal deletes the entry and records the
  instruction, with its quotes, for the project or the user CLAUDE.md. An entry that changed while sift ran is skipped.
  The first write of `MEMORY.md` saves the existing one to `reports/`.
- `MEMORY.md` lists promoted entries and entries no sift has judged yet; candidates stay out until promoted.
- At the start of an interactive session, the mod adds a note to the conversation through `$.session.append`: up to five
  open instruction proposals with a count of the rest, and the number of instructions in `review.md`. It registers
  `mcp__better-memory__answer_instruction_proposal` when a proposal is open. The note, and not `MEMORY.md`, carries them
  because Claude Code leaves `MEMORY.md` out of the context when its memory recall is on (a server flag, or a non-empty
  `CLAUDE_MEMORY_STORES`; verified on 2.1.319). The note goes in at `session.start`: one added at `turn.start` misses
  that turn's first model request. It is wrapped in `<better-memory-note>`, which `NOT_TYPED` matches, so the quote
  check never takes its text for the user's words.
- A plugin reload (`/reload-plugins`, an update, or an edit of a `--plugin-dir` module) runs `register` again in the
  live session, and `session.start` does not fire again. The mod restores the session at the next `turn.start`, taking
  interactivity from `$.session.surfaces()`, which is empty in a `-p` run. A sift running at the reload dies with the
  old module; the session's own lock does not block it, so the next idle wait starts a fresh run.

## Known Limits

- Sift needs the `claude` command on the session's `PATH`; without it every run fails and logs the failure.
- The session note is a row of the conversation, so a compaction can summarize it away; the open proposals then come in
  the next interactive session. A plugin reload adds no note, and a headless run gets none.
- Within a session the mod changes each of its files, and each entry, one change at a time, because hooks interleave at
  every await: a file is rewritten whole, and a verdict must not delete an entry written after sift checked it. Across
  sessions `records.json` and the lock are last-writer-wins: two sessions on one project that write in the same moment
  can lose one record update, and the mods API offers no lock that spans them.
- The shell gate matches text and follows neither `cd` nor a variable. A command that names this project's directory and
  writes a relative `memory` path, or one under a variable, is refused even when that path is in another directory. A
  command that reaches the memory directory through a variable set elsewhere or a symlink, that writes through a script
  (`python -c`, `node -e`, `cmd /c`), that runs its write in a `$(…)` inside double quotes, that runs it behind a prefix
  option that takes an argument (`sudo -u user rm`, `xargs -n 1 rm`), or that quotes or escapes its command name
  (`"rm"`, `r""m`, `\rm`) passes it. A write it misses leaves an entry with no record or one changed since its sift,
  which sift judges again with no anchor recorded at the write; a removal it misses keeps no report of the removed text.
- The Write and Edit gate matches the path as written and follows no link. A path that runs through a directory
  symlinked to the memory directory, or that spells the directory in another case on a case-insensitive macOS volume,
  passes it.
- An entry written before the plugin has no recorded anchors, so it stays only when its session transcript, a file sift
  reads, or a page the entry links backs it.
- On a machine with managed settings, a mod outside the managed tier gets no `prompt.*` event. Recall then shows every
  entry, candidates included, with no note and no count, and the system prompt still tells the model to write the files,
  so the gate refuses a first write that the model then repeats through `write_entry`.

## Plugin Scope

- The-workflow's `debrief` skill owns routing session lessons into instruction files; better-memory owns the auto-memory
  store and the instruction proposals sift files from it.
- Other memory systems are out of scope: the plugin never writes to one and never applies its rules to one.
- Machine memory (facts that hold across projects) and decay by usefulness are deferred; sift marks a machine-wide fact
  with `scope: machine` and keeps it in project memory.

## Conventions

- `SIFT_PROMPT` in `register.ts` and `skills/sift/SKILL.md` state the same verdicts for one store; change them together.
- Sift runs Opus at medium effort. Opus at low effort and Sonnet at medium effort open too few files to confirm file
  anchors: on four real stores, both removed all 10 entries that Opus at medium effort promoted on file anchors. Change
  the model or the effort only after a run on real stores keeps the entries that Opus at medium effort promotes.
- Change `memorySectionOf` only after an A/B run on Fable 5.2 in Code Mode, where Claude Code's own section makes the
  first write a refused one; Opus 5.6 finds the tools with either text. Set `CLAUDE_COWORK_MEMORY_GUIDELINES` to the new
  text to put it in place of the section, and `autoMemoryDirectory` through `--settings` to a scratch directory. Start
  interactive sessions, or turn Code Mode on for `claude -p` with
  `--settings '{"env":{"CLAUDE_CODE_EXPERIMENTAL_CODE_MODE":"1"}}'`; `claude -p` ignores the variable in the shell
  environment (verified on 2.1.356).
- Hook engine events, never `classic.*`. A `prompt.*` hook only adds to what the mod does without it: on a machine with
  managed settings, the built-in `cc-plugin-sec-default` passes `prompt.*` past every mod outside the managed tier, and
  the engine announces each skipped hook in the session (verified on 2.1.319).
- Write each mods API call in full as `$.namespace.method(...)`, and pass `$` only to top-level functions in
  `register.ts`. `claude plugin validate` reads the calls off the source.
- Never call `$.ui.log` in a headless session: a log line after the result breaks `claude -p --output-format json`.
  Headless failures go to `errors.log`.
- The plugin never edits an entry's content. It writes entries through `write_entry`, deletes an entry only after a
  report holds its text, writes `MEMORY.md`, and writes its own data directory.
