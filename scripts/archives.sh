#!/bin/bash
# Run on macOS after packaging both targets.
set -euo pipefail
cd dist-packages
stage=$(mktemp -d ./archives.XXXXXX)
trap 'rm -rf "$stage"' EXIT
mac=LyraDraw-macOS-arm64.tar.xz
win=LyraDraw-Windows-x64.tar.xz

archive() {
  /usr/bin/tar --no-mac-metadata --no-xattrs --no-acls --no-fflags \
    --uid 0 --gid 0 --uname root --gname wheel --exclude .DS_Store -cf - "$@"
}

archive LyraDraw-darwin-arm64 | xz -6 > "$stage/$mac"
# Include only the English Chromium locale in the download to stay below 100 MiB.
# The unpacked package:win build retains all locales.
archive LyraDraw-win32-x64/{*.*,LICENSE,resources,version,locales/en-US.pak} \
  | xz -T1 --x86 --lzma2=preset=9 > "$stage/$win"

for file in "$mac" "$win"; do
  if [[ $(stat -f %z "$stage/$file") -ge 104857600 ]]; then
    echo "$file exceeds GitHub's file limit" >&2
    exit 1
  fi
done
(cd "$stage" && shasum -a 256 "$mac" "$win" > SHA256SUMS)
mkdir -p ../release
mv "$stage"/{*.tar.xz,SHA256SUMS} ../release/
