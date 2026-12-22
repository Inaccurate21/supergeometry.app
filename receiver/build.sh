#!/usr/bin/env bash
# Builds the receiver for each system into receiver/dist/. A release copies them into odbiornik/ on the
# "updates" branch, and its workflow makes the GitHub release odbiornik-<version> the app downloads from.
#   bash receiver/build.sh
# Windows: one .exe without a console window. macOS: an app bundle in a .zip (keeps it runnable), Apple
# silicon and Intel. Linux: one file.
set -euo pipefail
cd "$(dirname "$0")"
VER=$(sed -n 's/^const version = "\(.*\)"/\1/p' main.go)
rm -rf dist && mkdir -p dist
flags="-s -w"
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "$flags -H=windowsgui" -o dist/superGeometry-odbiornik.exe .
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "$flags" -o dist/superGeometry-odbiornik-linux .
for arch in arm64 amd64; do
  tmp=$(mktemp -d)
  app="$tmp/superGeometry odbiornik.app"
  mkdir -p "$app/Contents/MacOS"
  GOOS=darwin GOARCH=$arch CGO_ENABLED=0 go build -trimpath -ldflags "$flags" -o "$app/Contents/MacOS/odbiornik" .
  cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>superGeometry odbiornik</string>
<key>CFBundleIdentifier</key><string>app.supergeometry.receiver</string>
<key>CFBundleExecutable</key><string>odbiornik</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>$VER</string>
<key>LSUIElement</key><true/>
</dict></plist>
PLIST
  name=$([ "$arch" = arm64 ] && echo macos-apple || echo macos-intel)
  (cd "$tmp" && zip -qr -X "$OLDPWD/dist/superGeometry-odbiornik-$name.zip" "superGeometry odbiornik.app")
  rm -rf "$tmp"
done
printf '{"version":"%s"}\n' "$VER" > dist/version.json
ls -la dist
