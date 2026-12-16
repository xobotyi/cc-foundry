# Subagent Specification

Technical reference for subagent definition files, the Agent tool, built-in agent types, permission inheritance, storage
scopes, and hooks schema.

---

## Frontmatter Fields

Subagent files use YAML frontmatter followed by a Markdown system prompt body. Only `name` and `description` are
required; all other fields are optional.

- **`name`** — Unique identifier of at most 256 characters. Cannot contain `<`, `>`, or `:`, which is reserved for
  plugin-scoped identifiers such as `my-plugin:reviewer`, and cannot start with `-`; Claude Code skips a file whose
  `name` is longer, contains `:`, or starts with `-`. The filename does not have to match. Must be unique within its
  scope.
- **`description`** — When Claude should delegate to this subagent, capped at 1024 characters and accepting no `<` or
  `>`. Claude uses this verbatim for routing decisions. Include "use proactively" to encourage automatic delegation.
- **`tools`** — Allowlist of tools the subagent can use. Inherits all parent tools if omitted. Use
  `Agent(worker, researcher)` syntax to restrict which subagents it can spawn. Use `Agent` without parentheses to allow
  spawning any subagent.
- **`disallowedTools`** — Denylist. Applied before `tools` if both are set; a tool in both lists is removed. Format:
  comma-separated tool names.
- **`model`** — Model for this subagent: `sonnet`, `opus`, `haiku`, a full model ID (e.g. `claude-opus-4-6`), or
  `inherit`. Claude Code uses the first source in this order that sets a model, so an omitted field falls through to
  the last two:
  1. Per-invocation `model` parameter from Agent tool
  2. Frontmatter `model`, `inherit` included
  3. `CLAUDE_CODE_SUBAGENT_MODEL` env var
  4. Main conversation model, or the spawning subagent's model for a nested subagent
- **`permissionMode`** — Permission behavior (see [Permission Modes](#permission-modes)). Ignored when the parent
  runs `bypassPermissions`, `acceptEdits`, or `auto`: the subagent runs in the parent's mode. A parent in `plan` keeps
  the subagent in plan.
- **`maxTurns`** — Maximum agentic turns before the subagent halts.
- **`skills`** — List of skill names to preload into the subagent's context at startup. Full content is injected, not
  only the description. Skills the parent has invoked do not carry over. Unlisted project, user, and plugin skills stay
  invocable through the Skill tool unless `tools` or `disallowedTools` removes it.
- **`omitClaudeMd`** — `true` starts the subagent without the user, project, and local CLAUDE.md files; managed policy
  files still load. Claude Code 2.1.271 and later.
- **`mcpServers`** — MCP servers available to the subagent. Each entry is either a string (reference to an existing
  session server) or an inline definition keyed by server name. Inline servers connect on subagent start and disconnect
  on finish. String references share the parent session's connection.
- **`hooks`** — Lifecycle hooks scoped to this subagent (see [Hooks Schema](#hooks-schema)). Cleaned up when the
  subagent finishes. `Stop` hooks are automatically converted to `SubagentStop`.
- **`memory`** — Persistent memory scope: `user`, `project`, or `local`. When enabled, injects memory directory path and
  first 200 lines / 25KB of `MEMORY.md` into system prompt; enables Read, Write, Edit for memory management.
- **`background`** — `true` to always run as a background task. Default: `false`.
- **`effort`** — Effort level: `low`, `medium`, `high`, `xhigh`, `max`; the available levels depend on the model.
  Overrides the session effort level, and the `CLAUDE_CODE_EFFORT_LEVEL` environment variable outranks it.
- **`isolation`** — `worktree` runs the subagent in a temporary git worktree of committed work. From Claude Code 2.1.133
  it branches from the remote's default branch unless the `worktree.baseRef` setting is `"head"`, which branches from
  the local `HEAD`. Worktree is cleaned up automatically if the subagent makes no changes.
- **`color`** — Display color in the task list and transcript: `red`, `blue`, `green`, `yellow`, `purple`, `orange`,
  `pink`, `cyan`.
- **`initialPrompt`** — Auto-submitted as first user turn when this agent runs as the main session agent (via
  `--agent`). Commands and skills are processed. Prepended to any user-provided prompt. No effect when spawned as a
  subagent.

**Plugin restriction:** `hooks`, `mcpServers`, and `permissionMode` are ignored in plugin-bundled agents. Copy to
`.claude/agents/` or `~/.claude/agents/` to use these fields.

---

## Agent Tool Parameters

When Claude spawns a subagent programmatically via the `Agent` tool (previously `Task`):

- **`prompt`** — The task description given to the subagent.
- **`description`** — Short label for the subagent in the task list UI.
- **`subagent_type`** — Name of a defined subagent to use. Merges the definition's `tools` and `model` and uses its
  body as the system prompt, in place of Claude Code's default system prompt.
- **`model`** — Model override for this invocation, given as a model alias. Takes precedence over frontmatter `model`
  and over `CLAUDE_CODE_SUBAGENT_MODEL`.
- **`effort`** — Effort override for this invocation of a non-fork subagent (Claude Code 2.1.292 and later). Takes
  precedence over frontmatter `effort` and stays in effect when the subagent is resumed; `CLAUDE_CODE_EFFORT_LEVEL`
  outranks both.
- **`mode`** — Invocation mode. Not the same as `permissionMode`.
- **`name`** — A unique name for this subagent instance; used to target it with `SendMessage` for resumption. While
  agent teams are enabled in an interactive session, a named subagent launches as a teammate.
- **`team_name`** — Accepted and ignored (v2.1.178+). The session's team needs no name; teammates join it by being
  spawned with a `name`.
- **`run_in_background`** — `true` to run concurrently, allowing the main agent to continue. Background subagents
  pre-approve permissions before starting; auto-deny anything not pre-approved at launch.
- **`isolation`** — `worktree` for an isolated git worktree. Can be set per-invocation even without frontmatter.

---

## Built-in Agents

Claude Code ships with built-in subagents. All inherit parent permissions plus their own tool restrictions.

- **Explore** — Fast, read-only codebase search. Model: the parent conversation's model; a user or project agent named
  `Explore` overrides the built-in and keeps its own `model` field, so `model: haiku` there buys cheaper search. Tools:
  read-only (Write and Edit denied). Invoked with thoroughness level: `quick`, `medium`, or `very thorough`.
- **Plan** — Read-only research agent for plan mode. Model: inherits from main conversation. Tools: read-only. Cannot
  spawn subagents (prevents infinite nesting). Active only during plan mode.
- **General-purpose** — Complex multi-step tasks requiring both exploration and action. Model: inherits. Tools: all.
  Used when task requires exploration + modification or multiple dependent steps.
- **statusline-setup** — Sonnet model. Invoked automatically by `/statusline`.
- **Claude Code Guide** — Haiku model. Answers questions about Claude Code features.

**Subagents can spawn subagents of their own**, up to three layers below the main conversation by default.
`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` sets the number of layers, and `1` turns nesting off. To keep one subagent from
spawning, omit `Agent` from its `tools` or add it to `disallowedTools`.

---

## Permission Modes

Set via `permissionMode` frontmatter; an unset field inherits the parent's mode. The parent's mode decides whether the
value applies:

- Parent in `bypassPermissions`, `acceptEdits`, or `auto` — the subagent runs in the parent's mode and the field is
  ignored.
- Parent in `plan` — the subagent stays in plan whichever value the field sets.
- Parent in `default` or `dontAsk` — the subagent runs in the mode the field sets, except `bypassPermissions`: a
  subagent runs in that mode only when the parent does (Claude Code 2.1.267 and later).

The modes:

- **`default`** — Standard permission checking with user prompts.
- **`acceptEdits`** — Auto-accept file edits and common filesystem commands within working directory or
  `additionalDirectories`.
- **`auto`** — Background classifier reviews commands and protected-directory writes. If parent uses auto, subagent
  inherits auto and frontmatter `permissionMode` is ignored.
- **`dontAsk`** — Auto-deny permission prompts. Explicitly allowed tools still work.
- **`bypassPermissions`** — Skips permission prompts. If parent uses `bypassPermissions`, this is inherited and cannot
  be overridden by the subagent.
- **`plan`** — Read-only exploration mode.

**`bypassPermissions` exceptions:** Writes to protected paths such as `.git` and `.claude` run without a prompt. What
ends in a prompt or a denial in this mode is the set of actions no mode auto-approves — among them a tool under an
explicit ask rule, a tool that requires user interaction such as `AskUserQuestion`, and a recognized `rm` or `rmdir`
critical-path removal.

**Disable a subagent entirely:** Add to `permissions.deny` in settings.json: `"Agent(subagent-name)"`. Works for
built-in and custom subagents.

---

## Storage Locations and Scope Priority

Higher priority overrides lower when names conflict.

1. **Managed settings** — Organization-wide (priority 1, highest). Admin-deployed to managed settings directory.
2. **`--agents` CLI flag** — Current session only (priority 2). JSON with same frontmatter fields; `prompt` maps to the
   system prompt body. Not persisted to disk.
3. **`.claude/agents/`** — Current project (priority 3). Check into version control for team sharing.
4. **`~/.claude/agents/`** — All projects for this user (priority 4).
5. **Plugin `agents/` directory** — Where plugin is enabled (priority 5, lowest).

**Discovery:** Subagents are loaded at session start. Walk up from CWD for project agents. A directory added with
`--add-dir` or `/add-dir` loads its `.claude/agents/` folder alongside the project subagents. Resume session or use
`/agents` to load newly created files without restart.

**Persistent memory locations:**

- `user` scope → `~/.claude/agent-memory/<agent-name>/`
- `project` scope → `.claude/agent-memory/<agent-name>/`
- `local` scope → `.claude/agent-memory-local/<agent-name>/`

**Transcript storage:** `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl`

---

## Hooks Schema

Hooks in subagent frontmatter follow the same schema as `settings.json` hooks, but are scoped to the subagent's
lifetime. Supported events in frontmatter: all hook events. `Stop` is automatically converted to `SubagentStop`.

### Structure

```yaml
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate.sh"
  PostToolUse:
    - matcher: "Edit|Write"
      hooks:
        - type: command
          command: "./scripts/lint.sh"
```

### Matcher Patterns

The `matcher` field filters when a hook fires:

- `"*"`, `""`, or omitted → match all
- Letters, digits, `_`, `|` only → exact string or `|`-separated list (e.g. `Edit|Write`)
- Any other character → JavaScript regex (e.g. `^Notebook`, `mcp__memory__.*`)

Events without matcher support (always fire): `UserPromptSubmit`, `Stop`, `TeammateIdle`, `TaskCreated`,
`TaskCompleted`, `WorktreeCreate`, `WorktreeRemove`, `CwdChanged`.

### Hook Handler Fields

**Common (all types):**

- **`type`** — `command`, `http`, `prompt`, or `agent`
- **`if`** — Permission rule syntax for finer filtering (e.g. `"Bash(git *)"`, `"Edit(*.ts)"`). Tool events only.
- **`timeout`** — Seconds before cancel. Defaults: 600 (command), 30 (prompt), 60 (agent)
- **`statusMessage`** — Custom spinner message while hook runs

**Command hooks (`type: command`):**

- **`command`** — Shell command to execute. Receives event JSON via stdin. Communicates via exit codes and stdout.
- **`async`** — `true` to run in background without blocking
- **`asyncRewake`** — `true` to run in background and wake Claude on exit code 2 (implies `async`)
- **`shell`** — `"bash"` (default) or `"powershell"`

**HTTP hooks (`type: http`):**

- **`url`** — POST endpoint. Receives event JSON as request body.
- **`headers`** — Additional headers. Supports `$VAR_NAME` interpolation for vars in `allowedEnvVars`.
- **`allowedEnvVars`** — List of env var names allowed for header interpolation.

**Prompt hooks (`type: prompt`) and Agent hooks (`type: agent`):**

- **`prompt`** — Prompt text. Use `$ARGUMENTS` for event JSON input.
- **`model`** — Model for evaluation. Defaults to a fast model.

### Exit Code Behavior

For `PreToolUse`, the exit code and stdout decide the outcome together:

- `0` → success. The fields of a JSON object on stdout apply. Without a JSON decision, the call goes through the normal
  permission flow: exit 0 alone does not allow it.
- `2` → blocks the tool call. Claude receives stderr as the reason. JSON fields on stdout are still read, but they
  cannot override the block.
- Any other code, on a hook without `"onFailure": "block"` → non-blocking error, and the call goes through the normal
  permission flow. When stdout is a JSON object that passes schema validation, Claude Code ignores the exit code and the
  fields alone decide.

`"onFailure": "block"` on a command or HTTP hook (Claude Code 2.1.295 and later) blocks the call when the hook fails: an
exit code other than 0 and 2 with or without JSON, a hook that cannot start, invalid JSON, or a timeout.

A JSON decision sits in `hookSpecificOutput.permissionDecision`. `allow` skips the permission prompt, except for actions
that no permission mode approves. `deny` blocks the call and shows `permissionDecisionReason` to Claude. `ask` prompts
the user. `defer` ends the turn so that a `-p` caller can resume the call later; an interactive session ignores it. Deny
and ask permission rules apply whatever the hook returns.

### Subagent Lifecycle Events (in `settings.json`)

For observing subagent lifecycle from the main session:

- **`SubagentStart`** — Fires when a subagent begins. Matcher: agent type name.
- **`SubagentStop`** — Fires when a subagent completes. Matcher: agent type name.

```json
{
  "hooks": {
    "SubagentStart": [
      {
        "matcher": "db-agent",
        "hooks": [{ "type": "command", "command": "./scripts/setup.sh" }]
      }
    ],
    "SubagentStop": [
      {
        "hooks": [{ "type": "command", "command": "./scripts/cleanup.sh" }]
      }
    ]
  }
}
```

### `settingSources` Default

When `settingSources` is omitted, the Agent SDK loads the same filesystem sources as the Claude Code CLI: user, project,
and local settings, CLAUDE.md files, and the skills, agents, and commands under `.claude/` (Python Agent SDK 0.1.53 and
later). An explicit list narrows the load to the sources it names. `settingSources: []` loads none of the three, which
is the setting for a run that must not read `~/.claude` or the project's `.claude/`; in the Python SDK
`setting_sources=[]` takes effect from 0.1.60. Managed policy settings load whatever the option holds.
