# php Plugin

PHP language discipline: conventions, modern idioms, type system, OOP patterns, testing practices, and LSP-powered code
intelligence via Intelephense.

## Skills

- **`php`** — the whole PHP language surface: naming, type declarations, enums, OOP, closures, error handling, PER-CS
  formatting, Composer packaging, and LSP navigation routing
- **`phpunit`** — PHPUnit 11+ conventions for class-based tests, test design included
- **`pest`** — Pest 4 conventions for function-style tests, test design included

## LSP Integration

- **LSP routing rules live in the `php` skill.** This plugin ships the server config (`.lsp.json`, Intelephense, `.php`
  and `.phtml`), so it owns the LSP-versus-Grep routing

## Skill Dependencies

- **`pest` and `phpunit` each state their own test-design rules** (isolation, one act per test, when to mock). A Pest
  session loads `pest` alone, so a rule that `pest` only points at does not reach it. Change a test-design rule in both
- **`pest` defers only PHPUnit's own surface to `phpunit`**: the assertion and test-double API, coverage attributes, and
  `phpunit.xml` settings
- **Which testing skill governs a test:** a function-style test → `pest`; a class-based test (`extends TestCase`) →
  `phpunit`, also in a project that has Pest. A new test follows the form of the tests that it joins; only without such
  a precedent does an installed Pest decide

## Plugin Scope

- All three skills assume `the-coder` for language-agnostic coding discipline (discovery, planning, verification)
- Framework-specific conventions (Laravel, Symfony) are out of scope — the skills are framework-agnostic by design

## Conventions

- PHP 8.5+ is the baseline for all three skills
- No static analysis tool opinions (PHPStan/Psalm) — projects choose their own
- No code style tool opinions (PHP-CS-Fixer/PHPCS) — PSR conventions inline
