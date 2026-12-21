#!/usr/bin/env bash
# Copy Hakobune's shared core (core/) and interface (ui/) into hakobune/, from a commit or tag of the Hakobune repo.
#   tools/sync-hakobune.sh <path to a Hakobune checkout> [ref, default HEAD]
# Hitsu builds from this copy, so building it needs no access to the Hakobune repo. Run it after each Hakobune release
# (ref = its tag, e.g. v0.16.0), build, run the tests, and commit the copy together with hakobune/SOURCE.
set -euo pipefail
src=${1:?usage: $0 <hakobune checkout> [ref]}; ref=${2:-HEAD}
here=$(cd "$(dirname "$0")/.." && pwd)
commit=$(git -C "$src" rev-parse --verify "$ref^{commit}")
version=$(git -C "$src" show "$commit:src-tauri/Cargo.toml" | sed -n 's/^version = "\(.*\)"/\1/p' | head -1)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
git -C "$src" archive "$commit" core ui | tar x -C "$tmp"
rm -rf "$here/hakobune/core" "$here/hakobune/ui"
mv "$tmp/core" "$tmp/ui" "$here/hakobune/"
printf '%s\n' "$version" > "$here/hakobune/VERSION"
printf 'Hakobune %s, commit %s (%s)\n' "$version" "$commit" "$ref" > "$here/hakobune/SOURCE"
echo "hakobune/ now holds Hakobune $version ($commit)"
