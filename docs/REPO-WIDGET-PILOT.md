# Repository-driven widget pilot (preview channel)

The initial pilot is an explicit opt-in, not a production release. It packages first-party Dynamic Weather, Tactical Weather, Tide Graph and the shared refresh coordinator. MTA is excluded. Lunar imagery, Celestial Radar and ISS rendering are not enabled in this package yet: reviewed dependencies and NASA on-device cache/metadata integration remain open. The refresh coordinator can fetch ISS/tide in its explicit all mode; that does not mean the ISS visual widget is bundled.

## One-time setup on iPhone

1. Create a new Scriptable script named **Widget Repo Launcher**, using the contents of `scriptable/Widget-Repo-Launcher.js` from a reviewed commit. Keep every existing widget script intact. The launcher is the only permanent bootstrap; its trusted code does not dynamically replace itself.
2. Run it in the app and tap **Install / update**. Paste a release token provided alongside a reviewed commit, in the format `40-hex-commit:64-hex-manifest-sha256`. The manifest digest must be obtained separately from the reviewed build, not blindly accepted from the same download. The launcher fetches two files from the exact commit, validates UTF-8 byte counts and SHA-256, and previews metadata before requesting activation. Installation does not run the downloaded code.
3. Run it again and pick **Refresh weather** or **Refresh all (weather, ISS, tide)**. Allow necessary location permissions only if desired. Both produce the common private local cache; no GPS or personal data goes to GitHub.
4. Add a new Scriptable widget with the same launcher as its Script. Set its **Parameter** to `dynamic-weather`, `tactical-weather`, or `tide`. Use the weather previews as rectangular widgets and Tide as small. Test alongside existing widgets. A shortcut may invoke the launcher with parameter `refresh` or `refresh:all`; no automation is installed.

## Install/update behavior

- The URL is pinned to a whole commit of the user's public repository, not a mutable branch. No token/credentials are required for public code. A private repo would require a different reviewed authentication flow; do not embed a personal access token in a widget.
- The fixed preview manifest describes a single deterministic bundle with an explicit entry registry. The bundle embeds module factories for first-party dependencies and wraps the existing widget scripts in async entrypoints. There is no dynamic evaluation of network strings and no runtime fallback to unrelated modules.
- The installer rejects incorrect manifest hashes, unregistered paths, unexpected schema/channel, size/byte-count mismatch, redirects, malformed Unicode and unverified bundles. Hashes establish integrity relative to the trusted release token, not proof of publisher identity. Request size checks occur after loadString; timeout is an idle timeout.
- The downloaded code is stored in the device-local `WidgetRelease-v1` directory, separate from iCloud and the private `WidgetData-v1` data cache. It is loaded by absolute path only after local re-verification. No widget instance reaches GitHub to obtain executable code. Multiple widgets use the same selected bundle. They retain data/read-only rendering behavior and iOS determines actual refresh timing.
- Two pointer slots keep the prior verified generation. A failed or interrupted install cannot activate an incomplete bundle; invalid pointers fall back to the other verified slot. Manual Rollback selects the prior valid release; runtime/render errors do not automatically replay a previous entry (especially a data refresh). Old bundles are not automatically deleted. Run installers one at a time; there is no verified cross-process locking. Local code and pointers are not a defense against a compromised device or a malicious trusted release.
- If the device is replaced, reinstall the launcher and activate a reviewed token; the local code/data caches can be rebuilt. Keep user preferences, shortcuts and authorized imagery separate from the public repository.

## Maintainer workflow

Modify source scripts in `scriptable/`, run `python3 tools/build_widget_release.py`, then `python3 tools/build_widget_release.py --check` and `node --test tests/*.test.js`. Commit source changes and both generated files together. CI rejects stale generated artifacts. The builder rejects imports outside the explicit first-party allowlist. It does not fetch libraries or data. The release token is the *final commit that contains the artifacts*, plus SHA-256 of the exact `release/preview/manifest.json` bytes; calculate after commit, e.g. `git rev-parse HEAD` and `shasum -a 256 release/preview/manifest.json`. A new approved token is required per update; no automatic production or data publication is enabled.

Official API references: https://scriptable.app/docs/reference/importmodule/ and https://scriptable.app/docs/reference/request/ and https://scriptable.app/docs/reference/filemanager/.

## Test boundary

Node tests compare the pure JavaScript UTF-8/SHA-256 implementation against native crypto, validate pinning and path restrictions, exercise failed/interrupted updates and corruption/rollback, and simulate offline weather rendering using the actual generated bundle. The real iPhone's Scriptable import behavior, UI, iOS file-system behavior, permission prompts, Shortcut invocation, live refresh and widget family rendering must still be tested. Do not replace existing widgets until the pilot works.
