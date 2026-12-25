# Configuration Reference

PHPUnit is configured via `phpunit.xml` (or `phpunit.xml.dist` for version-controlled defaults). The XML schema is
version-specific: `vendor/phpunit/phpunit/phpunit.xsd` is the one of the installed release.

## Minimal Configuration

```xml
<?xml version="1.0" encoding="UTF-8"?>
<phpunit xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:noNamespaceSchemaLocation="vendor/phpunit/phpunit/phpunit.xsd"
         bootstrap="vendor/autoload.php"
         colors="true"
         cacheDirectory=".phpunit.cache">
    <testsuites>
        <testsuite name="unit">
            <directory>tests/Unit</directory>
        </testsuite>
        <testsuite name="integration">
            <directory>tests/Integration</directory>
        </testsuite>
    </testsuites>
    <source>
        <include>
            <directory suffix=".php">src</directory>
        </include>
    </source>
</phpunit>
```

## Key `<phpunit>` Attributes

- **`bootstrap`** (default: —) — Autoloader script path
- **`colors`** (default: `false`) — Colored output
- **`cacheDirectory`** (default: —) — Cache dir for test results and coverage analysis
- **`cacheResult`** (default: `true`) — Cache test results for defect/duration ordering
- **`executionOrder`** (default: `default`) — Test order: `default`, `random`, `depends,random`, etc.
- **`stopOnDefect`** (default: `false`) — Stop on first error/failure/warning/risky
- **`stopOnFailure`** (default: `false`) — Stop on first failure
- **`failOnWarning`** (default: `false`) — Treat warnings as CI failures
- **`failOnRisky`** (default: `false`) — Treat risky tests as CI failures
- **`failOnDeprecation`** (default: `false`) — Treat deprecations as CI failures
- **`failOnNotice`** (default: `false`) — Treat notices as CI failures
- **`beStrictAboutTestsThatDoNotTestAnything`** (default: `true`) — Mark assertionless tests risky
- **`beStrictAboutOutputDuringTests`** (default: `false`) — Mark tests with output risky
- **`requireCoverageMetadata`** (default: `false`) — Mark tests risky that have neither `#[Covers*]` nor
  `#[CoversNothing]`
- **`beStrictAboutCoverageMetadata`** (default: `false`) — In a run with coverage, mark a test with coverage targets
  risky when it executes code outside its `#[Covers*]` and `#[Uses*]` attributes. Skips `#[Medium]` and `#[Large]` tests
- **`processIsolation`** (default: `false`) — Run each test in separate PHP process
- **`backupGlobals`** (default: `false`) — Backup/restore global variables per test
- **`backupStaticProperties`** (default: `false`) — Backup/restore static properties per test

## `<testsuites>` Element

Define named test suites for selective execution (`--testsuite unit`):

```xml
<testsuites>
    <testsuite name="unit">
        <directory>tests/Unit</directory>
    </testsuite>
    <testsuite name="integration">
        <directory>tests/Integration</directory>
        <exclude>tests/Integration/Legacy</exclude>
    </testsuite>
</testsuites>
```

Discovery: files matching `*Test.php` in specified directories.

## `<source>` Element

**Replaces** the old `<coverage><include>` filter. Controls both code coverage filtering and deprecation/notice/warning
source attribution.

```xml
<source ignoreIndirectDeprecations="true"
        restrictNotices="true"
        restrictWarnings="true">
    <include>
        <directory suffix=".php">src</directory>
    </include>
    <exclude>
        <directory suffix=".php">src/Migrations</directory>
        <file>src/Kernel.php</file>
    </exclude>
</source>
```

- `ignoreIndirectDeprecations="true"` (11.1 and later) — do not report deprecations that third-party code triggers
- `restrictNotices="true"` — only report notices from the files in `<source>`
- `restrictWarnings="true"` — only report warnings from the files in `<source>`

**Migration:** when the configuration filters in `<coverage>`, move `<include>`/`<exclude>` to `<source>`. PHPUnit 10.1
deprecates the `<coverage>` filter, and PHPUnit 11 removes it.

## `<coverage>` Element

Controls code coverage report generation (not filtering — use `<source>` for that):

```xml
<coverage includeUncoveredFiles="true">
    <report>
        <html outputDirectory="build/coverage"/>
        <clover outputFile="build/logs/clover.xml"/>
        <text outputFile="php://stdout"/>
    </report>
</coverage>
```

Report types: `html`, `clover`, `cobertura`, `crap4j`, `text`, `php`.

## `<php>` Element

Set PHP ini values and environment variables for the test run:

```xml
<php>
    <ini name="memory_limit" value="-1"/>
    <ini name="error_reporting" value="-1"/>
    <env name="APP_ENV" value="test"/>
    <env name="DB_DATABASE" value="testing" force="true"/>
    <var name="FIXTURE_DIR" value="tests/fixtures"/>
</php>
```

## `<extensions>` Element

Register PHPUnit extensions:

```xml
<extensions>
    <bootstrap class="Vendor\Extension\Bootstrap">
        <parameter name="key" value="value"/>
    </bootstrap>
</extensions>
```

## `<groups>` Element

Include or exclude test groups:

```xml
<groups>
    <include>
        <group>unit</group>
    </include>
    <exclude>
        <group>slow</group>
    </exclude>
</groups>
```

## Test Execution Order

Configure via `executionOrder` attribute:

- `default` — declaration order
- `random` — random order (detects hidden dependencies)
- `depends,random` — respect `#[Depends]`, randomize the rest
- `depends,defects` — defects first, then by dependency
- `depends,duration` — fastest first, then by dependency

## Recommended Strict Configuration

Set these attributes on the `<phpunit>` element of `phpunit.xml`:

```xml
<phpunit
    beStrictAboutTestsThatDoNotTestAnything="true"
    beStrictAboutOutputDuringTests="true"
    requireCoverageMetadata="true"
    beStrictAboutCoverageMetadata="true"
    failOnWarning="true"
    failOnRisky="true"
    failOnDeprecation="true"
    failOnNotice="true">
```
