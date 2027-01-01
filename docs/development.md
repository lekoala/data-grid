# Development

## Requirements

- [Bun](https://bun.sh) (package manager + test runner)

## Setup

```bash
bun install
```

## Commands

```bash
bun test           # unit/component tests (happy-dom) - excludes test/browser
bun run test:browser # real-browser tests (Bun.WebView + demo/server.js) - CI only, skipped on Windows
bun run test:browser:wsl # run the browser suite inside WSL (Linux/Chrome)
bun run check:lint # Biome lint + format check (the `check:lint` script; bare `bun check` is Bun's own typechecker)
bun run typecheck  # bun check (JSDoc typecheck from jsconfig.json, strict) - tsc stays only for .d.ts emit
bun run types      # empty dist/types, then tsc -p tsconfig.types.json (`bun check` does not emit, so tsc remains)
bun run check:types # tsc consumer smoke test against the published type exports
bun run manifest   # generate custom-elements.json (scripts/custom-elements.js)
bun run build      # Bun.build JS + CSS into dist/ (scripts/build.js)
bun run check:package # verify the npm tarball content (scripts/check-package.js)
bun run ci         # check:lint + baseline + typecheck + test + locales + types + consumer typecheck + manifest + build + drift check
bun run dev        # build + serve demo (Bun.serve, demo/server.js)
```

`bun run ci` ends with `git diff --exit-code -- dist custom-elements.json`: the
committed `dist/` and `custom-elements.json` must stay in sync with the source.
Modify a JSDoc or a `--dg-*` token and forget to regenerate -> CI goes red.

`bun run check:package` runs `npm pack --dry-run --json` and asserts the package
contract: the public artifacts (`data-grid.js`, `src/`, `dist/types/*`,
`custom-elements.json`, `themes/`, `docs/`) are present, dev-only sources
(`test/`, `demo/`, `css/`, `scripts/`, `.github/`) are absent, and every
`exports` target resolves inside the tarball. It needs `npm` (not just Bun).

`bun run dev` serves the whole repo on `http://localhost:8002` (`/` redirects to
the demo pages under `/demo/`) plus a mock server-side API (`/api/users`,
`/api/errors`) that simulates pagination, sort, filters, latency and errors.
`demo/server.js` reuses the same filter/sort helpers as the client
(`src/data-source.js`).

`bun run test:browser` needs a real browser: `Bun.WebView` uses Chrome/Chromium
on Linux and WKWebView on macOS. It does not run on Windows (skipped). The CI
workflow runs it on Ubuntu (Chrome) and macOS (WKWebView), and both jobs are
blocking. The macOS job is an inter-engine check against the current WebKit; it
is not proof of compatibility with Safari 15.4 specifically. The documented
floor is primarily protected by `check:baseline` and the deliberate choice of
runtime primitives.

`bun run test:browser:wsl` runs the same suite inside WSL2 (Linux/Chrome) for
a fast local loop on Windows. It requires the default WSL distro to have `bun`
from the official installer (not snap - WebView is missing from the snap build)
and `google-chrome-stable` installed. The repo path is resolved from the
current directory (WSL translates the Windows cwd to `/mnt/...`), so nothing
machine-specific is committed. The repo is synced to a WSL-local copy named
after the repo folder (e.g. `~/k-grid`) to avoid sharing the Windows
`node_modules`. Overrides: `WSL_REPO`, `WSL_HOME`, `WSL_CHROME`.

## Browser baseline

Runtime code targets modern evergreen browsers with native ES modules and these
explicit early-2022 floors:

- Chromium 99+
- Firefox 98+
- Safari 15.4+

Source is distributed untranspiled. No JavaScript polyfills are included or
required. The baseline permits private class members, `Object.hasOwn()`,
`Array.prototype.at()`, `String.prototype.replaceAll()` and `structuredClone()`
when they make the implementation clearer. `check:baseline` only rejects APIs
that exceed this floor; architectural preferences remain documented in
`AGENTS.md`.

`filterMultiple` is a progressive enhancement with a narrower, capability-based
floor: it requires the native Popover API. The exact test is performed at
runtime with `HTMLElement.prototype`, so the core grid still works on the
documented browser floor. Unsupported browsers render the ordinary native
single select and emit `eq`; they do not receive a multi-select polyfill or
broken popover markup. This newer requirement is intentional because native
Popover owns top-layer rendering, light dismissal, Escape handling and focus
restoration, while `@lekoala/floating`, the package's single runtime
dependency, keeps the panel aligned with its trigger during scrolling.

The compact `RowActions` menu has the same single capability requirement. A
supported browser gets one shared native popover positioned relative to the
invoking row; an unsupported browser renders all actions inline. There is no
open/close fallback.

The `ContextMenu` plugin has the same single requirement. With Popover, each
data column header gets a menu button whose native popover is aligned to it by
the same positioning engine; a header right click opens that menu at the pointer
coordinates instead. Browsers without Popover get no header button, no Columns
button in the topbar and keep the ordinary browser context menu.

The compact footer (first / last buttons hidden below 22rem, results window
folded to the page-size value below 19rem) is pure CSS container queries
(Chromium 105+, Firefox 110+, Safari 16+). On the documented runtime floor the
queries are ignored: the footer keeps its controls and wraps onto two lines.
No JavaScript reproduces the breakpoints.

## Release

The publish decision stays human; the CI only validates that the package is
publishable (`bun run ci` + `npm pack --dry-run` + `bun run check:package`).

1. Set the version in `package.json`.
2. Validate:

   ```bash
   bun run ci
   npm pack --dry-run
   bun run check:package
   ```

3. Review the tarball contents (`npm pack --dry-run`).
4. Publish:

   ```bash
   npm publish
   ```

5. Tag the exact published commit:

   ```bash
   git tag <version>
   git push origin <version>
   ```

6. Post-publish check:

   ```bash
   npm view data-grid-component@<version>
   ```
