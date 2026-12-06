import { afterEach, expect, test } from "bun:test";
import { anchorPopover, attachPopoverPositioning } from "../src/utils/positionPopover.js";

// The test DOM fires no popover toggle: dispatch the events the browser
// would, the geometry itself is covered by test/browser/ui.test.js.

/** @type {HTMLElement[]} */
const hosts = [];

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
