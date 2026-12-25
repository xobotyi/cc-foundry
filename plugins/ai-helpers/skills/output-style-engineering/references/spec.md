# Output Style Specification

Technical reference for Claude Code output style files: format, fields, storage, activation, scope, and SDK usage.

## File Format

Output styles are Markdown files with YAML frontmatter. The frontmatter supplies metadata; the body is appended to the
end of Claude's system prompt while, for custom styles, the default software engineering section is removed.

```markdown
---
name: My Custom Style
description: A brief description shown in the /config picker
keep-coding-instructions: false
---

# Custom Style Instructions

You are an interactive CLI tool that helps users with software engineering tasks.

## Behaviors

[Define tone, formatting, interaction patterns...]
```

## Frontmatter Fields

- **`name`** — Display name for the style. Shown in the `/config` picker. Defaults to the filename (without `.md`).
- **`description`** — One-line description shown in the `/config` picker. Optional but strongly recommended.
- **`keep-coding-instructions`** — Boolean. When `true`, preserves the `# Doing tasks` section of the default system
  prompt (SE task framing, change scoping, comment policy, UI verification). Default: `false`. Every built-in style
  except Default — `Proactive`, `Concise`, `Explanatory`, `Learning` — sets it `true` in code. No effect on the lean
  prompt, which omits the section; lean-prompt models receive the section only when `CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT`
  is falsy (`0`, `false`, `no`, `off`) — see [`coding-instructions.md`](coding-instructions.md) for the verbatim text
  and the affected model list.
- **`force-for-plugin`** — Boolean. Plugin-shipped styles only: applies the style automatically whenever the plugin is
  enabled, without the user selecting it. Overrides the user's `outputStyle` setting; if multiple enabled plugins set
  it, the first one loaded wins. Default: `false`.

**Silent injection failure (anthropics/claude-code#47482):** on v2.1.104 a user-level style selected through the
`outputStyle` setting dropped its body from the system prompt whenever frontmatter was present, while the picker and
statusline still showed the style as active. The reporter's matrix: no frontmatter injects, `name` alone does not,
`name` plus `description` does not, `keep-coding-instructions` does not. The issue names no filename or case mechanism,
and plugin-shipped styles with a display-name `name` inject correctly on current builds. Treat the mode as live and
unexplained: verify injection with a canary rule and `claude -p "say ok"`.

## What Output Styles Remove vs. Preserve

**Removed from the system prompt:**

- The `# Doing tasks` section — removed by custom styles unless `keep-coding-instructions: true`. This is the only
  removal any style performs, and only on models that receive the classic system prompt.

**Added:** the style body, at the end of the system prompt, under a `# Output Style: <name>` heading.

**Always preserved regardless of style:**

- `# Tone and style` — the conciseness and no-emoji rules included. No style removes these; override them in the body
- `# Executing actions with care` — destructive-action caution, confirmation defaults, `git status` before discarding
- `# System`, `# Using your tools`, and the security preamble
- All tools (Bash, Read, Edit, Glob, Grep, Write, etc.)
- CLAUDE.md project and user instructions
- Subagent delegation mechanics
- MCP server connections
- Skills (loaded separately from styles)
- Environment context (working directory, git status)

The only other style-dependent change is the prompt's opening sentence, which points Claude at the Output Style section
instead of naming software engineering tasks. This happens for any custom style, independent of
`keep-coding-instructions`.

For the verbatim gated text, the sections it cannot touch, and the models where the flag is a no-op, see
[`coding-instructions.md`](coding-instructions.md).

## Storage Paths

Styles are discovered from four locations:

- **Project level** — `.claude/output-styles/*.md`. Every `.claude/output-styles/` between the working directory and the
  repository root is loaded; on a name conflict the directory closest to the working directory wins (v2.1.178+).
- **User level** — `~/.claude/output-styles/*.md`
- **Managed policy** — `.claude/output-styles/` inside the managed settings directory
- **Plugin level** — `<plugin>/output-styles/*.md` (shipped by installed plugins)

Project-level styles shadow user-level styles with the same name. Plugins can ship output styles in their
`output-styles/` directory, making them available to all users who install the plugin — and can auto-apply one via the
`force-for-plugin` frontmatter field.

## Activation Methods

### Interactive session

Run `/config`, select **Output style**, pick from the list. Or run `/output-style <style>` (v2.1.269 and later); with
no argument the command lists the styles and marks the active one. Both save the choice to
`.claude/settings.local.json`.

The `/output-style:new` scaffolding command was removed in v2.1.91 — create style files manually.

### settings.json

```json
{
  "outputStyle": "Explanatory"
}
```

The `outputStyle` key accepts the style's display name (from frontmatter `name` or filename). A style that a plugin
ships takes the plugin name as a prefix: `<plugin>:<name>`. With the bare name, Claude Code reports that style as active
and does not load its body (observed on v2.1.358). Can be set at project level (`.claude/settings.json`) or user level
(`~/.claude/settings.json`).

### CLI flag

`--append-system-prompt` appends content to the prompt but does **not** replace the default system prompt. It is not
equivalent to an output style — it is additive, not substitutive.

## Session Timing and Reminders

A switch of the active style — through `/output-style`, `/config`, or the `outputStyle` setting — applies from the next
message (v2.1.251 and later; before v2.1.251 it applied only after `/clear` or a new session). Claude Code delivers the
switched style's instructions as a message in the conversation, so that request reads the system prompt and the earlier
conversation from the prompt cache. In the terminal, Claude Code reads style files when it starts, so a style file
created or edited during a session takes effect after a restart of Claude Code.

All output styles trigger reminders during the conversation, reinforcing adherence to the style instructions. This
harness-level mechanism is one of the two reasons styles outperform additive alternatives (the other: removing default
prompt sections) — style bodies do not need their own persistence language. Delivery varies by model: Sonnet 5 sessions
stopped using the mid-conversation `system` role for harness reminders in v2.1.201.

Style instructions live in the system prompt, so they survive conversation compaction intact — unlike skill
instructions, which sit in conversation history and are subject to compaction budgets.

## Token Impact

Output styles affect token usage in two ways:

- **Input tokens** — Style instructions are added to the system prompt, increasing input tokens. Prompt caching
  mitigates this: after the first request in a session, cached prompt prefixes reduce cost.
- **Output tokens** — Depends on what the style instructs. Built-in Explanatory and Learning styles produce longer
  responses than Default by design. Custom styles control this entirely through their instructions.

Keep style instructions concise. Every token in the style body is repeated in the system prompt for every request in the
session.

## Scope Priority

When multiple settings files define `outputStyle`, Claude Code resolves by scope precedence (highest wins):

1. Managed settings
2. `.claude/settings.local.json` (local project, gitignored — set by `/config` interactively)
3. `.claude/settings.json` (project-level, committed)
4. `~/.claude/settings.json` (user-level)

## Built-in Styles Catalog

- **Default** — The standard Claude Code system prompt. Software engineering focus. Active when no style is selected.
- **Proactive** — Executes immediately, makes reasonable assumptions instead of pausing for routine decisions, prefers
  action over planning. Stronger autonomous-execution guidance than auto mode applies, and works without changing the
  permission mode — permission prompts still appear before tools run.
- **Concise** — Responds tersely, leading with results and skipping preamble and narration, while doing the work just as
  thoroughly.
- **Explanatory** — Inserts educational "Insights" alongside task completion. Explains implementation choices and
  codebase patterns. Produces longer responses than Default by design.
- **Learning** — Collaborative learn-by-doing mode. Provides Insights and places `TODO(human)` markers for the user to
  implement strategic code pieces themselves.

Built-in styles always have `keep-coding-instructions: true` implicitly — they extend the default prompt rather than
replace it.

## Comparison: Output Styles vs. Related Features

- **Output style** — removes default prompt sections selectively and appends its body; file on disk; user, project,
  managed, or plugin scope
- **CLAUDE.md** — added as a user message after the system prompt, removes nothing; file on disk; project or user scope
- **`--append-system-prompt`** — appends to the system prompt, removes nothing; CLI flag; single session
- **`systemPrompt` with `append` (SDK)** — appends to the preset prompt, removes nothing; code; SDK session
- **Custom `systemPrompt` (SDK)** — replaces the entire system prompt; code; SDK session

Only output styles (and a custom `systemPrompt`) can remove default prompt content — and only output styles come with
harness adherence reminders.

## Agent SDK Integration

The SDK default behavior uses a minimal system prompt — essential tool instructions only, without coding guidelines or
response style. The `claude_code` preset loads the full Claude Code prompt, but does **not** by itself load output
styles — styles load through setting sources. Default `query()` options enable both `user` and `project` sources; when
you set `settingSources` explicitly, include the level your style lives at.

Four approaches for controlling the system prompt via SDK:

### 1. Output styles via file (persistent)

Write a style file to `~/.claude/output-styles/` or `.claude/output-styles/`, then load it by including `settingSources`
in SDK options:

```typescript
for await (const message of query({
  prompt: "...",
  options: {
    systemPrompt: { type: "preset", preset: "claude_code" },
    settingSources: ["user"], // loads ~/.claude/output-styles/*
  },
})) {
}
```

- **`settingSources: ["user"]`** — loads `~/.claude/output-styles/`
- **`settingSources: ["project"]`** — loads `.claude/output-styles/`

To activate a loaded style programmatically (TypeScript only), set `outputStyle` inside the inline `settings` object —
it is not a top-level `Options` field:

```typescript
const options = { settings: { outputStyle: "Code Reviewer" } };
```

The Python SDK has no programmatic style selection — set `outputStyle` in `.claude/settings.local.json`, or fall back to
`append` / a custom prompt string for code-only deployments.

### 2. CLAUDE.md via settingSources

Not an output style, but relevant: setting sources also control whether CLAUDE.md files are loaded. Default `query()`
options enable both `user` and `project`, so CLAUDE.md loads automatically; passing an explicit `settingSources` array
that omits them (or an empty array) disables it.

### 3. systemPrompt with append (session-only augmentation)

Preserves the full Claude Code default prompt and appends custom instructions. Does not replace anything.

```typescript
options: {
  systemPrompt: {
    type: "preset",
    preset: "claude_code",
    append: "Always include type hints and docstrings.",
  },
}
```

**Cache reuse across machines:** the preset embeds per-session context (working directory, git flag, platform, shell, OS
version, auto-memory paths) ahead of the `append` text, so identical configurations on different machines miss the
prompt cache. Set `excludeDynamicSections: true` (TS v0.2.98+ / Python `exclude_dynamic_sections`, v0.1.58+) to move
that context into the first user message, leaving a static, shareable system prompt. Applies only to the preset object
form. Tradeoff: environment context in a user message carries marginally less weight. CLI equivalent:
`--exclude-dynamic-system-prompt-sections`.

### 4. Custom systemPrompt (full replacement)

Replaces the entire system prompt. Tools are lost unless explicitly included. Use only for specialized agents where
default Claude Code behavior is unwanted.

```typescript
options: {
  systemPrompt: "You are a Python specialist. Follow these rules: ...",
}
```
