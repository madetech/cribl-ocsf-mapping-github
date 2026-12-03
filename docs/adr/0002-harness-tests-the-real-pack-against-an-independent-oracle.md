# 0002 — The harness tests the real pack against an independent oracle

- **Status:** Proposed
- **Date:** 2026-12-03
- **Deciders:** project owner
- **Tags:** testing, pack, harness

## Context and problem statement

The mapping from GitHub audit events to OCSF runs inside Cribl Stream, as pipeline functions in the pack. The harness must prove that mapping. If the harness holds its own TypeScript copy of the mapping and compares the pack to it, both copies can carry the same mistake and the test stays green.

## Decision drivers

- A test is evidence only when it can fail for the right reason.
- The pack is what users install, so the pack is what the tests must run.
- The oracle must come from outside the code: the OCSF specification and the GitHub audit log reference.

## Considered options

1. **Option A — real pack, independent oracle** — run samples through the real pack in Cribl (Docker); compare to hand-written expected OCSF fixtures; validate against the OCSF schema.
2. **Option B — TypeScript mapping as source of truth** — write the mapping in TypeScript, test it with unit tests, and generate or port the pack from it.
3. **Option C — snapshot tests** — run the pack, save the output, and compare future runs to the saved output.

## Decision outcome

Chosen: **Option A**, because it is the only option where the tests run the product and the expected values come from outside the code.

### Consequences

- **Good:** acceptance tests prove what users get; schema validation catches structural mistakes the fixtures miss.
- **Bad:** acceptance tests need Docker and a Cribl Stream image; fixtures are written by hand.
- **Neutral but worth knowing:** Option C stays useful only as a regression signal after a fixture exists, never as the oracle. Option B is open for a later ADR if Cribl offers a way to load TypeScript-built functions into a pack; it then needs its own independent oracle.

UNKNOWN: which Cribl Stream interface runs a pipeline over sample events (preview API, CLI, or a worker with a test source and destination). Decide on the first vertical slice in a new ADR.

UNKNOWN: which OCSF version the pack targets. Record it in a new ADR before the first fixture.

## Links

- [DecentWebArchitecture `11-testing-unit` § 4](https://github.com/paulmorrishill/DecentWebArchitecture/blob/main/docs/11-testing-unit.md)
- [madetech/clean-architecture — Start with Acceptance Testing](https://github.com/madetech/clean-architecture/blob/main/learn/basics/start-with-acceptance.md)
- `docs/architecture-guide.md` § 1, § 4
