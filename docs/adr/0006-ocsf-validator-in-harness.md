# 0006 — The harness validates OCSF with its own validator built from the schema files

- **Status:** Accepted
- **Date:** 2026-12-03
- **Deciders:** Claude (builder call), recorded for the project owner
- **Tags:** testing, ocsf

## Context and problem statement

Every output event must pass OCSF 1.10.0 validation. The OCSF server offers validation, but no published image exists and building it needs the Elixir toolchain. Public validation services put a network call in the tests.

## Decision drivers

- Validation runs offline and in the unit suite.
- No new dependency or toolchain.
- The validator must itself be proven by tests.

## Considered options

1. **OCSF server** built locally from source.
2. **Public validation service.**
3. **A focused validator in the harness**, compiled from the pinned schema files.

## Decision outcome

Chosen: **Option 3**, because it needs nothing beyond the pinned schema files and each rule is unit-tested against a small in-memory schema.

It checks: class, category, `type_uid`, unknown attributes, scalar types through type inheritance, enums (with `class_uid`, `category_uid` and the observable `type_id` enum built the way the OCSF server builds them), caption siblings, required attributes, `at_least_one` and `just_one` constraints, and profile declarations.

### Consequences

- **Good:** offline, fast, and specific error paths (`entity.uid`, `users[1].name`).
- **Bad:** it does not check regular expressions on string types (for example `ip_t`), deprecation, or extensions.
- **Neutral but worth knowing:** a new OCSF version needs a new pin in `harness/inputs.json` and a run of the integration suite.

## Links

- `harness/src/domain/ocsf/`
