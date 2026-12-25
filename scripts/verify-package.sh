#!/usr/bin/env bash
set -euo pipefail
working_dir=$(mktemp -d)
trap 'rm -rf -- "$working_dir"' EXIT
mkdir -p "$working_dir"/{first,second,extracted,cache}
export npm_config_cache="$working_dir/cache"
# Keep the package outside the source tree so it cannot package itself.
name=$(npm pack --ignore-scripts --pack-destination "$working_dir/first")
npm pack --ignore-scripts --pack-destination "$working_dir/second" >/dev/null
cmp "$working_dir/first/$name" "$working_dir/second/$name"
tar -xzf "$working_dir/first/$name" -C "$working_dir/extracted"
(cd "$working_dir/extracted/package" && npm run verify)
printf 'Verified identical source packages: %s\n' "$name"
sha256sum "$working_dir/first/$name"
