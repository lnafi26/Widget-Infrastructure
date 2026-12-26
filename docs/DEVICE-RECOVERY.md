# Device migration and recovery (design + development preview)

## iPhone replacement
- With Scriptable iCloud enabled, keep reviewed script files in its iCloud documents directory. The new shared cache intentionally uses FileManager.local() rather than iCloud, since location-dependent data should not sync across devices. The cache is renewable, not the source of record.
- Keep an iCloud Drive copy of user-owned/authorized customization assets, including shortcut icon files; do not add the GTA icon pack to the public infrastructure repository. Shortcuts iCloud synchronization preserves shortcut definitions but Home Screen placement/custom imagery may depend on full device transfer/restore. Keep a screenshot of layouts.
- Before migration, check iCloud sync, complete a fresh device backup, and prefer Quick Start transfer. Keep old device intact until new-device widgets, shortcuts, icon placements, permissions and personal automations have been checked. Personal automations may require re-enabling/recreation.
- Restore only reviewed version-pinned widget modules from approved sources. Regrant location permissions as needed, then manually run the shared refresh coordinator to rebuild cache. Restore user preferences separately, without uploading personal coordinates, selected station IDs or private app data to GitHub. Device-specific tokens and personal automation state require manual review.

## Development preview
WidgetDataCore.js, WidgetDataLocalStore.js, WidgetDataReader.js and WidgetDataRefresh-Preview.js are opt-in development modules. They create a new, isolated private local cache (WidgetData-v1) and do not overwrite existing widget scripts or caches. Initial producer uses Open-Meteo as a compatible superset for Dynamic/Tactical weather and a separate NWS alerts request; Apple Weather Shortcut adapter remains planned. Consumers can read the same snapshot generation and next solar event locally. Single-writer design; concurrent same-key calls are coalesced within a hub instance, not across independent Scriptable processes. No automatic installation, schedules, or live device validation yet.

## References
- https://scriptable.app/docs/reference/filemanager/
- https://support.apple.com/guide/shortcuts/apdb3a4240b0/ios
- https://support.apple.com/108770
- https://support.apple.com/102659
