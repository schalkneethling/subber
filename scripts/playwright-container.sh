#!/usr/bin/env bash
# Runs the Playwright suites inside the official Playwright image, the same image CI uses, so
# screenshot baselines compare against the same operating system, fonts, and browser build.
# Arguments are passed to `playwright test`, for example `--update-snapshots`.
#
# The image tag must match the installed @playwright/test version. scripts/playwright-image.test.ts
# fails when this tag, the tag in .github/workflows/ci.yml, and the installed version differ.
set -euo pipefail

PLAYWRIGHT_IMAGE="mcr.microsoft.com/playwright:v1.62.1-noble"

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# The host node_modules holds binaries for the host platform, so the container installs its own
# into a named volume mounted over /work/node_modules. Because that volume is a separate filesystem,
# pnpm puts its store in /work/.pnpm-store, so a second volume holds the store there. That keeps
# Linux packages out of the host checkout and keeps repeat installs fast.
exec docker run --rm --init --ipc=host \
  --volume "${project_root}:/work" \
  --volume subber-playwright-node-modules:/work/node_modules \
  --volume subber-playwright-pnpm-store:/work/.pnpm-store \
  --workdir /work \
  --env COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
  --env PLAYWRIGHT_CONTAINER=1 \
  "${PLAYWRIGHT_IMAGE}" \
  bash -c 'corepack enable && pnpm install --frozen-lockfile && pnpm exec playwright test "$@"' \
  playwright-container "$@"
