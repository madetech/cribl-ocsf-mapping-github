# 0001 — The harness uses a layered architecture with one dependency direction

- **Status:** Accepted
- **Date:** 2026-12-03
- **Deciders:** project owner
- **Tags:** harness, architecture

## Context and problem statement

The TypeScript harness talks to three IO sources: Cribl Stream, files on disk (samples and fixtures), and the OCSF schema. Tests that need Docker and disk for every check are slow, and slow tests stop people from running them. The harness logic must be testable without those IO sources.

## Decision drivers

- Unit suite runs in under 30 seconds with no Docker, network, disk or clock.
- A change of Cribl interface (preview API, CLI, worker) is a change in one Gateway only.
- A reader can see what wires what by reading the composition root.

## Considered options

1. **Option A — Made Tech Clean Architecture** — `domain/`, `use-cases/`, `gateways/`, `delivery/`; Use Cases declare ports; Gateways implement them; in-memory fakes in tests.
2. **Option B — scripts** — test files call Cribl and the file system directly.
3. **Option C — mocking framework** — direct calls, with a mocking library to replace IO in tests.

## Decision outcome

Chosen: **Option A**, because it is the only option where the unit suite proves behaviour with no IO and a Gateway change does not touch the Use Cases.

### Consequences

- **Good:** fast unit tests; Cribl access isolated in one Gateway; fakes assert resulting state, not calls.
- **Bad:** more files than a script for a small harness.
- **Neutral but worth knowing:** a guard test must enforce the import direction, because review alone does not.

## Links

- [madetech/clean-architecture](https://github.com/madetech/clean-architecture)
- [DecentWebArchitecture `01-principles`](https://github.com/paulmorrishill/DecentWebArchitecture/blob/main/docs/01-principles.md)
- `docs/architecture-guide.md` § 3
