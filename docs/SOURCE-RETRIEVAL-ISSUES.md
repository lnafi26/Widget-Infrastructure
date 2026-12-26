# Source retrieval issues and mitigation register

Updated 2026-12-26 UTC. Development only; no schedules, device changes, release, or third-party redistribution authorized.

## Latest evidence

[Source diagnostics run 51883022201](https://github.com/lnafi26/Widget-Infrastructure/actions/runs/51883022201) (main commit 9fddff9): 34/34 format probes passed, four astronomy metadata previews succeeded. [CI run 51883022161](https://github.com/lnafi26/Widget-Infrastructure/actions/runs/51883022161) succeeded. Format success is not proof of accurate values, coverage, redistribution rights, or on-device functionality.

| ID | Priority | Source / observed gap | Mitigation and acceptance gate |
|---|---|---|---|
| SRC-01 | P0 | ISS: valid TLE/checksum, epoch 9.46h old, preview marked fresh despite 6h max age | Separate source epoch from fetch time; label stale/invalid separately from successful transport. Keep the last usable orbit, never imply live precision. Test fresh, stale, future and expired epochs; validate SGP4 against reference positions before device integration. |
| SRC-02 | P1 | NASA lunar: 2026 hourly frames succeeded, 2027 mapping not exercised by December live run; year directory hardcoded | Official 2027 North Up series ID 5691 exists. Preflight first/last frames, leap-year UTC math and year rollover; maintain a verified year registry, use cached image only with its timestamp, otherwise local phase drawing. Check image decoding and exact dimensions rather than just markers. |
| SRC-03 | P1 | CelesTrak: legacy TLE works for ISS (25544), but not new six-digit IDs; upstream usage limits | Evaluate CSV/OMM adapter while retaining TLE compatibility for ISS. Coordinate per-host requests, avoid fetching same data repeatedly, minimum two-hour GP update interval; stop requests for at least 15 minutes on service overload per provider policy. No automatic retry storm or proxy circumvention. |
| SRC-04 | P1 | Celestial: 5,044 stars and 89 constellation features validated; D3 master URLs mutable; CDN JS only checked for plausible text | Pin reviewed revisions and hashes, verify dataset licenses/attribution separately from library licenses, validate coordinates and magnitudes. Run astronomy-engine and satellite.js numerical reference tests in CI. Fall back to local approved copy and mark missing data if no valid copy. |
| SRC-05 | P1 | NOAA: 3,502 prediction stations and 12 ordered high/low events from Battery test station; only one station and time range verified | Select eligible nearby station locally, preserve station ID/datum/units/UTC and coverage interval; cache by station + date + datum and show correct coverage or unavailable. Test coastal/subordinate/no station cases and daylight-saving transitions. Never upload user coordinates or chosen station. Predictions are not observations. |
| SRC-06 | P0 | Marvel Database: 8/8 resolved page revisions and portrait metadata; simple labels found reality on 8/8, status on 1/8, no real-name field | Maintain explicit entity crosswalk (page IDs, reality, canonical title, aliases). Compare structured infobox/template parsing with revision-specific MediaWiki action=parse output; map only explicitly supported identity/life/operational state, unknown on ambiguity. Portrait metadata is not a valid image or permission to redistribute it. |
| SRC-07 | P0 | VS Battles: 8/8 linked tier labels now detected; equipment, time/version and conditional qualifiers still mixed in free text | Use explicit canonical titles/aliases and revision IDs; parse tier groups alongside corresponding Key labels, preserve uncertainty and equipment constraints; do not choose strongest tier, combine versions or present community ratings as Marvel canon. Verify each of eight identities and key-to-tier correspondence before publication. |
| SRC-08 | P2 | EDITH: first 100 sample rows expose only text; not structured character records | Inspect dataset card, license, features, splits, provenance and truncation; discovery only until deterministic entity matching and permission established. Do not publish corpus or treat model extraction as verified. |
| SRC-09 | P2 | MCUAPI: paginated API shape data/total/page/limit/_links; snapshot 377 records, coverage/schema not verified and master URL mutable | Inspect schema and pagination, bound traversal, pin commit if using snapshot; match identities/reality against crosswalk, treat conflicting fields as unknown, verify coverage and terms. Secondary candidate only. |
| SRC-10 | P2 | FanArchive: HTML landing page accessible; no verified stable API, coverage or terms | Investigate documented access and version metadata; do not assume HTML success means usable profile catalog or bypass restrictions. Defer unless it proves a reliable, permitted fallback. |
| SRC-11 | P0 | Shared retrieval: HTTPS/size/time limits, no retry classification, persistent last-good remote publication not implemented | Add bounded source-specific backoff, conditional requests where supported, failure classification (transport, auth, throttle, missing, malformed, semantic, stale), host cooldown/circuit breaker, and per-source cache. Never retry permanent failures; respect Retry-After and upstream policy. Stage validated data atomically and preserve previous success on partial failures. |
| SRC-12 | P0 | Diagnostics previously included raw wiki tier snippets; rights and source-specific terms not verified | Store only field presence and structural counts in diagnostic output; no raw content or third-party portrait publishing. Record provenance and per-item terms in THIRD_PARTY_NOTICES before any publication, including derived metadata where applicable. |

## Source hierarchy and next implementation batch

- Astronomy: official primary data first, verified local cache second; degrade explicitly rather than silently substituting mismatched sources. Static catalogs should be versioned rather than polled frequently.
- Personnel: Marvel Database identity/status evidence and VS Battles community tier evidence are separate fields; MCUAPI may supplement verified matching identity metadata, EDITH/FanArchive remain discovery-only. Unknown is a valid value.
- Distinguish transport success, content validity, source data age, accepted snapshot age, and publication status. A green workflow can contain stale/failed inputs.
- Test synthetic failures without contacting upstream (timeouts, 429 + Retry-After, 503, 404, malformed/truncated JSON, invalid checksums, redirects, stale epoch, conflicting character variants). Add live checks only within each provider's policy.
- Before promotion: verified source-specific schema and fixtures, rights review, source-age health, rollback/last-good test, phone-side rendering and offline tests. Continue on main until review.

## Research references

- NASA SVS annual series and 2027: https://svs.gsfc.nasa.gov/gallery/moonphase/ and https://svs.gsfc.nasa.gov/5691
- CelesTrak usage policy and current GP formats: https://celestrak.org/usage-policy.php and https://celestrak.org/NORAD/elements/
- NOAA retrieval and metadata APIs: https://api.tidesandcurrents.noaa.gov/api/prod/ and https://api.tidesandcurrents.noaa.gov/mdapi/dev/
- MediaWiki revision-specific parse API: https://www.mediawiki.org/wiki/API:Parsing_wikitext
- Hugging Face sample rows and truncation: https://huggingface.co/docs/dataset-viewer/first_rows

No source policy or license clearance is implied by this research.

## Resilience batch (development)

- SRC-01/11: per-run bounded retrieval, classified failures, retry/backoff for transient HTTP/transport errors, host serialization, cooldown, and in-memory exact-URL caching. CelesTrak no immediate retry; one fetch per run, 15-minute in-process cooldown on transient failure. This is not a persistent cross-run rate limit or conditional-request cache; avoid frequent workflow dispatches.
- SRC-01/11: astronomy preview consumes successful diagnostic metadata without a second network request, preserves local checksum-verified snapshots across failed refreshes and rejects regressing epochs. Content-addressed metadata files avoid replacing the previous snapshot before manifest update. GitHub runners are ephemeral, so durable last-good publication and inter-run rate control remain gated.
- SRC-02: extracted UTC frame registry; 2027 first and last frames included in live diagnostic checks, leap year and rollover logic tested offline. JPEG dimensions checked at SOF header, not full image decoding.
- SRC-06/07: explicit eight-person crosswalk, strict title matching, conservative tier/Key grouping that preserves conditional markup internally; output contains only structure counts and state. Matching counts are candidate alignment, not proof of semantic mapping. Marvel infobox extraction and approved persistent personnel data are still pending.
- Operations HUD: independent read-only data-health status, unavailable on missing publication, cached reports age based on source timestamp. Device rendering and authenticated/private-repo access have not been tested. No raw source content, portraits, schedules or remote dataset publication enabled.

### NASA migration discovered in live regression
Full run [51884039955](https://github.com/lnafi26/Widget-Infrastructure/actions/runs/51884039955) returned 30/36 successful probes: all six NASA image probes were blocked by the new cross-host redirect restriction. The previously successful report recorded actual redirects to assets.science.nasa.gov for both lunar frames and Blue Marble. NASA officially announced the SVS migration to science.nasa.gov on December 16, 2026 (https://svs.gsfc.nasa.gov/help/). Permit only the explicit NASA host transition over HTTPS, rather than arbitrary cross-host redirects. A focused NASA PR check tests this correction; full live runs are manual to avoid repeated CelesTrak/wiki queries on each commit. Offline CI still runs on PRs. Full previous run also confirmed 8/8 exact VS Battles identities; four profiles have matching tier/key group counts (candidate alignment only), four are single unkeyed groups.

### NASA 2027 asset-path correction (December 25, 2026 local)

- SRC-02: the official [Dial-A-Moon viewer](https://science.nasa.gov/specials/apps/dial-a-moon/) was inspected at 2027-01-01 00:00 UTC and 2027-12-31 23:00 UTC. Both actual image elements finished loading at 730×730; NASA displayed the requested timestamps. The migrated path is `https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a005600/a005691/frames/730x730_1x1_30p.jpg/_jcr_content/items/moon.NNNN.jpg`, with frames 0001 and 8760 respectively. The old path returned 404; this was not evidence that the 2027 imagery was missing.
- Updated the year-specific resolver to use the observed asset root and suffix for 2027. Retain the previously successful 2026 legacy path; never guess 2028 or substitute a previous year. Regression cases cover exact paths, UTC rollover, fractional hours, offsets and leap-year numbering. CI should verify all six NASA image probes; do not interpret browser success as a verified CI run.
- Official viewer also exposes annual metadata at `https://science.nasa.gov/specials/apps/dial-a-moon/jsons/years/mooninfo_2027.json`. This is a candidate for independent validation of timestamp, illumination and age; schema/coverage and download permissions still need review before central integration. The widget can use local calculation when imagery is unavailable, not an incorrect-year frame.
- No new MTA migration: the user uses official MTA widgets. Focus on NASA and astronomy reliability.

### Preview 9 device refresh
- SRC-01: normalize TLE epochs to integer milliseconds to agree with the Python publisher; accept legacy fractional values within one millisecond. Keep the six-hour provider health warning distinct from the maximum 48-hour usable estimate window.
- SRC-05: latest public snapshot still contains no station catalog (cooldown); expanded NOAA fetch limit is deployed, but the next eligible successful fetch is not yet verified. Preserve valid station-specific device records.
- SRC-11: targeted pre-render coordination, persistent per-key advisory claims and retry deadlines, last-good data preservation, and a bounded request budget remove the mandatory Shortcut. Actual iOS execution timing remains outside GitHub's control. Test concurrent refresh, failure recovery and source isolation locally before promotion.

### Preview 10 recovery follow-up
- Public snapshot at 04:40 UTC: NOAA station catalog absent; current-hour NASA image present. A manual phone refresh cannot create a missing upstream catalog. Added original validated local catalog migration, independently rate-limited in-app NOAA catalog recovery, and current-frame NASA fallback if the scheduled feed lags or fails decoding. No new MTA work.

### Preview 11 handset evidence
- Phone reports tide data fresh but Home Screen rendering differs from app preview; public repository missing/cooldown and lunar cooldown. Public feed JPEG independently decoded in full (730×730), so its image payload was not corrupt. Added compact local tide display record, hour-scoped lunar retry, original 256×256 cache sizing, alternate public read endpoint and persistent error classification. Specific device-side transport/decode failure still needs a new device status report.

### Dec 26 refresh audit
Observed a nearly seven-hour gap between live data runs. Next scheduled success contained NOAA and NASA records; ISS returned a valid but older epoch. Phone refresh suppression was compounded by the 30-minute GPS cutoff, lack of automatic alternate feed endpoint in ordinary widgets, and renderer dependency on scheduled ISS publication. Preview 14 adds bounded recovery and truthful saved-location indicators. The schedule adds a second hourly opportunity, preserving provider-specific attempt clocks. Actual handset wakeups remain unverified.
