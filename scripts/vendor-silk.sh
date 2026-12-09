#!/usr/bin/env bash
# Builds Silk's native packages from a checkout of reactive/silk and copies
# their tarballs into vendor/, until @reactive/silk-native is published on npm.
#   scripts/vendor-silk.sh <path to a reactive/silk checkout>
set -euo pipefail
silk="$(cd "${1:?usage: scripts/vendor-silk.sh <silk checkout>}" && pwd)"
vendor="$(cd "$(dirname "$0")/.." && pwd)/vendor"
(
  cd "$silk"
  yarn install --immutable
  yarn workspace @reactive/silk-core build
  yarn workspace @reactive/silk-native build
  yarn workspace @reactive/silk-core pack -o "$vendor/silk-core.tgz"
  yarn workspace @reactive/silk-native pack -o "$vendor/silk-native.tgz"
)
echo "Packed Silk $(git -C "$silk" rev-parse --short HEAD). Now run: yarn install"
