# backend Plugin

Backend platform discipline: observability, metrics instrumentation, and distributed tracing.

## Skills

- **`observability`** — which signal fits (logs, metrics, traces), what a service must measure, structured logging, and
  signal correlation
- **`prometheus`** — Prometheus metric types, naming, labels, cardinality, PromQL, alerting, instrumentation
- **`statsd`** — StatsD metric types, naming, UDP push model, DogStatsD extensions, aggregation patterns
- **`otel-tracing`** — OpenTelemetry tracing: spans, context propagation, instrumentation, sampling, semantic
  conventions

## Skill Dependencies

- `observability` → `prometheus`, `statsd`, `otel-tracing` — hard for instrumentation work: `observability` owns signal
  choice, what to measure, logging, and correlation, the same for every tool. Each tool skill owns how a metric or a
  span is written in its tool

## Plugin Scope

This plugin covers backend platform concerns — what's specific to building observable services, operators, workers, and
daemons. Language-specific skills (Go, TypeScript) are provided by their respective language plugins. Telemetry
consumption — Grafana dashboards, query authoring, unified alerting — belongs to the `grafana` plugin: backend produces
telemetry, grafana consumes it. `grafana/promql` is the authoritative PromQL reference.
