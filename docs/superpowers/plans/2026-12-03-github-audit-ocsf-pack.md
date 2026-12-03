# GitHub Audit Log to OCSF Cribl Pack Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver an MIT-licensed Cribl Stream pack that maps GitHub Enterprise audit events to OCSF 1.10.0, plus a TypeScript harness that proves it in real Cribl 4.21.0.

**Architecture:** `pack/` holds the product: one route → entry pipeline `github_audit_ocsf` → Chain to six class pipelines, driven by a curated action lookup with a SOC overrides file and two pack variables. `harness/` follows Made Tech Clean Architecture (`domain/`, `use-cases/`, `gateways/`, `delivery/`); it runs the real pack through the Cribl preview API and checks output against hand-written fixtures and a schema validator built from the pinned OCSF files.

**Tech Stack:** Cribl Stream 4.21.0 (Docker `cribl/cribl:4.21.0`), OCSF 1.10.0, Node 26 (native TypeScript type stripping, `node:test`), `typescript` + `@types/node` (dev only), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-03-github-audit-ocsf-pack-design.md`

## Global Constraints

- OCSF `metadata.version` is `1.10.0`. Schema pin: `ocsf/ocsf-schema` tag `v1.10.0`, commit `2d209039d9c476ab76e83fb58b6f99374d40a994`.
- Cribl image `cribl/cribl:4.21.0`, pinned by digest in the harness.
- Pack id `github-audit-ocsf`; route and entry pipeline `github_audit_ocsf`; class pipelines `github_audit_ocsf_authentication`, `_entity_management`, `_user_access`, `_group_management`, `_user_management`, `_role_management`.
- Class uids: Authentication 3002, Entity Management 3004 (fallback), User Access Management 3005, Group Management 3006, User Management 3007, Role Management 3008.
- Variables: `github_audit_ocsf_non_github_mode` (string, `'passthrough'` | `'drop'`, default `'passthrough'`), `github_audit_ocsf_include_raw_data` (boolean, default `false`). String variable values are JS-quoted in `vars.yml`.
- No class pipeline function sets Final. Every pipeline starts with a Comment function.
- Cribl/source metadata fields stay top level and untouched: `host`, `source`, `sourcetype`, `index`, `_time`, `cribl_*`, `__*`.
- Only new dependencies: `typescript`, `@types/node`, `cribl/cribl:4.21.0`, `actions/checkout`, `actions/setup-node`. Exact versions pinned; `ignore-scripts=true`.
- Harness TS uses erasable syntax only (no `enum`, no parameter properties, no namespaces); imports use `.ts` extensions.
- `use-cases/` and `domain/` never import `gateways/` or `delivery/`; no `Date.now()`, `new Date()`, `Math.random()`, `process.env` there.
- Samples, fixtures and lookups contain no real names, hosts or IPs: use `octo-*` logins, `example-*` orgs, documentation IP ranges (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`).
- External inputs (OCSF schema, GitHub catalogues) are fetched into `harness/.cache/` with SHA-256 checks and never committed.
- Licence: MIT, `Copyright (c) 2026 Made Tech Group`.
- Commit locally after each task (standing permission). No push.

## Review Focus

1. **A pipeline YAML file that Cribl cannot parse** — expected: the harness fails with the parse error, not a green run over pass-through events. Test in Task 6.
2. **A GitHub event with `actor_ip` absent (IP disclosure off)** — expected: valid OCSF with no `src_endpoint`, no observable for IP. Test in Task 7.
3. **An event whose JSON is still in `_raw`** (source did not parse) — expected: parsed and mapped the same as a parsed event. Test in Task 7.
4. **An action not in the lookup at all** (new GitHub category) — expected: Entity Management fallback, schema-valid, `entity.name` set. Test in Task 7.
5. **A required-attribute source field missing** (for example `team.add_member` without `user`) — expected: the class pipeline's fallback order still fills the required attribute and the event validates. Test in Task 8.

---

### Task 1: Repository and harness scaffolding

**Files:**
- Create: `LICENSE`, `pack/LICENSE` (MIT, Made Tech Group)
- Create: `harness/package.json`, `harness/tsconfig.json`, `harness/.npmrc` (`ignore-scripts=true`, `save-exact=true`)
- Create: `harness/tests/guards/dependency-direction.test.ts`
- Modify: `.gitignore` (add `harness/.cache/`, `harness/node_modules/`, `dist/`)

**Interfaces:**
- Produces: npm scripts in `harness/package.json`:
  - `test` → `node --test "tests/unit/**/*.test.ts" "tests/guards/**/*.test.ts"`
  - `test:integration` → `node --test --test-concurrency=1 "tests/integration/**/*.test.ts"`
  - `test:acceptance` → `node --test --test-concurrency=1 "tests/acceptance/**/*.test.ts"`
  - `typecheck` → `tsc --noEmit`
  - `fetch-inputs`, `build:pack`, `verify`, `check` (filled by later tasks)
- `tsconfig.json`: `strict`, `noEmit`, `module`/`moduleResolution` `nodenext`, `allowImportingTsExtensions`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `types: ["node"]`.

- [ ] **Step 1:** Install `typescript` and `@types/node` at exact current versions (`npm install -D --save-exact`). Record names and versions in the commit body.
- [ ] **Step 2: Write the guard test** `dependency-direction.test.ts`: walks `harness/src/domain` and `harness/src/use-cases`, parses each `import ... from '<spec>'`, and asserts no spec resolves into `src/gateways` or `src/delivery`; also asserts no file in those two folders contains `Date.now(`, `new Date(`, `Math.random(`, `process.env`. With no source files yet it must still find the folders (create them with a `.gitkeep`), and must fail when a planted bad import is added.
- [ ] **Step 3:** Plant `src/use-cases/bad.ts` importing `../gateways/x.ts`, run `npm test`, expect FAIL naming `bad.ts`; delete it; run again, expect PASS.
- [ ] **Step 4:** Run `npm run typecheck` → exit 0.
- [ ] **Step 5: Commit** `chore: scaffold harness and MIT licence`.

### Task 2: Pinned external inputs

**Files:**
- Create: `harness/src/delivery/fetch-inputs.ts`, `harness/inputs.json`
- Create: `harness/src/gateways/cached-ocsf-schema-files.ts`, `harness/src/gateways/cached-action-catalogue.ts`
- Create: `harness/src/domain/catalogue.ts`
- Test: `harness/tests/integration/cached-inputs.test.ts`, `harness/tests/unit/catalogue.test.ts`

**Interfaces:**
- `inputs.json`: `{ ocsfSchema: { url, sha256, dir }, catalogues: [{ id: 'ghec' | 'ghes-3.23', url, sha256, file }] }`. URLs: `https://codeload.github.com/ocsf/ocsf-schema/tar.gz/2d209039d9c476ab76e83fb58b6f99374d40a994`; `https://raw.githubusercontent.com/github/docs/<commit>/src/audit-logs/data/<id>/enterprise.json` (pin the commit current at build time).
- Domain: `interface CatalogueAction { action: string; category: string; fields: string[]; catalogue: string }`; `parseCatalogue(id: string, json: unknown): CatalogueAction[]`; `categoriesOf(actions: CatalogueAction[]): string[]` (sorted, unique).
- Gateways: `loadRawSchemaFiles(dir: string): Promise<RawSchemaFiles>` (see Task 3 type); `loadCatalogues(cacheDir: string): Promise<CatalogueAction[]>`.

- [ ] **Step 1:** Unit test `parseCatalogue`: input `[{action:'repo.create', fields:['actor']}]` → `[{action:'repo.create', category:'repo', fields:['actor'], catalogue:'ghec'}]`; `categoriesOf` dedupes and sorts. Run, see FAIL, implement, PASS.
- [ ] **Step 2:** Implement `fetch-inputs.ts`: built-in `fetch`, SHA-256 via `node:crypto`, extract the schema archive with the system `tar`, write to `harness/.cache/`. A checksum mismatch exits 1 with `checksum mismatch for <url>: expected <a>, got <b>`.
- [ ] **Step 3:** Run `npm run fetch-inputs` twice; second run reuses the cache. Change one sha256 digit → exit 1 with the message; restore.
- [ ] **Step 4:** Integration test: catalogues load; GHEC has 1007 actions and 163 categories at the pinned commit (assert the counts you measured); schema dir has `version.json` with `1.10.0`.
- [ ] **Step 5: Commit** `feat(harness): fetch pinned OCSF schema and GitHub catalogues`.

### Task 3: OCSF schema compiler

**Files:**
- Create: `harness/src/domain/ocsf/schema.ts`, `harness/src/domain/ocsf/compile-schema.ts`
- Test: `harness/tests/unit/compile-schema.test.ts`, `harness/tests/integration/compile-real-schema.test.ts`

**Interfaces:**
- `type Requirement = 'required' | 'recommended' | 'optional'`
- `interface AttributeSpec { name: string; type: string; objectType?: string; isArray: boolean; requirement: Requirement; enumValues?: Record<string, string>; profile?: string; siblingOf?: string }`
- `interface Constraints { atLeastOne?: string[]; justOne?: string[] }`
- `interface ObjectSpec { name: string; attributes: Map<string, AttributeSpec>; constraints: Constraints }`
- `interface ClassSpec { uid: number; name: string; caption: string; categoryUid: number; categoryName: string; attributes: Map<string, AttributeSpec>; constraints: Constraints }`
- `interface OcsfSchema { version: string; classes: Map<number, ClassSpec>; objects: Map<string, ObjectSpec>; scalarTypes: Map<string, string> }` (type name → base JSON type `string`|`integer`|`number`|`boolean`|`json`)
- `interface RawSchemaFiles { version: string; dictionary: unknown; categories: unknown; events: Record<string, unknown>; objects: Record<string, unknown>; profiles: Record<string, unknown> }`
- `compileSchema(files: RawSchemaFiles): OcsfSchema`

Rules the compiler implements: class uid = `category_uid * 1000 + uid`; attributes merge along `extends` (`base_event` → category parent → class); attribute details come from the dictionary, overridden by the class/object entry; `$include` of profile files adds attributes tagged with `profile`; object `extends` chains merge attributes and constraints; enum siblings (`sibling` in the dictionary) recorded on `siblingOf`; scalar types resolve through `types` `type` inheritance to a base type.

- [ ] **Step 1:** Unit tests with a tiny in-memory schema: one category, base event with `time` required, a class extending it with `user` required object, an object with `extends` and `at_least_one`, a profile include, an enum with sibling caption. Assert each rule above with exact values.
- [ ] **Step 2:** Run → FAIL; implement; run → PASS.
- [ ] **Step 3:** Integration test against the real 1.10.0 files: class 3006 exists with caption `Group Management`, `group` required; class 6003 has `src_endpoint` required; object `endpoint` has `atLeastOne` `['ip','uid','name','hostname','instance_uid','interface_uid','interface_name']`; `user.type_id` enum has `4: Service`.
- [ ] **Step 4: Commit** `feat(harness): compile OCSF schema files into a validator model`.

### Task 4: OCSF event validator

**Files:**
- Create: `harness/src/domain/ocsf/validate.ts`
- Create: `harness/src/use-cases/validate-ocsf-event.ts`, `harness/src/use-cases/ports.ts`
- Test: `harness/tests/unit/validate.test.ts`, `harness/tests/unit/validate-ocsf-event.test.ts`, `harness/tests/integration/validate-real-schema.test.ts`

**Interfaces:**
- `type ViolationCode = 'UnknownClass' | 'CategoryMismatch' | 'TypeUidMismatch' | 'UnknownAttribute' | 'MissingRequired' | 'WrongType' | 'InvalidEnum' | 'CaptionMismatch' | 'ConstraintAtLeastOne' | 'ConstraintJustOne' | 'ProfileNotDeclared'`
- `interface OcsfViolation { code: ViolationCode; path: string; detail: string }`
- `validateOcsfEvent(schema: OcsfSchema, event: Record<string, unknown>): OcsfViolation[]` — anything under `unmapped` is not checked; `raw_data` is a string; attributes from a profile need that profile in `metadata.profiles`.
- `ports.ts`: `interface SchemaSource { load(): Promise<OcsfSchema> }` (more ports added by later tasks).
- `class ValidateOcsfEvent { constructor(schemaSource: SchemaSource); execute(request: { event: Record<string, unknown> }): Promise<{ successful: boolean; errors: ViolationCode[]; violations: OcsfViolation[] }> }`

- [ ] **Step 1:** Unit tests (in-memory schema from a test builder in `tests/support/schema-builder.ts`), one per code, each asserting the exact violations array, e.g. missing `time` → `[{ code: 'MissingRequired', path: 'time', detail: ... }]`; `type_uid: 300601` with `class_uid: 3006, activity_id: 3` → `TypeUidMismatch`; `activity_id: 3, activity_name: 'Remove User'` when enum caption is `Add User` → `CaptionMismatch`; `activity_id: 99` with any name → no violation; `src_endpoint: {}` → `ConstraintAtLeastOne` at `src_endpoint`; extra top-level `foo` → `UnknownAttribute` at `foo`; `unmapped: { foo: 1 }` → none; a valid event → `[]`.
- [ ] **Step 2:** Run → FAIL; implement; run → PASS. Break one check (comment out the enum check), confirm its test fails; restore.
- [ ] **Step 3:** Integration: a hand-written valid Group Management event validates against the real schema with `[]`; the same event without `group` → `MissingRequired` at `group`.
- [ ] **Step 4: Commit** `feat(harness): validate events against OCSF 1.10.0`.

### Task 5: Pack skeleton with entry pipeline and Entity Management fallback

**Files:**
- Create: `pack/package.json` (`name: github-audit-ocsf`, `version: 0.1.0`, `displayName: GitHub Audit Log to OCSF`, `author: Made Tech Group`, `license: MIT`, `description`, `tags: { dataType: ['json'], technology: ['github','ocsf'], useCase: ['normalization'] }`)
- Create: `pack/default/vars.yml`, `pack/default/pipelines/route.yml`
- Create: `pack/default/pipelines/github_audit_ocsf/conf.yml`
- Create: `pack/default/pipelines/github_audit_ocsf_entity_management/conf.yml`
- Create: `pack/data/lookups/github_audit_ocsf_actions.csv` (header + `repo.*` row for now), `pack/data/lookups/github_audit_ocsf_actions_overrides.csv` (header only)
- Create: `harness/src/delivery/build-pack.ts` (writes `dist/github-audit-ocsf-<version>.crbl` with system `tar -czf` from inside `pack/`)
- Create: `pack/README.md` (stub; finished in Task 11)

**Interfaces:**
- Lookup columns exactly: `key,class_uid,activity_id,severity_id,entity_type`.
- Entry pipeline function order and fields per spec § 5.5–5.6. Internal working fields use the `__gh_` prefix (`__gh_category`, `__gh_entity_type`, `__gh_original`). The lookup runs four times in the resolution order of spec § 5.3 (overrides exact, overrides category, shipped exact, shipped category), each filtered on `!__gh_class_uid`; then a fallback Eval sets 3004. Numeric lookup outputs are converted with `Number()`.
- Non-GitHub branch: Eval sets `__ocsf_mapped=false` with Final; a Drop function filtered on `!__ocsf_mapped && C.vars.github_audit_ocsf_non_github_mode=='drop'` precedes it.
- `build-pack.ts` exits 1 when `pack/package.json` has no version.

- [ ] **Step 1:** Write the YAML. Quote every expression value that contains `:`, `?`, `#`, `{`, `[` or starts with `'`.
- [ ] **Step 2:** `npm run build:pack` → `dist/github-audit-ocsf-0.1.0.crbl`; `tar -tzf` lists `package.json`, `default/pipelines/route.yml`, `data/lookups/...`.
- [ ] **Step 3:** Commit `feat(pack): entry pipeline, lookup and entity management fallback`. (Behaviour is proven in Task 7; this task's check is the build.)

### Task 6: Cribl gateway and container support

**Files:**
- Create: `harness/src/gateways/cribl-pack-runner.ts`, `harness/src/gateways/cribl-client.ts`
- Create: `harness/tests/support/cribl-container.ts`
- Modify: `harness/src/use-cases/ports.ts`
- Test: `harness/tests/integration/cribl-pack-runner.test.ts`

**Interfaces:**
- `ports.ts` adds:
  - `interface PackRunResult { events: Record<string, unknown>[]; errors: string[] }` (errors = every `stderr` line with `"level":"error"`, plus API errors)
  - `interface PackRunner { run(events: Record<string, unknown>[], variables?: Record<string, string>): Promise<PackRunResult> }` — `variables` values are raw `vars.yml` values; the gateway sets them, runs, and restores the originals in a `finally`.
  - `interface PipelineSummary { id: string; functions: { id: string; final: boolean; filter?: string; processor?: string }[] }`
  - `interface PackInspector { pipelines(): Promise<PipelineSummary[]>; routes(): Promise<{ id: string; pipeline: string; final: boolean; filter: string }[]> }`
- `class CriblClient { constructor(baseUrl: string); login(username: string, password: string): Promise<void>; installPack(crblPath: string): Promise<string>; preview(packId: string, events: object[]): Promise<{ items: object[]; stderr: string }>; ... }` — install = `PUT /api/v1/packs?filename=` then `POST /api/v1/packs { source, force: true }`; preview = `POST /api/v1/preview { mode: 'pipe', pipelineId: 'pack:<id>', sampleId: '', events }`; pipelines = `GET /api/v1/p/<id>/pipelines`; routes = `GET /api/v1/p/<id>/routes`; vars = `GET/PATCH /api/v1/p/<id>/lib/vars/<var>`.
- `class CriblPackRunner implements PackRunner, PackInspector { constructor(client: CriblClient, packId: string) }`
- `startCribl(): Promise<{ baseUrl: string; containerId: string; stop(): Promise<void> }>` — `docker run -d -p 0:9000 cribl/cribl@<digest>`, reads the mapped port with `docker port`, waits for `GET /api/v1/health` 200 with a 120 s deadline, stops by container id.

- [ ] **Step 1:** Integration tests (one container per file, started in `before`, stopped in `after`):
  - installing the built pack returns id `github-audit-ocsf`;
  - running `[{ foo: 1 }]` returns one event with `__ocsf_mapped === false`, `errors: []`;
  - a pack whose `conf.yml` has an unquoted `a ? b : c` value (built into a temp `.crbl`) → `errors` non-empty and containing `failed to parse config file`;
  - `pipelines()` lists `github_audit_ocsf` with its function count equal to the count in the YAML.
- [ ] **Step 2:** Run → FAIL; implement; run → PASS.
- [ ] **Step 3: Commit** `feat(harness): Cribl gateway with preview, install and inspection`.

### Task 7: VerifySamples and the first acceptance fixtures

**Files:**
- Create: `harness/src/domain/output.ts` (`normaliseOutput`, `diffEvents`), `harness/src/domain/expected-output.ts`
- Create: `harness/src/use-cases/verify-samples.ts`
- Create: `harness/src/gateways/file-system-samples.ts`, `harness/src/gateways/file-system-expected-outputs.ts`, `harness/src/gateways/cached-schema-source.ts`
- Create: `pack/data/samples/*.json`, `pack/default/samples.yml`, `harness/fixtures/expected/*.json`
- Test: `harness/tests/unit/output.test.ts`, `harness/tests/unit/verify-samples.test.ts`, `harness/tests/acceptance/samples.test.ts`

**Interfaces:**
- `normaliseOutput(event): Record<string, unknown>` removes `__*`, `cribl_*`, `_time`, `host`, `source`, `sourcetype`, `index`.
- `diffEvents(expected, actual): string[]` → JSON paths that differ (`metadata.uid`, `unmapped.foo`), empty when equal.
- `interface Sample { name: string; event: Record<string, unknown> }`; `interface ExpectedOutput { sample: string; variables?: Record<string, string>; expected: Record<string, unknown>[] }`
- Ports: `SampleSource { list(): Promise<Sample[]> }`, `ExpectedOutputSource { list(): Promise<ExpectedOutput[]> }`.
- `type VerifySamplesError = 'SampleHasNoFixture' | 'FixtureHasNoSample' | 'OutputDiffersFromFixture' | 'SchemaViolation' | 'EventCountMismatch' | 'PackReportedErrors' | 'PackDidNotRun'`
- `class VerifySamples { constructor(samples: SampleSource, expected: ExpectedOutputSource, runner: PackRunner, schema: SchemaSource); execute(): Promise<{ successful: boolean; results: { sample: string; errors: VerifySamplesError[]; differences: string[]; violations: OcsfViolation[] }[] }> }` — `PackDidNotRun` when a mapped output lacks `__packId === 'github-audit-ocsf'`; outputs with `__ocsf_mapped === false` skip schema validation; groups samples by `variables` and runs each group in one preview call.
- Sample format: check the Cribl 4.21.0 pack sample file format by creating a sample through the API and exporting the pack; use that format for `pack/data/samples/` and `default/samples.yml`. `FileSystemSamples` reads that format.

- [ ] **Step 1:** Unit tests for `normaliseOutput`, `diffEvents` (nested object, array element, missing key) and `VerifySamples` with in-memory fakes: matching output → `successful: true`; one differing field → `['OutputDiffersFromFixture']` and the exact path; sample with no fixture → `['SampleHasNoFixture']`; runner returns `errors` → `['PackReportedErrors']`; output without `__packId` → `['PackDidNotRun']`.
- [ ] **Step 2:** Run → FAIL; implement; run → PASS.
- [ ] **Step 3:** Write samples and hand-written expected fixtures (from the OCSF 1.10.0 class pages and spec § 5.6): `repo_create` (Entity Management, activity 1, with `actor_ip` → `src_endpoint` + IP observable), `repo_destroy_no_ip` (no `src_endpoint`), `bot_actor` (`actor_is_bot: true` → `actor.user.type_id: 4`), `raw_json_unparsed` (event only in `_raw`), `unknown_category` (`newthing.create` → fallback, `entity.name`), `non_github_passthrough` (unchanged, `__ocsf_mapped=false`), `non_github_drop` (fixture `variables: { github_audit_ocsf_non_github_mode: "'drop'" }`, `expected: []`), `include_raw_data` (variable `true` → `raw_data` string).
- [ ] **Step 4:** Acceptance test: start Cribl, build and install the pack, run `VerifySamples`, assert `successful` and print each failing result. Run → fix the pack until PASS. Then edit one fixture value, confirm FAIL names that path; restore.
- [ ] **Step 5: Commit** `feat: verify samples end to end against hand-written OCSF fixtures`.

### Task 8: Class pipelines

**Files:**
- Create: `pack/default/pipelines/github_audit_ocsf_{authentication,user_access,group_management,user_management,role_management}/conf.yml`
- Modify: `pack/default/pipelines/github_audit_ocsf/conf.yml` (Chain functions), lookup CSV rows for the example actions in spec § 5.2
- Create: samples + expected fixtures per class

**Interfaces:**
- Each class pipeline: Comment; Eval for required/recommended attributes from spec § 5.7; `operation_type` → `activity_id` defaults from the § 5.7 table when `activity_id` is empty; `activity_name` set to the GitHub `operation_type` when `activity_id` is 99.

- [ ] **Step 1:** Per class, write samples and hand-written fixtures first: `sso_response` (3002, Logon, `auth_protocol_id` SAML), `revoke_sso_session` (3002, Logoff), `repo_add_member` (3005, Assign Privileges, `privileges` from `permission`), `org_update_member` (3005, Assign Role), `team_add_member` (3006, Add User), `team_add_member_no_user` (Review Focus 5), `org_remove_member` (3006, Remove User, group = organisation), `public_key_create` (3007, Add Programmatic Credentials, user = actor), `organization_role_create` (3008, Create, `iam_role`).
- [ ] **Step 2:** Run acceptance → FAIL for each new sample.
- [ ] **Step 3:** Write each class pipeline and Chain until acceptance PASS.
- [ ] **Step 4: Commit** one commit per class pipeline, `feat(pack): <class> pipeline`.

### Task 9: Full lookup and catalogue sweep

**Files:**
- Modify: `pack/data/lookups/github_audit_ocsf_actions.csv`
- Create: `harness/src/domain/lookup.ts`, `harness/src/domain/synthesise-event.ts`
- Create: `harness/src/use-cases/sweep-catalogue.ts`, `harness/src/gateways/csv-mapping-lookup.ts`
- Test: `harness/tests/unit/lookup.test.ts`, `harness/tests/unit/synthesise-event.test.ts`, `harness/tests/unit/sweep-catalogue.test.ts`, `harness/tests/acceptance/sweep.test.ts`

**Interfaces:**
- `interface LookupRow { key: string; classUid: number; activityId?: number; severityId?: number; entityType: string }`
- `parseLookupCsv(text: string): LookupRow[]`; `resolve(rows: LookupRow[], overrides: LookupRow[], action: string): LookupRow | undefined` (spec § 5.3 order).
- `synthesiseEvent(action: CatalogueAction, index: number): Record<string, unknown>` — every catalogue field gets a deterministic placeholder by field name (`*_id` → integer, `@timestamp`/`created_at` → fixed epoch ms `1764720000000 + index`, `actor_is_*` → `false`, other → `"example-<field>"`), `operation_type` derived from the operation suffix (`create`/`add*` → `create`, `destroy`/`delete`/`remove*` → `remove`, else `modify`).
- Port `MappingLookupSource { load(): Promise<{ rows: LookupRow[]; overrides: LookupRow[] }> }`, `CatalogueSource { load(): Promise<CatalogueAction[]> }`.
- `type SweepError = 'CategoryNotInLookup' | 'SchemaViolation' | 'EventMissing' | 'ClassDiffersFromLookup' | 'PackReportedErrors'`
- `class SweepCatalogue { constructor(catalogue, lookup, runner, schema); execute(): Promise<{ successful: boolean; actionsChecked: number; failures: { action: string; errors: SweepError[]; violations: OcsfViolation[] }[] }> }` — one preview call per batch of 500 events.

- [ ] **Step 1:** Unit tests: `resolve` order (override exact beats shipped exact beats override category beats shipped category); `synthesiseEvent` exact output for `team.add_member`; `SweepCatalogue` with fakes reports `CategoryNotInLookup` for a category with no row and `ClassDiffersFromLookup` when the runner returns another class.
- [ ] **Step 2:** Run → FAIL; implement; PASS.
- [ ] **Step 3:** Assign every category in GHEC ∪ GHES-3.23 a row (spec § 5.2 rules), plus action rows where a category splits. Run the acceptance sweep; fix pipelines or rows until every action validates. Report `actionsChecked` (expect the union count of both catalogues).
- [ ] **Step 4: Commit** `feat: map every GitHub audit category and sweep the catalogue`.

### Task 10: Pack structure guards

**Files:**
- Create: `harness/src/use-cases/check-pack-structure.ts`
- Test: `harness/tests/unit/check-pack-structure.test.ts`, `harness/tests/acceptance/structure.test.ts`

**Interfaces:**
- `type StructureError = 'NotExactlyOneRoute' | 'RouteDoesNotTargetEntry' | 'PipelineWithoutLeadingComment' | 'FinalInClassPipeline' | 'ClassPipelineNotChained' | 'LookupClassWithoutPipeline' | 'UnexpectedPipelineFunctionCount'`
- `class CheckPackStructure { constructor(inspector: PackInspector, lookup: MappingLookupSource); execute(): Promise<{ successful: boolean; errors: { error: StructureError; pipeline?: string }[] }> }` — the class-uid → pipeline-id map lives in `domain/class-pipelines.ts` and is shared with nothing else in the harness.

- [ ] **Step 1:** Unit tests per error with fake inspectors; each asserts the exact errors array.
- [ ] **Step 2:** Run → FAIL; implement; PASS. Acceptance: real pack → `successful: true`. Temporarily set `final: true` on one class pipeline function, confirm `FinalInClassPipeline`; restore.
- [ ] **Step 3: Commit** `feat(harness): pack structure guards`.

### Task 11: CLI, CI and documentation

**Files:**
- Create: `harness/src/delivery/verify.ts` (composition root; reads `CRIBL_URL`, `CRIBL_USERNAME`, `CRIBL_PASSWORD`; runs VerifySamples, SweepCatalogue, CheckPackStructure; prints counts; exit 1 on any failure), `harness/src/delivery/check.ts` (`npm run check`: typecheck → unit → integration → acceptance, prints file and test counts per suite)
- Create: `.github/workflows/test.yml` (ubuntu-latest, `actions/checkout` and `actions/setup-node` pinned by commit SHA, Node 26, `npm ci`, `npm run fetch-inputs`, `npm run check`; `permissions: contents: read`)
- Create: `README.md`; finish `pack/README.md` (spec § 5.8, with the measured `.crbl` upgrade behaviour for both lookup files: install, edit overrides via API, reinstall with `force: true`, read the overrides file back)
- Create: `docs/adr/0003-ocsf-version-and-class-set.md`, `0004-pack-structure.md`, `0005-harness-runs-pack-through-cribl-preview.md`, `0006-ocsf-validator-in-harness.md`; set 0001 and 0002 to Accepted; append index rows
- Modify: `docs/architecture-guide.md` (node:test, real paths, lookup/pack layout), `PITFALLS.md` (YAML parse error silent pass-through; unknown pipeline id pass-through; string vars need JS quoting; lookup outputs are strings), `.claude/skills/e2e-coverage-validation/SKILL.md` (Vitest → node:test, real paths)

- [ ] **Step 1:** Measure the `.crbl` upgrade lookup behaviour on Cribl 4.21.0 with a script in the scratch directory; write the result into the pack README.
- [ ] **Step 2:** Write the files. Run `npm run check` locally → all suites pass; quote counts in the commit body.
- [ ] **Step 3: Commit** `docs: README, ADRs and CI workflow`.

### Task 12: Final verification

- [ ] **Step 1:** Fresh clone into the scratch directory; `npm ci && npm run fetch-inputs && npm run check` → exit 0; record counts.
- [ ] **Step 2:** Walk `PITFALLS.md` sections 1, 2, 7, 8, 9, 13.
- [ ] **Step 3:** Dispatch one whole-repo review on the most capable model; fix findings; re-run `npm run check`.
- [ ] **Step 4:** Commit fixes; stop the probe container `cribl-probe` by id.
