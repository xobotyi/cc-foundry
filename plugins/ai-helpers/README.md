<div align="center">

# ai-helpers

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757.svg)](https://code.claude.com/docs/en/plugins)
[![XERJ Corpus Hub contributor](https://hub.xerj.org/contributors/xobotyi/badge.svg)](https://hub.xerj.org/contributors/xobotyi)

</div>

Prompts, skills, subagents, and output styles that do what you wrote them to do: skills that activate, agents that stay
in scope, and styles that hold their voice.

## The Problem

**Prompts are deceptively hard.** Instructions like "be helpful" or "write good code" don't constrain behavior — the AI
fills gaps with defaults that may not match your intent. Without explicit structure, examples, and format
specifications, prompts produce inconsistent results.

Every artifact built on a prompt inherits that, and each fails in its own way. You write a skill, but Claude ignores it:
the description doesn't match how users phrase requests, trigger keywords are missing, or the frontmatter is
misconfigured, and a vague "helps with X" wastes the highest-leverage field. A subagent without clear scope boundaries
tries to handle everything or bails too early, because nobody designed its tool restrictions and termination conditions.
An output style falls back to base behavior under pressure, because its rules are stated too generally to win against
the defaults they compete with, or the voice is described too loosely to hold.

## The Solution

This plugin encodes best practices for each AI artifact type. Each skill follows a router pattern: SKILL.md provides
core instructions and routes to `references/` for detailed content.

All skills build on `prompt-engineering` fundamentals — because every AI artifact is ultimately a prompt.

The `ai-engineer` output style provides a collaborative persona optimized for artifact work: direct communication,
minimal filler, iterative refinement focus.

## Installation

```text
/plugin install ai-helpers --marketplace xobotyi/cc-foundry
```

## Skills

### prompt-engineering

Writing the instruction text a model reads. Organized by surface — a one-shot request, standing context loaded on every
turn, a tool description, or a prompt written for another model instance — because the same sentence behaves differently
on each.

Covers the instruction budget a context can hold, sentence-level wording and durability rules, when to reach for a
key-value list rather than a table, and the two behaviors that make reasonable instructions fail: a model follows them
literally, and an instruction stacks on top of a default rather than replacing it. Starts by routing away the problems
prompt text cannot fix.

**Use when:** Writing or debugging any AI instructions — prompts, skills, agent definitions, output styles, tool
descriptions, or instruction files.

### skill-engineering

Author and maintain Agent Skills. A skill stabilizes a procedure the agent performs unreliably — it is not a place for
knowledge the model already has, and a skill attached to work the model already handles costs tokens while narrowing the
recovery path it would otherwise have found. The skill is built around that: scope the artifact, write the description
as routing code that discriminates against neighboring skills, prefer proscriptive rules to worked examples, and split
content by the condition that loads it rather than by topic.

Five references carry the depth: the archetypes and scoping tests, the portable Agent Skills contract against Claude
Code's larger frontmatter, host behavior from the listing budget through compaction limits and permission scoping,
trigger sets and grading for measuring a skill against a no-skill baseline, and the supply-chain rules for publishing a
skill or installing someone else's.

**Use when:** Creating a skill, editing or auditing one, debugging why one never activates or fires on the wrong
request, or deciding whether a behavior belongs in a skill rather than a hook or a subagent.

### subagent-engineering

Claude Code subagent lifecycle: creation, configuration, evaluation, and troubleshooting. Covers agent teams, worktree
isolation, background execution, Agent SDK integration, subagent-scoped hooks, and persistent memory.

Two failure modes get explicit treatment. Reviewing and auditing agents drift toward manufacturing findings, because an
empty report reads to them like a failed run — so the skill carries the calibration that reverses it: name the clean
audit as a success, don't scale findings to input size, split the burden of proof between bright-line rules and judgment
calls, and carry evidence for any claim of absence. Separately, an agent whose method mutates the tree — a test auditor
running negative controls, anything that edits and reverts to prove a point — needs its own worktree and a
restore-and-verify rule, because a crash mid-mutation strands a broken tree the caller believes is clean. That worktree
holds committed work only, and by default only what the remote's default branch holds, so the skill has the caller
commit the work and branch the worktree from `HEAD` before the agent starts.

**Use when:** Creating custom agents, designing agent teams, debugging agent behavior, or deciding if a subagent is the
right solution for a task.

### output-style-engineering

Design output styles for Claude Code — the only file-based mechanism that removes parts of the default system prompt and
gets harness-reinforced adherence. Covers the authoring rules (role as outcome instead of persona theater,
intent-carrying rules, voice in rules instead of examples, subtraction over scaffolding), the `keep-coding-instructions`
decision and the models where it is inert, non-coding domain patterns (business analysis, content strategy, research),
an evaluation framework with dimensional scoring including scaffolding debt, and iteration diagnostics starting from the
canary that catches a style silently failing to inject.

**Use when:** Building styles, customizing voice and tone, creating domain-specific response patterns, evaluating style
quality, migrating styles to a new model generation, or debugging styles that misfire or silently fail to load.

### prompt-terser

Adherence-driven terseness audit for iteratively-edited prompts and skills. Same-thought-fewer-words cuts reduce
attention competition and improve model compliance — token reduction is a side effect, not the goal. Three-phase
workflow (wording substitutions, format cleanup, structural cuts) bracketed by a preservation inventory: load-bearing
literals (triggers, commands, paths, numbers, error messages, security rules) are enumerated before cutting and verified
verbatim after. A three-check falsification gate (verbosity-type → terseness → behavior preservation) distinguishes
narrative bloat from load-bearing structural verbosity (rubrics, checklists), and hard cut vetoes protect trigger
synonyms, superseding corrections, and concrete lists from "safe-looking" merges. Catches drift patterns including
rationale stacking, duplicated constraints, and ambiguity-zone paragraphs (~20-40 word narrative blocks at the
worst-case length for adherence).

Two defaults keep the audit from turning into line editing. Narrative content that passes the gate is rewritten at
roughly half length or fused into a denser home rather than kept as written, truth-conditions preserved exactly — and
structural content is exempt, since compressing a rubric row is how a decision table becomes an ambiguity-zone
paragraph. And a borderline narrative cut goes, onto a restore list the caller draws from, because keeping "to be safe"
is the drift the skill exists to reverse. Calibration is measured against the narrative portion alone: a third or more
comes out, and under 20% means sentences were edited where paragraphs should have been questioned.

**Use when:** Auditing or tightening an existing prompt that has accumulated bloat through many edits, or when adherence
to prompt rules feels unreliable and verbose wording may be competing for attention — skills, system prompts, output
styles, or agent instructions. Not for newly authored content (use `prompt-engineering` instead). Run it explicitly —
the skill is user-invoked, so Claude does not reach for it on its own.

## Output Styles

### ai-engineer

Collaborative peer persona for AI artifact work. A voice band pins the register: direct and collegial, dry rather than
warm, never mirroring your enthusiasm or frustration back at you. Conclusions lead, and ideas get challenged. Dense
register with calibrated exceptions, an objection raised only when it changes what you should do, and vertical planning
— tracer-bullet first, expand components in vertical passes; rejects horizontal "finish all of one layer before the
next" decomposition. Optimized for iterative refinement with peer-level interaction.

Its terseness rules govern two channels: what Claude says to you, and what it writes into the artifact. Artifacts state
the rules in force, so a skill or style never accumulates "previously this said X" notes or a changelog section. That
history lives in git and the release notes.

A **Language Contract** section carries two absolute rules, held outside the style's own priority hierarchy so brevity
can never trade them away: write to ASD-STE100 Simplified Technical English, and use ubiquitous language — one name per
concept, taken from the domain or the artifact under work and carried unchanged through prose, headings, and examples.
Technical names and verbs stay exempt from STE's vocabulary, so identifiers and domain terms are never watered down.
Where a project already fixed a name, that name wins.

The last section, **Sentence Openers**, caps sentences that open on `The`, `A`, `An`, `Each`, or `Every` at one in
four. Model prose tends to name its subject again in every sentence, and a page written that way reads as a list of
facts. Under the cap Claude carries a subject with a pronoun, joins two sentences that share one, or opens on the actor
or the condition.

**Activate:** `/config` → **Output style** → **AI Engineer** (or set `"outputStyle": "ai-helpers:AI Engineer"` in
settings)

## Skill Relationships

```text
prompt-engineering (foundation)
    ↑
    ├── skill-engineering (skills are prompts)
    ├── subagent-engineering (agent prompts are system prompts)
    ├── output-style-engineering (styles are system prompts)
    └── prompt-terser (audits existing prompts for drift)
```

## License

MIT
