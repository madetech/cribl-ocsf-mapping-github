# Bug-class taxonomy — hunt prompts

Hand each Hunter the section for its class. Each section = what to look for, the exact-trigger phrasing to demand, and a **Local hotspots** line for you to fill with your own codebase's real traps.

## Stack facts every Hunter should know

- **Product:** a Cribl Stream pack that maps GitHub audit log events (enterprise and organisation audit log, streamed or polled) to OCSF events. The pack holds pipelines, routes, lookups and sample events. Pipeline logic is Cribl functions (Eval, Rename, Lookup, Serialize, Drop, Code). Expressions in those functions are JavaScript that Cribl runs per event.
- **Harness:** TypeScript (Node) in `harness/`, layered per `docs/architecture-guide.md`. The harness runs sample events through the real pack and checks the output against expected OCSF fixtures and the OCSF schema. The harness never re-implements the mapping.
- **Concurrency model:** Cribl runs one pipeline over each event independently. Shared state exists only in lookups and in any `C.Lookup`/`__` scratch fields. The harness is single-process async Node.
- **Time:** GitHub audit events carry `@timestamp` (epoch milliseconds) and `created_at`. OCSF `time` is epoch milliseconds, UTC. The harness reads time through an injected `Clock`.
- **Generated or external inputs that can go stale:** the OCSF schema version the pack targets, the GitHub audit log action catalogue, the Cribl Stream version the pack is tested against.
- **Classes dropped as not applicable:** concurrency, transaction/data, auth/tenant, async-ui. No database, no multi-user writes, no user interface.

---


## non-determinism

Output depends on ordering, timing or environment that is not pinned.

**Hunt for:**

- A `SELECT` consumed as if ordered but with **no `ORDER BY`** (row order is undefined) — including "first row wins" logic and pagination with no stable tiebreak.
- Iterating a dictionary, set or lazy sequence and depending on order.
- Unseeded random, ambient id generation, or clock reads feeding logic or assertions.
- Culture-sensitive parsing or formatting (no invariant culture).
- Parallel accumulation into an order-sensitive structure.

**Local hotspots:** pipeline functions whose output depends on field iteration order (`Object.keys` in Code functions, Serialize field order); lookups with duplicate keys where the first match wins; tests asserting the first element of `observables` or `unmapped`.

**Exact trigger demanded:** "when the database returns rows in order B,A instead of A,B, line \<n> picks the wrong one".

---

## date-time

Timezone and DST boundaries, wall-clock versus absolute-instant mix-ups, ambient clock reads.

**Hunt for:**

- A platform date type used in domain code where the project's date library type belongs — and the conversion at the adapter boundary that silently assumes UTC.
- Ambient clock reads (`DateTime.Now`, `new Date()`, `time.Now()`) instead of the injected clock — untestable and non-deterministic.
- An absolute instant rendered or compared as if it were wall-clock local time, or a local date/time treated as an absolute point, with no timezone in between.
- Date arithmetic across a DST boundary done by adding a fixed duration where a zoned calendar add is meant (a "same time next day" shift becomes an hour out).
- Two different duration representations (seconds as integer versus a duration type) mixed in one calculation.
- Half-open versus closed interval slips on windows (end-exclusive versus end-inclusive).

**Local hotspots:** conversion of `@timestamp` / `created_at` to OCSF `time` and `time_dt`; seconds versus milliseconds; any `Date.now()` in a Code function or in harness domain code; `metadata.processed_time` set from the wall clock.

**Exact trigger demanded:** "for an entry at 2026-03-29 01:30 Europe/London (DST spring-forward), line \<n> computes \<wrong value>".

---


## perf/latency

N+1, sync-over-async, per-item external calls without batching, work done inside a transaction or lock.

**Hunt for:**

- A loop that issues one database query, HTTP call or email per iteration (N+1) — including a repository call inside a `foreach`.
- Fetching everything and filtering in memory what the query should filter — the whole table crosses the wire.
- Blocking on async work (`.Result`, `.Wait()`, `await` in a loop that should be parallel) causing thread-pool starvation or deadlock.
- An external call (email, SMS, push, object storage, geocoding, routing, LLM) per record with no batching.
- Heavy CPU or I/O work holding a transaction open.
- Unbounded growth: an append-only list or table with no cap or pruning.

**Local hotspots:** per-event regex in Eval expressions; Lookup functions on large CSVs without in-memory mode; Code functions that loop over every field; harness runs that start a Cribl container per test instead of per suite.

**Exact trigger demanded:** "for N=\<realistic count> records, this makes N sequential \<calls>, so total ≈ N × \<per-call> — pathological".

---

## error-handling

Swallowed exceptions, over-broad catch, unhandled promise rejection, lost error context.

**Hunt for:**

- `catch { }` or a catch that logs and then continues as if the call succeeded.
- A catch that returns a default or empty response, masking a real failure upstream.
- A handler returning a generic error value the caller cannot tell apart from a different failure.
- Front end: the success flag not checked, or the error list ignored and never mapped to anything the user sees; a subscription with no error arm; a promise neither awaited nor caught.
- Re-throw that drops the stack (`throw ex;` instead of `throw;`).

**Local hotspots:** Code functions with `try/catch` that return the event unchanged; events with an unknown `action` that leave the pipeline with no `class_uid` instead of a declared fallback; harness gateways that swallow a non-2xx from the Cribl API.

**Exact trigger demanded:** "when \<dependency> throws at L\<n>, the catch at L\<m> swallows it and the caller sees success with \<wrong/empty data>".

---



## boundary/contract

Caller and callee disagree on nullability, units or shape; off-by-one; unreachable branch.

**Hunt for:**

- A **generated** client out of date with the server's request/response/error types — regeneration is usually a manual step, so drift is routine. A new error value the UI cannot render, or a removed field the UI still reads.
- An optional field on one side treated as guaranteed on the other (or a required field sent as absent).
- A query's column list versus the columns the table actually has (a mapping that compiles and fails at runtime).
- A fake or in-memory implementation whose behaviour diverges from the real one — tests pass, production does not.
- Off-by-one on ranges, pagination and index maths; inclusive versus exclusive slips.
- A condition that can never be true or false (dead branch) — often a real logic slip.
- Units mismatch (pence versus pounds, seconds versus milliseconds).

**Local hotspots:** GitHub field to OCSF attribute mapping: type mismatches (string id versus integer), `actor` versus `user` confusion, `type_uid` not equal to `class_uid * 100 + activity_id`, enum `_id` set without its caption field, attributes not in the targeted OCSF class profile; the fake Cribl gateway disagreeing with the real one.

**Exact trigger demanded:** "when the endpoint returns \<field> absent (allowed by the contract), the caller at L\<n> dereferences it → runtime error".

---

## resource-leak

Undisposed connections, sockets, listeners, handles, timers, workers.

**Hunt for:**

- A disposable resource created and never disposed (commands, readers, streams, per-call HTTP clients).
- A connection obtained outside the per-request scope, so it never returns to the pool.
- An event listener or DOM subscription added and never removed.
- A timer, interval, worker or websocket started and never cleared.
- A transaction opened on an early-return path that never commits or rolls back.

**Local hotspots:** Cribl Docker containers or worker processes that the harness starts and does not stop on test failure; open file handles on sample-event streams; temporary pack builds left in the scratch directory.

**Exact trigger demanded:** "each call to \<method> opens a \<resource> at L\<n> that is never closed; under load this exhausts \<pool/handles>".
