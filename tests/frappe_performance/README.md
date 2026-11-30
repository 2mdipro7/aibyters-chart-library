# Frappe aggregate benchmark

This opt-in harness measures the existing permission-aware dashboard API. It does not install a new query engine, simulate browser rendering or certify production capacity. It runs only on an explicitly allowlisted `charts.localhost` database with `allow_tests` enabled. Never point it at the Credit Union application or another customer site.

Use the Bench Python environment. The chart app and a loopback web server must already be running on the disposable site. Run native/browser suites separately: shared metadata fixtures can interfere with one another.

```bash
# From the disposable Bench directory. Set this to the known disposable DB name,
# not a password. It must match that site's server configuration exactly.
BENCH_DB_NAME=your_disposable_database_name
env/bin/python /path/to/aibyters/tests/frappe_performance/benchmark.py \
  --sites "$PWD/sites" --expected-db "$BENCH_DB_NAME" \
  --url http://127.0.0.1:8000 --rows 1000 \
  --output /tmp/aibyters-perf-smoke
```

After the small trial passes, run with `--rows 100000` and a **new** output directory. This creates twenty separate authenticated users plus a denied-source user. Start with at least 4 GiB free host memory and 2 GiB available inside the Docker VM. Do not launch other builds or browser suites concurrently. Monitor host memory during the run; create `OUTPUT/stop` if free host memory drops below 2 GiB. The harness also stops admission below 1 GiB available VM memory or after twelve minutes. These are conservative operating thresholds, not measured minimum requirements.

The read-only repository mount used by the local test container cannot hold output. Use its writable `/tmp` workspace; copying completed result artifacts out is optional. No source files or host security settings need to change.

## Workload and evidence

- Custom source: 100,000 rows, two permission scopes (80% / 20%), four categories including blank values, ninety dates, and signed integer amounts including zero. Numeric values follow Frappe's non-null integer schema. This is not a null-handling or accounting-reconciliation suite.
- Six panels: count, sum, category totals, monthly totals, status sum/min/max/count, and scope/category totals. Two indexes cover scope/date and category. The output consists of small complete aggregates.
- Real Frappe User Permissions restrict each user to A, B or both; twelve opposite-scope checks must return empty complete results. A user with dashboard access and no source access must receive no frame. Group output above the configured limit must be rejected on the large run.
- A separate streaming Python oracle reconciles every group, measure and authorized source count. It uses exact integer arithmetic, with inclusive date-window checks. No customer rows or unrestricted SQL supply measured results.
- Native baseline: three scopes × two date contexts × six panels. Instrumented DB-call time includes all SQL calls and result transfer in that application invocation; it is not a database-server CPU measurement.
- HTTP baseline: the same thirty-six requests. Load then ramps through 1, 5 and 10 users, followed by three rounds at 20 users. Each user requests its six panels sequentially, matching progressive refresh. Up to twenty HTTP requests are outstanding; this is not 120 parallel requests. Independent sessions reuse their HTTP connections; login time is reported separately.
- `result.json` contains individual panel samples, outcome counts, per-round full-dashboard latency/throughput, environment limits, Python peak RSS, and cleanup status. Quantiles use nearest rank. Latency summaries include successful requests only, alongside failed/denied outcomes and offered/completed dashboard counts. A failure stops subsequent load.

The large workload has 534 measured panel invocations, twelve empty-scope checks and one group-limit check; authentication and identity checks bring HTTP traffic to 520 requests. Admission has a separate 700-request ceiling. Source SQL retains the application's ten-second statement limit. HTTP uses three-second connect and fifteen-second read timeouts; an HTTP timeout alone does not prove server cancellation. The native deadline tests remain the evidence for statement interruption.

Database/OS cache state is unknown: use “first observed” and “repeated,” not “cold” or “warm-cache.” There is no application-result cache. Container limits and visible CPUs are recorded; a shared laptop does not establish the roadmap's proposed 4-vCPU/8-GiB target. These simple indexed fixtures do not qualify joins, Script Reports, arbitrary custom permission hooks, twelve-panel dashboards, one million rows or financial metrics. Record query plans and representative production distributions during later controlled qualification.

## Ownership and recovery

Every run has a random namespace and an `ownership.json` manifest with no credentials. Only successful fixture creations are recorded as owned. Cleanup checks database identity, names, DocType metadata and dashboard ownership, then removes the run's dashboard, users, sessions, role, custom metadata and physical tables. Unrelated records and settings are not cleanup targets. A changed ownership check fails closed.

Normal failure and termination signals attempt cleanup. An abrupt process/host kill can leave fixtures behind. Inspect the manifest, then run the same command with `--recover`; it reports `mode: cleanup_only`, never a benchmark pass. Do not delete the manifest before cleanup succeeds. Recovery must use the original disposable database and output directory. A creation interrupted before its ownership record is persisted requires manual inspection; the harness will not adopt an unrecorded object.

The output's `passed` flag requires correctness, bounded outcomes and verified cleanup. Performance acceptance must be assessed from the measured results and the specified deployment target; this flag alone is not an enterprise-readiness claim.
