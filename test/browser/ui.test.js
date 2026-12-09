import { afterAll, beforeAll, expect, test } from "bun:test";
import { ensureServer, IS_CHROME_BACKEND, IS_WINDOWS, read, stopServer, view, waitFor } from "./helpers.js";

const FIXTURE = "test/browser/fixtures/grid.html";
const TIMEOUT = 15000;

beforeAll(ensureServer);
afterAll(stopServer);

test.skipIf(IS_WINDOWS)(
    "load more preserves keyboard focus while busy and moves it to the first new row on exhaustion",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");
        await v.evaluate('window.grid.setAttribute("pager", "more")');
        await waitFor(v, 'window.grid.options.pager === "more" && !window.grid.loading');
        await v.evaluate(`(async () => {
            await window.grid.setQuery({ pageSize: 40 });
            const source = window.grid.dataSource;
            const load = source.load.bind(source);
            window.moreCalls = 0;
            source.load = (query, options) => {
                window.moreCalls += 1;
                return new Promise((resolve, reject) => {
                    window.releaseMore = () => load(query, options).then(resolve, reject);
                });
            };
            document.querySelector('#local-grid .dg-load-more').focus();
        })()`);
        await v.press("Space");
        await waitFor(v, "window.grid.loading && window.releaseMore");
        expect(await read(v, 'document.activeElement.matches("#local-grid .dg-load-more")')).toBe(true);
        expect(await read(v, 'document.activeElement.getAttribute("aria-disabled")')).toBe("true");
        await v.press("Space");
        expect(await read(v, "window.moreCalls")).toBe(1);
        await v.evaluate("window.releaseMore()");
        await waitFor(
            v,
            `window.grid.rows.length === 50 && !window.grid.loading
            && document.querySelector('#local-grid .dg-load-more').hidden
            && document.activeElement.matches('#local-grid tr.dg-data-row[data-row-index="40"]')`,
        );
        expect(await read(v, "document.activeElement.tabIndex")).toBe(-1);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "clicking a checkbox selects the row",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        await v.click('#local-grid tbody td[data-column-id="$selection"] input');
        expect(await read(v, "window.grid.getSelectionState().ids.size")).toBe(1);
        expect(await read(v, "!!document.querySelector('#local-grid tbody tr[data-selected]')")).toBe(true);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "clicking an action button dispatches the action event",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        await v.click('#local-grid tbody button[data-action="edit"]');
        await waitFor(v, "window.lastAction && window.lastAction.name === 'edit'");
        expect(await read(v, "window.lastAction.row.id")).toBe(1);
        expect(await read(v, "window.lastAction.rowKey")).toBe("1");
        expect(await read(v, "window.lastAction.action.name")).toBe("edit");
    },
    TIMEOUT,
);

test.skipIf(!IS_CHROME_BACKEND)(
    "primary and danger intents keep distinct hover states for row and bulk actions",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");
        await v.click('#local-grid tbody td[data-column-id="$selection"] input');

        const hoverStyles = async (selector) => {
            const expression = JSON.stringify(selector);
            const normal = await read(
                v,
                `(() => {
                    const style = getComputedStyle(document.querySelector(${expression}));
                    return { background: style.backgroundColor, border: style.borderColor, color: style.color };
                })()`,
            );
            const point = await read(
                v,
                `(() => {
                    const rect = document.querySelector(${expression}).getBoundingClientRect();
                    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
                })()`,
            );
            await v.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
            await waitFor(v, `document.querySelector(${expression}).matches(':hover')`);
            await v.evaluate("new Promise((resolve) => setTimeout(resolve, 180))");
            const hover = await read(
                v,
                `(() => {
                    const style = getComputedStyle(document.querySelector(${expression}));
                    return { background: style.backgroundColor, border: style.borderColor, color: style.color };
                })()`,
            );
            return { normal, hover };
        };

        for (const selector of [
            '#local-grid tbody [data-action="edit"]',
            '#local-grid .dg-bulk-actions [data-action="publish"]',
        ]) {
            const styles = await hoverStyles(selector);
            expect(styles.hover.background).not.toBe(styles.normal.background);
            expect(styles.hover.border).toBe(styles.hover.color);
        }

        const neutral = await hoverStyles('#local-grid .dg-bulk-actions [data-action="archive"]');
        expect(neutral.hover.background).not.toBe(neutral.normal.background);

        for (const selector of [
            '#local-grid tbody [data-action="delete"]',
            '#local-grid .dg-bulk-actions [data-action="remove"]',
        ]) {
            const styles = await hoverStyles(selector);
            expect(styles.hover.background).not.toBe(styles.normal.background);
            expect(styles.hover.border).toBe(styles.hover.color);
        }
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "the demo exposes clearable Plan and Verified filters plus all bulk intents",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/demo/index.html`);
        await waitFor(
            v,
            "document.querySelector('#filters-demo select[data-name=plan]') && " +
                "document.querySelector('#filters-demo select[data-name=verified]') && " +
                "document.querySelectorAll('#selection-actions-demo .dg-bulk-actions button[data-action]').length === 3",
        );

        const controls = JSON.parse(
            await read(
                v,
                `JSON.stringify({
                    plan: [...document.querySelector('#filters-demo select[data-name=plan]').options]
                        .map((option) => [option.value, option.text]),
                    verified: [...document.querySelector('#filters-demo select[data-name=verified]').options]
                        .map((option) => [option.value, option.text]),
                    intents: [...document.querySelectorAll('#selection-actions-demo .dg-bulk-actions button[data-action]')]
                        .map((button) => button.dataset.intent ?? 'default'),
                })`,
            ),
        );
        expect(controls.plan).toEqual([
            ["", ""],
            ["Starter", "Starter"],
            ["Pro", "Pro"],
            ["Business", "Business"],
        ]);
        expect(controls.verified).toEqual([
            ["", ""],
            ["true", "Yes"],
            ["false", "No"],
        ]);
        expect(controls.intents).toEqual(["primary", "default", "danger"]);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "declarative inline actions do not create horizontal overflow",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/demo/declarative.html`);
        // The authored HTML already contains Delete buttons before the grid
        // upgrades. Wait for the generated action cell, not the source markup.
        await waitFor(
            v,
            `document.querySelector('#declarative-actions-grid .dg-scroll tbody td[data-column-id="$actions"] [data-action="delete"]')`,
        );
        // Exercise shared column sizing with compact labels: the demo's system
        // font varies by OS and can exhaust the inline action width heuristic.
        await v.evaluate(`(async () => {
            document.querySelector('#declarative-actions-grid').style.font = '14px/1.5 monospace';
            await document.fonts.ready;
            await new Promise((resolve) => requestAnimationFrame(() => resolve()));
        })()`);

        const geometry = JSON.parse(
            await read(
                v,
                `JSON.stringify((() => {
                    const grid = document.querySelector('#declarative-actions-grid');
                    const scroll = grid.querySelector('.dg-scroll');
                    const cell = grid.querySelector('tbody td[data-column-id="$actions"]');
                    const lastAction = cell.querySelector('[data-action="delete"]');
                    return {
                        scrollWidth: scroll.scrollWidth,
                        clientWidth: scroll.clientWidth,
                        actionRight: lastAction.getBoundingClientRect().right,
                        cellRight: cell.getBoundingClientRect().right,
                    };
                })())`,
            ),
        );
        expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth + 1);
        expect(geometry.actionRight).toBeLessThanOrEqual(geometry.cellRight + 1);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "keyboard selection preserves checkbox focus",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        const selector = '#local-grid tbody td[data-column-id="$selection"] input';
        await v.evaluate(`(() => {
            document.querySelector(${JSON.stringify(selector)}).focus();
        })()`);
        expect(await read(v, "document.activeElement.type")).toBe("checkbox");

        await v.press("Space");
        await waitFor(v, "window.grid.getSelectionState().ids.size === 1");

        // The selection refresh must not steal focus from the keyboard user
        expect(await read(v, "document.activeElement.type")).toBe("checkbox");
        expect(await read(v, "document.activeElement.closest('#local-grid') !== null")).toBe(true);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "the theme resolves --dg tokens and density overrides spacing",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        const bg = await read(v, "getComputedStyle(window.grid).getPropertyValue('--dg-bg').trim()");
        expect(bg.length).toBeGreaterThan(0);

        const defaultPad = await read(
            v,
            "parseFloat(getComputedStyle(window.grid).getPropertyValue('--dg-padding-y'))",
        );
        await v.evaluate(`(() => window.grid.setAttribute('density', 'compact'))()`);
        await waitFor(
            v,
            `parseFloat(getComputedStyle(window.grid).getPropertyValue('--dg-padding-y')) < ${defaultPad}`,
        );
        const compactPad = await read(
            v,
            "parseFloat(getComputedStyle(window.grid).getPropertyValue('--dg-padding-y'))",
        );
        // Density behavior plus the deliberate 4px-based geometry contract
        expect(defaultPad).toBe(8);
        expect(compactPad).toBe(4);
        expect(defaultPad).toBeGreaterThan(compactPad);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "page-size and filter selects share the same caret geometry",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        await v.evaluate(`(() => {
            window.grid.options.columns.find((column) => column.field === "company").filterType = "select";
            window.grid.renderTable();
        })()`);
        await waitFor(v, "document.querySelector('#local-grid .dg-head-filters select')");

        const styles = JSON.parse(
            await read(
                v,
                `JSON.stringify([
                    document.querySelector('#local-grid .dg-select-per-page'),
                    document.querySelector('#local-grid .dg-head-filters select'),
                ].map((select) => {
                    const style = getComputedStyle(select);
                    const caret = getComputedStyle(select.closest('.dg-select-field'), '::after');
                    return {
                        appearance: style.appearance,
                        paddingInlineEnd: style.paddingInlineEnd,
                        caret: {
                            width: caret.width,
                            height: caret.height,
                            borderInlineEndWidth: caret.borderInlineEndWidth,
                            transform: caret.transform,
                            insetInlineEnd: caret.insetInlineEnd,
                        },
                    };
                }))`,
            ),
        );
        expect(styles[0].appearance).toBe("none");
        expect(styles[1].appearance).toBe("none");
        expect(styles[0].paddingInlineEnd).toBe("32px");
        expect(styles[0].caret).toEqual(styles[1].caret);
        expect(styles[0].caret.width).toBe("6px");
        // Engines may quantize fractional borders differently; both carets
        // must share a visible stroke rather than a specific serialization.
        expect(Number.parseFloat(styles[0].caret.borderInlineEndWidth)).toBeGreaterThan(0);
        expect(styles[0].caret.insetInlineEnd).toBe("12px");
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "multi-select filter keeps its panel usable across immediate applies",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        await v.evaluate(`(() => {
            const column = window.grid.options.columns.find((c) => c.field === "company");
            column.filterType = "select";
            column.filterMultiple = true;
            window.grid.renderTable();
        })()`);
        await waitFor(v, "document.querySelector('#local-grid .dg-head-filters .dg-multiselect')");

        const filterHeights = JSON.parse(
            await read(
                v,
                `JSON.stringify({
                    text: document.querySelector('#local-grid .dg-head-filters input.dg-filter-control')
                        .getBoundingClientRect().height,
                    multi: document.querySelector('#local-grid .dg-head-filters .dg-multiselect')
                        .getBoundingClientRect().height,
                })`,
            ),
        );
        expect(filterHeights.multi).toBe(filterHeights.text);

        await v.evaluate(`(() => {
            document.querySelector('#local-grid .dg-multiselect-trigger').click();
        })()`);
        await waitFor(v, "document.querySelector('#local-grid .dg-multiselect-panel').matches(':popover-open')");
        const alignment = await read(
            v,
            `(() => {
                const trigger = document.querySelector('#local-grid .dg-multiselect-trigger').getBoundingClientRect();
                const panel = document.querySelector('#local-grid .dg-multiselect-panel').getBoundingClientRect();
                return { left: Math.abs(panel.left - trigger.left), top: Math.abs(panel.top - trigger.bottom) };
            })()`,
        );
        expect(alignment.left).toBeLessThanOrEqual(1);
        expect(alignment.top).toBeLessThanOrEqual(1);
        expect(
            await read(
                v,
                `(() => {
                    const panel = document.querySelector('#local-grid .dg-multiselect-panel');
                    const rect = panel.getBoundingClientRect();
                    const hit = document.elementFromPoint(rect.left + 4, rect.top + 4);
                    return panel.contains(hit);
                })()`,
            ),
        ).toBe(true);
        expect(
            await read(
                v,
                "getComputedStyle(document.querySelector('#local-grid .dg-multiselect-trigger'), '::after').content",
            ),
        ).not.toBe("none");

        // Popover toggles declaratively through the invoker relationship.
        await v.click("#local-grid .dg-multiselect-trigger");
        await waitFor(v, "!document.querySelector('#local-grid .dg-multiselect-panel').matches(':popover-open')");
        await v.click("#local-grid .dg-multiselect-trigger");
        await waitFor(v, "document.querySelector('#local-grid .dg-multiselect-panel').matches(':popover-open')");

        // Native light-dismiss leaves the grid's query untouched.
        await v.click("body");
        await waitFor(v, "!document.querySelector('#local-grid .dg-multiselect-panel').matches(':popover-open')");
        await v.click("#local-grid .dg-multiselect-trigger");
        await waitFor(v, "document.querySelector('#local-grid .dg-multiselect-panel').matches(':popover-open')");

        const check = (value, checked) =>
            `(() => {
                const box = document.querySelector('#local-grid .dg-multiselect input[data-value="${value}"]');
                box.checked = ${checked};
                box.dispatchEvent(new Event('change', { bubbles: true }));
            })()`;
        await v.evaluate(
            "window.initialMultiSelectPanel = document.querySelector('#local-grid .dg-multiselect-panel')",
        );
        const expectPanelUsable = async () => {
            await v.evaluate("new Promise((resolve) => requestAnimationFrame(resolve))");
            const state = JSON.parse(
                await read(
                    v,
                    `JSON.stringify((() => {
                        const panel = document.querySelector('#local-grid .dg-multiselect-panel');
                        return {
                            connected: panel?.isConnected ?? false,
                            open: panel?.matches(':popover-open') ?? false,
                            same: panel === window.initialMultiSelectPanel,
                        };
                    })())`,
                ),
            );
            expect(state).toEqual({ connected: true, open: true, same: true });
        };

        // Each change applies immediately; the panel must stay open and keep
        // the same usable nodes instead of being rebuilt by the reload
        await v.evaluate(check("Acme", true));
        await waitFor(
            v,
            "!window.grid.hasAttribute('data-loading') && window.grid.query.filters.company.value.length === 1",
        );
        expect(await read(v, "JSON.stringify(window.grid.query.filters.company)")).toBe(
            JSON.stringify({ operator: "in", value: ["Acme"] }),
        );
        await expectPanelUsable();
        expect(await read(v, "document.querySelectorAll('#local-grid tbody tr.dg-data-row').length")).toBe(10);

        await v.evaluate(check("Google", true));
        await waitFor(
            v,
            "!window.grid.hasAttribute('data-loading') && window.grid.query.filters.company.value.length === 2",
        );
        expect(await read(v, "JSON.stringify(window.grid.query.filters.company.value)")).toBe(
            JSON.stringify(["Acme", "Google"]),
        );
        await expectPanelUsable();

        await v.evaluate(check("Acme", false));
        await waitFor(
            v,
            "!window.grid.hasAttribute('data-loading') && window.grid.query.filters.company.value.length === 1",
        );
        expect(await read(v, "JSON.stringify(window.grid.query.filters.company.value)")).toBe(
            JSON.stringify(["Google"]),
        );
        await expectPanelUsable();

        // Unchecking everything drops the filter entirely
        await v.evaluate(check("Google", false));
        await waitFor(
            v,
            "!window.grid.hasAttribute('data-loading') && window.grid.query.filters.company === undefined",
        );
        await expectPanelUsable();
        expect(await read(v, "document.querySelectorAll('#local-grid tbody tr.dg-data-row').length")).toBe(10);

        // Escape dismisses the panel; Chrome also exposes native focus restoration.
        await v.evaluate(`(() => {
            document.querySelector('#local-grid .dg-multiselect-panel input').focus();
        })()`);
        await v.press("Escape");
        await waitFor(v, "!document.querySelector('#local-grid .dg-multiselect-panel').matches(':popover-open')");
        // Bun's WKWebView backend closes the native popover on Escape but does
        // not expose WebKit's invoker focus restoration through activeElement
        // or the derived :focus-visible styling. Keep testing that native
        // focus contract on the Chrome backend.
        if (IS_CHROME_BACKEND) {
            expect(await read(v, "document.activeElement.className.includes('dg-multiselect-trigger')")).toBe(true);
            const focus = JSON.parse(
                await read(
                    v,
                    `JSON.stringify((() => {
                        const style = getComputedStyle(document.querySelector('#local-grid .dg-multiselect'));
                        return {
                            outlineStyle: style.outlineStyle,
                            outlineWidth: style.outlineWidth,
                            outlineOffset: style.outlineOffset,
                            boxShadow: style.boxShadow,
                        };
                    })())`,
                ),
            );
            expect(focus.outlineStyle).toBe("solid");
            expect(focus.outlineWidth).toBe("2px");
            expect(focus.outlineOffset).toBe("-2px");
            expect(focus.boxShadow).toBe("none");
        }
        expect(
            await read(
                v,
                "getComputedStyle(document.querySelector('#local-grid .dg-multiselect-trigger')).outlineStyle",
            ),
        ).toBe("none");
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "responsive mode hides columns on a narrow viewport",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        await v.evaluate(`(() => window.grid.setAttribute('responsive', ''))()`);
        await v.resize(380, 700);
        await waitFor(v, "document.querySelectorAll('#local-grid thead tr.dg-head-columns th[hidden]').length > 0");
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "row actions use a native popover anchored to the invoking toggle",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        await v.evaluate(`(() => {
            window.grid.options.collapseActions = true;
            window.grid.renderTable();
            window.grid.renderBody();
        })()`);
        await waitFor(v, "document.querySelectorAll('#local-grid .dg-actions-toggle').length > 1");
        // One shared popover has one toggle per row; the menu must follow the
        // row that was actually clicked, not the first matching invoker.
        await v.evaluate(`(() => document.querySelectorAll('#local-grid .dg-actions-toggle')[3].click())()`);
        await waitFor(v, "document.querySelector('#local-grid .dg-actions-menu').matches(':popover-open')");

        const alignment = await read(
            v,
            `(() => {
                const toggle = document.querySelectorAll('#local-grid .dg-actions-toggle')[3].getBoundingClientRect();
                const menu = document.querySelector('#local-grid .dg-actions-menu').getBoundingClientRect();
                return {
                    right: Math.abs(menu.right - toggle.right),
                    top: Math.abs(menu.top - toggle.bottom),
                };
            })()`,
        );
        expect(alignment.right).toBeLessThanOrEqual(1);
        expect(alignment.top).toBeLessThanOrEqual(1);

        await v.press("Escape");
        await waitFor(v, "!document.querySelector('#local-grid .dg-actions-menu').matches(':popover-open')");

        await v.click("#local-grid .dg-actions-toggle");
        await waitFor(v, "document.querySelector('#local-grid .dg-actions-menu').matches(':popover-open')");
        await v.evaluate(`(() => window.grid.renderBody())()`);
        await waitFor(v, "!document.querySelector('#local-grid .dg-actions-menu').matches(':popover-open')");
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS || !IS_CHROME_BACKEND)(
    "a header right click opens the column menu as a native popover at the pointer",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        // Chromium bug: when a `contextmenu` event opens a `popover="auto"`
        // menu, the browser can immediately light-dismiss it during the same
        // right-click gesture. The upstream WHATWG issue and the Chrome fix are
        // tracked here: https://github.com/whatwg/html/issues/10905
        // and the Blink change is slated for Chrome 153.
        const chromeVersion = Number((/Chrome\/(\d+)/.exec(await v.evaluate("navigator.userAgent")) ?? [])[1] ?? 0);
        if (chromeVersion && chromeVersion < 153) {
            return;
        }

        // Open it once from a header button first: a right click elsewhere
        // replaces that positioning instead of drifting back to the old header.
        const grid = "document.querySelector('#local-grid')";
        await v.evaluate(`${grid}.setAttribute('reorder', '')`);
        const firstToggle = `${grid}.querySelector('th[field="age"] .dg-column-menu-toggle')`;
        await waitFor(v, `${firstToggle} !== null`);
        await v.evaluate(`${firstToggle}.click()`);
        await waitFor(v, "document.querySelector('#local-grid .dg-column-menu').matches(':popover-open')");

        await v.evaluate(`(() => {
            window.contextMenuEvent = null;
            document.addEventListener('contextmenu', (event) => {
                window.contextMenuEvent = {
                    trusted: event.isTrusted,
                    defaultPrevented: event.defaultPrevented,
                    clientX: event.clientX,
                    clientY: event.clientY,
                };
            }, { once: true });
        })()`);
        const point = await read(
            v,
            `(() => {
                const rect = document.querySelector('#local-grid thead tr.dg-head-columns th[data-column-id="company"]').getBoundingClientRect();
                return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
            })()`,
        );
        await v.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
        await v.cdp("Input.dispatchMouseEvent", {
            type: "mousePressed",
            x: point.x,
            y: point.y,
            button: "right",
            buttons: 2,
            clickCount: 1,
        });
        await v.cdp("Input.dispatchMouseEvent", {
            type: "mouseReleased",
            x: point.x,
            y: point.y,
            button: "right",
            buttons: 0,
            clickCount: 1,
        });
        // The menu moves to the pointer once its toggle event runs: wait for
        // that state rather than the placement left by the first opening.
        await waitFor(
            v,
            `(() => {
                const menu = document.querySelector('#local-grid .dg-column-menu');
                const event = window.contextMenuEvent;
                if (!event || !menu.matches(':popover-open')) {
                    return false;
                }
                const rect = menu.getBoundingClientRect();
                return event.clientX >= rect.left - 1 && event.clientX <= rect.right + 1;
            })()`,
        );

        const state = await read(
            v,
            `({
                event: window.contextMenuEvent,
                // DOMRect does not cross the WebView bridge as numbers: serialize it.
                menu: document.querySelector('#local-grid .dg-column-menu').getBoundingClientRect().toJSON(),
                viewport: {
                    width: visualViewport?.width ?? document.documentElement.clientWidth,
                    height: visualViewport?.height ?? document.documentElement.clientHeight,
                },
            })`,
        );
        expect(state.event.trusted).toBe(true);
        expect(state.event.defaultPrevented).toBe(true);
        // The positioning engine owns the exact placement: it may switch to
        // end alignment, flip above, shift, or cap the height depending on the
        // viewport. Assert its portable contract instead of one formula: the
        // menu stays inside the viewport and opens at the pointer (the pointer
        // lies on the menu box, 1px tolerance for fractional geometry).
        const { menu, event, viewport } = state;
        expect(menu.left).toBeGreaterThanOrEqual(-1);
        expect(menu.top).toBeGreaterThanOrEqual(-1);
        expect(menu.right).toBeLessThanOrEqual(viewport.width + 1);
        expect(menu.bottom).toBeLessThanOrEqual(viewport.height + 1);
        expect(event.clientX).toBeGreaterThanOrEqual(menu.left - 1);
        expect(event.clientX).toBeLessThanOrEqual(menu.right + 1);
        expect(event.clientY).toBeGreaterThanOrEqual(menu.top - 1);
        expect(event.clientY).toBeLessThanOrEqual(menu.bottom + 1);
        // Vertically the menu opens below or flips above: an edge sits on it.
        expect(Math.min(Math.abs(menu.top - event.clientY), Math.abs(menu.bottom - event.clientY))).toBeLessThanOrEqual(
            1,
        );
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS || !IS_CHROME_BACKEND)(
    "the column menu and the Columns list open from the keyboard and return the focus",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");
        const grid = "document.querySelector('#local-grid')";
        const menu = `${grid}.querySelector('.dg-column-menu')`;
        const columns = `${grid}.querySelector('.dg-columns-menu')`;
        const toggle = `${grid}.querySelector('th[field="age"] .dg-column-menu-toggle')`;
        const active = "(document.activeElement?.dataset.action ?? document.activeElement?.className)";

        // Moving replaces the header drag: it is what earns a header button.
        await v.evaluate(`${grid}.setAttribute('reorder', '')`);
        await waitFor(v, `${toggle} !== null`);
        await v.evaluate(`${toggle}.focus()`);
        await v.press("Space");
        await waitFor(v, `${menu}.matches(':popover-open')`);
        await waitFor(v, `${active} === 'sortAscending'`);
        await v.press("Escape");
        await waitFor(v, `!${menu}.matches(':popover-open')`);
        await waitFor(v, `document.activeElement === ${toggle}`);

        // Visibility lives in the topbar Columns control.
        await v.evaluate(`${grid}.querySelector('.dg-columns-toggle').focus()`);
        await v.press("Space");
        await waitFor(v, `${columns}.matches(':popover-open')`);
        expect(await read(v, `${columns}.querySelectorAll('input').length`)).toBe(4);
        await waitFor(v, `document.activeElement === ${columns}.querySelector('input')`);
        await v.press("Escape");
        await waitFor(v, `!${columns}.matches(':popover-open')`);
        await waitFor(v, `document.activeElement === ${grid}.querySelector('.dg-columns-toggle')`);

        await v.evaluate(`${toggle}.focus()`);
        // An item runs the grid API: the header follows the query.
        await v.press("Space");
        await waitFor(v, `${menu}.matches(':popover-open')`);
        await v.evaluate(`${menu}.querySelector('[data-action="sortDescending"]').focus()`);
        await v.press("Space");
        await waitFor(v, `${grid}.querySelector('th[field="age"]').getAttribute('aria-sort') === 'descending'`);
        expect(await read(v, `${menu}.matches(':popover-open')`)).toBe(false);
        expect(await read(v, `JSON.stringify(${grid}.query.sort)`)).toBe('[{"field":"age","direction":"desc"}]');

        // Moving from the keyboard keeps the focus on the moved column.
        const fields = `[...${grid}.headerRow.children].map((th) => th.getAttribute('field')).filter(Boolean).join()`;
        expect(await read(v, fields)).toBe("id,name,age,company");
        await v.evaluate(`${toggle}.focus()`);
        await v.press("Space");
        await waitFor(v, `${menu}.matches(':popover-open')`);
        await v.evaluate(`${menu}.querySelector('[data-action="moveColumnRight"]').focus()`);
        await v.press("Space");
        await waitFor(v, `${fields} === 'id,name,company,age'`);
        await waitFor(v, `document.activeElement === ${toggle}`);

        // Hiding from the keyboard hands the focus to the neighbouring column.
        const companyToggle = `${grid}.querySelector('th[field="company"] .dg-column-menu-toggle')`;
        await v.evaluate(`${toggle}.focus()`);
        await v.press("Space");
        await waitFor(v, `${menu}.matches(':popover-open')`);
        await v.evaluate(`${menu}.querySelector('[data-action="hideColumn"]').focus()`);
        await v.press("Space");
        await waitFor(v, `${grid}.querySelector('th[field="age"]').hasAttribute('hidden')`);
        await waitFor(v, `document.activeElement === ${companyToggle}`);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS || !IS_CHROME_BACKEND)(
    "another column's menu button closes the shared menu, a second activation opens it there",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");
        const grid = "document.querySelector('#local-grid')";
        const menu = `${grid}.querySelector('.dg-column-menu')`;
        const ageToggle = `${grid}.querySelector('th[field="age"] .dg-column-menu-toggle')`;
        const companyToggle = `${grid}.querySelector('th[field="company"] .dg-column-menu-toggle')`;
        const active = "(document.activeElement?.dataset.action ?? '')";

        await v.evaluate(`${grid}.setAttribute('reorder', '')`);
        await waitFor(v, `${ageToggle} !== null && ${companyToggle} !== null`);
        await v.evaluate(`${ageToggle}.focus()`);
        await v.press("Space");
        await waitFor(v, `${menu}.matches(':popover-open')`);
        await waitFor(v, `${active} === 'sortAscending'`);

        // The native toggle action: the shared menu closes first.
        await v.evaluate(`${companyToggle}.focus()`);
        await v.press("Space");
        await waitFor(v, `!${menu}.matches(':popover-open')`);
        await waitFor(v, `${ageToggle}.getAttribute('aria-expanded') === 'false'`);

        await v.press("Space");
        await waitFor(
            v,
            `${menu}.matches(':popover-open') && window.grid.getPlugin('ContextMenu').columnId === 'company'`,
        );
        await waitFor(v, `${active} === 'sortAscending'`);
        expect(await read(v, `${companyToggle}.getAttribute('aria-expanded')`)).toBe("true");

        await v.press("Escape");
        await waitFor(v, `!${menu}.matches(':popover-open')`);
        await waitFor(v, `document.activeElement === ${companyToggle}`);
        await v.press("Space");
        await waitFor(v, `${menu}.matches(':popover-open')`);
        // Activating the same header button again toggles it closed.
        await v.evaluate(`${companyToggle}.focus()`);
        await v.press("Space");
        await waitFor(v, `!${menu}.matches(':popover-open')`);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "removing a grid with an open column menu stops following the menu",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");
        const grid = "document.querySelector('#local-grid')";
        const toggle = `${grid}.querySelector('th[field="age"] .dg-column-menu-toggle')`;

        // The positioning engine follows a panel through a ResizeObserver:
        // record what stays observed.
        await v.evaluate(`(() => {
            window.observedMenus = new Map();
            const { observe, disconnect } = ResizeObserver.prototype;
            ResizeObserver.prototype.observe = function (target, ...rest) {
                window.observedMenus.set(this, [...(window.observedMenus.get(this) ?? []), target]);
                return observe.call(this, target, ...rest);
            };
            ResizeObserver.prototype.disconnect = function () {
                window.observedMenus.delete(this);
                return disconnect.call(this);
            };
        })()`);
        const followed = `(() => {
            const menu = window.removedMenu ?? ${grid}?.querySelector('.dg-column-menu');
            return [...window.observedMenus.values()].some((targets) => targets.includes(menu));
        })()`;

        await v.evaluate(`${grid}.setAttribute('reorder', '')`);
        await waitFor(v, `${toggle} !== null`);
        await v.evaluate(`${toggle}.focus()`);
        await v.press("Space");
        await waitFor(v, `${grid}.querySelector('.dg-column-menu').matches(':popover-open')`);
        await waitFor(v, followed);

        await v.evaluate(`(() => {
            window.removedMenu = ${grid}.querySelector('.dg-column-menu');
            ${grid}.remove();
        })()`);
        // The grid releases its panels in its deferred disconnect.
        await waitFor(v, `!${followed}`);
        expect(await read(v, followed)).toBe(false);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "another popover keeps the focus it receives while the column menu closes",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");
        const grid = "document.querySelector('#local-grid')";
        const menu = `${grid}.querySelector('.dg-column-menu')`;
        const ageToggle = `${grid}.querySelector('th[field="age"] .dg-column-menu-toggle')`;

        await v.evaluate(`${grid}.setAttribute('reorder', '')`);
        await waitFor(v, `${ageToggle} !== null`);
        await v.evaluate(`${ageToggle}.focus()`);
        await v.press("Space");
        await waitFor(v, `(document.activeElement?.dataset.action ?? '') === 'sortAscending'`);

        // Showing the host popover hides the menu synchronously, while its
        // toggle event is queued. The input focus lands before that event.
        await v.evaluate(`(() => {
            const other = document.createElement('div');
            other.id = 'host-popover';
            other.popover = 'auto';
            const input = document.createElement('input');
            input.id = 'host-popover-input';
            other.appendChild(input);
            document.body.appendChild(other);
            other.showPopover();
            input.focus();
        })()`);
        await v.evaluate("new Promise((resolve) => setTimeout(resolve, 100))");
        expect(await read(v, `!${menu}.matches(':popover-open')`)).toBe(true);
        expect(await read(v, "document.activeElement?.id")).toBe("host-popover-input");
        await v.evaluate("document.querySelector('#host-popover')?.hidePopover()");
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "removing a grid closes and releases an open Filters panel without flushing typing",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await v.evaluate(`(async () => {
            const { default: DataGrid, ArrayDataSource } = await import('/dist/data-grid.js');
            window.filterRemovalGrid = new DataGrid({
                columns: [{ field: 'name' }],
                dataSource: new ArrayDataSource([{ id: 1, name: 'Ada' }]),
                filterable: true,
                filterDisplay: 'menu',
                filterDelay: 30,
            });
            document.body.appendChild(window.filterRemovalGrid);
        })()`);
        await waitFor(v, "window.filterRemovalGrid?.isConnected && window.filterRemovalGrid.rows.length > 0");
        const grid = "window.filterRemovalGrid";
        const panel = `${grid}.querySelector('.dg-filter-panel')`;

        await v.evaluate(`${grid}.showFilters('name')`);
        await waitFor(v, `${panel}.matches(':popover-open')`);
        await v.evaluate(`(() => {
            const control = ${panel}.querySelector('[data-name="name"]');
            control.value = 'Ada';
            control.dispatchEvent(new Event('input', { bubbles: true }));
            ${grid}.remove();
        })()`);
        await v.evaluate("new Promise((resolve) => setTimeout(resolve, 100))");
        expect(await read(v, `${panel}.matches(':popover-open')`)).toBe(false);
        expect(await read(v, `${panel}.childElementCount`)).toBe(0);
        expect(await read(v, `${grid}.query.filters?.name ?? null`)).toBeNull();

        await v.evaluate(`document.body.appendChild(${grid})`);
        await waitFor(v, `${grid}.isConnected`);
        await v.evaluate(`${grid}.showFilters('name')`);
        await waitFor(v, `${panel}.matches(':popover-open') && ${panel}.querySelector('[data-name="name"]') !== null`);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "editing a filter opened from its chip keeps the panel open and focused",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await v.evaluate(`(async () => {
            const { default: DataGrid, ArrayDataSource } = await import('/dist/data-grid.js');
            window.chipFilterGrid = new DataGrid({
                id: 'chip-filter-grid',
                columns: [{ field: 'name' }],
                dataSource: new ArrayDataSource([{ id: 1, name: 'Ada' }, { id: 2, name: 'Grace' }]),
                filterable: true,
                filterDisplay: 'menu',
                filterDelay: 30,
                initialQuery: { filters: { name: 'A' } },
            });
            document.body.appendChild(window.chipFilterGrid);
        })()`);
        await waitFor(v, "window.chipFilterGrid?.isConnected && window.chipFilterGrid.rows.length > 0");
        const grid = "window.chipFilterGrid";
        const panel = `${grid}.querySelector('.dg-filter-panel')`;
        const control = `${panel}.querySelector('[data-name="name"]')`;

        await v.evaluate(`${grid}.querySelector('.dg-filter-chip-label').click()`);
        await waitFor(v, `${panel}.matches(':popover-open') && ${control} !== null`);
        await v.evaluate(`(() => { ${control}.focus(); ${control}.setSelectionRange(1, 1); })()`);
        await v.type("d");
        await v.evaluate("new Promise((resolve) => setTimeout(resolve, 120))");
        expect(await read(v, `${panel}.matches(':popover-open')`)).toBe(true);
        expect(await read(v, `document.activeElement === ${control}`)).toBe(true);

        await v.type("a");
        await waitFor(v, `${grid}.query.filters?.name?.value === 'Ada'`);
        expect(await read(v, `${panel}.matches(':popover-open')`)).toBe(true);
        expect(await read(v, `document.activeElement === ${control}`)).toBe(true);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "refreshing a focused chip preserves its focus",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await v.evaluate(`(async () => {
            const { default: DataGrid, ArrayDataSource } = await import('/dist/data-grid.js');
            window.focusedChipGrid = new DataGrid({
                columns: [{ field: 'name' }],
                dataSource: new ArrayDataSource([{ id: 1, name: 'Ada' }]),
                filterable: true,
                filterDisplay: 'menu',
                initialQuery: { filters: { name: 'A' } },
            });
            document.body.appendChild(window.focusedChipGrid);
        })()`);
        await waitFor(v, "window.focusedChipGrid?.isConnected && window.focusedChipGrid.rows.length > 0");
        const grid = "window.focusedChipGrid";
        const chip = `${grid}.querySelector('.dg-filter-chip-label')`;

        await v.evaluate(`${chip}.focus()`);
        expect(await read(v, `document.activeElement === ${chip}`)).toBe(true);
        await v.evaluate(`${grid}.setQuery({ filters: { name: 'Ad' } })`);
        await waitFor(v, `${grid}.query.filters?.name?.value === 'Ad'`);
        await waitFor(v, `document.activeElement === ${chip}`);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "a host button color rule does not recolor sort headers",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        const color = await read(
            v,
            "getComputedStyle(document.querySelector('#local-grid thead th.dg-sortable button.dg-sort')).color",
        );
        expect(color.toLowerCase()).toBe("rgb(107, 114, 128)"); // --dg-header-color (muted)
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "responsive hides then restores columns across a shrink/grow sequence",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");
        await v.evaluate(`(() => window.grid.setAttribute('responsive', ''))()`);

        const hiddenFields = () => "window.grid.options.columns.filter(c => c.responsiveHidden).map(c => c.field)";
        const hiddenJson = () => `JSON.stringify(${hiddenFields()})`;

        await v.resize(1280, 900);
        await waitFor(v, `${hiddenJson()} === '[]'`);

        await v.resize(640, 900);
        await waitFor(v, `${hiddenFields()}.length > 0`);
        const at640 = await read(v, hiddenJson());

        await v.resize(400, 900);
        await waitFor(v, `${hiddenFields()}.length > ${JSON.parse(at640).length}`);
        const at400 = await read(v, hiddenJson());
        expect(JSON.parse(at400).length).toBeGreaterThan(JSON.parse(at640).length);
        // Header and body must agree on the hidden columns
        expect(
            await read(
                v,
                "document.querySelector('#local-grid thead th[data-column-id=\"company\"]').hasAttribute('hidden')",
            ),
        ).toBe(true);
        expect(
            await read(
                v,
                "document.querySelector('#local-grid tbody td[data-column-id=\"company\"]').hasAttribute('hidden')",
            ),
        ).toBe(true);

        await v.resize(640, 900);
        await waitFor(v, `${hiddenFields()}.length === ${JSON.parse(at640).length}`);

        await v.resize(1280, 900);
        await waitFor(v, `${hiddenJson()} === '[]'`);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "responsive state is idempotent at a fixed width",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");
        await v.evaluate(`(() => window.grid.setAttribute('responsive', ''))()`);

        const hiddenFields = () => "window.grid.options.columns.filter(c => c.responsiveHidden).map(c => c.field)";
        const hiddenJson = () => `JSON.stringify(${hiddenFields()})`;

        await v.resize(500, 900);
        await waitFor(v, `${hiddenFields()}.length > 0`);
        const snapshot = await read(v, hiddenJson());

        // Hold the width: the hidden set must never change again
        for (let i = 0; i < 12; i++) {
            await new Promise((resolve) => setTimeout(resolve, 100));
            expect(await read(v, hiddenJson())).toBe(snapshot);
        }
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "a selected row overrides stripes and then restores the baseline backgrounds",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        const rowBg = (n) =>
            `getComputedStyle(document.querySelectorAll('#local-grid tbody tr')[${n}]).backgroundColor`;
        const baseline = await read(v, `JSON.stringify([${rowBg(0)}, ${rowBg(1)}, ${rowBg(2)}])`);

        await v.evaluate("window.grid.selectAll()");
        // Wait for the 120ms background transition to settle
        await waitFor(v, `${rowBg(0)} !== 'rgba(0, 0, 0, 0)'`);
        await new Promise((resolve) => setTimeout(resolve, 200));

        const bgs = await read(v, `JSON.stringify([${rowBg(0)}, ${rowBg(1)}, ${rowBg(2)}])`);
        const [first, second, third] = JSON.parse(bgs);
        expect(second).toBe(first);
        expect(third).toBe(first);

        // Deselecting restores each row's original background state.
        await v.evaluate("window.grid.clearSelection()");
        await waitFor(v, "document.querySelectorAll('#local-grid tbody tr[data-selected]').length === 0");
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(await read(v, `JSON.stringify([${rowBg(0)}, ${rowBg(1)}, ${rowBg(2)}])`)).toBe(baseline);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "responsive start-open keeps details and protects active columns across resize",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.stacked && window.stacked.rows.length > 0");

        const childRows = () => "document.querySelectorAll('#stacked-grid tbody tr.dg-responsive-child-row').length";
        const hiddenFields = () => "window.stacked.options.columns.filter(c => c.responsiveHidden).map(c => c.field)";

        // Narrow grid: lower-priority columns hidden and details open by default
        await waitFor(v, `${childRows()} > 0`);
        expect(await read(v, childRows())).toBeGreaterThan(0);
        expect(await read(v, `document.querySelectorAll('#stacked-grid tbody tr.dg-data-row').length`)).toBe(20);

        // An actively sorted column is protected from hiding
        await v.evaluate("window.stacked.sortAsc('company')");
        await waitFor(v, `${hiddenFields()}.includes('company') === false`);
        expect(await read(v, `${hiddenFields()}.includes('company')`)).toBe(false);

        // Filtering re-renders the body but must keep the start-open details
        await v.evaluate("window.stacked.setSearch('Name 1')");
        await waitFor(v, `${childRows()} > 0`);

        // Widen: details disappear, cells restored
        await v.evaluate("window.stacked.style.width = '1200px'");
        await waitFor(v, `${childRows()} === 0`);
        expect(await read(v, hiddenFields())).toEqual([]);

        // Narrow again: details rebuild for the open rows
        await v.evaluate("window.stacked.style.width = '380px'");
        await waitFor(v, `${childRows()} > 0`);
        expect(await read(v, childRows())).toBeGreaterThan(0);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "the sticky header does not jump on the first pixel of scroll",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/${FIXTURE}`);
        await waitFor(v, "window.grid && window.grid.rows.length > 0");

        // Constrain the host so the .dg-scroll viewport (the table's scroll
        // area) is the vertical stick container for thead.
        await v.evaluate("window.grid.style.maxHeight = '200px'");
        await new Promise((resolve) => setTimeout(resolve, 150));

        const relTop = async () =>
            await read(
                v,
                "Number((document.querySelector('#local-grid thead').getBoundingClientRect().top - window.grid.scrollEl.getBoundingClientRect().top).toFixed(2))",
            );

        const atTop = await relTop();
        await v.evaluate("window.grid.scrollEl.scrollTop = 10");
        await new Promise((resolve) => setTimeout(resolve, 150));
        const scrolled = await relTop();

        // Subpixel: engaging the sticky state must not translate the header.
        expect(Math.abs(scrolled - atTop)).toBeLessThan(0.5);
    },
    TIMEOUT,
);
