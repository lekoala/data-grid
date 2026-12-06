import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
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

    // Removing the grid hides the panel without a toggle event, and the
    // engine skips a detached panel without calling back: it stays tracked.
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
    releasePopovers(outer);
    expect(tracked(panel)).toBe(true);
    releasePopovers(inner);
    expect(tracked(panel)).toBe(false);
});
