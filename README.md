# Widget-Infrastructure

Centralized data infrastructure, automated pipelines, and Scriptable widgets for iOS.

## Scope
Lunar Cycle, ISS Tracker, Celestial Radar, Tide Graph, S.H.I.E.L.D. Personnel and GitHub Operations HUDs.

## Architecture
Preview 21 is local-first: Scriptable retrieves source data directly and shares validated on-device caches. GitHub hosts reviewed, pinned widget code, tests and optional diagnostics. The old public-data publisher is manual-only and is not a widget dependency.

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
The opt-in release bundle supports weather, tide, lunar, celestial, ISS and operations HUDs with the shared on-device refresh coordinator. See [the one-time launcher setup and update/rollback guide](docs/REPO-WIDGET-PILOT.md). MTA is not in scope. Updating a pinned preview remains explicit; historical data is retained.
