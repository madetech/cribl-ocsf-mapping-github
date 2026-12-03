# 0004 — The pack chains one entry pipeline to one pipeline per OCSF class

- **Status:** Accepted
- **Date:** 2026-12-03
- **Deciders:** project owner
- **Tags:** pack, cribl

## Context and problem statement

The pack must work from a Route, source pre-processing, destination post-processing and QuickConnect, and must be easy for a SOC to review and change. Cribl's pack standards ask for one route and one pipeline per dataset, a leading Comment in each pipeline, and knowledge objects inside the pack.

## Decision drivers

- One entry point for all four placements.
- A SOC can change one class without touching the others.
- Non-GitHub events must not be changed unless the SOC asks.

## Considered options

1. **One pipeline** with a function group per class.
2. **Entry pipeline plus Chain** to one pipeline per class.
3. **One Code function** holding all the mapping.

## Decision outcome

Chosen: **Option 2**, because each class is a small pipeline a SOC can read and override, and Chain exists in every Cribl version since 3.2.0.

- The entry pipeline moves all GitHub fields into the internal object `__gh` before it sets OCSF attributes, so GitHub names (`actor`, `user`) never collide with OCSF objects of the same name.
- Two variables: `github_audit_ocsf_non_github_mode` (`'passthrough'` default, or `'drop'`) and `github_audit_ocsf_include_raw_data`.
- Two lookups: the shipped mapping, and a SOC-owned overrides file that the pack ships with a header only. Resolution: override exact, override category, shipped exact, shipped category, fallback.
- The Entity Management chain runs last, so a class pipeline that cannot fill a required attribute hands the event to it.
- Cribl Eval expressions reject `??`, declarations and nested scopes, so three small Code functions do the iteration (staging `__gh`, `entity`, `unmapped`) and each class pipeline uses one Code function for its objects. Everything else is Eval.

### Consequences

- **Good:** works in all four placements; a structure guard proves one route, leading comments, every class chained, Entity Management last, no Final in a class pipeline.
- **Bad:** a Cribl UI upgrade replaces both lookup files (measured on 4.21.0), so the README tells SOCs to export the overrides file first.
- **Neutral but worth knowing:** Chain costs a small amount of throughput; audit log volume makes it immaterial.

## Links

- `pack/README.md`
- [Cribl pack standards](https://docs.cribl.io/edge/packs-standards/)
