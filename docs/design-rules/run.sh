#!/bin/sh
# Run the design-rules tools in Docker (pinned node), on a throwaway copy of public/. Usage: run.sh test|analyse|<script.mjs args>
set -e
cd "$(dirname "$0")/../.."
docker run --rm -v "$PWD/public":/src:ro -v "$PWD/docs":/docs:ro node:24.24.0-alpine sh -c '
  mkdir -p /w && cp -r /src /w/public && cp -r /docs /w/docs && echo "{\"type\":\"module\"}" > /w/package.json && cd /w
  case "'"$1"'" in
    test) node --test public/js/play2/tests/engine.test.mjs ;;
    analyse) node public/js/play2/tests/analyse.mjs ;;
    *) node "'"$1"'" '"$2 $3 $4"' ;;
  esac'
