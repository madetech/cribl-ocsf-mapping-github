# 0003 — The pack targets OCSF 1.10.0 with six IAM classes

- **Status:** Accepted
- **Date:** 2026-12-03
- **Deciders:** project owner, Claude (builder calls marked in the design)
- **Tags:** ocsf, data-model

## Context and problem statement

SOC detections query OCSF by class. A coarse mapping (three classes, as in AWS CloudWatch pipelines for GitHub) hides team membership and role changes inside generic classes. OCSF 1.10.0 (released 2026-11-20) is the latest stable version. API Activity requires `src_endpoint`, and an endpoint needs at least one identifier; GitHub sends `actor_ip` only when IP disclosure is on.

## Decision drivers

- Follow OCSF best practice: the most specific class, valid required attributes, captions that match the enums.
- Every output event must pass schema validation, with or without IP disclosure.
- A SOC must be able to change one mapping without editing pipelines.

## Considered options

1. **Coarse** — three classes (Account Change, Entity Management, API Activity).
2. **Curated lookup** — a CSV maps each category, and each action where a category splits, to the most specific class.
3. **Exhaustive** — a hand-checked mapping for every action, with no category defaults.

## Decision outcome

Chosen: **Option 2**, with the classes Authentication (3002), Entity Management (3004, fallback), User Access Management (3005), Group Management (3006), User Management (3007) and Role Management (3008), because it gives SOCs specific classes while a category default keeps new GitHub actions mapped.

### Consequences

- **Good:** every action in the GHEC and GHES 3.23 references (1,163) validates; failed sign-ins carry status Failure.
- **Bad:** the lookup needs a row when GitHub adds a category that does not belong in Entity Management.
- **Neutral but worth knowing:** API Activity and Account Change are not used. User Management covers account changes more precisely in OCSF 1.8+.

## Links

- `docs/superpowers/specs/2026-12-03-github-audit-ocsf-pack-design.md` § 5.2
- [OCSF 1.10.0](https://schema.ocsf.io/1.10.0/)
