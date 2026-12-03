# cribl-ocsf-mapping-github — Claude Code instructions

This repository holds a Cribl Stream pack that maps GitHub audit log events to OCSF events, plus a TypeScript test harness that proves the mapping.

Sources these rules come from:

- [paulmorrishill/ClaudeAnnoyanceReduction](https://github.com/paulmorrishill/ClaudeAnnoyanceReduction) — working tree, writing, working discipline, background tasks, skills.
- [paulmorrishill/DecentWebArchitecture](https://github.com/paulmorrishill/DecentWebArchitecture) — principles, agent working rules, testing doctrine, pitfalls, ADRs, supply chain. The web, API codegen, mobile, multi-tenancy and front-end parts do not apply to this repository.
- [madetech/clean-architecture](https://github.com/madetech/clean-architecture) — Use Case, Domain, Gateway, Fake Gateways, ATDD and TDD for the harness.

## Before ANY work — settle the working tree first

Do this **before** you read code for a task, plan, edit a file, run a build, or start an audit.

1. If a remote `origin` exists, fetch the base branch: `git fetch origin main`. If no remote exists, say `FACT: no remote; base is local main.` and measure against local `main`.
2. Measure: `git rev-parse --abbrev-ref HEAD`, `git rev-list --left-right --count origin/main...HEAD` (or `main...HEAD` with no remote), `git status --porcelain`.
3. **Classify the request**, then follow that branch.

**Read-only** — the deliverable is an answer and nothing changes: explain, describe, summarise, review, audit, find, trace, compare, diagnose.

**Write** — the deliverable is a change: fix, add, implement, refactor, rename, remove, migrate, generate, deploy.

**Ambiguity means write.** A read-only task that turns into a write asks the question at that moment, before the first edit.

### Read-only: do not ask. State one line and start.

```
Read-only request, so using the local working copy as it stands.
FACT: on <branch>, 0 behind / 2 ahead of origin/main.
```

Add a `WARNING:` line only when the branch is behind or the tree has uncommitted files. Do not offer to update the branch.

### Write: ask with `AskUserQuestion`, not with text

- **Header:** `Working tree`
- **Question:** `What working tree? <branch> is <N> commits behind main.`

| # | Option | Commands |
|---|---|---|
| 1 | New branch from latest `main` | `git fetch origin main && git checkout -b <work branch> origin/main` |
| 2 | Pull latest `main` and work here | `git pull --ff-only` on the current branch |
| 3 | Work on the existing files as they are | Change nothing about the branch. State the behind-count once and carry on. |
| 4 | New work tree from latest `main` | `git worktree add <path> -b <work branch> origin/main`, then work in that path |
| 5 | Other | The user names the branch, ref or arrangement. Do what they say. |

Ask it once per task. Wait for the answer. Uncommitted changes are a second question in the same message: name the files.

**An option that fails is not an answer.** Print the exact error, print `git log --oneline origin/main..HEAD`, and ask again. Never choose a merge, rebase or reset yourself.

Never merge, rebase, force-push, reset, stash or discard the user's work without the user's explicit word.

## How to write (applies to EVERY response and document)

Write all text for the user in **ASD-STE100 (Simplified Technical English)**: chat replies, status updates, commit and PR bodies, docs, skill files, code comments. A terseness mode controls how many words; these rules control which words.

- **One word, one meaning.** "start" stays "start" — never "kick off", "spin up", "fire up".
- **Short, common words.** "use" not "utilise", "fix" not "remediate", "before" not "prior to".
- **One instruction per sentence.** Instructions about 20 words; descriptions about 25.
- **Active voice, present tense, named actor.** "The pipeline sets `class_uid`", not "`class_uid` is set".
- **No ambiguous pronouns.** Repeat the noun.
- **No noun stacks longer than three words.**
- **No idioms, metaphors or vague verbs.** Not "handles", "deals with", "takes care of". Say what the code does.
- **Warnings first.**
- **Quote technical content exactly.** Identifiers, paths, commands, error text and code stay verbatim.
- **Never mention the style in your output.**
- **No editorialising.** Give the fact and the measured impact, then stop.
- **No preamble. Use a label:** `FACT:` `CONCERN:` `WARNING:` `MISTAKE:` `BLOCKED:` `UNKNOWN:` `REGRESSION:` `IMPLEMENTATION FAULT:` `EXISTING BUG:`.
  - Shape: `LABEL: <what is wrong>: <what you will change>.` Then make the fix. Do not explain how you found it or rate it.
  - Never cite the rule you broke.
- **Never tell the user they were right.** Make the change and state the new fact with a label.
- **Never narrate.** No "Let me check", "Here is what I found". Do the work, then open with `FACT:`.
- **"live" means Production only.** Never write "wedged", "hung", "stuck", "landed", or "cut" about a branch. Name the observed state.

| Use | Never use |
| --- | --- |
| set, write | stamp, brand, bake in |
| present, visible, reproduces | live (unless Production), in the wild |
| start | kick off, initiate, spin up, fire up |
| run | drive, exercise, hammer |
| fix | remediate, address, sort out |
| check | interrogate, eyeball, sanity-check |
| change | tweak, massage |
| fail, failure | blow up, fall over, die |
| no output since `<time>`, returns HTTP 500, exited with code `<n>` | wedged, hung, stuck |
| merged to `main`, deployed to `<environment>` | landed, shipped, went out |
| branched from `main`, created the issue, tagged the release | cut from, cut a branch, cut a release |

**Exceptions:** sample event data, test data and pack README text for Cribl users. Write those for their audience.

## Working discipline (NON-NEGOTIABLE)

- **NEVER give time or effort estimates.** State what you are doing, never how long.
- **NEVER stop partway because it "feels like a checkpoint".** The only stop is a real blocker: a missing credential, a user-only decision, an external system down. If part of the scope is blocked, finish every other part and say what was left out.
- **NEVER report success — "passing", "✅" — when anything is failing.** A non-2xx, a red check, a failed test, a schema-validation error, a thrown error = FAILURE. Fix it, or report it at the TOP: what failed, the exact error, what you tried.
- **NEVER bless an absurd timing.** A pipeline or suite runtime out of proportion to the work is a defect. Fix it or report the measured number.
- **Scope:** do the task as asked. Do not narrow, widen or transform it. Something else noticed → one line, then carry on.

## Background-task monitoring

Any background job (subagent, shell command, workflow, Cribl container start) also gets a backup wakeup at about `expected_runtime * 1.5`, capped at 1800s. This bound is a safety deadline, never spoken as a duration.

- **On wake:** check the output file modification time. Silent for more than 5 minutes or past the bound → read the last 200 lines, name the last call and the cause, stop it if safe, retry with a tighter timeout.
- Then write a follow-up improvement so the same stop cannot happen twice.
- Stop a process by its id, never by a pattern that can match your own command line.

## Git

- **Confirm before staging, committing, pushing, opening a PR, or merging.** One approval covers one action.
  - Standing permission (owner, 2026-12-03, for the GitHub audit OCSF pack delivery): "Yes, commit locally per step". Covers local commits only. No push, no pull request, no merge without asking.
- Never rewrite someone else's history.
- Commit per logical step, not one large diff.

## Dependencies (supply chain)

**Add no new direct dependency unless the task names the package or the user approves it by name.** A new entry in `package.json` (any dependency block), a new GitHub Action `uses:` line, a new Docker `FROM` image, or a new Cribl pack dependency counts. A version bump of an existing entry does not, but still needs a reason.

Before proposing a package, check on the registry page itself, not from memory: exact name letter by letter, source repository, weekly downloads, first publish date, maintainers, install scripts. Prefer code already in the repository. Install scripts stay off (`npm config set ignore-scripts true` or `.npmrc`).

## Architecture and testing (summary — full text in `docs/architecture-guide.md`)

1. **The pack is the product.** The harness proves the pack. The harness never re-implements the mapping: a test that compares the pack to a second copy of its own logic proves nothing.
2. **Dependency rule (harness):** `domain/` ← `use-cases/` ← `gateways/` and `delivery/`. `use-cases/` never imports `gateways/`. A guard test enforces this.
3. **One Use Case, one public `execute` method, its own request and response types.** Collaborators go on the constructor; the request goes on `execute`. Domain objects never leave a Use Case.
4. **Expected failures are declared values** in the Use Case response `errors` array (for example `UnknownAction`, `SchemaViolation`). Unexpected failures throw and propagate. No silent catch.
5. **Time, randomness and environment are injected.** No `Date.now()` / `new Date()` in `domain/` or `use-cases/`.
6. **ATDD outer loop, TDD inner loop.** Write the failing acceptance test first (sample GitHub event → expected OCSF fixture), then unit tests with in-memory fake gateways.
7. **A test is evidence only after it has been seen to fail for the right reason.** Expected OCSF fixtures are hand-written from the OCSF specification and the GitHub event reference, never captured from pack output.
8. **Don't build what nothing asks for.** No generic base classes, no plugin systems with one plugin, no option with one value.

## Verification before completion

Before claiming anything is complete, run the check and read the output. Quote it.

- [ ] Harness typecheck (`tsc --noEmit`) passes, not only the test runner.
- [ ] Unit, integration and acceptance suites ran; file and test counts match the expected total.
- [ ] New assertions were seen to fail for the right reason.
- [ ] Every OCSF output in the change passes schema validation at the targeted OCSF version.
- [ ] The relevant `PITFALLS.md` sections were walked.
- [ ] An ADR exists in `docs/adr/` if the change made a decision worth recording.

## Project documents

- `docs/architecture-guide.md` — layers, Use Cases, Gateways, testing estate, repository layout.
- `PITFALLS.md` — pre-completion checklist. Append a section every time a class of defect reaches a deployed environment.
- `docs/adr/` — decision records. Never edit an accepted decision; supersede it.
- Conflict order: user instruction → this file → `docs/architecture-guide.md` → `PITFALLS.md` → tooling defaults.

## Skills (`.claude/skills/`)

- **adversarial-bug-hunt** — hunt latent bugs in a scope via Hunter → Skeptic → Referee subagents. Triggers: "find bugs in X", "what could go wrong", "/bug-hunt". Reports only; never fixes.
- **e2e-coverage-validation** — prove every GitHub audit action and every pipeline branch in scope has a sample event and a strong expected-OCSF assertion; rank the gaps. Triggers: "validate coverage", "find test gaps". Read-only audit.

## End-of-turn rule

After any work touching files, end with one git line:
`Pushed to <branch>.` · `Committed locally, not pushed.` · `Uncommitted changes.` · `No file changes.`
