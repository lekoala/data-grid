# data-grid — project conventions

## Positioning

Server-first, explicitly paginated data grid Web Component. No virtualization /
infinite scroll. Real semantic `<table>`, light DOM, vanilla JS, optional and
decoupled plugins. The only runtime dependency is `@lekoala/floating`, the same
author's zero-dependency positioning engine used for floating panels (`dist/`
bundles it; `src/` consumers resolve it themselves, e.g. through a bundler or an
import map). Bun is tooling only — never a runtime requirement (no Bun/Node
APIs in `src/`).

## Toolchain

- Bun: install, test, build (`scripts/build.js` via `Bun.build`), dev server (`demo/server.js`)
- Biome: lint + format (single `bun run check:lint`; bare `bun check` is Bun's own typechecker, not this script)
- `bun check` (Bun ≥ 1.4.3): typecheck from JSDoc (`checkJs`, `strict` on) via `bun run typecheck`; tsc stays
  only for emit — `.d.ts` into `dist/types` via `bun run types` (`tsconfig.types.json`), since `bun check` never emits
- `scripts/custom-elements.js` generates `custom-elements.json` (`bun run manifest`), schema `2.1.0`
- `bun run check:baseline` (`scripts/check-baseline.js`) greps `src/` for APIs
  newer than the documented browser floor (`scrollend`) and `css/`
  for directional inline-axis logical properties (see "Bun CSS workaround")
- `bun run size` (`scripts/css-size.js`) reports raw/gzip/brotli of the built CSS
- `bun run ci` = check:lint + check:baseline + typecheck + test + types + manifest +
  build + drift check (`git diff --exit-code -- dist custom-elements.json`) so
  committed artifacts stay in sync
- Mark the public API surface of `src/data-grid.js` with `@public` in JSDoc: the
  CEM generator and the docs rely on it. No `@deprecated` markers: v3 is a clean
  contract, legacy behavior is removed, not annotated.

### Bun CSS target and RTL authoring

Bun 1.5 exposes `cssTarget`. `scripts/build.js` compiles CSS for the documented
browser floor (`chrome99,firefox98,safari15.4`); do not remove that target:
without it Bun may normalize compatibility syntax for a newer default audience,
for example legacy media queries into range queries the floor does not support.
DataGrid drives RTL through `[dir="rtl"]` on the grid element (`css/_rtl.css`).

- logical values that compile cleanly stay preferred: `text-align: start/end`
  backs `Column.align` and follows the reading direction natively — never
  replace them with physical declarations plus an RTL mirror;
- directional layout properties (`margin/padding/inset/border-inline-*`)
  currently remain physical LTR declarations plus a `[dir="rtl"]` mirror in
  `_rtl.css`. This is a legacy bundler workaround, not a CSS philosophy;
- fixed pictogram geometry (check strokes, icon coordinates) stays
  intentionally physical: the drawing must not flip in RTL;
- logical sizing (`inline-size`, `min-inline-size`, ...) and block-axis
  properties compile unchanged and stay preferred where they fit;
- `scripts/build.js` fails if generated CSS contains `:lang(`, and
  `check:baseline` rejects new inline-direction logicals in `css/` while the
  legacy physical+mirror pattern remains in place;
- Bun 1.5 preserves `:is()` in `target: "browser"` output instead of emitting
  `:-webkit-any()` / `:-moz-any()` copies; use it where it keeps selectors
  readable, subject to the documented browser floor.

Migrating directional layout back to logical properties is now optional rather
than automatic. If undertaken, migrate `_rtl.css`, `check:baseline`, tests and
docs deliberately in one change. The background is a known, documented Bun
limitation, not something to re-investigate here: see
[CSS bundling](https://github.com/lekoala/actual-css/blob/master/docs/design-notes/css-bundling.md).

## Architecture rules

- One data path: UI event -> setQuery() -> load() -> render()
- DataGrid knows `Plugin`, never a specific plugin name
- Prefer plain objects and functions over classes; duck typing; no abstract
  hierarchies, no event bus, no DI, no state framework
- Avoid Manager / Service / Factory / Registry names
- Normalize at API boundaries; every new abstraction must remove
  branching/coupling (rule: "what does it let me delete?")
- Prefer simplification over abstraction
- DOM geometry is derived, short-lived state: measure it at use time
  (`getBoundingClientRect`, `offsetWidth`) rather than caching measurements on
  the grid. Persist it only when recomputation is meaningfully expensive.
  State changes synchronously; geometry catches up once per frame
  (`queueFrozenSync`).
- Prefer native platform APIs for direct DOM operations. Extract helpers when
  they encapsulate reusable parsing, normalization, event semantics, or
  component invariants that would otherwise obscure the code's intent. Do not
  wrap native APIs merely for brevity.
- `BaseElement` discovers `${option}Changed()` methods dynamically for observed
  attributes. Add one only when a runtime attribute change requires an
  immediate effect that a native attribute or a live option read does not
  already provide. The hook must fully synchronize the affected model,
  lifecycle and DOM state in both directions, with transition tests; never add
  a rerender-only hook merely to satisfy the naming convention. Reuse the hook
  during initial setup when it performs the same synchronization.
- Keep `BaseElement` lifecycle entry points (`_ready`, `_connected`, and
  `_disconnected`) accessible; other `DataGrid` state and helpers should be
  private unless they are part of the documented public or plugin API.

## Data contracts

The expensive defects here are boundary defects: correct in the nominal path,
wrong once two states or two moments overlap. State the contract and test the
transition, not only the settled state.

- One authority per datum: `#query` owns the request, `rows` / `total` / `meta`
  own the server response, the DOM is their projection. Never read identity or
  state back from the projection: selection uses `rowKey`, a column uses
  `column.id`, never a cell position or its text.
- `total` is `null` when unknown, never zero: do not derive "0 of 0", page
  counts or full-selection claims from it. `normalizeTotal()` is the only
  coercion, and classic pagination's finite-total fallback lives in
  `applyResult()`, not in render or selection code.
- A request is an intent with a deadline. A late response, progressive chunk or
  plugin callback must not overwrite a newer query or emit a stale commit event.
  Paging, sorting, filtering, searching or replacing the source while a load is
  in flight is a normal transition, not an edge case.
- Lifecycle: work started before `_disconnected` must not mutate the grid after
  it, and reconnect must not build twice. Cancel or ignore in-flight work
  instead of guarding every continuation separately.
- Effective native state wins over the reflected property: read
  `matches(":disabled")` rather than `.disabled` when a parent fieldset can
  disable a control, and respect native defaults, form reset and focus behavior
  on controls the grid reuses.

## Row attributes

`Column.attr` names an attribute from developer configuration but fills it from
row data, so it is an injection sink by construction. `normalizeRowAttribute()`
runs in `convertColumns()` for the declared config and again in `buildColumns()`
after plugins extend the list, so no column reaches render unchecked: it refuses
`on*` names (case-insensitive, whitespace trimmed) and non-string values, logs an
error and renders the column normally. The destination is a `<tr>`, where URL
and `srcdoc` attributes are inert; re-audit the ban list before applying the
value to another element.

## Public surface

A small, flexible, powerful grid — not a monster to configure. Every public knob
(option, attribute, event, `--dg-*` token, documented class) is API: it lands in
`custom-elements.json`, in the docs, and in the compatibility contract for good.
Add one only when it buys a consumer something they could not already do:

- a value read by a single internal rule stays a literal in that rule. Tokens
  are for what a theme legitimately recolors: surfaces, rows, controls, states —
  not the internal tint of one control
- prefer one shared class over a new option, and an existing hook over a new one
- rule (the styling twin of "what does it let me delete?"): "what does it let a
  consumer do that they cannot do today?" If the answer is "nothing, it saves
  them one CSS rule", leave it out

## Browser baseline (JS)

`src/` is itself exported by the package (see `exports`), so the source must be
compatible by construction — never transpiled, and matching these early-2022
evergreen browser floors:

- Chromium 99+
- Firefox 98+
- Safari 15.4+

No JavaScript polyfills are included or required. This is enforced by review and
by the compatibility gate below.

Optional floating UI may use newer native platform APIs when that materially
removes custom lifecycle or positioning code. The feature must be capability
detected and unsupported browsers must lose or simplify only that optional UI,
never the grid itself. `filterMultiple` is the first such exception: browsers
with the Popover API get the checkbox popover emitting `in`, positioned by
`@lekoala/floating`; older browsers receive the ordinary single select emitting
`eq`. Do not add a polyfill or a native Capabilities Removed fallback for this
feature.

This exception does not change the package-wide JS baseline or the
`check:baseline` rules. Keep the core runtime compatible with the documented
floor.

Allowed:
- ES modules, async/await, `for...of`
- `Object.entries` / `Object.fromEntries`
- optional chaining (`?.`) and nullish coalescing (`??`)
- private class members (`#method`, `#field`)
- `Object.hasOwn`, `Array.prototype.at`, `String.prototype.replaceAll`
- `structuredClone` when a real structured clone is required
- `AbortController`, `ResizeObserver`, template literals

Avoid:
- APIs and syntax newer than the documented browser floor
- top-level await in public entry modules unless there is a concrete need
- class fields when constructor initialization is clearer
- Web APIs newer than the baseline such as `scrollend`
- forcing `passive` implicitly in the `on()`/`off()` event helper — pass
  explicit options instead

## Code style

- `for...of` (not `forEach`); optional chaining / nullish coalescing
- early-2022 browser baseline; no polyfills
- Docs and commit messages in English
- Leave one blank line between class methods.

## Testing

- Tests live in `test/*.test.js`, grouped by feature or plugin: each distinct
  subject gets its own file (e.g. `row-details.test.js`, `editing.test.js`).
  Never accumulate in a catch-all file.
- Prefer the shared semantic helpers from `test/helpers.js` (`change()`,
  `input()`) over inline `dispatchEvent` for repeated user interactions; keep
  rare or specific cases explicit locally.
- Simulated events must bubble like real interactions: the grid and its
  plugins rely on delegated listeners.
- Shared Chrome/WebKit browser tests assert portable, user-visible invariants,
  not engine output such as exact sub-pixel geometry, computed-style
  serialization, or browser-specific synthetic focus behavior. Wait for the
  functional state under test and re-query the DOM after rerenders; do not
  observe layout, transitions, or top-layer changes synchronously.
- Gate backend-specific tests explicitly. CDP, physical pointer injection,
  hover, precise drag/right-click, and pixel-level geometry are Chrome-only.
  Before changing production code for a browser-test failure, establish whether
  the product state is wrong or only the harness interaction/observation differs.
- `skipIf(IS_WINDOWS)` means a browser test never runs on a Windows dev machine:
  a green local `bun test` proves nothing about it, and CI is its first real
  execution. `bun run test:browser:wsl` covers it when a working WSL2 distro is
  available; when it is not, the test is unverified until CI runs it, so keep it
  built out of interactions the suite already exercises rather than new ones.
- Synthesized input is not real input. `view.press()` sends a key down/up pair
  with no `keypress`, so it cannot activate a `<button>` with Enter on Chrome:
  use `Space`, which activates on keyup. Reuse a key/gesture already proven in
  the suite; a new interaction primitive must be shown to reach the element
  before the assertion around it is trusted.
- Test transitions, not only settled states: a second intent completing before
  the awaited one, a page/source/sort/filter change during the await, a
  disconnect during the await, and the inverse operation. A stale completion
  may neither overwrite newer state nor emit its commit event.
- Distribution is part of the contract: `dist.test.js` and `standalone.test.js`
  assert the published modes, and `bun run ci` rebuilds and diffs committed
  artifacts. A green `src/` run alone does not prove what ships.

## Documentation

- Markdown table rows must fit on one line and be properly formatted
- Keep a reasonable line length (roughly ≤ 120 characters). When a table cell
  needs a long explanation, keep the row concise and move the detail into a
  bullet note below the table instead of stuffing one very long cell — a single
  line that wraps across most of the editor is not "properly formatted"
