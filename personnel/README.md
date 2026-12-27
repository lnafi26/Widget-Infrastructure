# Multiversal Intelligence HUD — main preview 1

The four dossiers retain the Preview 6 medium-widget layout (portrait and power tier frames, dividers, aliases). Agency headers describe fictional archive perspectives, not membership. Affiliation(s) is a separate field. The catalog distinguishes official editorial facts, publisher-hosted images and community power ratings. No third-party images are committed; Scriptable loads allowlisted HTTPS media on demand with redirects refused and device-local caching. The source owner retains all rights; remote links can disappear. No generated insignia or portrait.

## Provenance reviewed 2026-12-26
- MCU Sentry: Disney's Thunderbolts interview (Bob portrait, aliases, CIA experiment, attributed strength claim and Void).
- DCU Superman (2025): DC film page, solar and journalism articles, and distributor's promotional still. No comics strength values imported.
- The Boys TV Homelander: Amazon's cast guide (Seven leader, flight, strength, heat vision and show still).
- Invincible TV Mark Grayson: Prime Video recap (Viltrumite inheritance, fights, GDA director Cecil and conflict, blue suit still). No comic scaling imported.

Exact URLs and character-level notes are in catalog.json. The four VS Battles profile candidates were inaccessible; all ratings remain null and visibly unverified. Forum discussion is not an authoritative profile revision. Agency badge evidence is recorded separately: studio-partner S.H.I.E.L.D. prop auction, James Gunn A.R.G.U.S. set-photo reporting, licensed FBSA patch and GDA apparel. No standalone authentic image was verified for these four badges, so they remain null rather than displaying substitutes. A badge can be populated when a directly verified isolated source exists, with an explicitly approved media host. 

## Run
Use scriptable/Multiversal-Intelligence-HUD.js as a medium Scriptable widget, optionally set its parameter to one catalog character ID; otherwise rotates on three-hour slots when iOS refreshes it. The dedicated Personnel-Repo-Launcher.js supports explicitly approved commit:manifest SHA-256 tokens; no executable code is fetched during rendering. Catalog refresh is requested every 24 hours and image retries are throttled. iOS controls actual widget refresh. Main preview only; unrelated widgets and production are not touched.

## Validate
python3 -m unittest discover -s tests -p 'test_personnel_catalog.py'
python3 tools/personnel_catalog.py
Optional --probe uses the existing wiki parser and fetch client; no automatic promotion of results into verified fields. 
