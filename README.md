# Widget-Infrastructure

Centralized data infrastructure, automated pipelines, and Scriptable widgets for iOS.

## Scope
Lunar Cycle, ISS Tracker, Celestial Radar, Tide Graph, S.H.I.E.L.D. Personnel and GitHub Operations HUDs.

## Architecture
GitHub Actions retrieves and validates public datasets; the data branch publishes last-known-good snapshots. Widgets retain local computation, GPS, caches and direct-source fallbacks. No scheduled workflows are enabled during initialization.

## Branches
- main: development and integration
- production: approved stable code; intended default branch
- data: generated public datasets

## Privacy
Never publish credentials, personal locations, device details or private preferences. Review redistribution rights before publishing third-party data or assets. Widget updates require explicit approval and rollback support.

## Roadmap
1. Repository initialization
2. Source diagnostics
3. Shared validation and publication pipelines
4. Operations HUD
5. Script update manager
6. Astronomy integration
7. S.H.I.E.L.D. database and HUD
8. Resilience testing

See [architecture](docs/ARCHITECTURE.md), [source retrieval issues and mitigation register](docs/SOURCE-RETRIEVAL-ISSUES.md), and [validation status](docs/VALIDATION.md). Existing widgets remain unchanged.

## Repository-driven widget preview
The first opt-in release bundle supports Dynamic Weather, Tactical Weather, Tide Graph and the shared refresh coordinator. See [the one-time launcher setup and update/rollback guide](docs/REPO-WIDGET-PILOT.md). MTA is not in scope. Existing installed widgets, production and data are not changed.
