<div align="center">

# frontend

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757.svg)](https://code.claude.com/docs/en/plugins)

</div>

CSS, accessibility, and React, Vue, or Svelte code that follows the browser's rules, with each visible design choice
made on purpose, and graphics that say one thing clearly.

## The Problem

Browser development requires specialized knowledge beyond general programming — CSS layout systems, accessibility
standards, framework-specific patterns, and cross-browser compatibility.

## The Solution

Provides skills that teach Claude browser-specific practices: CSS methodologies, accessibility patterns, visual design
decisions, and framework conventions for React, Vue, and Svelte. Keeps platform discipline separate from language
discipline (JavaScript/TypeScript).

## Installation

```text
/plugin install frontend --marketplace xobotyi/cc-foundry
```

## Skills

### css

CSS conventions, layout systems, and modern patterns (nesting, cascade layers, container queries, custom properties,
SCSS/SASS). **Use when:** writing, reviewing, refactoring, debugging, or understanding CSS and styling code.

### react

React component patterns, hooks, state management, performance optimization, and testing conventions. **Use when:**
working with React components, JSX, hooks, Context, or React Testing Library.

### vue

Vue 3 Composition API, SFC patterns, reactivity system, composables, and TypeScript integration. **Use when:** working
with Vue components, composables, or Vue reactivity patterns.

### svelte

Svelte 5 runes-first reactivity and SvelteKit fullstack conventions. **Use when:** working with Svelte components, runes
($state, $derived, $effect), or SvelteKit routing and load functions.

### tailwindcss

Tailwind CSS v4 utility-first discipline: CSS-first configuration via `@theme`, design tokens, principled class
composition, and framework integration patterns. Requires the `css` skill as a prerequisite — loads it automatically.
Includes 9 reference files covering theme configuration, custom utilities/variants, class authoring conventions,
framework setup (Vite/PostCSS/Prettier), layout, sizing and spacing, typography, backgrounds and effects, and
transforms/animations. **Use when:** writing, reviewing, refactoring, or debugging Tailwind CSS utility classes, theme
configuration, custom utilities, dark mode, or Tailwind integration with React/Vue/Svelte.

### accessibility

Web accessibility discipline: WCAG 2.2 compliance, ARIA patterns, semantic HTML, keyboard navigation, and focus
management. **Use when:** building accessible UI, reviewing accessibility, or implementing interactive component
patterns.

### frontend-design

Which visible choice to make in a web interface, and whether it landed on the rendered page. The skill finds what
already decides a choice (the project's design, a host application, the brief), treats every framework and model default
as a decision to examine, and requires the result to be looked at across widths and states instead of read from markup.
It prescribes no palette, font, or look. Includes 2 reference files: a dated catalogue of the looks generated interfaces
converge on, and render-check thresholds with their sources. **Use when:** building or restyling a page, screen, or
component, adding a control to an existing screen, writing interface copy, mocking up variants, or reviewing a UI that
reads as generic or templated.

Anthropic publishes a skill with the same name. With both plugins installed they appear as `frontend:frontend-design`
and `frontend-design:frontend-design`, and both match the same requests. They differ on product screens: Anthropic's
asks for a distinctive identity on every brief, and this one puts the existing design and familiar conventions first.

### graphic-design

What a graphic says, what leads in it, and what can go. Without it, a model tends to draw the first idea that a brief
suggests and to give every part the same weight. The skill makes it settle on one statement, compare five ideas where a
picture is needed, let one part lead, and cut what tells the viewer nothing. It works in any medium and prescribes no
style. **Use when:** making, judging, or repairing a poster, slide, infographic, illustration, logo, icon, cover, SVG
diagram, or the composition of a page. The method draws on the videos of the illustrator
[Naka](https://www.youtube.com/@callmenaka).

## Related Plugins

- **javascript** — JavaScript and TypeScript language discipline
- **the-coder** — Language-agnostic coding discipline (discovery, planning, verification)

## License

MIT
