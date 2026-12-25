<div align="center">

# backend

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757.svg)](https://code.claude.com/docs/en/plugins)
[![XERJ Corpus Hub contributor](https://hub.xerj.org/contributors/xobotyi/badge.svg)](https://hub.xerj.org/contributors/xobotyi)

</div>

Services whose logs, metrics, and traces follow Prometheus, StatsD, and OpenTelemetry conventions and can be correlated
with each other.

## The Problem

Observability choices are easy to get wrong and expensive to change: metric names that violate Prometheus conventions,
unbounded label cardinality, logs that can't be correlated with traces. Without encoded standards, every project
reinvents logging strategy, metric naming, and instrumentation patterns from scratch.

## The Solution

Provides skills that encode conventions for building observable services. The `observability` skill covers which signal
to use, what to measure, logging, and correlation; technology-specific skills (`prometheus`, `statsd`, `otel-tracing`)
cover how each tool's metrics and spans are written. Focuses on platform-level concerns that apply across languages.

## Installation

```text
/plugin install backend --marketplace xobotyi/cc-foundry
```

## Skills

### observability

Choosing between logs, metrics, and traces; what a service must measure (golden signals, RED, USE); structured logging;
and correlating the signals through trace IDs and exemplars. **Use when:** adding or reviewing logging, planning what a
new service must report, or linking logs, metrics, and traces.

### prometheus

Prometheus instrumentation: metric types, naming conventions, labels, cardinality management, and exporter patterns.
**Use when:** instrumenting code with Prometheus metrics or building an exporter. For PromQL queries and Prometheus rule
files, install the `grafana` plugin and use its `promql` skill.

### statsd

StatsD metric instrumentation: counters, gauges, timers, histograms, sets, naming conventions, DogStatsD extensions, and
aggregation patterns. **Use when:** emitting StatsD metrics or configuring StatsD backends.

### otel-tracing

OpenTelemetry tracing: span creation, context propagation, instrumentation patterns, sampling strategies, and semantic
conventions. **Use when:** adding distributed tracing, configuring OTel SDKs, or reviewing trace instrumentation.

## Related Plugins

- **grafana** — The consuming side: PromQL queries, Prometheus rule files, Grafana alerting, dashboards
- **golang** — Go language discipline
- **javascript** — JavaScript and TypeScript language discipline
- **the-coder** — Language-agnostic coding discipline (discovery, planning, verification)

## License

MIT
