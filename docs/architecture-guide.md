# Architecture guide

This guide applies [madetech/clean-architecture](https://github.com/madetech/clean-architecture) and the relevant parts of [paulmorrishill/DecentWebArchitecture](https://github.com/paulmorrishill/DecentWebArchitecture) (`01`, `03`, `04`, `11`, `12`, `17`, `20`, `22`, `28`) to this repository. The parts of DecentWebArchitecture about an API, codegen, front end, mobile, tenancy and cloud infrastructure do not apply.

Decisions behind this guide: [ADR 0001](adr/0001-harness-uses-layered-architecture.md) to [ADR 0007](adr/0007-release-a-reproducible-crbl-with-provenance.md).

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

## 2. Repository layout

The pack layout matches a pack exported from Cribl Stream 4.21.0: `default/` is the pack's default layer, `data/lookups/` installs to `$CRIBL_HOME/data/packs/<pack>/lookups/`, and a sample file is a JSON array of events.

```
pack/                                   the Cribl pack (product)
  package.json, README.md, LICENSE
  default/
    vars.yml                            pack variables
    samples.yml                         registers the sample files
    pipelines/
      route.yml                         one route: github_audit_ocsf → github_audit_ocsf
      github_audit_ocsf/conf.yml        entry pipeline: parse, detect, stage __gh, lookups, shared attributes, chains, finalise
      github_audit_ocsf_<class>/conf.yml  one pipeline per OCSF class
  data/
    lookups/github_audit_ocsf_actions.csv            shipped mapping
    lookups/github_audit_ocsf_actions_overrides.csv  SOC-owned, shipped with a header only
    samples/                            synthetic GitHub audit events
harness/
  inputs.json                           pinned OCSF schema, GitHub catalogues, Cribl image digest
  src/
    domain/                             catalogue, lookup, OCSF schema compiler and validator, output diff, event synthesis
    use-cases/                          ValidateOcsfEvent, VerifySamples, SweepCatalogue, CheckPackStructure; ports.ts
    gateways/                           Cribl client and runner, file-system and cached-input sources
    delivery/                           fetch-inputs, build-pack (with pack-archive), release-tag, verify, check
  tests/
    unit/  guards/  integration/  acceptance/  support/
  fixtures/expected/                    hand-written expected OCSF events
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

The ports live in `src/use-cases/ports.ts`:

| Port | Real implementation | Fake in unit tests |
|---|---|---|
| `PackRunner`, `PackInspector` | `CriblPackRunner` — Cribl REST API: install, `POST /api/v1/preview` with `pipelineId: "pack:github-audit-ocsf"`, list pipelines and routes, set variables ([ADR 0005](adr/0005-harness-runs-pack-through-cribl-preview.md)) | inline object literal |
| `SampleSource` | `FileSystemSamples` — reads `pack/data/samples/` | inline list |
| `ExpectedOutputSource` | `FileSystemExpectedOutputs` — reads `harness/fixtures/expected/` | inline list |
| `SchemaSource` | `CachedSchemaSource` — compiles the pinned OCSF schema in `harness/.cache/` | `compileSchema(tinyRawSchema())` |
| `CatalogueSource` | `CachedCatalogueSource` — the pinned GHEC and GHES 3.23 catalogues | inline list |
| `MappingLookupSource` | `CsvMappingLookup` — both lookup CSVs | inline rows |

No use case reads the clock, so there is no `Clock` port.

A Fake exposes the same interface as the real Gateway and enforces the same constraints. A Fake that accepts something the real Gateway refuses scopes every test that uses it, and the test must say so.

### 3.4 Delivery and composition

One composition root per entrypoint, in `delivery/`. No container, no service locator. Where composition selects between a real and a no-op implementation, it logs which one it selected at startup.

### 3.5 Non-determinism

No `Date.now()`, `new Date()`, `Math.random()` or `process.env` reads in `domain/` or `use-cases/`. Each is a port with a fake in tests. The same rule applies to pack Code functions: an output that depends on the wall clock cannot match a fixed fixture.

---

## 4. Testing estate

Tests use the built-in Node.js test runner (`node:test`); Node 26 runs the TypeScript directly. `npm run check` runs every suite and fails when a suite runs fewer tests than expected.

| Suite | Directory | What it proves | Doubles |
|---|---|---|---|
| Acceptance | `tests/acceptance/` | Through the **real** pack in Cribl: every sample matches its hand-written OCSF fixture and validates; one synthetic event per catalogue action (1,163) maps to its lookup class and validates; the pack structure is as designed | none — no faked Cribl responses |
| Unit | `tests/unit/` | Use Case behaviour, every branch, every declared error value; the OCSF compiler and validator | in-memory fakes; no mocking library |
| Integration | `tests/integration/` | Each real Gateway against its real resource: pinned inputs, the real OCSF schema, Cribl's API | none |
| Guards | `tests/guards/` | Dependency direction and no ambient clock, randomness or environment in `domain/` and `use-cases/` | none |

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
