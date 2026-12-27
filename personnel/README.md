# Multiversal Intelligence HUD — main preview 2

The four dossiers retain the Preview 6 medium-widget layout (portrait and power tier frames, dividers, aliases). Agency headers describe fictional archive perspectives, not membership. Affiliation(s) is a separate field. The catalog distinguishes official editorial facts, publisher-hosted images and community power ratings. No third-party images are committed; Scriptable loads allowlisted HTTPS media on demand with redirects refused and device-local caching. The source owner retains all rights; remote links can disappear. No generated insignia or portrait.

## Provenance reviewed 2026-12-26
- MCU Sentry: Disney's Thunderbolts interview (aliases, attributed strength claim and Void), Disney+ cast guide (New Avengers), and studio-approved John Staub concept art.
- DCU Superman (2025): DC film page, solar and journalism articles, and distributor's promotional still. No comics strength values imported.
- The Boys TV Homelander: Amazon's cast guide (Seven leader, flight, strength, heat vision and show still).
- Invincible TV Mark Grayson: Prime Video recap (Viltrumite inheritance, fights, GDA director Cecil and conflict, blue suit still). No comic scaling imported.

Exact URLs and character-level notes are in catalog.json. The four VS Battles profile candidates were inaccessible; all ratings remain null and visibly unverified. Forum discussion is not an authoritative profile revision. Agency image evidence and any crop geometry are stored separately from character lore; see Main preview 2 below. 

## Run
Use scriptable/Multiversal-Intelligence-HUD.js as a medium Scriptable widget, optionally set its parameter to one catalog character ID; otherwise rotates on three-hour slots when iOS refreshes it. The dedicated Personnel-Repo-Launcher.js supports explicitly approved commit:manifest SHA-256 tokens; no executable code is fetched during rendering. Catalog refresh is requested every 24 hours and image retries are throttled. iOS controls actual widget refresh. Main preview only; unrelated widgets and production are not touched.

## Validate
python3 -m unittest discover -s tests -p 'test_personnel_catalog.py'
python3 -m tools.personnel_catalog
Optional --probe uses the existing wiki parser and fetch client; no automatic promotion of results into verified fields. 

## Main preview 2: source hierarchy and native layout
The authoritative lore profiles are the MCU Wiki (not Marvel comics database), DC Database, The Boys Wiki and Invincible Wiki; VS Battles is exclusively for power ratings. Each dossier has an exact intended profile and explicit review status. Direct wiki requests were blocked during this review, so current official summaries are labeled LORE PENDING in the HUD. No wiki claim or tier has been promoted. Disney+'s Doomsday cast guide names Sentry with the New Avengers. The Sentry portrait is John Staub's studio-approved gold-suit concept art, as published by Cosmic Book News, not a film photograph or generated artwork. The exact media URL is separately allowlisted. Three agency media sources are visually verified: a production-used S.H.I.E.L.D. patch (Propstore lot 229), James Gunn's DCU A.R.G.U.S. set photo (The Direct reproduction), and the GDA promotional emblem from Invincible HQ (Those Beyond / Skybound partnership FAQ). The first two are cropped from authentic photos, not isolated vector assets. FBSA remains pending; the direct Prime Video still and licensed patch image endpoints were inaccessible. All media URLs are explicitly allowlisted; there are no generated replacements.

The two dividers now use positive-width raster images instead of empty stacks. Portraits are center/focal-point cropped to fill the inner frame; sources are not overwritten. Main preview 2 uses a fresh local cache namespace. Native iPhone rendering must be confirmed.

Use `python3 -m tools.personnel_catalog --probe --character sentry-mcu` for a bounded source review. If a legitimate MediaWiki API response was saved locally, use `python3 -m tools.personnel_catalog --review-file /path/to/response.json --character sentry-mcu --role power` (or lore). The tool checks exact title and revision, reports structural field presence and unambiguous tier-code candidates, never automatically publishes or exports raw wiki text. A human must verify response origin, continuity, tier key, and source revision before publishing. Run `node tests/test_personnel_render.cjs` for layout smoke cases and manifest integrity.
