---
name: observability
description: >-
  Observability discipline: choosing between logs, metrics, and traces, deciding what a service must measure, structured
  logging, and signal correlation. Invoke whenever task involves adding or reviewing logging, choosing log levels or log
  fields, deciding which signal answers a question, planning or reviewing the telemetry of a service or an endpoint, or
  linking logs, metrics, and traces through trace IDs and exemplars. Prometheus and StatsD instrumentation belongs to
  the prometheus and statsd skills; spans, propagation, and sampling to otel-tracing.
---

# Observability

**If you cannot ask arbitrary questions about your system's behavior from the outside, your system is not observable —
it is merely monitored.**

---

## The Three Pillars

<pillars>

### Logs — What Happened

Logs are timestamped, discrete event records. They capture **what happened** at a specific moment: an error thrown, a
user action, a configuration loaded, a connection refused.

**Use logs when you need:**

- Rich diagnostic context for a specific event
- Debugging information with full error details and stack traces
- Audit trails of who did what and when
- Record of discrete state transitions

**Logs are poor at:**

- Showing aggregate system health (use metrics)
- Tracing request flow across services (use traces)
- High-frequency numeric trends (too expensive at volume)

### Metrics — How Is It Doing

Metrics are numeric measurements aggregated over time. They capture **how the system is performing** as quantitative
time series: request rates, error percentages, latencies, queue depths, resource utilization.

**Use metrics when you need:**

- Real-time health signals and alerting
- Trend analysis over hours, days, weeks
- Capacity planning and saturation monitoring
- Pre-aggregated data that scales cheaply regardless of traffic

**Metrics are poor at:**

- Explaining _why_ something is broken (use logs)
- Showing the path of a single request (use traces)
- Storing per-event detail (cardinality explosion)

### Traces — How Did It Flow

Traces record the causal chain of operations that make up a single request as it propagates through distributed
components. A trace is a tree of **spans**, where each span represents one unit of work (an HTTP call, a database query,
a queue publish).

**Use traces when you need:**

- End-to-end latency breakdown across services
- Dependency mapping and bottleneck identification
- Understanding the path a failing request took
- Correlating work across process and network boundaries

**Traces are poor at:**

- Aggregate health monitoring (use metrics)
- Detailed per-event diagnostics on a single node (use logs)
- Cheap, long-term trend storage (traces are expensive at 100% sampling)

</pillars>

### Choosing the Right Signal

- **"Is the system healthy right now?"** — Metrics
- **"Why did this specific request fail?"** — Traces + Logs
- **"What happened at 03:14 on node-7?"** — Logs
- **"Where is the bottleneck in checkout flow?"** — Traces
- **"Are error rates increasing over the last hour?"** — Metrics
- **"What was the full stack trace of that exception?"** — Logs
- **"Which downstream service is slow?"** — Traces
- **"How much headroom does the database have?"** — Metrics

---

## What to Measure

<measure>

Decide what a service must report before you choose how to report it. If a skill covers the tool, load it before you
write the instrumentation: **prometheus** for Prometheus metrics, **statsd** for StatsD metrics, **otel-tracing** for
OpenTelemetry spans.

- **User-facing service** — the four golden signals: latency, traffic, errors, saturation, with the requests in flight.
  Record the latency of failed requests apart from successful ones; a fast 500 is not good latency
- **Request-driven service** — RED: rate, errors, duration; the request-scoped part of the golden signals
- **Resource** (CPU, memory, disk, network) — USE: utilization, saturation, errors
- **Thread or connection pool** — size, active count, queue length, wait time
- **Worker or pipeline** — items in and out per stage, processing duration, last-processed timestamp, queue depth
- **Batch job** — time of the last success and of the last completion, outcome of the last run, duration, records
  processed
- **Cache** — hits, misses, evictions, backend latency on a miss

RED shows what is degraded for the user. USE shows why at the resource. Use both together.

- **Record latency as a distribution, and read p50, p90, and p99 from it.** An average hides the slowest requests.
- **Put per-event detail in a log, not in a metric label.** A user ID, a raw path, or an error text creates one time
  series for each value. Redact it first, as [Sensitive Data](#sensitive-data) says.

</measure>

---

## Structured Logging

<structured-logging>

### Always Structured

Emit logs as structured records (JSON or equivalent key-value format) with a consistent schema. Unstructured string logs
are for local development only. Structured logs are machine-parseable, indexable, and filterable at scale.

### Log Levels

Use levels consistently. Agree on what each level means across the team.

- **FATAL/CRITICAL** — Process cannot continue; about to crash. Alerting: Page immediately
- **ERROR** — Operation failed; requires investigation. Alerting: Alert / ticket
- **WARN** — Unexpected condition; system compensated. Alerting: Monitor trend
- **INFO** — Significant business or lifecycle event. Alerting: Dashboard
- **DEBUG** — Diagnostic detail for developers. Alerting: Never in production by default
- **TRACE** — Extremely verbose step-by-step flow. Alerting: Never in production

Rules:

- Production defaults to INFO or above. DEBUG/TRACE are off unless explicitly enabled for a bounded investigation
  window.
- WARN is not a dumping ground. If it never leads to action, it is noise — downgrade to DEBUG or remove it.
- ERROR means something is broken. Expected conditions (404 for missing resources, validation failures from bad input)
  are not errors — log at INFO with a status field.
- Log level must be configurable at runtime without restarts.

### Structured Fields

Every log record should include these baseline fields:

- `timestamp`: ISO 8601, UTC
- `level`: Severity (ERROR, WARN, INFO, ...)
- `message`: Human-readable summary of the event
- `service`: Service name emitting the log
- `version`: Service version / build / commit SHA
- `trace_id`: Distributed trace ID (if in request context)
- `span_id`: Current span ID (if in request context)

Add contextual fields relevant to the event:

- `user_id`: User-initiated actions
- `request_id`: Per-request correlation
- `duration_ms`: Timed operations
- `error.type`: Error class/name
- `error.message`: Error description
- `error.stack`: Stack trace (ERROR level only)
- `http.request.method`, `url.path`, `http.response.status_code`: HTTP request/response
- `db.operation.name`: Database calls

### Sensitive Data

Never log:

- Passwords, tokens, API keys, secrets
- Full credit card numbers, SSNs, or equivalent PII
- Session tokens or authentication cookies
- Request/response bodies containing user-submitted personal data

When user identifiers are needed, log opaque IDs (user_id), not email addresses or names. If regulations (GDPR, HIPAA)
apply, verify logged fields comply. When in doubt, omit the field.

### Logging at Boundaries

**At application startup:**

- INFO: service name, version, loaded configuration (without secrets), listen address
- WARN: degraded mode (e.g., fallback to local cache because Redis is unreachable)
- ERROR/FATAL: unrecoverable startup failures

**Per incoming request:**

- INFO: method, path (scrubbed of PII), status code, duration, request dimensions (tenant, region)
- WARN/ERROR: only for unexpected exceptions; catch at the top-level handler

**Per outgoing dependency call:**

- INFO or DEBUG: target service, operation, status, duration
- ERROR: failures in dependent services (Redis, database, queue, etc.)

### Log Once, at the Right Level

Log a raised exception **once**. Do not catch-log-rethrow at every layer. Let exceptions propagate to the top-level
handler, which logs with full context. Log and rethrow only when adding context that would otherwise be lost.

</structured-logging>

---

## Connecting the Pillars

<interconnection>

The three pillars become powerful when correlated. An alert fires on a metric → you find the offending trace → the trace
points to a span → the span's logs reveal the root cause.

### Correlation Keys

- `trace_id` — Links logs and spans to the same trace. Where: logs, span context
- `span_id` — Links a log to the exact span that produced it. Where: logs, span context
- `request_id` — Correlates all work for one inbound request. Where: logs, HTTP headers
- `service.name` + `service.version` — Groups telemetry by source. Where: all signals

Rules:

- **Embed trace_id and span_id in every log record** emitted within a request context — the primary bridge between logs
  and traces.
- **Use a correlation/request ID** assigned at the edge (API gateway, load balancer) and propagated to all downstream
  services.
- **Attach exemplars to metrics.** An exemplar is a trace_id on a specific metric observation, enabling drill-down from
  a metric spike to a representative trace.

### The Correlation Workflow

```text
Metrics dashboard shows error rate spike
  → Filter by service + time window
  → Find exemplar trace_id on the error counter
  → Open trace in tracing UI
  → Identify the failing span (database timeout)
  → Search logs by trace_id for full error details
  → Root cause: connection pool exhausted
```

### Metric-to-Trace Exemplars

Exemplars attach a `trace_id` sample to a metric data point. When you see a latency spike on a histogram, the exemplar
gives you a concrete trace to investigate rather than guessing.

- Attach exemplars to histogram observations for latency metrics.
- Attach exemplars to counter increments for error metrics.
- Not every metric point needs an exemplar — one per scrape interval is sufficient.

### Trace-to-Log Linking

When viewing a trace, each span should link to its logs. When viewing a log, the `trace_id` should link back to the full
trace. This bidirectional linking is the backbone of incident investigation.

</interconnection>

---

## Anti-Patterns

- **Logging everything at DEBUG in production** — Disk/cost explosion, noise buries signal. Fix: default to INFO; enable
  DEBUG temporarily per-component
- **`catch (err) { log(err); throw err; }` at every layer** — Same error logged N times across the call stack. Fix: log
  once at the top-level handler
- **Logging PII / secrets** — Compliance violations, security risk. Fix: audit log fields; log opaque IDs, never raw PII
- **Treating WARN as a soft ERROR** — WARN becomes noise nobody reads. Fix: WARN = system compensated but situation is
  unusual; ERROR = broken
- **No baseline metrics for new services** — Cannot tell if behavior is normal or degraded. Fix: instrument golden
  signals from day one, before first deploy

---

## Application

<application>

### When Writing Code

- **Instrument from the start.** Add golden signal metrics, structured logging, and trace context propagation before the
  first production deploy — not after the first incident.
- **Follow the conventions silently.** Apply them without narrating each rule.
- **If the codebase has existing patterns, follow them.** Consistency beats theoretical correctness. Flag divergences
  once, then move on.
- **Choose the right pillar.** Before adding instrumentation, ask: "Is this a metric, a log, or a span?" Use [Choosing
  the Right Signal](#choosing-the-right-signal).
- **Connect the signals.** Every log in a request context must carry `trace_id` and `span_id`. Every error metric should
  have an exemplar.

### When Reviewing Code

- **Check that new endpoints/operations have golden signal coverage.** Missing metrics on a new endpoint is a review
  blocker.
- **Verify structured logging.** Unstructured `log.Print("something happened")` in production code should be flagged
  with the fix inline.
- **Check log levels.** Expected client errors logged as ERROR, or debug noise left on at INFO, are common mistakes.
- **No sensitive data in logs or span attributes.** Passwords, tokens, PII in telemetry is a security and compliance
  defect.

```text
Bad review comment:
  "According to observability best practices, you should consider
   adding structured logging with appropriate fields..."

Good review comment:
  "Missing trace_id in log context — requests through this handler
   won't correlate to traces. Add ctx.TraceID() to the logger fields."
```

</application>

---

## Integration

This skill governs which signal fits, what to measure, logging, and correlation.

- **prometheus**, **statsd** — how a metric is emitted: type, name, labels or tags, cardinality limits
- **otel-tracing** — span design, context propagation, attributes, sampling
- **coding** — workflow: discovery, planning, verification
