# 0005 — The harness runs the pack through the Cribl preview API

- **Status:** Accepted
- **Date:** 2026-12-03
- **Deciders:** Claude (builder call), recorded for the project owner
- **Tags:** testing, harness, cribl

## Context and problem statement

ADR 0002 requires the tests to run the real pack. The harness needs a way to send events through an installed pack in Cribl Stream 4.21.0 and read the output.

## Decision drivers

- Exercise the same entry point a Route uses.
- No worker-group configuration of sources and destinations for tests.
- Detect configuration Cribl cannot load.

## Considered options

1. **Preview API** — `POST /api/v1/preview` with `pipelineId: "pack:github-audit-ocsf"`.
2. **Worker with a test source and destination** — an HTTP source, a file destination, and a reader.
3. **Cribl CLI** in the container.

## Decision outcome

Chosen: **Option 1**, because `pack:<id>` runs the pack's own route table, the same path all four placements use, and it needs no extra configuration.

### Consequences

- **Good:** fast (one call per batch of up to 500 events), and the response carries the internal fields the harness checks (`__packId`, `__id`).
- **Bad:** preview passes events through unchanged when a pipeline is missing or its YAML cannot be parsed; the error appears only in `stderr`. The gateway reports every `level:error` line, and `VerifySamples` reports `PackDidNotRun` when `__packId` is absent.
- **Neutral but worth knowing:** Cribl's `/health` answers before pack installs work; the container helper waits until an inline preview succeeds. The image is pinned by digest (`cribl/cribl:4.21.0`).

## Links

- `harness/src/gateways/cribl-client.ts`, `harness/tests/support/cribl-container.ts`
