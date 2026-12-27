# Multiversal Intelligence HUD — main preview 5

The original four dossiers retain the Preview 6 medium-widget layout (portrait and power tier frames, dividers, aliases). Agency headers describe fictional archive perspectives, not membership. Affiliation(s) is a separate field. The catalog distinguishes official editorial facts, publisher-hosted images and community power ratings. No third-party images are committed; Scriptable loads allowlisted HTTPS media on demand with redirects refused and device-local caching. The source owner retains all rights; remote links can disappear. No generated insignia or portrait.

## Provenance reviewed 2026-12-26
- MCU Sentry: Disney's Thunderbolts interview (aliases, attributed strength claim and Void), Disney+ cast guide (New Avengers), and studio-approved John Staub concept art.
- DCU Superman (2025): DC film page, solar and journalism articles, and distributor's promotional still. No comics strength values imported.
- The Boys TV Homelander: Amazon's cast guide (Seven leader, flight, strength, heat vision and show still).
- Invincible TV Mark Grayson: Prime Video recap (Viltrumite inheritance, fights, GDA director Cecil and conflict, blue suit still). No comic scaling imported.

Exact URLs and character-level notes are in catalog.json. At the time of the initial review the direct profile candidates were inaccessible; preview 3 added source-labeled secondary estimates. Preview 5 supersedes that initial coverage as documented below. Forum discussion is not an authoritative profile revision. Agency image evidence and any crop geometry are stored separately from character lore; see Main preview 2 below. 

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

## Main preview 4 — full-width large dossier, canonical profiles

The native Preview 3 screenshot exposed excessive whitespace and half-width rules. Inspiration: Apple's [widget HIG](https://developer.apple.com/design/human-interface-guidelines/widgets) (glanceable, standard or tight margins, meaningful information hierarchy), [Weather Cal](https://github.com/mzeryck/Weather-Cal) (explicit row/column grouping and sizing), and [Scriptable iOS Widgets](https://github.com/rushhiii/Scriptable-IOSWidgets) (primary metric above secondary details). No external widget code copied.

Large layout uses a conservative width estimate from the device short side (340 points for 430-point display, 285 for 375-point display). Mirrored panels fill the content width with a ten-point gap; tier-present portraits are 165 × 112 points at 430 width and unverified portraits 165 × 148. Both panels have exact identical ratios; divider raster and display aspect ratios now match. Native portrait crop fills the frame; identity/franchise stay above it. Alias and affiliation fields occupy aligned columns; capabilities wrap below; three equal power-stat columns appear only for rated dossiers. No duplicate pending-power notice or footer pushed to the bottom. The medium layout continues to work. Native iPhone layout/asset decoding must be checked; point widths are conservative estimates, not native WidgetKit measurements.

### Normalized profile contract
Catalog remains schemaVersion 2 for older launcher bundles; profileSchemaVersion 1 adds required structured data, with validated derived legacy projections.
- `name`: public character/dossier name; `identity`: separate civilian name or null.
- `franchise`: exact display label: Marvel (MCU), DC (DCU), The Boys (TV), Gen V (TV), Invincible. `continuity` remains compatible with older bundles.
- `aliases`, `affiliations`, `capabilityList`: ordered arrays, no case-insensitive duplicates; aliases missing evidence remain empty rather than guessed. Each has field-level evidence (`aliasSources`, `affiliationSources`, `capabilitySources`).
- `affiliation` and `capabilities` are legacy projections joined by semicolon, validated against canonical arrays. `appearance` and source only if supported. `source` entries distinguish official, studio-press reprint, media, participant, and secondary reporting. Direct wiki provenance and the separately labeled power fallback remain as before.
- Kimiko's verified "The Female" alias is from Karen Fukuhara's own public Q&A description; People corroborates civilian name. Prime Video cast guide supplies capabilities and team. No comic-only power imported.
- 22 active dossiers (7 MCU, 4 DCU, 6 The Boys, 2 Gen V, 3 Invincible). New characters: Winter Soldier, U.S. Agent, Shuri's Black Panther, Guy Gardner, Mister Terrific, Hawkgirl, The Deep, Black Noir II, Marie Moreau, Emma Meyer and Atom Eve. Film-specific DC editorials and Warner Bros. character posters reproduced by POC Culture; Disney+ and Amazon stills; Prime Video Gen V press/official clip and cast guides; Skybound production discussion and AWN special-episode still for Atom Eve, AIPT episode recap for Teen Team. AWN direct image open was blocked in this verification environment; its image-search result identifies the actual show still, but device retrieval remains unverified. Exact URLs and credits retained in catalog. No images stored in repo. New DC poster URLs explicitly allowlisted, not generic comic art.
- Secondary profiles for Kimiko (8-C, up to High 8-C), A-Train (8-C), Marie (post level-up, High 8-C), Atom Eve (season 3, High 6-A) added with forms and separate source URLs; 7 secondary ratings total. VS Battles direct revision verification remains incomplete. FBSA emblem remains pending actual accessible licensed isolated image. No automatic API promotions: 11 new dossiers were sourced/reviewed individually. The discovery adapter is unchanged.
- 17 Python unit cases, 67 mock render cases (large 430- and 375-point phone widths, medium, and offline portrait), rotation and digest verification. Mocks test structure, not a screenshot or actual WidgetKit height.




## Main preview 5: power data completeness (2026-12-26)

22 existing dossiers retained. 8 direct live VS Battles profiles checked manually against the exact continuity (all seven MCU records and 2025 DCU Superman). 12 separately marked Powerscale secondary ratings, including Hawkgirl's exact DCU raw comparison statistics, not the comparison verdict. 2 tiers remain unverified (Guy Gardner and Mister Terrific). No comic or DCEU ratings were substituted. The VS Battles wiki returned HTTP 429 after direct profile review; individual historical revision IDs require login, so direct observations carry verification=live-profile, a retrieval date and a null revision, not a fabricated API revision. Superman's latest visible history entry was 2026-11-27; the live rating is 7-C, Town level, with separately qualified flight, combat/reaction and heat-vision speed. The site is useful for community power assessments, not official franchise canon.

Sentry's powered forms share the qualified rating (at least Low 4-C, likely 4-B, possibly higher); unpowered Bob is explicitly Unknown. Ghost uses Post-Healing, U.S. Agent uses Post-Serum, and Shuri uses Black Panther. Equipment-dependent ratings and alternate form keys are retained in the catalog; the renderer prints compact tier text and qualifiers. Three multi-key profiles have null stat fields where the selected form's separate stats could not be reviewed confidently. No power profile was used as a source for official capabilities or affiliation. Guy Gardner's identity was added from DC's official 2025 trailer analysis.

Preview 5 changes only the personnel catalog, renderer qualification logic, bundle, tests and documentation. Layout and rotation remain as approved. New cache namespace triggers a fresh catalog download. Native-device font fit, remote media availability, missing individual lore fields and the two pending DCU power profiles remain follow-up checks.

## Main preview 6: centered large-widget layout

A single even-width centered rail now contains the header, centered character identity, portrait/tier pair, dividers, metadata, stat rows and centered footer. Both cards have matching dimensions; the two metadata columns follow their edges. Power stats use three full-width label/value rows with equal label columns and two-line value budgets rather than three narrow columns. Long-form tier qualifiers keep a little more card height. The content is vertically balanced with flexible top and bottom spacing. Catalog, media, source data, cache key, rotation, and medium-widget content are unchanged. The render mock checks rail geometry, symmetric spacers, card alignment and stat value widths across 320, 375, 390 and 430 point screen widths; actual iPhone font fit and native stack behavior still require device confirmation.
