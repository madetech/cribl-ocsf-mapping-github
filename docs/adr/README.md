# Architectural decision records

Process from [DecentWebArchitecture `20-decision-records`](https://github.com/paulmorrishill/DecentWebArchitecture/blob/main/docs/20-decision-records.md).

## 1. What an ADR is for

An ADR is a short, dated note capturing **why** a structural choice was made, so a future
reader can re-evaluate it without re-deriving the context.

ADRs are not documentation. Documentation describes how the system **is**; an ADR
describes how the system **came to be that way** and what was traded to get there. If the
answer to "why is it like this?" requires reading commits, chat history, or somebody's
memory, write an ADR.

---

## 2. When to write one

Write one when **any** of these is true:

- The choice is hard to reverse — a data shape, a public contract, an infrastructure
  topology, a security boundary.
- The choice is non-obvious to a reader who only sees the final code, because the
  rejected alternative would also look reasonable.
- The same choice will be re-litigated in review unless the reasoning is written down.
- The constraint comes from outside the codebase — a legal requirement, a cost ceiling, a
  vendor limit, a lesson from an incident.

Do **not** write one for routine implementation, a behaviour-preserving refactor, or a
task note. Trivial choices belong in commit messages.

---

## 3. Process

1. Copy the template to `NNNN-short-kebab-title.md`. `NNNN` is the next zero-padded
   sequence number. **Never reuse a number.**
2. Fill it in. One screen is the target; two is the maximum.
3. Open the pull request that implements or revises the decision **with the ADR in it**.
   An ADR landing weeks after the code is half a record.
4. The reviewer treats the ADR as the load-bearing artifact. If the ADR is wrong or
   missing context, the review pauses on the ADR.

### 3.1 Status lifecycle

- **Proposed** — open for discussion. Code may exist but is not merged.
- **Accepted** — merged. In effect.
- **Superseded by NNNN** — replaced. Keep the file, add the link. Do not delete history.
- **Deprecated** — no longer the chosen path, not yet replaced. Note why.

**Editing an accepted ADR's decision is forbidden.** To change direction, write a new one
that supersedes it. Editing for typos, broken links, or clarity is fine — add a notes
section if the edit changes meaning.

### 3.2 Numbering, and the collision that keeps happening

Numbers are global, monotonic, and zero-padded to four digits.

**Check the number against every pushed branch, not only the default branch and not only
open pull requests.** A number free on the integration branch is not free if a pushed
branch has already claimed it — and that branch may have no pull request at all, so a
loop over open pull requests misses exactly the collision it exists to catch.

```
git fetch -q origin '+refs/heads/*:refs/remotes/origin/*'
for ref in $(git ls-remote --heads origin | awk '{print $2}' | sed 's#refs/heads/#origin/#'); do
  git ls-tree -r --name-only "$ref" -- docs/adr/
done | sort -u
```

**A commit message is not evidence of what a commit contains — read the tree.** A branch
that was renumbered keeps its original message, and citing that message reports a
collision that does not exist. Quote the file list, never the subject line.

### 3.3 The index is append-only

New rows go to the **end** of the index table, regardless of date. A merge conflict there
is therefore always "keep both rows", never "merge them".

More generally, for any append-only region — an index table, a registry array, the end of
a test file — **resolve the conflict by reconstruction:** discard the markers and
re-append both sides' additions in order. Editing between the markers to "reconcile" them
splices two independent additions into one broken thing.

---

## 4. The index

New rows go at the end.

| # | Title | Status | Date |
|---|-------|--------|------|
| [0001](0001-harness-uses-layered-architecture.md) | The harness uses a layered architecture with one dependency direction | Accepted | 2026-12-03 |
| [0002](0002-harness-tests-the-real-pack-against-an-independent-oracle.md) | The harness tests the real pack against an independent oracle | Accepted | 2026-12-03 |
| [0003](0003-ocsf-version-and-class-set.md) | The pack targets OCSF 1.10.0 with six IAM classes | Accepted | 2026-12-03 |
| [0004](0004-pack-structure.md) | The pack chains one entry pipeline to one pipeline per OCSF class | Accepted | 2026-12-03 |
| [0005](0005-harness-runs-pack-through-cribl-preview.md) | The harness runs the pack through the Cribl preview API | Accepted | 2026-12-03 |
| [0006](0006-ocsf-validator-in-harness.md) | The harness validates OCSF with its own validator built from the schema files | Accepted | 2026-12-03 |
| [0007](0007-release-a-reproducible-crbl-with-provenance.md) | Release a reproducible `.crbl` file with build provenance | Accepted | 2026-12-03 |
