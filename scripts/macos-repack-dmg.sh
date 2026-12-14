#!/usr/bin/env bash
# Re-sign the bundled MoyuBox.app with the stable identity, then rebuild the DMG from the
# SIGNED app. `tauri build` bundles the DMG from the pre-sign app, so installing from the
# DMG used to land an ad-hoc app and reset TCC on every rebuild (audit I6). CI does the same
# sign -> staging -> hdiutil sequence (release.yml). Degrades to "keep existing signature"
# with a warning when the identity is missing (unlike a bare `codesign --sign` hard-fail).
set -euo pipefail

APP="${1:-src-tauri/target/release/bundle/macos/MoyuBox.app}"
IDENTITY="MoyuBox Code Signing"

DMG="$(ls -t src-tauri/target/release/bundle/dmg/MoyuBox_*.dmg 2>/dev/null | head -1 || true)"

if security find-identity -v -p codesigning | grep -q "$IDENTITY"; then
  codesign --force --sign "$IDENTITY" "$APP"
else
  echo "warning: identity '$IDENTITY' not in keychain; keeping existing signature" >&2
fi

echo "designated requirement: $(codesign -d -r- "$APP" 2>&1 | head -1)"

if [ -z "$DMG" ]; then
  echo "warning: no tauri dmg found under bundle/dmg; skipping repack" >&2
  exit 0
fi

STAGING="$(mktemp -d)"
trap 'rm -rf "$STAGING"' EXIT
cp -R "$APP" "$STAGING/"
ln -s /Applications "$STAGING/Applications"
rm -f "$DMG"
hdiutil create -volname "MoyuBox" -srcfolder "$STAGING" -ov -format UDZO "$DMG" >/dev/null
echo "repacked signed dmg: $DMG"