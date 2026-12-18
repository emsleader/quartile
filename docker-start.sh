#!/bin/sh
set -eu
if [ -n "${QUARTILE_CORPUS_DIR:-}" ]; then
  if [ -n "${RENDER:-}" ] && ! mountpoint -q "$QUARTILE_CORPUS_DIR"; then
    echo "Missing persistent corpus mount" >&2
    exit 1
  fi
  mkdir -p "$QUARTILE_CORPUS_DIR"
  chown node:node "$QUARTILE_CORPUS_DIR"
fi
exec gosu node "$@"
