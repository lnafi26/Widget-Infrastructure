# GitHub Operations HUD — Preview 12

Install reviewed preview-12 through the unchanged repository launcher. Add a medium Scriptable widget using the launcher and parameter `github-operations`; small is supported. App preview shows the medium view and then a detailed status report. Tap the widget to open GitHub Actions; workflow rows link to the latest run when supported. Release version is injected from the verified bundle's build metadata.

## Reference review

- [Roninjc/scriptable — Servers healthz](https://github.com/Roninjc/scriptable/blob/main/widgets/Servers%20healthz.js), MIT repo metadata: reviewed source uses parallel short-timeout health requests. Adopted independent bounded checks, not copied source. No notifications or external server list.
- [Upptime](https://github.com/upptime/upptime/blob/master/.github/workflows/uptime.yml), MIT code: reviewed scheduled workflow and license; uses a GitHub-backed status pipeline. Our existing publisher already provides this pattern. No additional Actions workflow, secrets or external probing. No Upptime historical data reused.
- [mquinnv/ops-hud](https://github.com/mquinnv/ops-hud/blob/main/src/providers/github-map.ts), MIT license: reviewed typed mapping of GitHub status and conclusion. Adopted normalized status concept, not copied source or terminal dependencies.
- [GitHub REST docs](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-workflow) support public unauthenticated read-only queries; per-workflow queries prevent frequent scheduled runs from hiding CI, and branch scope is production for the live publisher only (CI/diagnostics show the latest execution on any branch).

## Data model and behavior
- Three independent latest workflow checks, 15-minute desired interval, one-hour failure cooldown. Each persists its last good record separately in existing two-slot device cache. The public data feed uses the same shared cache as the other widgets. No extra NASA/NOAA/CelesTrak requests. No token, GPS lookup or personal-data upload.
- Provider execution and actual data age are independent. A healthy publisher run does not mean all providers supplied fresh data. Normal scheduled cooldown is not failure. Recalculate Moon age against one hour, ISS against six hours, station metadata against 30 days, matching publisher. A stale publication is degraded independently of source age. Device ISS usability can remain valid longer than provider health.
- Local observations: GPS, weather, NWS, compact tide view, Moon image, ISS cache. Read only; no foreground or background refresh of private widgets triggered by this HUD. Local stale/missing is not an upstream outage.
- Status labels and age are explicitly distinguished from unobserved/expired records. The live workflow is overdue if its latest observed run has not updated in two hours; CI and diagnostics are manual/PR workflows and do not use that schedule threshold.
- Preview 12 adds a new entry without changing the five approved renderers or existing production schedule. The medium layout and in-app detail report are unverified on real iPhone; mock render and synthetic failure tests are included. No private repository monitoring or automated incident creation in this version.
