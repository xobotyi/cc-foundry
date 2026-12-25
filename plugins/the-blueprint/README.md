<div align="center">

# the-blueprint

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757.svg)](https://code.claude.com/docs/en/plugins)
[![XERJ Corpus Hub contributor](https://hub.xerj.org/contributors/xobotyi/badge.svg)](https://hub.xerj.org/contributors/xobotyi)

</div>

An idea becomes sized work items through stages you approve one at a time, and you settle the approach with the agent
before it writes any code.

Two of the patterns the `alignment` stage put to the user before the `better-memory` plugin was built
([`design-docs/01-memory-maintenance.alignment.md`](../../design-docs/01-memory-maintenance.alignment.md)):

```text
- **Mod layout of plugin-rollcall** — `hooks/hooks.json` lists `modules`, the module exports `register(on, options)`,
  settings are `userConfig`, `claude plugin test` and `claude plugin validate` check it. Found in plugin-rollcall, the
  one mod in the repository.
- **The gate fails closed** — a deviation from the fail-open hooks of wall-clock and plugin-rollcall: a write the gate
  cannot judge is a write that can poison the store.
```

Each line names a choice the agent would otherwise make silently, so rejecting it costs one sentence instead of a
rewrite.

## The Problem

**Planning work is either too shallow or too detailed.** Shallow planning produces vague tasks that force implementers
to reverse-engineer intent from chat history or institutional memory. Detailed planning wastes effort prescribing
implementation before understanding is complete; the result is rework when reality diverges from assumptions.

The gap between "we should build this" and "here are the tasks to do it" is filled with ad-hoc decisions made during
implementation — decisions that could have been caught earlier, shared with the team, and preserved as architecture
decision records.

**Agent-driven workflows make this worse.** An agent implementing from a vague task drifts from the intended solution.
An agent implementing from an overly prescriptive task follows outdated instructions instead of adapting to the codebase
as discovered. And critically — an agent that silently adopts legacy codebase patterns without human review embeds
mistakes no one asked for.

## The Solution

the-blueprint implements the **DRAFT** methodology (Discovery → Research → Alignment → Frame → Tasks) — a pipeline that
produces artifacts consumable by both humans and agents. DRAFT separates intent gathering from objective investigation,
surfaces codebase patterns for human correction before implementation, and enforces vertical slice planning.

- **Discovery** — stress-test the idea through adversarial questioning, against the project glossary → brief
- **Research** — parallel codebase investigation blind to intent → research document
- **Alignment** — surface patterns, align on end state, settle decisions and terms → alignment document
- **Frame** — vertical slice phases with per-phase testing strategy → frame document
- **Tasks** — decompose phases into sized, dependency-mapped work items → task breakdown

Each stage builds on the previous one with explicit user approval gates. The pipeline preserves the reasoning behind
decisions, so it stays discoverable months later when someone asks "why did we build it this way?"

Two stages use skills of the `the-workflow` plugin, which also work without the pipeline. Alignment records decisions
through `adr` and terms through `glossary`. Tasks writes each task's description through `task-creation`, which also
files the approved items when a tracker is connected.

## Installation

```text
/plugin install the-blueprint --marketplace xobotyi/cc-foundry
```

Installing the-blueprint also installs `the-workflow` for the skills that alignment and tasks invoke, and `ai-helpers`,
which the-workflow needs.

### Optional: enable agent teams for parallel research

The `research` skill uses Claude Code agent teams to investigate the codebase in parallel. Agent teams are experimental
and disabled by default. Enable them by adding to your settings:

```json
{"env": {"CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1"}}
```

Teammates also need an interactive session — `claude -p` runs them as ordinary subagents. Without this flag, `research`
will fail fast with these instructions.

## Skills

### discovery

Requirements elicitation and validation that stress-tests ideas before committing to design. The agent extracts the
user's domain expertise through structured questioning — first listening to understand intent, then challenging
assumptions, finding gaps, and pressuring vague reasoning. Explores dimensions across motivation, goals, scope,
constraints, risks, and prior art.

Discovery loads the project glossary (`docs/glossary.md`) before starting so questions are framed in the project's
language. In Phase 1, terminology gets clarified inline — synonyms surfaced ("when you said buyer, did you mean
`Customer`?"), new concepts flagged for alignment, glossary contradictions surfaced as signals the glossary may need
updating. Architecture-shaped knowledge (CLAUDE.md, ADRs, prior design docs, code) stays out — that's research's job.

Questions are rationed by kind: decisions — values, priorities, trade-offs — belong to the user and get asked one per
message; fact-shaped questions (how the codebase behaves, what the data looks like) are deferred to research instead of
spent on the user's patience. Unknowns still too dim to phrase as precise questions aren't forced into premature answers
— they land in the brief's "Not yet specified" section as in-scope fog that later stages sharpen and graduate.

The primary output isn't a document — it's the primed conversation context. The agent's enriched understanding carries
into whatever comes next. A brief verification summary crystallizes the shared understanding for the user to confirm,
and lists any flagged term ambiguities for alignment to resolve.

**Use when:** Starting a new initiative, exploring a product idea, stress-testing a plan, or beginning the pipeline.

### research

Parallel codebase investigation that produces objective findings, blind to the intent expressed in the discovery brief.
The lead generates factual research questions from the brief, dispatches a team of read-only `codebase-researcher`
teammates each scoped to a different area of the codebase, collects their structured findings via SendMessage, and
compiles them into a single research document. Teammates never see the brief, the ticket, or the user's goals — only the
questions and their assigned scope. This information barrier prevents intent leakage that would taint investigation with
opinion.

Investigation runs in waves: dispatch, wait for all findings, decide whether new scopes or follow-up questions emerged,
dispatch another wave if needed. The lead is sole author of the research document — no teammate writes files.

Teammates can read every project file, so the lead moves a brief that is already in the project to a new directory
outside it before the first wave, and moves it back after the last one. It tells you both paths, and it never overwrites
a file at the original path. If a session ends in between, move the file back yourself, unless a new file is at the
original path.

**Use when:** A brief has been produced (from `discovery` or otherwise) and you need objective codebase findings before
making design decisions. Requires the agent teams experimental flag (see Installation).

### alignment

Human-agent alignment on solution direction before implementation begins. The agent reads the brief, research, and
glossary, extracts codebase patterns with prevalence data, and declares which patterns it intends to follow and why. The
user reviews this pattern catalog and corrects wrong assumptions — "that's the old way, go find the new way" — before
any code is planned. Without this step, the agent silently adopts whatever patterns it finds — including deprecated
ones.

After patterns are corrected, the agent presents a current state → desired end state proposal with open questions —
including not-yet-specified items from the brief that research has sharpened enough to graduate. When a genuine
trade-off surfaces and no option is clearly right, alignment can fan out parallel subagents, each designing the same
decision under a different bias, then compare and recommend — so the first workable design doesn't win by default.
Before completing the end-state phase, alignment maintains the glossary — resolving ambiguities discovery flagged,
sharpening definitions, and (on the first iteration) creating the glossary if none exists. Each decision the dialog
settles goes to the `adr` skill, which decides whether it earns a record and writes it.
**Use when:** Research findings are available and you need to align on solution direction before implementation. This is
where you correct the agent's understanding before it writes 2,000 lines of code based on wrong assumptions.

### frame

Converts the aligned solution into vertical slice phases with per-phase testing strategy. Structurally prevents
horizontal layering — models default to completing one layer at a time (all DB, then all API, then all UI), which defers
integration and hides bugs. Frame enforces vertical structure where each phase crosses all affected layers, producing a
testable integrated path. Phase 1 is always the tracer bullet: the thinnest end-to-end slice.

Wide mechanical refactors — one change whose blast radius breaks every call site at once — are the recognized exception:
frame sequences those as expand–contract (add the new form beside the old, migrate call sites in blast-radius-sized
batches, delete the old form) instead of forcing a vertical slice that can't land green.

**Use when:** An alignment document exists and you need to plan implementation as vertical phases before coding begins.

### tasks

Decomposes frame phases into individually trackable work items. Each task gets a title, an estimate, its dependencies,
the artifact it must produce, and an AFK/HITL classification indicating whether it can run autonomously or needs a human
at the keyboard. Sizing is enforced — no leaf task over 8 hours, 2–4 hours the target — and every frame phase must
produce at least one task, so a phase nothing covers surfaces as a gap. What each task's description says belongs to
`task-creation`; this skill owns only how the work is cut up.

**Use when:** A frame document exists and you need to break phases into assignable, sized work items before creating
tracker tasks.

### diagramming

Technical diagram creation with visual design principles. Covers format selection (Excalidraw for precise spatial
control, Mermaid for portable markdown-embedded diagrams), Gestalt-based layout rules, semantic color palettes,
complexity budgets, and layout templates that compensate for LLM spatial reasoning limitations.

**Use when:** Creating, reviewing, or improving any visual diagram — architecture diagrams, flowcharts, sequence
diagrams, ER diagrams, mind maps, or any visual representation of systems and processes.

## Skill Relationships

The DRAFT pipeline skills form a linear flow with user approval gates at each transition:

```text
discovery → research → alignment → frame → tasks
```

Each DRAFT skill prompts the user to proceed to the next stage on completion. Approval is required before advancing.
Discovery is optional — start there to stress-test an idea, or skip to alignment when the problem is already
well-understood. Research is also optional — invoke when objective codebase findings are needed.

Tasks writes its descriptions through `task-creation` in `the-workflow`. The boundary between the two is fixed: tasks
decides how the work is cut up, and task-creation decides what each item says.

diagramming is a cross-cutting companion — not a pipeline stage. Invoke alongside alignment or frame when creating
visual artifacts, or standalone for any diagramming task.

## Document Conventions

Initiative artifacts are stored in `design-docs/` with consistent numbering:

- Brief: `02-cache-layer-redesign.brief.md`
- Research: `02-cache-layer-redesign.research.md`
- Alignment: `02-cache-layer-redesign.alignment.md`
- Frame: `02-cache-layer-redesign.frame.md`
- Tasks: `02-cache-layer-redesign.tasks.md`

Brief, research, and tasks have optional file persistence — the user may keep them in conversation context only.
Alignment and frame always persist to disk.

When implementation is complete, brief / research / alignment / frame / tasks for an initiative move together to
`design-docs/completed/`. **ADRs, the ADR index, and the glossary never move** — they belong to `the-workflow`'s skills
and outlive any single initiative.

## License

MIT
