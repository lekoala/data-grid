import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import DataGrid from "../data-grid.js";
import { ArrayDataSource } from "../src/data-source.js";
import { anchorPopover, attachPopoverPositioning, releasePopovers } from "../src/utils/positionPopover.js";

// The test DOM fires no popover toggle: dispatch the events the browser
// would, the geometry itself is covered by test/browser/ui.test.js.

/** @type {HTMLElement[]} */
const hosts = [];

// The positioning engine follows a panel through one ResizeObserver per
// subscription: record what is observed to see which subscriptions live.
/** @type {Map<ResizeObserver, Set<Element>>} */
const observed = new Map();
/** @type {Map<Element, Number>} */
const subscriptions = new Map();
const { observe, disconnect } = ResizeObserver.prototype;

beforeAll(() => {
    ResizeObserver.prototype.observe = function (target, ...rest) {
        const targets = observed.get(this) ?? new Set();
        observed.set(this, targets.add(target));
        subscriptions.set(target, (subscriptions.get(target) ?? 0) + 1);
        return observe.call(this, target, ...rest);
    };
    ResizeObserver.prototype.disconnect = function () {
        observed.delete(this);
        return disconnect.call(this);
    };
});

afterAll(() => {
    ResizeObserver.prototype.observe = observe;
    ResizeObserver.prototype.disconnect = disconnect;
});

/** @param {Element} element */
const tracked = (element) => [...observed.values()].some((targets) => targets.has(element));

afterEach(() => {
    for (const host of hosts) {
        host.remove();
    }
    hosts.length = 0;
});

function setup() {
    const host = document.createElement("div");
    const panel = document.createElement("ul");
    panel.id = `panel-${hosts.length}`;
    panel.className = "panel";
    const item = document.createElement("button");
    panel.appendChild(item);
    host.appendChild(panel);
    document.body.appendChild(host);
    hosts.push(host);
    attachPopoverPositioning(host, { selector: ".panel", placement: "bottom-end" });
    return { host, panel, item };
}

/** @param {HTMLElement} host */
function invoker(host, panel) {
    const button = document.createElement("button");
    button.setAttribute("popovertarget", panel.id);
    button.setAttribute("aria-expanded", "false");
    host.appendChild(button);
    return button;
}

/**
 * @param {HTMLElement} panel
 * @param {"open"|"closed"} newState
 */
function toggle(panel, newState) {
    const event = new Event("toggle");
    Object.assign(event, { newState });
    panel.dispatchEvent(event);
}

/** @param {HTMLElement} button @param {Number} detail */
function click(button, detail) {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail }));
}

test("the clicked invoker anchors the opening and gets the focus back on close", () => {
    const { host, panel, item } = setup();
    const first = invoker(host, panel);
    const second = invoker(host, panel);

    click(second, 0);
    toggle(panel, "open");
    expect(second.getAttribute("aria-expanded")).toBe("true");
    expect(first.getAttribute("aria-expanded")).toBe("false");
    // A keyboard activation moves the focus in.
    expect(document.activeElement).toBe(item);

    // The focus left inside the hidden panel returns to its anchor.
    toggle(panel, "closed");
    expect(second.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(second);
});

test("a rerendered invoker is never reused: the next opening follows the current DOM", () => {
    const { host, panel } = setup();
    const stale = invoker(host, panel);
    click(stale, 1);
    toggle(panel, "open");
    // A rerender replaces the button while the panel is open.
    stale.remove();
    const fresh = invoker(host, panel);
    toggle(panel, "closed");
    expect(document.activeElement).not.toBe(stale);

    // A programmatic opening without an anchor falls back to the current invoker.
    anchorPopover(panel, null);
    toggle(panel, "open");
    expect(fresh.getAttribute("aria-expanded")).toBe("true");
    expect(stale.getAttribute("aria-expanded")).toBe("false");
    toggle(panel, "closed");
});

test("another panel's button used as an anchor keeps describing its own panel", () => {
    const { host, panel } = setup();
    const other = document.createElement("button");
    other.setAttribute("popovertarget", "another-panel");
    other.setAttribute("aria-expanded", "false");
    host.appendChild(other);

    anchorPopover(panel, other, { focus: true });
    toggle(panel, "open");
    expect(other.getAttribute("aria-expanded")).toBe("false");
    toggle(panel, "closed");
    expect(document.activeElement).toBe(other);
});

test("an anchor gone before closing hands the focus to the panel's single invoker", () => {
    const { host, panel, item } = setup();
    const toggleButton = invoker(host, panel);
    // A chip anchors the opening, then clearing its filter removes it.
    const chip = document.createElement("button");
    host.appendChild(chip);
    anchorPopover(panel, chip, { focus: true });
    toggle(panel, "open");
    expect(document.activeElement).toBe(item);
    chip.remove();
    toggle(panel, "closed");
    expect(document.activeElement).toBe(toggleButton);

    // Many invokers: no guess, the focus is not moved.
    invoker(host, panel);
    const other = document.createElement("button");
    host.appendChild(other);
    anchorPopover(panel, other, { focus: true });
    toggle(panel, "open");
    other.remove();
    toggle(panel, "closed");
    expect(document.activeElement).toBe(item);
});

test("a close and an open coalesced into one event release the previous anchor", () => {
    const { host, panel } = setup();
    const first = invoker(host, panel);
    const second = invoker(host, panel);
    click(first, 1);
    toggle(panel, "open");
    expect(first.getAttribute("aria-expanded")).toBe("true");

    anchorPopover(panel, second);
    toggle(panel, "open");
    expect(first.getAttribute("aria-expanded")).toBe("false");
    expect(second.getAttribute("aria-expanded")).toBe("true");
});

test("a removed grid stops tracking its open panels once released", () => {
    const { host, panel } = setup();
    click(invoker(host, panel), 1);
    toggle(panel, "open");
    expect(tracked(panel)).toBe(true);

    // A connected open panel is left alone. Removing the grid hides it
    // without a toggle event, and the engine skips a detached panel without
    // calling back: it stays tracked until released.
    releasePopovers(host);
    expect(tracked(panel)).toBe(true);
    host.remove();
    expect(tracked(panel)).toBe(true);
    releasePopovers(host);
    expect(tracked(panel)).toBe(false);
});

test("a grid nested in another handles its own panels alone", () => {
    const { host: outer } = setup();
    const inner = document.createElement("div");
    outer.appendChild(inner);
    attachPopoverPositioning(inner, { selector: ".panel", placement: "bottom-end" });
    const panel = document.createElement("ul");
    panel.id = "nested-panel";
    panel.className = "panel";
    inner.appendChild(panel);
    const button = invoker(inner, panel);

    click(button, 1);
    toggle(panel, "open");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    // Subscribed once, by the inner grid only.
    expect(subscriptions.get(panel)).toBe(1);
    // Only the inner grid releases its detached panel.
    inner.remove();
    releasePopovers(outer);
    expect(tracked(panel)).toBe(true);
    releasePopovers(inner);
    expect(tracked(panel)).toBe(false);
});

test("a nested grid's button never anchors or stands in for the outer grid's panel", () => {
    const { host: outer, panel } = setup();
    const own = invoker(outer, panel);
    const inner = document.createElement("div");
    outer.appendChild(inner);
    attachPopoverPositioning(inner, { selector: ".panel", placement: "bottom-end" });
    const foreign = invoker(inner, panel);
    // The nested button comes first in document order.
    outer.prepend(inner);

    click(foreign, 1);
    toggle(panel, "open");
    expect(own.getAttribute("aria-expanded")).toBe("true");
    expect(foreign.getAttribute("aria-expanded")).toBe("false");
    toggle(panel, "closed");
});

test("a rerender removing an open panel stops tracking it while the grid stays", async () => {
    DataGrid.unregisterPlugins();
    const grid = new DataGrid({
        columns: [{ field: "country", filterType: "select", filterMultiple: true }],
        filterable: true,
        dataSource: new ArrayDataSource([{ country: "BE" }, { country: "FR" }]),
    });
    hosts.push(grid);
    const connected = new Promise((resolve) => grid.addEventListener("connected", resolve, { once: true }));
    document.body.appendChild(grid);
    await connected;

    const panel = /** @type {HTMLElement} */ (grid.querySelector(".dg-head-filters .dg-multiselect-panel"));
    click(/** @type {HTMLElement} */ (grid.querySelector(".dg-multiselect-trigger")), 1);
    toggle(panel, "open");
    expect(tracked(panel)).toBe(true);

    // Rebuilding the header replaces the filter row: the open panel leaves
    // the document without a toggle event, the grid stays connected.
    grid.setAttribute("sortable", "false");
    expect(panel.isConnected).toBe(false);
    expect(grid.isConnected).toBe(true);
    expect(tracked(panel)).toBe(false);
});

test("an open panel armed after an unavailable first positioning keeps following its anchor", () => {
    const { host, panel } = setup();
    const button = invoker(host, panel);
    // A hidden surface cannot be measured: the first reposition() fails.
    panel.hidden = true;
    click(button, 1);
    toggle(panel, "open");
    // The subscription is armed regardless: a later geometry change retries.
    expect(tracked(panel)).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("true");

    panel.hidden = false;
    toggle(panel, "closed");
    expect(tracked(panel)).toBe(false);
});

test("a reopened panel is not measured under the height limit of its previous opening", () => {
    const { host, panel } = setup();
    const button = invoker(host, panel);
    // As the stylesheet does: min(250px, var(--available-height, 250px)).
    const limit = () => Number.parseFloat(panel.style.getPropertyValue("--available-height")) || 250;
    Object.defineProperties(panel, {
        offsetWidth: { value: 100 },
        offsetHeight: { get: () => Math.min(250, limit()) },
    });
    /** @param {Number} top */
    const openAt = (top) => {
        const rect = new DOMRect(10, top, 100, 20);
        button.getBoundingClientRect = () => rect;
        button.getClientRects = () => /** @type {any} */ ([rect]);
        click(button, 1);
        toggle(panel, "open");
        const result = { placement: panel.dataset.placement, height: panel.offsetHeight };
        toggle(panel, "closed");
        return result;
    };
    const { visualViewport } = window;
    /** @param {Number} height */
    const resize = (height) =>
        Object.defineProperty(window, "visualViewport", { configurable: true, value: { width: 1000, height } });
    try {
        // Little room below, none above.
        resize(120);
        expect(openAt(0)).toEqual({ placement: "bottom-end", height: 96 });
        // More room below than last time, but the whole panel only fits above.
        resize(700);
        expect(openAt(540)).toEqual({ placement: "top-end", height: 250 });
    } finally {
        Object.defineProperty(window, "visualViewport", { configurable: true, value: visualViewport });
    }
});

test("closing the Filters panel stops tracking a multi-select left open in it", async () => {
    // The browser hides the nested panel first, but its toggle event fires
    // after the Filters panel released its controls: on a detached node.
    const baseline = {
        show: HTMLElement.prototype.showPopover,
        hide: HTMLElement.prototype.hidePopover,
    };
    HTMLElement.prototype.showPopover = function () {
        toggle(this, "open");
    };
    HTMLElement.prototype.hidePopover = function () {
        const event = new Event("beforetoggle");
        Object.assign(event, { newState: "closed" });
        this.dispatchEvent(event);
        toggle(this, "closed");
    };
    try {
        DataGrid.unregisterPlugins();
        const grid = new DataGrid({
            columns: [{ field: "country", filterType: "select", filterMultiple: true }],
            filterable: true,
            filterDisplay: "menu",
            dataSource: new ArrayDataSource([{ country: "BE" }, { country: "FR" }]),
        });
        hosts.push(grid);
        const connected = new Promise((resolve) => grid.addEventListener("connected", resolve, { once: true }));
        document.body.appendChild(grid);
        await connected;

        grid.showFilters();
        const filters = /** @type {HTMLElement} */ (grid.querySelector(".dg-filter-panel"));
        const nested = /** @type {HTMLElement} */ (filters.querySelector(".dg-multiselect-panel"));
        click(/** @type {HTMLElement} */ (filters.querySelector(".dg-multiselect-trigger")), 1);
        toggle(nested, "open");
        expect(tracked(nested)).toBe(true);

        filters.hidePopover();
        expect(nested.isConnected).toBe(false);
        expect(tracked(nested)).toBe(false);
    } finally {
        HTMLElement.prototype.showPopover = baseline.show;
        HTMLElement.prototype.hidePopover = baseline.hide;
    }
});
