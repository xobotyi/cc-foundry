<div align="center">

# the-blueprint

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757.svg)](https://code.claude.com/docs/en/plugins)
[![XERJ Corpus Hub contributor](https://hub.xerj.org/contributors/xobotyi/badge.svg)](https://hub.xerj.org/contributors/xobotyi)

</div>

An idea becomes tracked work items through stages you approve one at a time, and the reasoning behind each decision is
kept where the next reader finds it.

Two entries from this repository's decision index, written with the `adr` skill
([`design-docs/ADR.md`](../../design-docs/ADR.md)):

```text
## plugins/the-blueprint

- [1.10 Keep decision records living: rewritten in place, deleted once they stop holding](/design-docs/adr/1.10-decision-record-lifecycle.md)
- [1.11 Import the ADR index into every session, one line per ADR](/design-docs/adr/1.11-decision-record-index.md)
```

Each title states the decision in force, and the index loads into every session, so an agent meets the decision before
it changes the code the decision governs.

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
- **Alignment** — surface patterns, align on end state, record decisions through `adr`, maintain the glossary →
  alignment document
- **Frame** — vertical slice phases with per-phase testing strategy → frame document
- **Tasks** — decompose phases into sized, dependency-mapped work items → task breakdown
- **task-creation** (standalone) — write the item for its reader, verify every claim in it, take approval → tracked
  items

Each stage builds on the previous one with explicit user approval gates. The pipeline preserves the reasoning behind
decisions, so it stays discoverable months later when someone asks "why did we build it this way?"

## Installation

```text
/plugin install the-blueprint --marketplace xobotyi/cc-foundry
```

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

### task-creation

Writes and reviews the work item itself. It first establishes which of two readers the item is for — a human
implementer, who pays for volume, or an autonomous agent, which pays for absence — and lets that decide what goes in.
Every claim is verified against the system before it is written: the failing path is run, the code is read before a
cause is named, the artifact is pasted rather than paraphrased, and a claim that could not be verified carries a
qualifier where it stands. The body follows a template for its kind — defect, change, or investigation — or a shape
composed for an item that fits none, and opens with one plain sentence that states the effect. Each item names a
location — the file, module, symbol, or failing test where the work lands — and carries acceptance criteria the
implementer can see, each written so an observation decides pass or fail. Nothing reaches the tracker until the user
approves the complete draft, every item in a batch included.

Standalone skill — not a DRAFT pipeline stage, but the terminus `tasks` hands off to, and a direct entry point for items
that never came through the pipeline. Sizing and dependencies belong to `tasks`; field discovery, link types, and query
syntax belong to the tracker's own skill.

**Use when:** Writing or reviewing any tracked work item — bugs, features, chores — from a task breakdown (pipeline
mode) or standalone.

### glossary

Creates and maintains a project glossary — a shared vocabulary consumable by both humans and AI agents. Based on
Domain-Driven Design's Ubiquitous Language: each term gets a definition and a rationale-bearing `Avoid` line listing the
wrong names a reviewer or agent would plausibly reach for. Entries are gated by the trap test — if no plausible wrong
name exists, the term doesn't belong. The glossary lives alongside CLAUDE.md as structural context; it stops agents from
inventing synonyms or using generic terms where the project has specific ones.

Inside the DRAFT pipeline, glossary maintenance is `alignment`'s responsibility — `discovery` loads the glossary but
never updates it, and `alignment` invokes this skill on the first iteration to create the glossary and on subsequent
iterations to resolve ambiguities discovery flagged.

**Use when:** Starting a new project, encountering naming inconsistencies, or when agents keep using the wrong terms for
domain concepts. Inside DRAFT, it runs automatically — invoked from `alignment` Phase 3.

### adr

Writes and maintains architecture decision records as living documents: each record states the decision in force — the
rule, why it holds, what it costs, what lost, and what would reopen it. A changed decision is rewritten in place, a
decision that no longer holds is deleted, and git keeps every earlier wording; a short History line per rule change
records why it moved. A decision earns a record when a real alternative lost for a stated reason and a future agent
would plausibly undo it; anything smaller becomes one rule with its reason in the documentation of the code it governs.
A decision recorded before its code exists carries a pending line until the implementing change brings the record to
what was built. The index, `design-docs/ADR.md`, is imported into the project's CLAUDE.md, so every agent session knows
which decisions govern the code it is about to change.

**Use when:** A decision is made, changed, or retired; code an ADR governs changes or disappears; or a task conflicts
with a recorded decision. Inside the DRAFT pipeline, alignment hands each settled decision to this skill.

### youtrack

YouTrack behavior as an agent meets it, rather than a restatement of the API reference: what a project configures rather
than fixes, what a write changes besides the field it names, and which failures report success. It covers discovering a
project's fields before writing to them, typing a custom field write, sending a query the server receives whole, moving
a state by its transition name, recording time through work items, linking by link type, applying commands with a
pre-flight and a read-back, and treating a tag as impermanent. The failure modes are the point: a create that applies
the issue and drops the field writes, a command answering 200 with an empty body, a guard that refuses a transition the
option list still offers, an empty result that proves nothing. Depth sits in two references — the query grammar and the
command forms — because both are languages the agent writes from memory and both fail quietly.

**Use when:** Anything touches YouTrack — creating, searching, updating, linking, tagging, or connecting a client to an
instance. Alongside task-creation for issue creation: task-creation owns what the item says, youtrack owns how the
tracker takes it.

### diagramming

Technical diagram creation with visual design principles. Covers format selection (Excalidraw for precise spatial
control, Mermaid for portable markdown-embedded diagrams), Gestalt-based layout rules, semantic color palettes,
complexity budgets, and layout templates that compensate for LLM spatial reasoning limitations.

**Use when:** Creating, reviewing, or improving any visual diagram — architecture diagrams, flowcharts, sequence
diagrams, ER diagrams, mind maps, or any visual representation of systems and processes.

## Skill Relationships

The DRAFT pipeline skills form a linear flow with user approval gates at each transition:

```text
discovery → research → alignment → frame → tasks → task-creation
```

Each DRAFT skill prompts the user to proceed to the next stage on completion. Approval is required before advancing.
Discovery is optional — start there to stress-test an idea, or skip to alignment when the problem is already
well-understood. Research is also optional — invoke when objective codebase findings are needed.

task-creation is standalone — the endpoint of the pipeline, but also invocable directly for writing or reviewing a
single item without the full DRAFT flow. The boundary between the three work-item skills is fixed: tasks decides how the
work is cut up, task-creation decides what each item says, and a tracker skill — youtrack for YouTrack — decides how the
tracker is driven.

diagramming is a cross-cutting companion — not a pipeline stage. Invoke alongside alignment or frame when creating
visual artifacts, or standalone for any diagramming task.

adr outlives the pipeline run that first calls it. Alignment hands it each decision an initiative settles, and from then
on the agents implementing, refactoring, or removing the governed code keep the records true through the same skill.
Alignment adds no ADR rules of its own, so a record looks the same whether planning or implementation wrote it.

## Document Conventions

Initiative artifacts are stored in `design-docs/` with consistent numbering:

- Brief: `02-cache-layer-redesign.brief.md`
- Research: `02-cache-layer-redesign.research.md`
- Alignment: `02-cache-layer-redesign.alignment.md`
- Frame: `02-cache-layer-redesign.frame.md`
- Tasks: `02-cache-layer-redesign.tasks.md`

ADRs and the glossary live alongside but on different lifecycles:

- ADR: `design-docs/adr/{N.M}-topic.md` — `N` is the number of the initiative that recorded it, `M` the sequence within
  that group, and the topic names the question the ADR answers, so a rewrite never renames the file.
- ADR index: `design-docs/ADR.md` — one line per ADR, grouped by the code area it governs, imported into CLAUDE.md;
  maintained by `adr` with every ADR change.
- Glossary: `docs/glossary.md` — created by `alignment` when missing, updated as terms are resolved during alignment.

Brief, research, and tasks have optional file persistence — the user may keep them in conversation context only.
Alignment, frame, ADRs, and the ADR index always persist to disk.

When implementation is complete, brief / research / alignment / frame / tasks for an initiative move together to
`design-docs/completed/`. **ADRs, the ADR index, and the glossary never move** — they are system-wide and outlive any
single initiative.

## License

MIT
