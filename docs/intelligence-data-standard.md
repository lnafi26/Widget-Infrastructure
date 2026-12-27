# Intelligence Widget Data Standard — v1.0

Status: adopted on main for the Multiversal Intelligence HUD; reusable for future intelligence widgets. This is a data contract and review process, not a new external service. The current implementation uses local discovery/review tools, a versioned GitHub catalog, and a read-only Scriptable consumer.

## 1. Data flow

```text
Approved source registry
        |
        v
Discovery API / official directories / exact wiki candidates
        |
        v
Candidate queue (source-local IDs, not published; review-required)
        |
        v
Continuity and identity review --> ambiguous / unavailable --> hold for review
        |
        v
Field-by-field source review (lore, dates, power, media)
        |
        v
Normalized catalog record + evidence + review status
        |
        v
Schema validation + completeness audit + rendering/rotation tests
        |
        v
Main commit + hashed release manifest + user-installed preview
        |
        v
Scriptable catalog cache --> franchise/character filter --> display
```

Only a reviewed catalog is a runtime data source. Discovery, external wiki APIs and source HTML never directly populate a live widget. Neither a name match nor a source being accessible constitutes verification. Missing or contradictory evidence remains pending, not an invented value.

## 2. Source authority by field

| Field | Preferred evidence | Permitted fallback / restriction |
| --- | --- | --- |
| Character name, identity, aliases, affiliations, capabilities | Official studio/publisher/streaming cast guides, franchise pages, episodes/films; exact-continuity franchise wiki as a reviewed reference | Supplementary official facts where wiki access fails. Do not use powerscaling sites as lore authority. Preserve historical affiliation qualifiers. |
| First appearance | Released movie or series, plus official character debut/appearance evidence, matching continuity | Corroborated reliable editorial evidence for the debut plus official title/year, explicitly marked secondary; no trailer, promotional still, comic or unrelated adaptation substitution. |
| Release year | Official distributor film/season listing or dated release announcement | No inferred dates from article publication, in-universe chronology, later streaming re-release or season-one year for later debuts. |
| Community power tier, attack potency, speed, durability | Exact continuity and form in VS Battles Wiki; record revision ID if available, otherwise live-profile retrieval date | Powerscale mirror only, distinctly marked secondary; no match verdicts, fan estimates or imported comic ratings. Preserve qualifiers and key/form. |
| Portraits and agency badges | Official media, official promotional art, documented authentic production artifacts | Authenticated rehosts with credit and source chain; no generated replacements or falsely official media. Keep origin, asset URL, review timestamp and crop/focus metadata. |
| Candidate discovery | Approved MCUAPI, TVmaze, official DC directories | Discovery only: never promote names, years, lore, media or powers automatically; source-local IDs are not canonical IDs. |

Maintain the exact permitted continuities: MCU, Gunn/Safran DCU, The Boys live-action TV, Gen V live-action TV, and Invincible TV. Treat a franchise, an agency archive perspective, and a character affiliation as separate fields. For any additional intelligence widget, register its domains, continuity/subject scope and field-specific source authority before ingesting new records.

## 3. Normalized personnel contract

Current catalog: `personnel/catalog.json`, schemaVersion 2, profileSchemaVersion 2. The stable character ID never depends on the displayed alias.

| Field | Data type / rule |
| --- | --- |
| id, agency, name, franchise, continuity | Required stable ID and approved continuity; display name separate from identity. |
| identity | String or null; cite identity evidence when reviewed. |
| aliases, affiliations, capabilityList | Arrays of distinct normalized strings. Each published value carries its own source link. |
| appearanceTitle, appearanceYear | Required nonempty title and integer release year. |
| appearanceSeason | Positive integer or null; specify the actual debut season, even when different from the franchise's premiere. |
| appearanceSource, appearanceYearSource | Separate source references registered on the same record; year must be official. |
| appearanceStatus, appearanceReviewedAt | official-supported or secondary-corroborated; ISO review date. Secondary needs an explanatory note. |
| appearance | Derived legacy display projection, e.g. The Falcon and the Winter Soldier (2021). For later-season debut: The Boys S4 (2024). Never store a second independent display date. |
| power | Exact selected continuity, tier, qualifiers, form keys, stats, direct status, source and available revision/retrieval provenance; missing stat = null. |
| power.fallback | Separate, secondary mirror evidence; never overwrite direct verification. |
| portrait, agency.badge | Approved media references and provenance; null if unavailable. |
| sources, notes, lore | Source register, relevant qualifications, review status, exact wiki candidate and revision if verified. |

First appearance means earliest substantive depiction of that individual in the approved screen continuity, by real-world release order. Not the debut of the current costume, alias, or selected powered form. For example, Bucky Barnes debuted in 2011, before becoming the Winter Soldier; Shuri debuted in 2018, before becoming Black Panther. Distinguish a replacement mantle-holder from the original person. Exclude trailers, photographs of a person, and hypothetical/vision-only depictions from this field; retain separate notes if useful. For television the year is the initial release year of the season/episode in which the character appeared. If evidence is unresolved, keep the candidate out of the dated-publication queue rather than guessing. Legacy cached records with no verified year render a pending message.

## 4. Source-review and release gates

1. **Register.** Assign source role, exact URL, allowed identity/continuity and retrieval/review metadata. Review the provider's licensing and use limitations. Keep media hosted at approved sources rather than copying into the repository.
2. **Discover.** Use `tools/personnel_discover.py` to produce a review queue; do not write the catalog. Dedupe and inspect alias collisions within the intended continuity.
3. **Verify.** Use official sources and optionally `python3 -m tools.personnel_catalog --probe --character ID --role power` or a saved source response with `--review-file`. These are diagnostics, not an automatic certification. Rate limits, redirects, contradictory identities, ambiguous keys and missing revisions must not be papered over.
4. **Normalize.** Explicitly record individual identity, aliases, scoped affiliations, capability facts, title/year, and field provenance; preserve alternate form/equipment qualifiers. Separate primary and fallback assessments; never combine stats from different keys. Write compact original summaries rather than copying source prose. Keep unsupported values null, or withhold a candidate if mandatory fields are missing.
5. **Validate and audit.** Run the commands below. Compare the audit to the previous release; inspect any coverage regression, duplicate ID, unsupported domain, mismatched date projection, alias/source mismatch, missing provenance or scope violation. Empty alias lists mean no reviewed alias, not a verified claim that no alias exists.
6. **Publish on main only.** Generate the Scriptable bundle from the reviewed renderer, calculate bytes and SHA-256 in the manifest, inspect exact changed paths, commit and verify the branch head. Production and unrelated widgets stay untouched without explicit promotion approval. A catalog-only improvement can be fetched independently; a renderer contract change requires an updated preview token.
7. **Consume.** Scriptable reads the validated versioned catalog, retains a last-known-good cache if the network fails, retrieves only allowlisted media, and selects from approved data according to the widget parameter. Catalog refresh target: 24 hours; retry throttle: 30 minutes; shuffled rotation slot: 1 hour (60 minutes, Preview 9). iOS determines real screen refresh. A failed filter must not leak into another franchise.
8. **Maintenance.** On each data update, review stale or newly contradicted sources, fill gaps from the audit, and document changes with the release. Direct power profile revisions or official work updates supersede older evidence only after review. Never claim a source refresh succeeded if it failed. Do not silently downgrade a direct rating to an unverified mirror.

```sh
python3 -m tools.personnel_catalog --audit
python3 -m unittest discover -s tests -p 'test_personnel*.py'
node tests/test_personnel_render.cjs
```

The audit is read-only and presently reports dated appearances, source classes, power coverage and pending stats/identity/aliases/assets. Automated tests check contract and renderer behavior, not the truth of third-party claims or native iPhone font fitting. Source adjudication and promotion are manual today; no autonomous scheduled ingestion or automatic production deployment has been activated.

## 5. Current audit (Preview 8)

- 22/22 dated first appearances: 21 with official support, one secondary-corroborated (Black Noir II debut; official 2024 season date).
- 8 directly observed VS Battles ratings, 12 labeled secondary mirror ratings, 2 pending; five dossiers have unresolved attack potency, speed and durability.
- Seven identity fields and 13 alias lists remain unpopulated; some may be legitimately inapplicable. All 22 portraits have source entries, not all are equally well framed. FBSA badge is still missing; A.R.G.U.S. insignia improvement is pending.
