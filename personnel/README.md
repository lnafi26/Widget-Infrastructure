# Multiversal Intelligence HUD — main preview 3

The original four dossiers retain the Preview 6 medium-widget layout (portrait and power tier frames, dividers, aliases). Agency headers describe fictional archive perspectives, not membership. Affiliation(s) is a separate field. The catalog distinguishes official editorial facts, publisher-hosted images and community power ratings. No third-party images are committed; Scriptable loads allowlisted HTTPS media on demand with redirects refused and device-local caching. The source owner retains all rights; remote links can disappear. No generated insignia or portrait.

## Provenance reviewed 2026-12-26
- MCU Sentry: Disney's Thunderbolts interview (aliases, attributed strength claim and Void), Disney+ cast guide (New Avengers), and studio-approved John Staub concept art.
- DCU Superman (2025): DC film page, solar and journalism articles, and distributor's promotional still. No comics strength values imported.
- The Boys TV Homelander: Amazon's cast guide (Seven leader, flight, strength, heat vision and show still).
- Invincible TV Mark Grayson: Prime Video recap (Viltrumite inheritance, fights, GDA director Cecil and conflict, blue suit still). No comic scaling imported.

Exact URLs and character-level notes are in catalog.json. The original four direct VS Battles profile candidates were inaccessible; direct ratings remain null. Preview 3 adds source-labeled secondary estimates, described below. Forum discussion is not an authoritative profile revision. Agency image evidence and any crop geometry are stored separately from character lore; see Main preview 2 below. 

## Run
Use scriptable/Multiversal-Intelligence-HUD.js as a large Scriptable widget (medium remains supported), optionally set its parameter to one catalog character ID; otherwise rotates on balanced shuffled three-hour slots when iOS refreshes it. The dedicated Personnel-Repo-Launcher.js supports explicitly approved commit:manifest SHA-256 tokens; no executable code is fetched during rendering. Catalog refresh is requested every 24 hours and image retries are throttled. iOS controls actual widget refresh. Main preview only; unrelated widgets and production are not touched.

## Validate
python3 -m unittest discover -s tests -p 'test_personnel_catalog.py'
python3 -m tools.personnel_catalog
Optional --probe uses the existing wiki parser and fetch client; no automatic promotion of results into verified fields. 

## Main preview 2: source hierarchy and native layout
The authoritative lore profiles are the MCU Wiki (not Marvel comics database), DC Database, The Boys Wiki and Invincible Wiki; VS Battles is exclusively for power ratings. Each dossier has an exact intended profile and explicit review status. Direct wiki requests were blocked during this review, so current official summaries are labeled LORE PENDING in the HUD. No wiki claim or tier has been promoted. Disney+'s Doomsday cast guide names Sentry with the New Avengers. The Sentry portrait is John Staub's studio-approved gold-suit concept art, as published by Cosmic Book News, not a film photograph or generated artwork. The exact media URL is separately allowlisted. Three agency media sources are visually verified: a production-used S.H.I.E.L.D. patch (Propstore lot 229), James Gunn's DCU A.R.G.U.S. set photo (The Direct reproduction), and the GDA promotional emblem from Invincible HQ (Those Beyond / Skybound partnership FAQ). The first two are cropped from authentic photos, not isolated vector assets. FBSA remains pending; the direct Prime Video still and licensed patch image endpoints were inaccessible. All media URLs are explicitly allowlisted; there are no generated replacements.

The two dividers now use positive-width raster images instead of empty stacks. Portraits are center/focal-point cropped to fill the inner frame; sources are not overwritten. Main preview 2 uses a fresh local cache namespace. Native iPhone rendering must be confirmed.

Use `python3 -m tools.personnel_catalog --probe --character sentry-mcu` for a bounded source review. If a legitimate MediaWiki API response was saved locally, use `python3 -m tools.personnel_catalog --review-file /path/to/response.json --character sentry-mcu --role power` (or lore). The tool checks exact title and revision, reports structural field presence and unambiguous tier-code candidates, never automatically publishes or exports raw wiki text. A human must verify response origin, continuity, tier key, and source revision before publishing. Run `node tests/test_personnel_render.cjs` for layout smoke cases and manifest integrity.

## Main preview 3: large dossier and discovery

The app previews a large widget by default; medium remains available on the Home Screen. Large uses full-width identity and continuity, mirrored 104 × 112 point portrait/tier frames, three dividers, larger wrapping affiliation/capability text, first appearance when sourced, and attack potency, speed and durability when reviewed. Footer distinguishes official editorial coverage from reviewed wiki data. The title, affiliation, capabilities and alias rows are source-backed; agency is the archive perspective, not the subject's affiliation.

The 11 records include the original four plus Ghost, Yelena Belova, Red Guardian, Starlight, A-Train, Kimiko, and Omni-Man. Disney+ cast guide (Marvel Studios stills), Prime Video cast guide (show stills), and Prime Video series recap (Omni-Man still) supply the new facts and portraits. Portraits use a focused crop; the media bytes are not stored in the repo. No new DCU portraits could be verified, so additional DCU candidates are review-only. The FBSA badge remains unavailable.

Power: Powerscale's FAQ says the site mirrors VS Battles data (https://powerscale.online/faq.html); mirror revision is not guaranteed current. The three separately labeled secondary tiers are Homelander (Modern V, High 8-C), Invincible (Season 3, High 6-A) and Omni-Man (TV profile, High 6-A). Direct VS Battles fields remain null; each fallback includes a source URL, form, retrieval date and compact stats. No comic/other-continuity profile is substituted.

Rotation shuffles a stable agency order, then independently shuffles each agency's roster; no repeats inside that roster's bag, with adjacent-bag repeats prevented for rosters larger than one. Agencies get equal slots, so smaller rosters inevitably repeat before larger rosters exhaust; changes in catalog membership may change the current slot. Actual redraw still depends on iOS. Explicit character parameters bypass rotation.

Discovery uses sources.json and tools/personnel_discover.py. Run:
- `python3 -m tools.personnel_discover --live` (network needed; nonzero on partial failure, prints per-source errors).
- `python3 -m tools.personnel_discover --mcu-file /path/to/characters.json --tvmaze-file 62998 /path/to/genv.json` for saved source snapshots.
- `python3 -m unittest discover -s tests -p 'test_personnel*.py'` and `node tests/test_personnel_render.cjs`.

MCUAPI's pinned community snapshot had 377 rows, 312 tagged MCU, of which 254 were explicit Earth-616 non-variants. Do not automatically import other movie universes, uncertain designations, descriptions or TMDB portraits. TVmaze has free cast metadata for The Boys (15299), Gen V (62998) and Invincible (37196); exact show/date/type/channel checks are required; TVmaze data is CC BY-SA and attributed in reports. TVmaze adapter tested with fixtures, live network responses not verified here. Four film-specific DCU candidates are sourced from DC's official trailer editorials, pending portrait and dossier review. Discovery writes no catalog, only a local candidate report and possible identity/alias matches; no automatic promotion. Phase 3 tests use actual MCUAPI snapshot metadata, fixture TVmaze data, and native API mocks, not physical iPhone rendering.
