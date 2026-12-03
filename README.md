# cribl-ocsf-mapping-github

A reusable, MIT-licensed [Cribl Stream](https://cribl.io/) pack that maps GitHub Enterprise audit log events to [OCSF](https://schema.ocsf.io/1.10.0/) 1.10.0, and a test harness that proves the pack works in real Cribl.

| Path | What it is |
|---|---|
| [`pack/`](pack/) | The Cribl pack `github-audit-ocsf`. Read [`pack/README.md`](pack/README.md) to install and use it. |
| [`harness/`](harness/) | TypeScript test harness. Runs the pack in Cribl Stream 4.21.0 (Docker) and checks the output. |
| [`docs/`](docs/) | Architecture guide, decision records, design and plan. |

## Use the pack

Download `github-audit-ocsf-<version>.crbl` from GitHub Releases, check it (see [`pack/README.md`](pack/README.md#check-the-release-file-before-you-install-it)), and import it. Or build it yourself. The build is reproducible: with Node.js 26, on macOS or Linux, the file has the same SHA-256 as the release file for the same tag.

```sh
cd harness
npm ci
npm run build:pack        # writes dist/github-audit-ocsf-<version>.crbl
```

Then follow [`pack/README.md`](pack/README.md). To keep the pack in a private Cribl configuration repository, copy `pack/` as `groups/<worker group>/default/github-audit-ocsf/`.

## Develop and test

Needs Node.js 26 and Docker.

```sh
cd harness
npm ci
npm run fetch-inputs      # OCSF 1.10.0 schema and GitHub audit catalogues, pinned by commit and SHA-256
npm run check             # typecheck, unit, integration and acceptance suites
```

| Command | Needs | Proves |
|---|---|---|
| `npm test` | nothing | Use cases and the OCSF validator, with in-memory fakes. Includes the dependency-direction guard. |
| `npm run test:integration` | inputs, Docker | Each gateway against the real resource: the OCSF schema files, the catalogues, Cribl's API. |
| `npm run test:acceptance` | inputs, Docker | The real pack in Cribl: every sample matches its hand-written OCSF fixture; every catalogue action (1,163) maps to its lookup class and validates; the pack structure is as designed. |
| `npm run typecheck` | — | Types. The test runner strips types and does not check them. |
| `npm run verify` | `CRIBL_URL`, `CRIBL_USERNAME`, `CRIBL_PASSWORD` | Installs the built pack into that Cribl (with overwrite) and runs the acceptance checks. Use a test instance. |

The harness never re-implements the mapping. It compares the pack's output with fixtures written by hand from the OCSF specification, and with the OCSF schema. See [ADR 0002](docs/adr/0002-harness-tests-the-real-pack-against-an-independent-oracle.md).

### Add or change a mapping

1. Add a sample GitHub event to `pack/data/samples/<name>.json` (a JSON array) and register it in `pack/default/samples.yml`.
2. Write the expected OCSF event by hand in `harness/fixtures/expected/<name>.json`.
3. Run `npm run test:acceptance` and watch it fail.
4. Change the lookup or the class pipeline until it passes.
5. Walk [`PITFALLS.md`](PITFALLS.md).

## Release

1. Set `version` in `pack/package.json` to the new version, for example `0.2.0`, and merge to `main`.
2. Tag the merged commit `v0.2.0` and push the tag.

The `release` workflow starts on the tag. It does these steps in order:

1. It stops when the tag is not `v` plus the version in `pack/package.json`.
2. It runs `npm run check`.
3. It builds the `.crbl` file and writes `SHA256SUMS`.
4. It signs a build provenance attestation for the `.crbl` file.
5. It creates the GitHub release with both files.

See [ADR 0007](docs/adr/0007-release-a-reproducible-crbl-with-provenance.md).

**WARNING:** GitHub stores artifact attestations only for public repositories, or for private repositories on GitHub Enterprise Cloud. In any other repository, the attestation step fails, and the workflow creates no release.

## Project rules

- [`CLAUDE.md`](CLAUDE.md) — working rules for agents and people.
- [`docs/architecture-guide.md`](docs/architecture-guide.md) — layers, pack layout, testing estate.
- [`PITFALLS.md`](PITFALLS.md) — checklist before a pull request.
- [`docs/adr/`](docs/adr/) — decision records.

## Licence

MIT. See [`LICENSE`](LICENSE). Copyright (c) 2026 Made Tech Group.
