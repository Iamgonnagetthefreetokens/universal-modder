#!/usr/bin/env bash
# Builds TalesOfTheTag.html: the whole game (Three.js included) in ONE file that runs offline
# by double-clicking it — no web server needed.
#   usage:  ./build-single.sh        (needs Node; fetches esbuild via npx the first time)
set -euo pipefail
cd "$(dirname "$0")"
OUT=TalesOfTheTag.html
npx --yes esbuild@0.24.2 game.js --bundle --format=iife --minify --target=es2020 \
  --alias:three=./three.module.js --legal-comments=none --outfile=.bundle.js --log-level=warning
python3 - "$OUT" <<'EOF'
import re, sys
html = open('index.html', encoding='utf-8').read()
js = open('.bundle.js', encoding='utf-8').read().replace('</script', '<\\/script')
html = re.sub(r'\s*<script type="importmap">.*?</script>', '', html, flags=re.S)
tag = '<script type="module" src="./game.js"></script>'
assert tag in html, 'module script tag not found in index.html'
html = html.replace(tag, '<script>\n' + js + '\n</script>')
open(sys.argv[1], 'w', encoding='utf-8').write(html)
print(f'wrote {sys.argv[1]} ({len(html)//1024} KB)')
EOF
rm -f .bundle.js
