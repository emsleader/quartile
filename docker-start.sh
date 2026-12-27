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
# Quartile's memory (feedback, library, papers). On a server it belongs on the persistent disk, readable by Quartile only.
if [ -n "${QUARTILE_HOME:-}" ]; then
  mkdir -p "$QUARTILE_HOME"
  chown -R node:node "$QUARTILE_HOME"
  chmod 700 "$QUARTILE_HOME"
fi
exec gosu node "$@"
