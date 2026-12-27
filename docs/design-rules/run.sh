#!/bin/sh
# Design-rules tools in Docker (node 24.24.0, yaml 2.8.4 pinned), on a throwaway copy of the repo.
#   run.sh test      unit tests (also checks rules.yaml agrees with rules.json)
#   run.sh build     rules.yaml -> docs/design-rules/rules.json and public/js/play/rules.json
#   run.sh analyse   measure shapes, starters and the classic Surprise
#   run.sh <script.mjs> [args]
set -e
cd "$(dirname "$0")/../.."
MODE="$1"; shift || true
docker run --rm -v "$PWD":/repo -e MODE="$MODE" -e ARGS="$*" node:24.24.0-alpine sh -c '
  mkdir -p /w && cp -r /repo/public /w/public && cp -r /repo/docs /w/docs && echo "{\"type\":\"module\"}" > /w/package.json && cd /w
  npm install --silent --no-audit --no-fund yaml@2.8.4 >/dev/null 2>&1
  case "$MODE" in
    test) node --test public/js/play/tests/engine.test.mjs ;;
    build) node docs/design-rules/build.mjs && cp docs/design-rules/rules.json /repo/docs/design-rules/rules.json && cp docs/design-rules/rules.json /repo/public/js/play/rules.json ;;
    analyse) node public/js/play/tests/analyse.mjs ;;
    *) node "$MODE" $ARGS ;;
  esac'
