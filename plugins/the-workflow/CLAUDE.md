# the-workflow Plugin

Agentic workflow mechanics that hold across every project: persistent project context (CLAUDE.md, `.claude/rules/`,
decision records, and the glossary), the work items an implementer picks up, structured context transfer across a
boundary, and the user's corrections turned into that persistent context.

## Skills

- **`claude-md`** — CLAUDE.md and `.claude/rules/` authoring: what loads when, layer routing, writing, trimming,
  diagnosis of an ignored rule
- **`adr`** — the decision records and their index: what earns a record, its shape and identity, rewriting and deleting
  it, pending implementation, and the index every session imports
- **`glossary`** — the vocabulary contract: which terms earn an entry, and the wrong names each entry rules out
- **`task-creation`** — what a written work item contains: the reader it targets, the verification behind every claim,
  the location, the acceptance criteria, and the approval gate before anything is created
- **`handoff`** — triage conversation context into a standalone transfer document. User-invoked only, via
  `/the-workflow:handoff`
- **`debrief`** — harvest the user's corrections from session transcripts and write each durable lesson into the
  instruction file it belongs in, through an approval gate. User-invoked only, via `/the-workflow:debrief`. Its scripts,
  in `skills/debrief/scripts/`: the extractor `extract-corrections.mts`, the hook validator `check-hook.mts`, and the
  turn replay `replay.mts`, each a thin entry over modules in `lib/`

## Skill Dependencies

- **`debrief` invokes `claude-md` before its gate.** Choosing the layer a lesson belongs in is `claude-md`'s subject,
  and `debrief` carries only the routing that is specific to a correction

## Plugin Scope

- The wording of instruction text belongs to `ai-helpers`' `prompt-engineering`, which `claude-md` declares as a hard
  `<prerequisite>`. `plugin.json` lists `ai-helpers` in `dependencies` for that prerequisite, so the dependency goes
  when the prerequisite goes ([ADR 1.3](/design-docs/adr/1.3-skill-dependencies.md))
- **The DRAFT pipeline belongs to `the-blueprint`**, which lists this plugin in its `dependencies`: its `alignment`
  writes ADRs and the glossary through `adr` and `glossary`, and its `tasks` writes descriptions and files items through
  `task-creation`. The three skills work without the pipeline, so their text names a pipeline skill in prose, never as a
  step to run
- **`task-creation` owns work-item content, and the pipeline's `tasks` owns decomposition.** Never restate a sizing rule
  in `task-creation` — name `tasks` and stop. A rule that lives in two files is a defect, not redundancy: the copies
  drift apart under separate edits, and the reader obeys whichever one loaded
- **No skill covers the mechanics of a particular tracker.** `task-creation` sends the agent to the tracker's own tools
  for fields, links, and query syntax

## Conventions

**`claude-md`:**

- Every environment claim — loading order, compaction behavior, size thresholds, rules discovery — is verified against
  the Claude Code docs before it ships. These move with the CLI, and a stale claim in a skill is obeyed rather than
  discounted

**`adr`:**

- The index template names the skill as `adr`, with no plugin prefix. Every project copies that line into its own index,
  and a prefix there breaks when the skill moves to another plugin
- Changing the `design-docs/adr/{N.M}-topic.md` path or the numbering touches `adr`, its two templates, and Phase 4 of
  `the-blueprint`'s `alignment` together

**`handoff`:**

- Stays self-contained and under 200 lines — no reference files, no external dependencies. The skill runs when context
  is nearly full, which is the documented exception to the no-line-cap rule
  ([ADR 1.2](/design-docs/adr/1.2-skill-md-length.md))
- The state grade, the Contingencies section, and the closing read-back come from the I-PASS handoff protocol (Starmer
  et al., _Pediatrics_ 129:201-204); the recall-then-precision two-pass triage comes from Anthropic's
  context-engineering guidance. Each replaces an element real handoffs omit — do not cut them as ceremony
- `disable-model-invocation: true` stays. Without it the model suggests a handoff on nearly every request once a session
  passes ~500K tokens, disrupting the user's workflow
- That flag also removes the description from context, so neither `description` nor `when_to_use` routes anything. Both
  are still written, in the form every cc-foundry skill uses, for the one reader that sees them — a human scanning the
  `/` menu. Keep trigger phrasing out of `description`, where it only crowds the menu line
- Never give handoff `context: fork`. A forked skill runs as a subagent with no conversation history, and the
  conversation is handoff's only input

**`debrief`:**

- `disable-model-invocation: true` stays: the skill writes instruction files, so a run starts only when the user asks
  for one. The `handoff` rule on `description` and `when_to_use` applies here too
- Never give debrief `context: fork`. The gate needs the user's answer on each lesson, and a forked run has no user to
  ask
- The skill keeps no state between runs — a ledger of processed candidates grows without bound, and a cursor that skips
  sessions already read hides the recurrence that makes a lesson. Every run rereads its whole window; volume is handled
  by the two-pass index and pick, never by skipping history
- The transcript format is undocumented and changes between CLI versions. The tests beside the scripts and their modules
  (`skills/debrief/scripts/**/*.test.mts`) pin every marker the scripts rely on; run `vp test plugins/the-workflow`
  after any change to a script or a module, and add a fixture entry for each new marker
- `replay.mts stop-hook` fails closed: input it cannot read stops the run, and so does its own error, through exit 2. A
  PreToolUse hook that errors any other way lets the call through, and a replay that runs a tool acts on the present
  world
- Transcript facts that defy a reasonable assumption, each pinned by those tests:
  - A human prompt carries `origin.kind: "human"`. In a session whose entries carry `origin`, an entry without it is
    synthetic: a compaction summary, a teammate message, a typed slash command
  - A message the user types while the agent works is an `attachment` of type `queued_command`, not a `user` entry
  - A prompt with `promptSource: "suggestion_accepted"` is one the CLI predicted and the user accepted, never a
    correction
  - A message the user sends while a tool call waits for approval refuses the call with the same text as a refusal the
    user chose; the prompt follows the refusal within a second
  - An entry's `cwd` follows the agent's `cd`, so a session's repository comes from its first `cwd`: a
    `/.claude/worktrees/<name>` suffix folded off, then the nearest ancestor holding `.git`, where a linked worktree's
    `.git` file points through `gitdir` to the main repository. A transcript directory is keyed to the launch directory,
    so a session launched in a subdirectory lands in its own directory under the same repository
  - A resumed or forked session copies earlier entries into its own file under a new `sessionId` and the same `uuid`
  - SDK-driven sessions, such as a memory plugin's background observer, carry `entrypoint: sdk-*` and hold no human
    corrections
  - A skill the user types is a `<command-name>` entry followed by an `isMeta` entry that opens with
    `Base directory for this skill:`; a built-in command such as `/compact` has no such entry. A skill stays loaded
    across compaction, which re-attaches it in an `invoked_skills` attachment
  - A failed tool call is a `tool_result` with `is_error: true`, joined to its call by `tool_use_id`. A Bash error that
    opens with `Exit code N` is a command that ran and failed, which is ordinary work; one without it was refused before
    it ran, by the harness, a hook, or a permission. A shell dialect error in the output, such as a zsh glob that
    matched nothing, is a wrong choice of command whatever the exit code
  - The instruction files in context are `instructions` attachments, with each file's text recorded trimmed. The first
    lists every file; a later one with `changed: true` lists only the changed files and the `removed` paths. A nested
    CLAUDE.md or rules file arrives in a `nested_memory` attachment, and a compaction unloads it
  - On resume the CLI replays an attachment from its recorded `rendered` text, not from its `files`, and compares the
    recorded `files` with the files it loads from disk, appending each that differs. `--resume-session-at` takes the
    uuid of a message entry; an attachment's uuid fails
  - In `stream-json` output a streamed message's `usage` holds the output count of its first token. The result's `usage`
    holds the run's own requests; its cost fields include the usage of the session a run resumed
  - Auto memory is on unless `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`, or the first settings layer that sets
    `autoMemoryEnabled` (managed, local, project, user) sets it `false`; `CLAUDE_CODE_DISABLE_AUTO_MEMORY=0` forces it
    on. Its directory is `autoMemoryDirectory` when set, else `projects/<slug>/memory` keyed to the git repository root,
    not to the launch directory. `MEMORY.md` is the index; every other `.md` file there is one memory
