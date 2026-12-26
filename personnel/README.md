# Multiversal Intelligence HUD — preview 1

Independent development feed. No dependency on astronomy, GPS, old release manager, or Apple Shortcuts.

- catalog.json: hand-curated facts from linked official sources; null means unverified.
- assets/: original geometric agency markers (not official logos). No third-party portraits copied.
- scriptable/Multiversal-Intelligence-HUD.js: cache-first medium viewer. Fetch once per 24 hours; 3-hour deterministic rotation; redraw requested every 15 minutes or slot boundary. iOS controls actual redraw time.
- tools/personnel_catalog.py: validates the catalog and optionally probes candidate wiki identities; only exact titles accepted, no source prose or images saved.
- Workflow is manual/PR-only in development. Existing astronomy schedules remain disabled.

Candidate wiki titles are hypotheses until diagnostics verify them. VS Battles values must be reviewed against the exact continuity and form before publishing. No third-party text, images, or logos are republished without a rights review. Agency labels and colors are fictional UI choices, not canonical agency membership. Source pages are linked individually. Portrait is null until an authorized relative image path is available. Original markers are placeholders.

Install the viewer as a new Scriptable script, run once in-app, and select it in a medium widget. Parameter may optionally pin a character ID (e.g. sentry-mcu). Tap the widget to open the cited official source. Preview branch URL is deliberately pinned to the named preview branch; change only after promotion. Offline uses last validated local catalog and cached images. No token is needed: repository is public.
