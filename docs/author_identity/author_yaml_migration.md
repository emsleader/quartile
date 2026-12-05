# author.yaml and the author profile (STO-05)

Two local files describe the author. Neither replaces the other, and nothing moves or rewrites `author.yaml`.

| File | Read by | Holds |
|---|---|---|
| `$QUARTILE_HOME/author.yaml` (or `QUARTILE_AUTHOR_PROFILE`) | `ethics_check` (dual-role check), `committee_review` (ethics role), `file_check` (blinding) | name, affiliations, business interests and their sectors |
| `$QUARTILE_HOME/author/<author_id>/` | the `author_*`, `revision_*`, `academic_revision` and calibration tools | the versioned writing profile, overrides, learning observations, revisions |

## Importing the business details into the profile

```
author_profile_import { "author_id": "<your id>", "from_author_yaml": true }
```

Each affiliation and business interest becomes a **private, provisional** `confirmed_biography` entry. Private entries are never returned for manuscript work, and an edit that brings one into a manuscript is rejected (PRV-03). Confirm each entry with `author_profile_update` (action `approve`, `confirmed_by_author: true`), or disable it. `author.yaml` is read only and keeps serving the ethics and blinding checks.

Keep both files out of any repository. The pre-commit privacy hook blocks known private identifiers listed in `.git/info/privacy-identifiers` or `$QUARTILE_HOME/privacy-identifiers.txt`.
