#!/usr/bin/env bash
# Downloads the four jars this addon compiles and runs against into libs/:
#
#   tide-2.1.1.jar          Tide 2 (project slug: tide)              - Lightning64
#   workers-2.1.0.jar       Villager Workers (slug: villager-workers) - talhanation
#   recruits-1.16.0.jar     Villager Recruits (slug: villager-recruits)
#   cloth-config-11.1.0.jar Cloth Config API (slug: cloth-config)     - required by Tide on Forge
#
# Sources are Modrinth's public API; every file is the latest Forge build for 1.20.1.
# The file *names* are the flatDir coordinates used by build.gradle, so the versions in
# the names are nominal (whatever Modrinth serves gets renamed to match).
#
# Usage: ./fetch_deps.sh        (needs curl + python3 + internet on your machine)
set -euo pipefail

cd "$(dirname "$0")"
mkdir -p libs

fetch() {
    local slug="$1" dest="$2"
    local url
    url=$(curl -fsSL --retry 3 \
        "https://api.modrinth.com/v2/project/${slug}/version?loaders=%5B%22forge%22%5D&game_versions=%5B%221.20.1%22%5D" \
        | python3 -c '
import json, sys
try:
    versions = json.load(sys.stdin)
except Exception as e:
    sys.exit(f"bad response: {e}")
for v in versions:                       # newest first
    files = [f for f in v.get("files", []) if f.get("primary")] or v.get("files", [])
    if files:
        print(files[0]["url"])
        break
')
    if [ -z "$url" ]; then
        echo "ERROR: no Forge 1.20.1 version found for Modrinth project '${slug}'" >&2
        exit 1
    fi
    echo "→ ${dest}  (${url})"
    curl -fsSL --retry 3 -o "libs/${dest}" "$url"
}

fetch tide              tide-2.1.1.jar
fetch villager-workers  workers-2.1.0.jar
fetch villager-recruits recruits-1.16.0.jar
fetch cloth-config      cloth-config-11.1.0.jar

echo "Done. libs/:"
ls -1 libs
