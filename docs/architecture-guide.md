# Architecture guide

This guide applies [madetech/clean-architecture](https://github.com/madetech/clean-architecture) and the relevant parts of [paulmorrishill/DecentWebArchitecture](https://github.com/paulmorrishill/DecentWebArchitecture) (`01`, `03`, `04`, `11`, `12`, `17`, `20`, `22`, `28`) to this repository. The parts of DecentWebArchitecture about an API, codegen, front end, mobile, tenancy and cloud infrastructure do not apply.

WARNING: the repository layout in § 2 is a proposal. Confirm the pack layout against a pack exported from the Cribl Stream version the project targets, then record the result in an ADR.

---

## 1. Two parts, one product

| Part | What it is | Who runs it |
|---|---|---|
| `pack/` | The Cribl Stream pack: routes, pipelines, lookups, sample events. **This is the product.** | Cribl Stream, per event |
| `harness/` | TypeScript code that proves the pack maps GitHub audit events to valid, correct OCSF events. | Developers and CI |

**The harness never re-implements the mapping.** The harness sends sample events through the real pack and checks the output against an independent oracle. A second copy of the mapping in TypeScript agrees with the pack by construction, so a test that compares the two proves nothing (DecentWebArchitecture `01` § 9, `11` § 4).

The oracle has two parts:

1. **Expected OCSF fixtures**, written by hand from the OCSF specification and the GitHub audit log event reference. Never captured from pack output.
2. **OCSF schema validation** at the OCSF version the pack targets.

---

## 2. Repository layout (proposed)

```
pack/                         the Cribl pack (product)
  package.json                pack metadata
  README.md                   for Cribl users
  default/
    pipelines/
      route.yml               routes: which GitHub `action` values reach which pipeline
      <pipeline-id>/conf.yml  one pipeline per OCSF class
  data/
    lookups/                  action → class/activity lookup tables
    samples/                  sample GitHub audit events
harness/
  src/
    domain/                   GitHub audit event, OCSF event, expected mapping — no IO
    use-cases/                one class per task, one `execute` method
    gateways/                 real adapters: Cribl, file system, OCSF schema
    delivery/                 CLI entrypoint + composition root
  tests/
    unit/                     use cases with in-memory fakes
    integration/              each real gateway against the real resource
    acceptance/               samples → real pack in Cribl → expected fixtures + schema
    guards/                   structural guard tests
    fakes/                    shared in-memory gateways
  fixtures/expected/          hand-written expected OCSF events
docs/
  architecture-guide.md
  adr/
PITFALLS.md
CLAUDE.md
```

---

## 3. Harness layers

The four layers follow the dependency rule. Dependencies point one way only.

```
delivery  ──►  use-cases  ──►  domain
                   ▲
gateways ──────────┘   (implement interfaces that use-cases declare)
```

**Rule:** `use-cases/` and `domain/` never import from `gateways/` or `delivery/`. A guard test in `tests/guards/` parses the imports and fails the build on a violation.

### 3.1 Domain

A Domain object models GitHub audit events, OCSF events and expected mappings without IO. Put behaviour in a Domain object only when that behaviour is correct for every Use Case. Specialise Use Cases first; move shared behaviour into the Domain after the same pattern appears in more than one Use Case.

### 3.2 Use Case

- One class, one public `execute` method, one request type, one response type. No Use Case shares a request or response type with another.
- **Constructors are for collaborators.** Gateways, the `Clock` and other ports go on the constructor as required parameters. The request goes on `execute`.
- **Do not leak internals.** A Use Case returns plain data. A Domain object never crosses the Use Case boundary.
- **Expected failures are declared values**, not exceptions and not messages:

  ```ts
  export type VerifyMappingError =
    | 'SampleNotFound'
    | 'NoExpectedFixture'
    | 'OutputDiffersFromFixture'
    | 'SchemaViolation'
    | 'EventDropped';

  export interface VerifyMappingResponse {
    successful: boolean;
    errors: VerifyMappingError[];
    // plus named fields with the data a caller needs, never prose
  }
  ```

  Each distinct failure has its own value. No `UnknownError`.
- **Unexpected failures throw and propagate** to the delivery layer, which reports them and exits non-zero. Never throw to signal a failure the Use Case expected.

### 3.3 Gateway

A Gateway adapts one IO source for the Use Cases. A Gateway reads Domain objects and accepts Domain objects. A Gateway never returns a raw row, raw JSON or an HTTP response to a Use Case.

Candidate Gateways, created only when a Use Case needs one:

| Port | Real implementation | Fake |
|---|---|---|
| `PipelineRunner` | Cribl Stream in Docker; runs events through a pack pipeline | in-memory map from input event to output events |
| `SampleEventSource` | reads `pack/data/samples/` | in-memory list |
| `ExpectedFixtureSource` | reads `harness/fixtures/expected/` | in-memory map |
| `OcsfSchema` | loads the OCSF schema at the targeted version | in-memory class definitions |
| `Clock` | system clock, read once in the delivery layer | fixed clock |

UNKNOWN: the Cribl Stream interface that `PipelineRunner` uses (preview API, CLI, or a worker with a test source and destination). Decide on the first vertical slice and record the decision in an ADR.

A Fake exposes the same interface as the real Gateway and enforces the same constraints. A Fake that accepts something the real Gateway refuses scopes every test that uses it, and the test must say so.

### 3.4 Delivery and composition

One composition root per entrypoint, in `delivery/`. No container, no service locator. Where composition selects between a real and a no-op implementation, it logs which one it selected at startup.

### 3.5 Non-determinism

No `Date.now()`, `new Date()`, `Math.random()` or `process.env` reads in `domain/` or `use-cases/`. Each is a port with a fake in tests. The same rule applies to pack Code functions: an output that depends on the wall clock cannot match a fixed fixture.

---

## 4. Testing estate

| Suite | Directory | What it proves | Doubles |
|---|---|---|---|
| Acceptance | `tests/acceptance/` | A sample GitHub event, sent through the **real** pack in Cribl, produces the expected OCSF event, and that event passes schema validation | none — no faked Cribl responses |
| Unit | `tests/unit/` | Use Case behaviour, every branch, every declared error value | in-memory fakes; a mocking library only for external services, never for gateways |
| Integration | `tests/integration/` | Each real Gateway against its real resource | none |
| Guards | `tests/guards/` | Structural agreement: dependency direction; every route in `route.yml` has a pipeline; every sample has an expected fixture; every action in the lookup has a sample | none |

### 4.1 The loop

1. **Outer loop (ATDD):** write a failing acceptance test: one sample GitHub audit event plus its hand-written expected OCSF event.
2. **Inner loop (TDD)** for harness code: write a failing unit test, see it fail for the right reason, write the minimum code, refactor. Triangulate before you generalise.
3. Change the pack until the acceptance test passes.
4. TDD does not fit pipeline configuration. The acceptance test is the test for the pack.

### 4.2 Rules

- **A test is evidence only after it has failed for the right reason.** Break the code or the fixture, watch the test go red, then restore.
- **Assert the whole output event** against the fixture. A check of `class_uid` alone is a weak assertion.
- **Assert the exact `errors` array**, never "contains one of".
- **Enumerated sets derive from a source that grows.** The list of actions under test comes from the lookup or the route file, or is checked by count against it.
- **No network, Docker, file system or ambient clock in unit tests.** Unit suite target: under 30 seconds.
- **Capture side effects in a closure** and assert on the captured value, not on a spy call count.
- **One behaviour per test**, named for the behaviour: "reports `SchemaViolation` when the output has no `time`" — not "#execute".
- **Check counts, not only exit codes.** The file count and test count must match the expected total. A suite does not typecheck the code; run `tsc --noEmit` as well.

---

## 5. Errors and observability

- Every catch block rethrows or reports. No empty catch. No catch that returns a default without a log line. This includes pack Code functions.
- An event the pack cannot map leaves the pack with a declared fallback (for example OCSF Base Event with the original fields in `unmapped`) or is routed to a named destination. An event never leaves with no `class_uid`.
- A Drop function in the pack has a test that proves which events it drops and which it keeps.

---

## 6. Don't build what nothing asks for

No generic `Gateway<T>`, no plugin system with one plugin, no configuration option with one value, no abstraction "so we can swap it later". The dependency rule already gives the swap point.
