# Validation status

Source diagnostics [run 51883476745](https://github.com/lnafi26/Widget-Infrastructure/actions/runs/51883476745): 34/34 format probes passed; four astronomy metadata previews staged successfully. ISS fetch succeeded but source epoch was 9.53 hours old and correctly classified stale against the provisional 6-hour threshold. All eight VS Battles tier labels detected without logging raw wiki excerpts. Marvel page revisions and portrait metadata are accessible; version-specific tier mapping, life and operational status extraction remain incomplete. CI run 51883476677 succeeded, with seven Python unit tests independently verified. This is not license approval or proof of on-device functionality. See [source retrieval register](SOURCE-RETRIEVAL-ISSUES.md) for remaining issues.

The Operations HUD and Sync Manager are development previews. The SHIELD preview uses eight resolved identity titles and explicit unknown fields. No external portraits, wiki text, or datasets are redistributed. No scripts are automatically installed or executed.

Production and data remain unchanged until review. Existing standalone astronomy scripts remain the fallback. No scheduled workflows or remote publication enabled.

## Resilience and NASA migration batch

- [CI run 51884253844](https://github.com/lnafi26/Widget-Infrastructure/actions/runs/51884253844): passed; 23 Python tests independently passed, including retry/cooldown, redirect allowlisting, content-size limits, last-good metadata recovery, epoch regression, lunar year boundaries and ambiguous tier grouping.
- [Full diagnostics 51884039955](https://github.com/lnafi26/Widget-Infrastructure/actions/runs/51884039955): 30/36 probes passed before NASA redirect allowlist correction. All eight VS Battles titles matched; four candidate keyed alignments and four single-unkeyed profiles. No actual rating values or source prose published. Four astronomy preview datasets staged, ISS marked stale.
- [Focused NASA diagnostics 51884253824](https://github.com/lnafi26/Widget-Infrastructure/actions/runs/51884253824): 4/6 passed following the narrow NASA allowlist update. The 2026 reference/current/next-day frames and Blue Marble were restored; both provisional 2027 first/last hourly URLs returned HTTP 404. NASA's official 2027 article exists, but the migrated hourly asset path must still be verified from the new Dial-A-Moon service. Do not mark the 2027 registry entry operational or substitute an incorrect-year image.
- Full live diagnostics now manual, focused NASA gate on relevant PRs, offline CI remains automatic. No future schedules or public dataset writes enabled. Local last-known-good recovery is tested; cross-run persistent storage and rate limiting remain unimplemented.

## NASA 2027 boundary verification

NASA Dial-A-Moon displayed and decoded both the first and last 2027 hourly images at 730×730 pixels using the migrated asset host and JCR item path. The resolver now uses that path for 2027. This supersedes the earlier provisional URL failure; focused CI confirmation subsequently passed. No images mirrored or released.

- [Focused NASA diagnostics 51886620706](https://github.com/lnafi26/Widget-Infrastructure/actions/runs/51886620706), commit `81f83339e14abb44be04658433c27a05d5abef50`: **6/6** format checks passed, including both 2027 boundaries, current/next-day 2026 frames, reference 2026 frame and Blue Marble (1024×512). [CI 51886620709](https://github.com/lnafi26/Widget-Infrastructure/actions/runs/51886620709) succeeded; 23 Python tests passed. Browser-confirmed 2027 boundary pixels decoded, while the CI image validation remains header/marker based. Device integration, annual metadata validation and 2028 discovery remain open.
