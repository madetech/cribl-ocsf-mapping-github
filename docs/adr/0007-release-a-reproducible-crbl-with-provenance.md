# 0007 — Release a reproducible `.crbl` file with build provenance

- **Status:** Accepted
- **Date:** 2026-12-03
- **Deciders:** project owner
- **Tags:** release, supply chain, pack

## Context and problem statement

The pack README told Cribl UI users to import `github-audit-ocsf-<version>.crbl`, but the only way to get that file was to clone the repository and run `npm run build:pack`. A SOC that installs a pack wants a fixed version and a way to prove the file it installs is the file this repository tested.

The old `build:pack` ran the system `tar`. The archive held file times, the builder's user and group names, and file order from the file system, so two builds of the same commit had different SHA-256 values. macOS (`bsdtar`) and Linux (GNU tar) also take different options to remove these values.

## Decision drivers

- The released file is the file the acceptance suite installed in Cribl.
- Anyone can check the file without trusting the person who published it.
- No new npm dependency.

## Considered options

1. **No release file.** Users build the file themselves.
2. **Release file built with the system `tar`**, plus a checksum.
3. **Release file built by a TypeScript archive writer**, so it is reproducible, plus a checksum and a GitHub build provenance attestation.

## Decision outcome

Chosen: **Option 3**.

- `harness/src/delivery/pack-archive.ts` writes a ustar archive with time 0, owner 0, group 0, no owner names, modes `0644` and `0755`, and sorted entries. The gzip header has time 0 and the Unix OS code. Measured: macOS arm64 (Node 26.12.1), Linux arm64 and Linux amd64 (Node 26.14.0) give the same SHA-256.
- `.github/workflows/release.yml` starts on a `v*` tag. It checks the tag against `pack/package.json`, then runs `npm run check` and `npm run build:pack`. It writes `SHA256SUMS`, attests the `.crbl` with `actions/attest-build-provenance`, and creates the GitHub release.
- The owner approved `actions/attest-build-provenance` by name on 2026-12-03. It is pinned to v4.2.2, commit `4d101475d8b20a2381f78447822ac1eab6504dd8`. That action calls `actions/attest` v4.2.1, pinned by commit inside the action.

### Consequences

- **Good:** `gh attestation verify` proves the file came from this repository's `release` workflow at a named commit. A rebuild from the tag proves the same thing with no trust in GitHub.
- **Bad:** GitHub stores attestations only for public repositories, or for private repositories on GitHub Enterprise Cloud. On 2026-12-03 the repository is private and the organisation plan is `free`, so the workflow fails at the attestation step and creates no release. The workflow creates no release without provenance.
- **Neutral but worth knowing:** the gzip output depends on the zlib in Node. A Node release with a zlib that compresses differently changes the SHA-256. The integration test `two builds of the same pack have the same SHA-256` does not detect this, because both builds use one Node.

## Links

- [`actions/attest-build-provenance`](https://github.com/actions/attest-build-provenance)
- `harness/tests/unit/pack-archive.test.ts`, `harness/tests/integration/build-pack.test.ts`
- [0005](0005-harness-runs-pack-through-cribl-preview.md) — the acceptance suite installs the file `build:pack` writes
