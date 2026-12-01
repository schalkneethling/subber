# Subber

Subber is a local-first subscription tracker for the web, iOS, and Android. The web application is the source of truth; native packages will be produced from it with Capacitor in a later phase.

## Requirements

- Node.js 24.8 or newer
- pnpm 11.10.0

## Local development

Install the pinned dependency graph and start Vite:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Vite serves the application at <http://127.0.0.1:5173>. To exercise a production build locally:

```sh
pnpm build
pnpm preview
```

The preview is available at <http://127.0.0.1:4173>.

## Phase 1 hands-on checkpoint

The current checkpoint supports the first real local workflow: open the empty state, add either a
listed or custom subscription, and see the subscriptions ordered by monthly cost with one total in
the chosen primary currency. Records and their immutable added events are saved to IndexedDB before
the overview appears and survive a reload.

Start `pnpm dev`, open <http://127.0.0.1:5173>, and try:

- choosing the primary currency on the first subscription;
- adding monthly, weekly, annual, and custom-interval costs;
- adding an optional next billing date, including a month-end date;
- adding a custom service name; and
- reloading and trying the flow at a phone-sized viewport.

This checkpoint covers Phase 1 issues #5 and #6. Export/import and the browser data-durability
guidance from issues #7 and #8 follow after hands-on feedback.

## Quality and tests

```sh
pnpm quality          # lint, HTML validation, formatting, types, dead code, environment
pnpm test:unit        # non-interactive Vitest suite
pnpm test:e2e         # non-interactive Chromium acceptance and accessibility suite, without screenshots
pnpm test:e2e:container  # the full browser suite, screenshots included, in the Playwright container
pnpm test:a11y        # Axe WCAG 2.2 AA scans and aggregate JSON report
pnpm report:a11y      # open the latest aggregate report in the local viewer
pnpm test             # unit and browser suites
```

Install the browser used by the end-to-end suite once on a development machine:

```sh
pnpm exec playwright install chromium
```

The browser suite starts a production preview automatically. On failure, Playwright retains screenshots and video; a trace is recorded on the first retry in CI. CI uploads `playwright-report/` and `test-results/` for seven days when the browser suite fails.

Accessibility tests use a shared Axe fixture targeting WCAG 2.2 AA. Each scan attaches a formatted
`axe.json` result, and the Axe Aggregate Reporter combines those attachments into
`full-report.json`. Run `pnpm report:a11y` after either browser command to inspect the report. CI
retains the aggregate report for seven days, including when an accessibility assertion fails.

The browser suite also uses semantic locators, ARIA snapshots, and scoped screenshots. Visual
assertions run with a fixed Chromium viewport, light color scheme, locale, timezone, bundled font,
and disabled animations/caret.

A screenshot depends on the operating system, its fonts, and the browser build, so the screenshot
tests, tagged `@visual`, run only inside the official Playwright Docker image,
`mcr.microsoft.com/playwright:v1.62.1-noble`. CI runs its whole job in that image. `pnpm test:e2e`
on the host skips the `@visual` tests and runs everything else, ARIA snapshots included. With
Docker running, use the container command to run every test or to update the baselines:

```sh
pnpm test:e2e:container                      # full browser suite, as CI runs it
pnpm test:e2e:container --update-snapshots   # regenerate the baselines; review them before committing
```

The command installs the container's own `node_modules` and pnpm store into the named Docker
volumes `subber-playwright-node-modules` and `subber-playwright-pnpm-store`, because the host
`node_modules` holds binaries for the host platform. Never commit a baseline made on the host.

The image tag must equal the installed `@playwright/test` version. When Playwright is updated,
change the tag in `scripts/playwright-container.sh` and `.github/workflows/ci.yml` in the same
commit; `scripts/playwright-image.test.ts` fails the unit suite until all three agree.

## Dependency policy

The project requires pnpm 11.10.0 and pins that version in CI. It also commits `pnpm-lock.yaml`, and CI uses frozen installs. pnpm explicitly denies esbuild's install script because the platform binary is supplied as an optional package. Any new dependency that requires an install script must be reviewed and explicitly allowed rather than silently executing it.
