# backend Plugin

Backend platform discipline: observability, metrics instrumentation, and distributed tracing.

## Skills

- **`observability`** — which signal fits (logs, metrics, traces), what a service must measure, structured logging, and
  signal correlation
- **`prometheus`** — Prometheus instrumentation: metric types, naming, labels, cardinality, exporters
- **`statsd`** — StatsD metric types, naming, UDP push model, DogStatsD extensions, aggregation patterns
- **`otel-tracing`** — OpenTelemetry tracing: spans, context propagation, instrumentation, sampling, semantic
  conventions

## Skill Dependencies

- `observability` → `prometheus`, `statsd`, `otel-tracing` — hard for instrumentation work: `observability` owns signal
  choice, what to measure, logging, and correlation, the same for every tool. Each tool skill owns how a metric or a
  span is written in its tool
- `prometheus` shows a PromQL expression only to explain what a metric type gives

## Plugin Scope

This plugin covers backend platform concerns — what's specific to building observable services, operators, workers, and
daemons. Language-specific skills (Go, TypeScript) are provided by their respective language plugins. Telemetry
consumption — Grafana dashboards, query authoring, unified alerting — belongs to the `grafana` plugin: backend produces
telemetry, grafana consumes it. `grafana/promql` owns PromQL and Prometheus rule files (alerting and recording rules).
