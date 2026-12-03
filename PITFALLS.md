# Pitfalls checklist

Adapted from [DecentWebArchitecture `22-pitfalls-checklist`](https://github.com/paulmorrishill/DecentWebArchitecture/blob/main/docs/22-pitfalls-checklist.md). Sections about endpoints, tenancy, UI, mobile and cloud infrastructure are removed because they do not apply.

**Append a section every time a class of defect reaches a deployed environment.** For an active search beyond this list, run the `adversarial-bug-hunt` skill. New defect classes it finds belong in this file.

Walk the relevant sections before opening a pull request, before claiming a task is complete, and before merging.

---

## 1. OCSF output

- [ ] Every output event has `class_uid`, `category_uid`, `activity_id`, `type_uid`, `severity_id`, `time` and `metadata` (with `metadata.product` and `metadata.version`).
- [ ] `type_uid` equals `class_uid * 100 + activity_id`.
- [ ] `time` is epoch milliseconds, UTC. The source value was not seconds.
- [ ] Each enum `_id` attribute has the value the specification gives. An `_id` of `99` (Other) has its caption attribute set.
- [ ] No attribute outside the targeted class and its profiles. A GitHub field with no OCSF home goes into `unmapped`, not into an invented attribute.
- [ ] The event passes schema validation at the OCSF version the pack targets.
- [ ] An event the pack cannot map leaves with the declared fallback. No event leaves with no `class_uid`.

## 2. Pack pipelines

- [ ] Each route filter selects exactly the `action` values its pipeline expects. No action reaches two pipelines. No action in scope reaches none.
- [ ] Every Drop function has a test for one dropped event and one kept event.
- [ ] Every Lookup has a test for a hit and a miss.
- [ ] No pack Code function reads the wall clock or `Math.random()`.
- [ ] Every catch in a Code function reports. None returns the event unchanged and silent.

## 2a. Cribl behaviour (measured on 4.21.0)

- [ ] Every Eval value that contains `:`, `?`, `#`, `{`, `[` or starts with a quote is quoted, or is a `|-` literal block. A YAML parse error makes Cribl treat the pipeline as missing, and events pass the route unchanged with no error in the response.
- [ ] No Eval expression uses `??`, a declaration (`const`, `let`) or a nested scope (an IIFE or an arrow function with a body). Cribl refuses to load the function. Use a ternary, or a Code function for iteration.
- [ ] No computed lookup with a bare identifier: `map[n]` returns undefined. Use string keys and `map[String(n)]`.
- [ ] Lookup function outputs are strings. Convert numeric columns with `Number()`.
- [ ] A string pack variable holds a JavaScript-quoted value (`"'passthrough'"`). An unquoted value reads as undefined.
- [ ] A preview run with no `__packId` on its output did not run the pack. An unknown pipeline id passes events through unchanged.
- [ ] Cribl's `/health` answers before pack installs work. Wait until an inline preview succeeds.

## 3. Declared failures (harness)

- [ ] Every failure a Use Case was written to produce is a value in that Use Case's own error type. None is an exception or a message string.
- [ ] Each distinct failure has its own value. No lumped failure, no `UnknownError`.
- [ ] An unexpected exception propagates. Nothing catches it to turn it into a declared failure.
- [ ] The error type is owned by one Use Case and shared with no other.

## 4. Ambient state (harness)

- [ ] No `Date.now()`, `new Date()`, `Math.random()` or `process.env` in `domain/` or `use-cases/`.
- [ ] Each Use Case declares its ports individually on its constructor. No context bag, locator or factory in their place.
- [ ] No optional-chained call to an injected collaborator. A needed collaborator is a required constructor parameter.

## 5. Silent exception swallowing

- [ ] Every new catch block rethrows or reports.
- [ ] No empty catch, no declared-and-unused error, no rejected-promise handler returning `null`.
- [ ] Any call that can resolve on a failure (for example `fetch` returning HTTP 500) has a status check after it.

## 6. Silent no-ops: work that never happened

- [ ] No detached promise that drops a rejection. Await it or attach a reporting handler.
- [ ] Every no-op implementation selected by configuration logs which one was selected, at startup.
- [ ] Do not read a green unit suite as evidence that the wiring works. A fake cannot fail to be wired. The acceptance suite proves the wiring.

## 7. Partial success: work that half happened

- [ ] Suite runs: file count and test count match the expected total, not only exit code zero. A file you added shows its own line.
- [ ] Baseline counts measured on this branch's own merge base, never remembered from elsewhere.
- [ ] `tsc --noEmit` passed, not only the test runner.
- [ ] The Cribl container in the acceptance run is the one just started, checked by container id, and runs the pack revision under test.

## 8. A green test that cannot fail

- [ ] Every new assertion has been seen to **fail**, by breaking the code or the fixture, not only to pass.
- [ ] No assertion is satisfied by more than one outcome of the code under test.
- [ ] No test compares the pack output to a TypeScript re-implementation of the mapping.
- [ ] No expected fixture was captured from pack output.
- [ ] Any enumerated list of things to check (actions, routes, samples) is derived from a growing source, or guarded by a count against one.
- [ ] A fake enforces the constraint the real gateway enforces, or the test says what it is scoped to.

## 9. Doubles and error assertions that pass for the wrong reason

- [ ] Each lookup fake answers only for the identifier it holds, proven by changing the production lookup and watching the test go red.
- [ ] "Never consulted" is proven with a throw-on-call fake.
- [ ] Assert the exact `errors` array. Never "contains one of these" where more than one failure can reach the call.

## 10. The instrument lied

- [ ] A mutation is confirmed present in the tree before an after-count is read. An identical after-count usually means "did not apply".
- [ ] The restore is confirmed in the diff, not by exit code.
- [ ] The count's magnitude matches the claimed scope: the right file argument was passed.
- [ ] A process is stopped by id, never by a pattern that can match your own command line.

## 11. Collapsing a set that can hold more than one

- [ ] A first-element read on a multi-value field (for example GitHub `actor` versus `actor_id`, or a lookup with duplicate keys) carries a comment stating why the domain guarantees one, or code that handles all of them.

## 12. Refactors

- [ ] Every consumer of the changed symbol, field or route was listed before the edit: harness code, pack pipelines, lookups, fixtures, guards.
- [ ] No type suppression introduced to make it build. No widening to `any` or `unknown` to avoid a hard type.
- [ ] The acceptance suite ran. Missed consumers show there.

## 13. General quality

- [ ] Comments describe the code, not the change.
- [ ] No ticket references in source.
- [ ] Identifiers spelled out. No dropped vowels.
- [ ] No new `console.*` in `domain/` or `use-cases/`.
- [ ] No new direct dependency without a named approval (see `CLAUDE.md`).

---

## When to run which section

| Situation | Sections |
|---|---|
| Any pack change | 1, 2, 2a, 7, 8 |
| Any harness Use Case change | 3, 4, 5, 6 |
| Any change adding or editing a test or fixture | 8, 9 |
| Any reported measurement | 10 |
| A refactor | 12, plus everything |
| Before merging to `main` | all applicable |
