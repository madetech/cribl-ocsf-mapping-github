# GitHub Audit Log to OCSF

This pack maps GitHub Enterprise audit log events to [OCSF](https://schema.ocsf.io/1.10.0/) 1.10.0 events.

- **Input:** GitHub Enterprise Cloud or Enterprise Server audit log events, for example from audit log streaming to Amazon S3. The event can be parsed JSON fields, or a JSON string in `_raw`.
- **Output:** one OCSF event per GitHub event, in the Identity & Access Management category.
- **Tested with:** Cribl Stream 4.21.0. The pack uses only functions that exist in Cribl Stream 4.x.
- **Licence:** MIT.

## Install

**Cribl configuration in Git (recommended for a private code base).** Copy this directory into your configuration repository as `groups/<worker group>/default/github-audit-ocsf/` (or `default/github-audit-ocsf/` for a single instance), commit, and deploy. Keep your changes in `local/` and in the overrides lookup (see [Change the mapping](#change-the-mapping)), so an upstream update is a clean merge.

**Cribl UI.** Download `github-audit-ocsf-<version>.crbl` and `SHA256SUMS` from [GitHub Releases](https://github.com/madetech/cribl-ocsf-mapping-github/releases). Go to **Processing > Packs > Add Pack > Import from file** and select the `.crbl` file.

### Check the release file before you install it

Each release file is built and tested by the repository's `release` workflow, which signs a build provenance attestation for it.

```sh
sha256sum -c SHA256SUMS
gh attestation verify github-audit-ocsf-<version>.crbl --repo madetech/cribl-ocsf-mapping-github
```

The second command proves the file came from the `release` workflow in that repository, and shows the commit and tag the workflow built it from.

The build is reproducible: `npm run build:pack` in `harness/` at the release tag with Node.js 26 writes a file with the same SHA-256, on macOS or Linux.

## Send events to the pack

The pack has one route, `github_audit_ocsf`, which sends every event to the pipeline `github_audit_ocsf`. That pipeline decides which events are GitHub audit events. You can therefore put the pack in any of these places:

| Placement | Configuration | Notes |
|---|---|---|
| Route | **Routing > Data Routes**: add a route with a filter that selects your GitHub data (for example `__inputId=='s3:github_audit'`) and set **Pipeline** to `pack:github-audit-ocsf`. | Recommended. The route filter keeps unrelated data away from the pack. |
| Source pre-processing | On the source, set **Processing Settings > Pre-Processing > Pipeline** to `pack:github-audit-ocsf`. | Every event from that source goes through the pack. Non-GitHub events pass through unchanged by default. |
| Destination post-processing | On the destination, set **Post-Processing > Pipeline** to `pack:github-audit-ocsf`. | Use when one destination must always receive OCSF. |
| QuickConnect | Drag a connection from the source to the destination and select **Pack > github-audit-ocsf**. | |

An event is a GitHub audit event when `action` has the form `category.operation`, `@timestamp` or `created_at` is present, and at least one of `actor`, `org` or `business` is present. When the JSON is still in `_raw`, the pack parses it into an internal field first and changes the event only if it is a GitHub event, so other JSON data passes through unchanged.

## Variables

Set these in **Processing > Packs > github-audit-ocsf > Knowledge > Global Variables**. Your values are kept in the pack's `local/` directory.

| Variable | Default | Effect |
|---|---|---|
| `github_audit_ocsf_non_github_mode` | `'passthrough'` | `'passthrough'`: a non-GitHub event leaves the pack unchanged, with the internal field `__ocsf_mapped` set to `false`. `'drop'`: a non-GitHub event is dropped. Keep the quotes: Cribl reads a string variable as a JavaScript expression. |
| `github_audit_ocsf_include_raw_data` | `false` | `true`: the original GitHub event, serialised as JSON, goes in the OCSF `raw_data` attribute. |

Downstream routes can use `__ocsf_mapped` to find events the pack did not map, for example `__ocsf_mapped === false`.

## Mapping

The lookup `github_audit_ocsf_actions.csv` maps every category in the GitHub Enterprise Cloud and Enterprise Server 3.23 audit log references (182 categories, 1,163 actions) to one class:

| OCSF class | `class_uid` | Pipeline | Examples |
|---|---|---|---|
| Authentication | 3002 | `github_audit_ocsf_authentication` | `business.sso_response`, `org.sso_response`, `user.login`, `user.failed_login` (status Failure), `business.revoke_sso_session` (Logoff) |
| Entity Management | 3004 | `github_audit_ocsf_entity_management` | Repositories, settings, policies, webhooks, apps, secrets, rulesets, billing. Any action with no lookup row. |
| User Access Management | 3005 | `github_audit_ocsf_user_access` | `repo.add_member`, `org.update_member`, `business.add_admin`, `organization_role.assign`, `personal_access_token.access_granted`, `org.block_user` |
| Group Management | 3006 | `github_audit_ocsf_group_management` | `team.add_member`, `enterprise_team.*`, `external_group.*`, `org.add_member`, `business.remove_member` |
| User Management | 3007 | `github_audit_ocsf_user_management` | `public_key.create`, `two_factor_authentication.add_factor`, `user.change_password`, `personal_access_token.create`, `external_identity.provision` |
| Role Management | 3008 | `github_audit_ocsf_role_management` | `organization_role.create`, `enterprise_role.update`, `role.destroy` |

`activity_id` comes from the lookup. When the lookup row leaves it empty, the class pipeline uses GitHub's `operation_type` (each pipeline's leading comment lists its table). An `activity_id` of `99` (Other) has `activity_name` set to the GitHub `operation_type`, and `type_name` ends in `Other`, as OCSF defines it.

When a class pipeline cannot fill a required attribute, it hands the event to Entity Management, so every output event is valid OCSF. Examples: a Group Management event with no team, organization or enterprise; a User Access Management event with no target `user` (the actor granted the access and did not receive it); a User Management event with no `user` outside the self-service categories (`public_key`, `personal_access_token`, `oauth_access`, `two_factor_authentication`, `user_email`). An override `class_uid` that is not one of the six classes also maps to Entity Management.

### Attributes every event has

| OCSF | GitHub source |
|---|---|
| `time` | `@timestamp`, else `created_at` (epoch milliseconds) |
| `metadata.uid` | `_document_id`. GitHub delivers streamed events at least once; use `metadata.uid` to remove duplicates downstream. |
| `metadata.event_code` | `action` |
| `metadata.correlation_uid` | `request_id` |
| `metadata.tenant_uid` | `business_id` |
| `metadata.product` | `GitHub Audit Log`, vendor `GitHub` |
| `actor.user` | `actor`, `actor_id`; `type_id` 4 (Service) for bots and agents |
| `actor.app_uid` | `oauth_application_id` |
| `src_endpoint` | `actor_ip` and `actor_location.country_code`, only when GitHub sends `actor_ip` (IP disclosure must be on). Without `actor_ip`, `actor_location` stays in `unmapped`. |
| `http_request.user_agent` | `user_agent` |
| `observables` | the actor name (User Name) and `actor_ip` (IP Address) |
| `severity_id` | `1` (Informational), unless the lookup row sets it |
| `status_id` | `1` (Success); `2` (Failure) for failed authentication actions |
| `unmapped` | every GitHub field that no OCSF attribute holds |

Cribl and source fields (`host`, `source`, `sourcetype`, `index`, `cribl_*`) are not changed. `_time` is set from `time`. `_raw` is removed.

## Change the mapping

Do not edit `github_audit_ocsf_actions.csv`: an update of the pack replaces it. Add rows to `github_audit_ocsf_actions_overrides.csv` instead. It has the same columns, and the pack ships it with a header only.

| Column | Meaning |
|---|---|
| `key` | An exact action (`org.add_member`) or a category ending in `.*` (`repo.*`) |
| `class_uid` | One of 3002, 3004, 3005, 3006, 3007, 3008 |
| `activity_id` | The class activity. Empty means "from `operation_type`". |
| `severity_id` | Empty means `1` (Informational) |
| `entity_type` | Entity Management only: the object type for `entity.type`. `entity.name` comes from the GitHub `name` field when present, else from the most specific GitHub object; `entity.uid` from `<category>_id` when present. |

The pack resolves each event in this order and stops at the first match: your override for the exact action, your override for the category, the pack row for the exact action, the pack row for the category. No match means Entity Management.

Example: raise the severity of repository deletion.

```
key,class_uid,activity_id,severity_id,entity_type
repo.destroy,3004,4,3,
```

## Upgrade

Measured on Cribl Stream 4.21.0:

- **Upgrade through the Cribl UI or API** (`PATCH /api/v1/packs/github-audit-ocsf`): variables you set in the pack are kept. **Both lookup files are replaced**, including your overrides. Export `github_audit_ocsf_actions_overrides.csv` before you upgrade, and put it back after.
- **Import with Overwrite:** variables and lookups are both reset to the pack's defaults.
- **Configuration in Git:** take the new version of every file except `github_audit_ocsf_actions_overrides.csv` and your `local/` directory. The pack never ships rows in the overrides file, so your copy always wins the merge.

## Known limits

- The pack does not remove duplicates. Use `metadata.uid`.
- `src_endpoint` is present only when the GitHub audit log includes IP addresses.
- The mapping covers the actions in the GitHub reference at the pinned revision. A new GitHub category maps to Entity Management until a lookup row exists.
- Every event is Informational unless a lookup row sets `severity_id`. GitHub does not send a severity.

## Source and tests

The pack is tested by a harness that runs every sample in `data/samples/` and one synthetic event for each of the 1,163 catalogue actions through this pack in Cribl Stream 4.21.0, then validates every output against the OCSF 1.10.0 schema. See the repository README.
