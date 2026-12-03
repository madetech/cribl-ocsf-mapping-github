# GitHub audit log to OCSF — Cribl pack design

- **Date:** 2026-12-03
- **Status:** Approved by the owner in conversation ("yes, looks good. Lets just continue until we have delivered it"), 2026-12-03. Items marked *builder call* were settled after that approval and are listed for review.

## 1. Intent

Build an MIT-licensed, reusable Cribl Stream pack that maps GitHub Enterprise audit log events to OCSF. A mature SOC that keeps its Cribl configuration in a private repository must be able to import the pack, place it in its existing routing, and run it with very little configuration. The OCSF output follows OCSF best practice. The pack follows Cribl best practice. A test harness proves the pack works.

Context only (not in scope): the events come from GitHub Enterprise audit log streaming to Amazon S3 (`YYYY/MM/HH/MM/<uuid>.json.gz`, at-least-once delivery).

## 2. Goals, non-goals, anti-goals

**Goals**

- Map every GitHub Enterprise audit action to the most specific OCSF class and activity that fits it, through a curated lookup.
- Produce events that pass OCSF schema validation at the targeted version, for every action in the GitHub catalogue.
- Work in all four Cribl placements: called from a Route, source pre-processing, destination post-processing, QuickConnect.
- Let a SOC change or extend the mapping without editing pipelines.
- Prove the pack with a harness that runs the real pack in real Cribl Stream.

**Non-goals**

- Getting events into Cribl: S3 sources, event breakers, deduplication.
- Destinations, including Amazon Security Lake Parquet output.
- GitHub organisation-only or user security log events that never appear in the enterprise stream. The mapping still works on them when their `action` matches.
- Publishing to the Cribl Packs Dispensary.

**Anti-goals** (failure even if it works)

- A pack that drops or changes non-GitHub events without the SOC asking for it.
- Output that only looks like OCSF: wrong `type_uid`, invented attributes, missing required attributes.
- A harness that re-implements the mapping and compares the pack to itself.
- Sensitive or real-customer data in samples, fixtures or lookups.

## 3. Constraints

- **OCSF 1.10.0** (released 2026-11-20, latest stable). *Builder call:* the conversation agreed 1.9.0 as "latest stable"; 1.10.0 was released after the search that found 1.9.0. The IAM classes used here are identical in 1.9.0 and 1.10.0.
- **Cribl Stream 4.21.0** (latest, the version the owner runs). The pack uses only functions present since 3.2.0 (Chain), so older 4.x versions are expected to work but are not tested.
- **Cribl pack standards:** one route and one entry pipeline per dataset with matching names; each pipeline starts with a Comment function; knowledge objects (lookups, variables) live in the pack; no sensitive data in samples or lookups; the pack does not change the default pipelines.
- **Licence:** MIT for this repository. The OCSF schema (Apache-2.0) and the GitHub docs catalogue (github/docs) are fetched at pinned revisions for tests, never committed.
- **Repository rules:** `CLAUDE.md`, `docs/architecture-guide.md`, `PITFALLS.md`. New dependencies need named approval.

## 4. Approaches

Three ways to structure the mapping inside the pack were considered:

1. **One pipeline with a function group per OCSF class.** One file, no Chain.
2. **Entry pipeline that chains to one pipeline per OCSF class.** Small per-class pipelines; a SOC can override one class.
3. **One Code function with all the mapping in JavaScript.** Compact, but against Cribl's advice to prefer native functions, and hard for a SOC to review.

**Chosen: option 2** (owner's choice, 2026-12-03). The Chain function exists since Cribl 3.2.0, so it adds no version constraint. Its cost (Cribl: "slight performance hit") is not material for audit log volume.

Mapping granularity: three options were considered (three coarse classes like AWS CloudWatch pipelines; a curated lookup; an exhaustive per-action mapping). **Chosen: curated lookup** (owner's choice).

Non-GitHub events: pass through, drop, or configurable. **Chosen: configurable, default pass-through** (owner's choice).

## 5. Pack design

### 5.1 Identity and layout

Pack id `github-audit-ocsf` (*builder call*). Layout, confirmed against a pack exported from Cribl 4.21.0:

```
pack/
  package.json                     name, version, displayName, description, author, license MIT, tags
  README.md                        for Cribl users (shown in the Cribl UI)
  LICENSE
  default/
    vars.yml                       pack variables (§ 5.4)
    pipelines/
      route.yml                    one route: github_audit_ocsf → github_audit_ocsf
      github_audit_ocsf/conf.yml   entry pipeline
      github_audit_ocsf_authentication/conf.yml
      github_audit_ocsf_entity_management/conf.yml
      github_audit_ocsf_user_access/conf.yml
      github_audit_ocsf_group_management/conf.yml
      github_audit_ocsf_user_management/conf.yml
      github_audit_ocsf_role_management/conf.yml
    samples.yml                    registers the sample files for the Cribl UI
  data/
    lookups/
      github_audit_ocsf_actions.csv            shipped mapping (upstream owns it)
      github_audit_ocsf_actions_overrides.csv  SOC-owned overrides, shipped with a header only
    samples/                       synthetic GitHub audit events
```

### 5.2 OCSF class set

*Builder call:* the conversation listed Account Change and API Activity. In OCSF 1.10.0, API Activity requires `src_endpoint`, and an endpoint needs at least one of `ip`, `uid`, `name`, `hostname`, … GitHub sends `actor_ip` only when IP disclosure is enabled, so API Activity output would often fail validation. OCSF 1.8+ also has User Management (3007) and Role Management (3008), which fit GitHub actions more precisely than Account Change. The class set is therefore:

| Class | uid | Used for (examples) |
|---|---|---|
| Authentication | 3002 | `business.sso_response`, `org.sso_response` (Logon); `business.revoke_sso_session` (Logoff) |
| Entity Management | 3004 | **Fallback.** Repositories, settings, policies, hooks, apps, secrets, rulesets, billing — anything that is a change to a GitHub object |
| User Access Management | 3005 | `repo.add_member`/`remove_member`, `org.add_outside_collaborator`, `org.update_member`, `business.add_admin`/`remove_admin`, `organization_role.assign`/`revoke`, `enterprise_role.assign`/`revoke`, `org_credential_authorization.*`, `personal_access_token.access_granted`/`access_revoked` |
| Group Management | 3006 | `team.*` membership, `enterprise_team.*`, `external_group.*`, `org.add_member`/`remove_member` (the organisation is the group), `business.add_member`/`remove_member` |
| User Management | 3007 | `public_key.*` (Add/Remove Programmatic Credentials), `user_email.*`, `org.block_user`/`unblock_user` |
| Role Management | 3008 | `organization_role.create`/`update`/`destroy`, `enterprise_role.create`/`update`/`destroy`, `role.*` |

The builder assigns all 163 categories in the GitHub catalogue (pinned revision) to a class, with per-action rows where a category splits across classes. Each assignment follows the OCSF class description, not convenience.

### 5.3 Lookup

`github_audit_ocsf_actions.csv` columns:

| Column | Meaning |
|---|---|
| `key` | an exact `action` (`org.add_member`) or a category prefix ending in `.*` (`repo.*`) |
| `class_uid` | target class |
| `activity_id` | target activity; empty means "derive from `operation_type`" in the class pipeline |
| `severity_id` | empty means `1` (Informational) |
| `entity_type` | the GitHub object type for `entity`/`resources` (`Repository`, `Organization`, `Enterprise`, `Team`, …) |

Resolution order in the entry pipeline: overrides file exact action → overrides category → shipped exact action → shipped category → fallback (Entity Management, activity from `operation_type`, `entity_type` from the category). The overrides file lets a SOC change one row without merge conflicts against upstream changes to the shipped file. The README states how upgrades treat each file.

### 5.4 Pack variables (`vars.yml`)

| Variable | Default | Effect |
|---|---|---|
| `github_audit_ocsf_non_github_mode` | `'passthrough'` | `'passthrough'`: non-GitHub events leave unchanged with `__ocsf_mapped=false`. `'drop'`: non-GitHub events are dropped. |
| `github_audit_ocsf_include_raw_data` | `false` | `true`: the original GitHub event, serialised as JSON, goes in OCSF `raw_data`. |

### 5.5 Entry pipeline `github_audit_ocsf`

In order:

1. **Comment:** purpose, inputs, outputs, variables, link to README.
2. **Parse:** if `action` is absent and `_raw` is a JSON string, parse `_raw` into the event. This covers sources that leave the JSON unparsed.
3. **Detect:** an event is a GitHub audit event when `action` is a string of the form `category.operation` and `@timestamp` or `created_at` is present and at least one of `actor`, `org`, `business` is present. Set `__ocsf_mapped`.
4. **Non-GitHub handling:** when not detected, apply `github_audit_ocsf_non_github_mode`, then stop processing that event (Final on the filtered function, so the class pipelines never see it).
5. **Snapshot:** when `github_audit_ocsf_include_raw_data` is true, keep the serialised original for `raw_data`.
6. **Lookup:** the resolution order of § 5.3, producing `class_uid`, `activity_id`, `severity_id`, `__entity_type`.
7. **Shared attributes** (§ 5.6).
8. **Chain** to the class pipeline for `class_uid` (one Chain function per class, each with a `class_uid==N` filter).
9. **Finalise:** `type_uid = class_uid * 100 + activity_id`; the caption siblings (`class_name`, `category_name`, `activity_name`, `type_name`, `severity`, `status`); move every remaining top-level field into `unmapped`, except Cribl and source metadata fields (§ 10); remove `_raw`; set `_time` from `time`.

No function in a class pipeline sets Final. A harness guard checks this.

### 5.6 Shared attribute mapping

| OCSF | Source |
|---|---|
| `time` | `@timestamp` (epoch ms); else `created_at` |
| `metadata.version` | `1.10.0` |
| `metadata.product` | `{ name: "GitHub Audit Log", vendor_name: "GitHub" }` |
| `metadata.uid` | `_document_id` (lets a SOC remove duplicates downstream) |
| `metadata.event_code` | `action` |
| `metadata.correlation_uid` | `request_id` |
| `metadata.tenant_uid` | `business_id` when present |
| `metadata.log_name` | `audit_log` |
| `metadata.original_time` | `created_at` as a string, when present |
| `metadata.profiles` | `[]` unless a profile is applied |
| `actor.user` | `name: actor`, `uid: actor_id` as a string, `type_id` from `actor_is_bot` (Service) / `actor_is_agent` |
| `actor.app_uid` / `actor.app_name` | `oauth_application_id` / `oauth_application` when present |
| `src_endpoint` | only when `actor_ip` is present: `ip: actor_ip`, `location.country: actor_location.country_code` |
| `http_request.user_agent` | `user_agent` when present |
| `status_id` | `1` Success (an audit entry records a completed action) unless the class pipeline knows a failure field |
| `message` | short, factual: `<action> by <actor>` |
| `observables` | actor user name (User Name) and `actor_ip` (IP Address) when present |
| `unmapped` | every GitHub field not mapped above or in the class pipeline |

### 5.7 Class pipelines

Each class pipeline: Comment, then Eval/Rename functions that set the class's required and recommended attributes, then default `activity_id` from `operation_type` when the lookup left it empty. Per-class `operation_type` tables:

| `operation_type` | Entity Mgmt | User Mgmt | Role Mgmt | Group Mgmt | User Access | Authentication |
|---|---|---|---|---|---|---|
| `create` | 1 Create | 1 Create | 1 Create | 6 Create | 1 Assign Privileges | — |
| `access` | 2 Read | 99 Other | 99 Other | 99 Other | 99 Other | — |
| `modify` | 3 Update | 2 Update | 2 Update | 9 Update | 99 Other | — |
| `remove` | 4 Delete | 3 Delete | 3 Delete | 5 Delete | 2 Revoke Privileges | — |
| `transfer` | 5 Move | 99 Other | 99 Other | 99 Other | 99 Other | — |
| `authentication` | 99 Other | 99 Other | 99 Other | 99 Other | 99 Other | 1 Logon |
| absent | 0 Unknown | 0 Unknown | 0 Unknown | 0 Unknown | 0 Unknown | 0 Unknown |

Activity `99` sets `activity_name` to the GitHub operation. Lookup rows set explicit activities where the table is wrong (for example `team.add_member` → 3 Add User).

Required attributes per class and their sources:

| Class | Required | Source |
|---|---|---|
| Entity Management | `entity` | `name`/`uid` from the most specific GitHub object (`repo`/`repo_id`, `team`, `org`/`org_id`, `business`/`business_id`), `type` from `__entity_type` |
| User Access Management | `user` | `user`/`user_id`; `resource(s)` = repository / organisation / enterprise; `privileges` from `permission` when present; `iam_role` from role fields |
| Group Management | `group` | team / enterprise team / external group / organisation / enterprise; `user` = target user |
| User Management | `user` | `user`/`user_id`, else the actor for self-service actions (`public_key.create`) |
| Role Management | `iam_role` | role name/id fields |
| Authentication | `user` | the actor; `service.name` = `GitHub`; `auth_protocol` = SAML for `*.sso_response` |

When a required source field is absent, the class pipeline falls back to the next object in the order above, so a required attribute is never empty. If no object exists at all, the event is mapped to Entity Management with `entity.name = action` (*builder call*, keeps schema validity).

### 5.8 README (Cribl users)

Install from `.crbl`, the four placements with one example each, the variables, the lookup and overrides, the class table, OCSF and Cribl versions, upgrade notes, known limits (no deduplication; `src_endpoint` only with IP disclosure).

## 6. Harness design

TypeScript, layered per `docs/architecture-guide.md` (Made Tech Clean Architecture).

### 6.1 Runtime and tooling

- Node 26 runs `.ts` files natively (type stripping). Tests use the built-in `node:test` runner. *Builder call:* this replaces Vitest in the architecture guide, to avoid a dependency.
- `tsc --noEmit` checks types. Only dev dependencies: `typescript`, `@types/node` (approval needed, § 9).
- No HTTP, YAML, tar or test libraries: built-in `fetch`, the system `tar` command, JSON configs.

### 6.2 External inputs, fetched at pinned revisions, never committed

| Input | Source | Pin |
|---|---|---|
| OCSF schema 1.10.0 | `ocsf/ocsf-schema` tag `v1.10.0` | commit `2d209039d9c476ab76e83fb58b6f99374d40a994` + SHA-256 of the archive |
| GitHub audit catalogues | `github/docs` `src/audit-logs/data/ghec/enterprise.json` and `src/audit-logs/data/ghes-3.23/enterprise.json` | commit + SHA-256 |
| Cribl Stream | Docker image `cribl/cribl:4.21.0` | image digest |

A `fetch-inputs` script downloads into `harness/.cache/` (git-ignored) and fails on a checksum mismatch.

### 6.3 Layers

- **Domain:** `OcsfSchema` (classes, objects, dictionary types, enums, constraints, inheritance), `OcsfViolation`, `GitHubAuditEvent`, `ExpectedOutput`, `ActionCatalogue`, `MappingLookup`.
- **Use Cases:**
  - `ValidateOcsfEvent` — schema validation (§ 6.4). Errors: declared violation values.
  - `VerifySamples` — send samples through the pack, compare each output to its expected fixture, validate each output. Errors: `SampleHasNoFixture`, `OutputDiffersFromFixture`, `SchemaViolation`, `EventMissing`, `PackDidNotRun`.
  - `SweepCatalogue` — build one synthetic event per catalogue action, send all through the pack, validate every output, and check the class matches the lookup decision. Errors: `ActionNotInLookup` (fell to the fallback without an explicit row), `SchemaViolation`, `EventMissing`.
  - `CheckPackStructure` — guards over the installed pack (via the Cribl API): one route, every class pipeline reachable from a Chain, no Final flag in a class pipeline, every pipeline starts with a Comment, every lookup row's class has a pipeline.
- **Gateways:** `CriblPackRunner` (Cribl REST API: login, upload `.crbl`, install, `POST /api/v1/preview` with `pipelineId: "pack:github-audit-ocsf"`, list pipelines), `FileSystemSamples`, `FileSystemFixtures`, `CachedOcsfSchema`, `CachedActionCatalogue`, `CsvMappingLookup`. In-memory fakes for unit tests.
- **Delivery:** CLI `npm run verify` (runs everything against a running Cribl, prints a report, exits non-zero on any failure); `npm run build:pack` (writes `dist/github-audit-ocsf-<version>.crbl`); a test-support module that starts and stops the Cribl container by id.

### 6.4 OCSF validator

Built from the pinned schema files, not from a server. It checks: the class exists; `category_uid` matches the class; `type_uid = class_uid * 100 + activity_id`; every attribute is defined for the class (base event + category + class + applied profiles), or is inside `unmapped`; types (`string_t`, `integer_t`, `long_t`, `timestamp_t`, `boolean_t`, `json_t`, objects, arrays) with the dictionary's type inheritance; enum values; caption siblings match the enum caption (except `99` Other); required attributes present; object constraints `at_least_one` and `just_one`; object inheritance (`extends`). Each check is TDD'd with unit tests against small in-memory schemas, then integration-tested against the real 1.10.0 files.

*Builder call:* a server-based validator (the OCSF server, Elixir) needs a locally built Docker image and a new build chain; a focused validator in the harness is smaller and runs in the unit suite.

### 6.5 Oracle and fixtures

- Samples: synthetic GitHub audit events in `pack/data/samples/`, one per class path and per special branch (activity override, missing `actor_ip`, bot actor, parse from `_raw`, non-GitHub event, unknown category). Example names and ids only.
- Expected outputs: `harness/fixtures/expected/<sample>.json`, written by hand from the OCSF 1.10.0 class definitions and the GitHub event reference. Never captured from pack output.
- Assertion: whole-event equality after removing Cribl internal fields, plus schema validation.
- The catalogue sweep proves schema validity for all 1,007 catalogue actions; its class check confirms the pack applies the lookup (it is labelled as such, not as a mapping-correctness proof).

### 6.6 Suites

| Suite | Command | Needs |
|---|---|---|
| Unit | `npm test` | nothing |
| Integration | `npm run test:integration` | `.cache` inputs, Docker |
| Acceptance (samples, sweep, structure) | `npm run test:acceptance` | `.cache` inputs, Docker |
| Typecheck | `npm run typecheck` | — |

`npm run check` runs all four in order and prints file and test counts.

## 7. Repository deliverables

- `pack/` (§ 5), `harness/` (§ 6).
- `README.md` (repository: what, install, develop, test), `LICENSE` (MIT), `pack/LICENSE`.
- `.github/workflows/test.yml` running `npm run check` on pull requests and pushes (needs approval, § 9).
- ADRs: 0003 OCSF version and class set; 0004 pack structure (chain, lookup overrides, variables); 0005 harness runs the pack via the Cribl preview API; 0006 OCSF validator in the harness. ADR 0001 and 0002 move to Accepted.
- Updates to `docs/architecture-guide.md` (node:test, real paths), `PITFALLS.md` (preview API passes events through unchanged for an unknown pipeline id), `CLAUDE.md` (standing commit permission).

## 8. Left to the builder

- Exact category-to-class assignments for all 163 categories, following § 5.2.
- Exact Cribl function configuration per pipeline.
- Synthetic value generation for the catalogue sweep.
- Report format of `npm run verify`.

## 9. Owner decisions

Answers given in conversation on 2026-12-03:

1. **New dependencies — approved:** "Approve all (Recommended)" — `typescript`, `@types/node` (dev); Docker image `cribl/cribl:4.21.0`; GitHub Actions `actions/checkout`, `actions/setup-node`.
2. **Copyright holder:** "Made Tech Group" — `Copyright (c) 2026 Made Tech Group`.
3. **Working tree:** "Work on existing files as they are" — work on local `main`.
4. **Commits:** "Yes, commit locally per step" — standing permission for local commits during this delivery. No push, no pull request, no merge without asking.
5. **Install path:** the target SOC uses a private code base, so the expected install is the pack directory committed in the SOC's Cribl configuration repository. The README also documents the `.crbl` upgrade behaviour for lookups, measured on Cribl 4.21.0.

## 10. Builder check — settled calls

- **Cribl and source metadata fields** (`host`, `source`, `sourcetype`, `index`, `_time`, `cribl_*`, `__*`) stay at the top level, unchanged. Finalise moves only other top-level fields into `unmapped`. The harness strips these fields before schema validation and before fixture comparison, and the README says so. Reason: SOC routes and destinations key on them; they are transport metadata, not event body.
- **GitHub product scope:** Enterprise Cloud and Enterprise Server use the same event shape. The lookup covers the union of categories in the GHEC enterprise catalogue and the latest GHES enterprise catalogue (`src/audit-logs/data/ghes-3.23/enterprise.json`); the sweep runs both.
- **Placements:** all four placements call the pack through the same entry point (the pack's route table). The acceptance suite calls that entry point through `POST /api/v1/preview` with `pipelineId: "pack:github-audit-ocsf"`. The README shows the configuration for each placement. No per-placement worker-group test.
- **Cribl facts measured on 4.21.0** (used by the build):
  - A YAML parse error in a pipeline file makes Cribl treat the pipeline as missing; events then pass the route unchanged, and the error appears only in preview `stderr`. The harness fails on any `level:error` line in preview `stderr` and checks the function count of every pack pipeline through the API.
  - Preview with an unknown pipeline id passes events through unchanged.
  - Pack variables: type `string` needs a JavaScript-quoted value (`"'passthrough'"`); type `boolean` takes `"true"`/`"false"`; type `expression` is exposed as a function (`C.vars.x()`).
  - Lookup function outputs are strings; the pipeline converts numeric columns with `Number()`.
  - In a `.crbl`, `default/` is the pack's default layer; `data/lookups/` installs to `$CRIBL_HOME/data/packs/<pack>/lookups/`.
  - `POST /api/v1/packs` with `force: true` overwrites an installed pack of the same id.
