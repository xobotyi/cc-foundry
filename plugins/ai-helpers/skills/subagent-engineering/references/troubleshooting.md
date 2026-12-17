# Troubleshooting Subagents

Diagnostic steps, error catalog, debug mode, and common failure patterns for Claude Code subagents — agent teams,
background agents, worktree isolation, and the Agent SDK.

---

## Quick Symptom Index

- **Agent not found** → [Agent Discovery Failures](#agent-discovery-failures)
- **Wrong agent activates** → [Trigger Accuracy](#trigger-accuracy)
- **Agent never activates** → [Trigger Accuracy](#trigger-accuracy)
- **Permission / tool error** → [Tool Permissions](#tool-permissions)
- **Output wrong format** → [Output Format](#output-format)
- **Agent returns early** → [Task Incompletion](#task-incompletion)
- **Subagent result never returns** → [Agent Teams](#agent-teams)
- **Teammate not receiving messages** → [Agent Teams](#agent-teams)
- **Teammate row disappeared** → [Agent Teams](#agent-teams)
- **Task coordination failure** → [Agent Teams](#agent-teams)
- **Background agent status unknown** → [Background Agents](#background-agents)
- **Worktree branch conflict** → [Worktree Isolation](#worktree-isolation)
- **Worktree agent cannot find the caller's changes** → [Worktree Isolation](#worktree-isolation)
- **SDK agent loads settings the script never set** → [Agent SDK](#agent-sdk)
- **Hook not firing** → [Hooks Configuration](#hooks-configuration)
- **Context exhaustion** → [Context Issues](#context-issues)
- **Slow / expensive** → [Performance](#performance)

---

## Agent Discovery Failures

The agent exists but `@agent-name` returns "agent not found" or similar:

- **File location** — an agent file loads from `.claude/agents/` (project-scoped: the working directory, each parent up
  to the repository root, and a directory added with `--add-dir`), `~/.claude/agents/` (global), a managed `agents`
  directory, or an enabled plugin's `agents/` directory. The `--agents` flag defines agents for one session.
- **File extension** — must be `.md`. Files named `.txt`, `.yaml`, or without extension are ignored.
- **Name** — identity comes from the frontmatter `name`, not from the filename, and the `@` mention is `@agent-<name>`.
  Claude Code skips a file whose `name` starts with `-`, contains `:`, or is longer than 256 characters, and writes an
  error to the debug log.
- **Frontmatter syntax** — YAML frontmatter must be valid. A single syntax error (missing quote, bad indentation) makes
  Claude Code skip the entire file and write the parse error to the debug log.
- **Required fields** — `name` and `description` are required. An agent without `description` will not appear in
  delegation decisions.

Verification steps:

1. List the directory the agent loads from and confirm the file exists with the `.md` extension.
2. Open the file and validate frontmatter with a YAML linter or by checking indentation manually.
3. Confirm the `@` mention uses the frontmatter `name:`, which does not have to match the filename.

---

## Trigger Accuracy

### Over-triggering (agent activates for wrong requests)

Cause: description too vague or generic — matches too many request types.

Fix:

- Narrow to specific nouns and verbs: "Reviews Go code for error handling patterns" not "Reviews code".
- Add a "when NOT to use" line in the description.
- Test with 5 out-of-scope requests; if any activate the agent, tighten further.

### Under-triggering (agent never activates for correct requests)

Cause: description too specific, uses jargon the user won't use, or lacks delegation language.

Fix:

- Broaden with synonyms: "security audit, vulnerability scan, CVE check".
- Add explicit trigger phrases: "Invoke when the user asks to review, audit, or check security".
- Confirm the description contains "invoke when" or equivalent delegation signal.

### Broken (agent never activates regardless of input)

Cause: description has no delegation language, or frontmatter `name` field is missing.

Fix:

- Add an explicit "Invoke when:" line.
- Confirm `name:` field is present in frontmatter.
- Confirm the file is in the correct directory (see [Agent Discovery](#agent-discovery-failures)).

---

## Tool Permissions

### Tool not available to agent

Cause: tool not listed in `tools` frontmatter, or field missing entirely.

Fix:

- Add the tool to `tools:`. Names are case-sensitive: `Read`, `Write`, `Edit`, `Bash`, `Glob`, `Grep`, `WebSearch`,
  `WebFetch`, `Task`, `TodoWrite`, `TodoRead`, `Bash`.
- If `tools:` is absent, the agent inherits the parent's tool set — check whether the parent session has the tool.

### Tool blocked despite being in `tools` list

Cause: `disallowedTools` in `settings.json` conflicts with the agent's `tools` list — `disallowedTools` takes
precedence.

Fix:

- Check `settings.json` for `disallowedTools` entries overlapping the agent's required tools.
- Remove from `disallowedTools` or accept the restriction and redesign the agent's approach.

### Permission denied on Bash command

Cause: the command is blocked by a hook or by `settings.json` permissions policy.

Fix:

- Check hooks in `settings.json` for `PreToolUse:Bash` matchers that might block the command.
- Verify the agent is using the narrowest command possible (prefer `Grep` over `bash grep`).

---

## Output Format

### Agent produces wrong structure

Cause: system prompt lacks explicit format specification.

Fix (in order):

1. Add `## Output Format` section specifying exact structure, sections, and length.
2. Add a concrete example — agents follow examples more reliably than abstract descriptions.
3. Add a prefill-style opening line: "Start your response with: `## Summary`" to anchor the format.

### Output varies between runs

Cause: format instructions are ambiguous or placed too late in the system prompt.

Fix:

- Move format instructions to near the top of the system prompt, before workflow steps.
- Replace "should include" with "must include" — weaker language produces more variation.

---

## Task Incompletion

Agent returns before finishing all steps.

Cause: no sequential workflow, no explicit completion criteria, no verification checklist.

Fix:

- Add numbered steps marked "complete in order before returning".

- Add a completion checklist at the end of the system prompt:

  ```text
  Before returning, verify:
  - [ ] Step 1 completed
  - [ ] Step 2 completed
  - [ ] Output written to correct location
  ```

- Add final instruction: "Do not return until all checklist items are checked."

---

## Agent Teams

### Subagent launched as a teammate, orchestration stalls

Symptoms: a delegation that was never framed as team work produces a teammate; the caller waits for a result that never
arrives.

Cause: while agent teams are enabled, any subagent Claude names launches as a teammate. A subagent returns its result to
the caller; a teammate's idle notification carries no output.

Fix:

- Spawn without a `name` when the caller needs the result back.
- Or set `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` to `0`. No restart needed — settings-file `env` values reapply on save
  and the variable is reread at each spawn. A `0` in user settings loses to project settings, local settings,
  `--settings`, and managed settings, which all apply later.

### Teammate row vanished from the agent panel

Cause: idle rows hide 30 seconds after every agent in the panel goes idle. The teammate is still running and
addressable.

Fix: send it a message by name to bring the row back. When more than three teammates are idle, the surplus collapses
into one `N idle agents` row — press Enter to expand it.

### Teammate not receiving messages

Cause: `SendMessage` not in sender's `tools`, or message sent with wrong recipient name.

Diagnosis:

- Confirm `SendMessage` is in the sending agent's `tools` list.
- Confirm `to:` uses the name the lead assigned at spawn — not a UUID, not a display name variant. Read
  `~/.claude/teams/{team-name}/config.json` to list members.
- Plain text output is NOT visible to teammates. `SendMessage` is the only inter-agent communication channel.
- A send that failed to write to the recipient's mailbox returns an error and delivers nothing — check the error rather
  than assuming the message arrived.

Fix:

- Add `SendMessage` to `tools` in the sender's frontmatter — Claude Code adds it for in-process teammates, but a
  standalone subagent with a restrictive allowlist does not get it.
- Verify recipient name matches the team member name exactly.
- There is no broadcast recipient. To reach everyone, send one message per teammate — and keep the fan-out small, since
  cost scales with team size.

### Task coordination failures

Symptoms: two agents work the same task, tasks run in wrong order, blocker tasks not respected.

Cause: missing `blockedBy` dependencies, or agents claimed the same task before `owner` was set.

Fix:

- Use `addBlockedBy` when creating dependent tasks to enforce order.
- Call `TaskUpdate` with `owner` immediately when claiming — before starting work.
- Check `TaskList` before claiming to confirm no other agent owns the task.
- Task descriptions must be fully self-contained — teammates have no shared conversation history, so all context (file
  paths, function names, acceptance criteria) must be in the description itself.

### TeammateIdle not firing

Cause: hook `event` field set incorrectly, or the hook exits 0, which lets the teammate go idle.

Fix:

- Confirm hook event is `TeammateIdle` (not `AgentIdle` or similar).
- Exit `2` to keep the teammate working: it receives the hook's stderr as feedback. Exit `0` lets it go idle.

### TaskCompleted hook not blocking completion

Cause: hook exits with 0 instead of 2.

Fix:

- Exit with `2` to block the task completion as a quality gate and return feedback.
- The hook receives task details as JSON on stdin — validate against acceptance criteria before deciding exit code.

---

## Background Agents

### Checking background agent status

Background agents run asynchronously. To check status:

- Claude Code UI: check the Agents panel for the running agent's status indicator.
- SDK: poll the agent run object — status transitions `running` → `completed` / `failed`.
- Look for `TaskCompleted` or `TeammateIdle` hook events if the agent is part of a team.

### Agent appears stuck

Cause: agent is waiting on a tool call that is blocked by a hook, or context is exhausted.

Fix:

- Check hook logs for `PreToolUse` events that may be blocking.
- Check if the agent has hit the context limit — look for truncation warnings in output.
- If context is exhausted, the agent cannot recover; cancel and restart with a more context-efficient prompt.

### Timeout handling

Background agents have no built-in timeout. For long-running agents:

- Set an explicit deadline in the task description: "Complete within 10 tool calls or return partial results."
- Use `TeammateIdle` hook to detect idle-longer-than-expected and inject a stop instruction.
- Emit progress via `SendMessage` so the team lead can detect stalls.

---

## Worktree Isolation

### Worktree cleanup failure

Cause: `ExitWorktree` not called, or agent crashed before cleanup.

Fix:

- Emit cleanup instructions at the end of the system prompt.
- If a stale worktree exists: `git worktree remove --force <path>` from the main repo root.
- List existing worktrees with `git worktree list` to identify orphans.

### Branch conflicts in worktree

Cause: two agents checked out the same branch in separate worktrees, or agent created a branch that already exists.

Fix:

- Each agent must use a unique branch name — include a timestamp or agent ID in the branch name.
- Before `EnterWorktree`, check `git branch --list <name>` to confirm the branch does not already exist.
- If the branch exists and has unrelated changes, delete it (`git branch -D <name>`) only after confirming it is safe.

### Worktree changes not visible to main session

Cause: worktree writes to its own working tree; the main session's working tree is separate.

Fix:

- This is expected behavior. Merge or cherry-pick from the worktree branch into main after the agent completes.
- Do not expect the main session to see worktree file changes directly.

### Worktree agent cannot find the caller's changes

Cause: the worktree checks out committed files only. From Claude Code 2.1.133 it branches from the remote's default
branch unless the `worktree.baseRef` setting is `"head"`, so unpushed commits, uncommitted edits, and untracked files in
the main checkout are absent. Where an older version of a file exists on the base, the agent works on that version and
reports no error.

Fix:

- Commit the work the agent must see, set `worktree.baseRef` to `"head"`, then spawn the agent.
- List the gitignored files the agent needs, such as `.env`, in `.worktreeinclude`; it copies only files that are
  gitignored.

---

## Agent SDK

### SDK agent loads settings the script never set

Cause: the options omit `settingSources`. Omitted, the SDK loads the same filesystem sources as the Claude Code CLI:
user, project, and local settings, CLAUDE.md files, and the skills, agents, and commands under `.claude/` (Python Agent
SDK 0.1.53 and later).

Symptom: the agent runs hooks, permission rules, CLAUDE.md instructions, or skills from `~/.claude` or the project's
`.claude/` that the script never configured.

Fix:

- Pass the sources the run needs, or an empty array for none:

  ```typescript
  const options: Options = {
    settingSources: [],
    // ...
  };
  ```

- Valid values: `"user"` (loads `~/.claude/settings.json`), `"project"` (loads `.claude/settings.json`), `"local"`
  (loads `.claude/settings.local.json`).

- In the Python SDK, `setting_sources=[]` takes effect from 0.1.60; 0.1.59 and earlier treat it as omitted.

- A skill, agent, or CLAUDE.md file that fails to load under an explicit list sits in a source the list leaves out.

### `allowedTools` not including required tools

Cause: `allowedTools` in SDK options does not list a tool the agent's system prompt expects to use.

Symptom: agent attempts a tool call and receives a permission error; task fails mid-workflow.

Fix:

- Enumerate all tools the agent needs in `allowedTools`:

  ```typescript
  allowedTools: ["Read", "Write", "Edit", "Bash", "Glob", "Grep"]
  ```

- Tool names are case-sensitive and must match exactly.

- Cross-reference the agent's system prompt workflow steps against `allowedTools` before running.

- If using `disallowedTools` alongside `allowedTools`, `disallowedTools` takes precedence — check for conflicts.

### SDK agent exits without completing task

Cause: unhandled exception in the agent loop, or the agent returned `stop_reason: end_turn` before finishing.

Fix:

- Check the `ClaudeCodeResult` object for `stop_reason` and `error` fields.
- If `stop_reason` is `max_tokens`, increase `maxTokens` in options or reduce prompt verbosity.
- Wrap the SDK call in try/catch and log the full error object — SDK errors are often swallowed silently.

---

## Hooks Configuration

### Hook not firing

Diagnosis checklist:

- `event` field matches exactly: `PreToolUse`, `PostToolUse`, `Stop`, `TeammateIdle`, `TaskCompleted`.
- `matcher` pattern (if used) matches the tool name or agent name — test the regex independently.
- Hook script is executable: `chmod +x .claude/hooks/script.sh`.
- Hook script path is absolute or correctly relative to the project root.

### Hook fires but has no effect

Cause: the hook exits 0 without a JSON decision, or its run ends in a non-blocking error. For `PreToolUse`, the Exit
Code Behavior section of `spec.md` states which exit code and stdout produce which outcome.

Fix:

- Confirm the script exits with the correct code for the intended effect.
- Add `set -e` to shell scripts to catch silent failures.

---

## Context Issues

### Context exhaustion mid-task

Cause: agent reads too many files, produces verbose output, or runs in a long session.

Fix:

- Add efficiency instructions: "Read each file at most once. Do not re-read files you have already processed."
- Restrict `tools` to prevent exploratory use (e.g., remove `Glob` if not needed).
- Switch to a smaller model (`haiku`) for token-intensive but cognitively simple tasks.

### Subagent isolated from parent context

This is expected behavior — subagents do not inherit the parent's conversation history. They start with their system
prompt, the invocation message, the CLAUDE.md files the main conversation loads, a git status snapshot, and their
preloaded skills.

Fix:

- Include all necessary context in the agent's system prompt or in the invocation message.
- For dynamic context, pass it explicitly in the task description (agent teams) or in the `prompt` parameter (SDK).

---

## Performance

### Agent is slow

Primary levers, in order of impact:

- **Model** — switch from `opus` or `sonnet` to `haiku` for simple tasks
- **Tool calls** — each tool call adds latency; reduce unnecessary reads and searches
- **Output length** — verbose output takes longer to generate; add length constraints to the system prompt

### Agent is expensive

- Profile which tool calls are repeated unnecessarily
- Add "read each file at most once" instruction
- Restrict `tools` to the minimum set needed — fewer available tools means fewer exploratory calls
- Use `haiku` for subtasks that do not require reasoning

---

## Debug Mode

To get verbose agent execution output:

```bash
claude --debug @agent-name "test request"
```

Debug output includes:

- Tool calls attempted and their results
- Hook events fired and exit codes
- Token usage per turn
- Stop reason for each completion

Use debug output to pinpoint exactly which step fails in a multi-step workflow.
