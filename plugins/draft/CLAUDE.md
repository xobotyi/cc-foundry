# draft Plugin

Structured planning pipeline implementing the **DRAFT** methodology (Discovery → Research → Alignment → Frame → Tasks).

## Skills

Pipeline stages in order, each owning one artifact:

- **`discovery`** — the brief
- **`research`** — the research document, compiled by the lead from teammate findings
- **`alignment`** — the alignment document; hands each settled decision to `adr` and each settled term to `glossary`
- **`frame`** — the frame document
- **`tasks`** — the task breakdown: sizing, dependencies, phase coverage, AFK/HITL, the tasks-document format; writes
  the descriptions and files the items through `task-creation`

Outside the stage order:

- **`diagramming`** — cross-cutting; invoked alongside `alignment` or `frame`

## Agents

- **`codebase-researcher`** — read-only teammate spawned by `research` with
  `subagent_type: "draft:codebase-researcher"`. Claude Code registers the agent of a plugin under the prefixed name
  only, so a bare name fails the spawn. Its `SendMessage` finding format is the input `research` compiles; the two move
  together.

## Skill Dependencies

- **The artifact chain is path-coupled.** Every stage loads its predecessor from `design-docs/NN-name.{stage}.md`,
  checking conversation context before disk. Renaming the scheme in one skill breaks every downstream loader.
- **Persistence tiers differ by artifact.** `alignment` and `frame` always write to disk; brief, research, and tasks are
  optional and may stay in conversation context — which is why every loader checks context first.
- **User approval gates every stage transition.** A stage that advances on its own removes the correction point the
  pipeline exists to provide.

## Plugin Scope

- **`adr`, `glossary`, and `task-creation` belong to `the-workflow`**: this plugin holds the pipeline, and the three
  also work without it. `alignment` and `tasks` invoke them as load-bearing steps, so `plugin.json` lists `the-workflow`
  in `dependencies` ([ADR 1.3](/design-docs/adr/1.3-skill-dependencies.md)).
- **Within the pipeline, only `alignment` writes ADRs, the ADR index, and the glossary, and only through `adr` and
  `glossary`.** It states no rule of its own about them — a local variant drifts from the owning skill. ADRs, the index,
  and the glossary outlive the initiative and never move to `completed/`.
- **`tasks` owns decomposition, and `task-creation` owns work-item content.** Never restate a content rule in `tasks` —
  name `task-creation` and stop.

## Critical Constraints

- **The information barrier is the load-bearing invariant.** Research teammates never see the brief, the ticket, or user
  intent — spawn prompts and task descriptions carry questions and scope only, and no brief is in the project while a
  wave runs: `discovery` hands the brief over in context, and `research` moves an existing brief file out of the project
  before the first wave and restores it in Phase 3. It is enforced across `discovery`, `research`, and the
  `codebase-researcher` agent; changing one without the others opens it.
- **`research` requires `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` and an interactive session.** Its preflight stops the
  skill when the flag is missing. Under `claude -p` a named spawn degrades to an ordinary subagent, so findings return
  as results instead of by `SendMessage`.
