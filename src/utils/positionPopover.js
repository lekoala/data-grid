import { autoUpdate, reposition, repositionAt } from "@lekoala/floating";
import { closePopover } from "./popover.js";

/**
 * Wire the grid's popover panels to their anchor. The native Popover owns
 * opening, closing, top-layer rendering, light dismissal, Escape and focus
 * restoration; `@lekoala/floating` owns the geometry; the plugin that owns a
 * panel fills it and runs its actions. This module connects the two and
 * releases what it subscribed:
 *
 * - the anchor of an opening is the `[popovertarget]` button that was
 *   clicked (a panel shared by many buttons follows the one actually used),
 *   or the element or pointer position given to `anchorPopover()` before a
 *   programmatic `showPopover()`;
 * - while open, the panel follows an element anchor and closes when that
 *   anchor leaves the DOM (a rerendered header or row);
 * - a keyboard activation (click `detail` 0) or `anchorPopover(…, { focus })`
 *   moves the focus to the first enabled control of the open panel;
 * - on closing, the focus goes back to the anchor when the browser left it
 *   nowhere or inside the closed panel, and the invoker's `aria-expanded`, when
 *   it carries one, follows the panel.
 *
 * One delegated capture-phase `toggle` listener per grid covers panels
 * rebuilt by rerenders: the popover `toggle` event does not bubble. A grid
 * only handles its own panels and invokers, never those of a grid nested in
 * it (a grid in a row detail has its own wiring). Anchors are held per panel
 * only until it closes, so a rerender never leaves the grid holding detached
 * buttons; removing a grid or one of its panels drops the event that would
 * close it, so `releasePopovers()` stops what detached panels still track.
 *
 * @typedef {HTMLElement|{x: Number, y: Number}} PopoverAnchor
 *
 * @typedef {Object} PopoverOpening
 * @property {PopoverAnchor|null} anchor
 * @property {Boolean} focus
 * @property {import("@lekoala/floating").Placement} [placement]
 *
 * @typedef {Object} PopoverPositioningOptions
 * @property {String} selector CSS selector matching the popover panels to manage.
 * @property {import("@lekoala/floating").Placement} placement Desired placement; flip and shift keep the panel inside the viewport.
 * @property {Number} [distance] Gap between the anchor and the panel, in pixels.
 * @property {Boolean} [matchWidth] Match the panel inline size to its trigger, like the former `anchor-size()`.
 */

/**
 * Per grid: the managed selectors and the panels open right now.
 * @type {WeakMap<Element, { configs: Map<String, PopoverPositioningOptions>, open: Set<HTMLElement> }>}
 */
const GRIDS = new WeakMap();

/** The anchor of the next opening, per panel. @type {WeakMap<HTMLElement, PopoverOpening>} */
const PENDING = new WeakMap();

/**
 * The open panels: their anchor, positioning cleanup and wiring.
 * @type {WeakMap<HTMLElement, { anchor: PopoverAnchor|null, stop: (() => void)|null, grid: Element, config: PopoverPositioningOptions }>}
 */
const OPEN = new WeakMap();

const FOCUSABLE =
    'button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]:not([aria-disabled="true"])';

/**
 * Anchor `panel` for a programmatic opening. A closed panel takes the anchor
 * at its next `showPopover()`; an open one moves to it at once, within the
 * same frame (closing and reopening would paint one frame at the old place).
 * A null anchor falls back to the panel's `[popovertarget]` button.
 * @param {HTMLElement} panel
 * @param {PopoverAnchor|null} anchor
 * @param {{ focus?: Boolean, placement?: import("@lekoala/floating").Placement }} [options]
 * @returns {Boolean} Whether the panel was open and moved: no `showPopover()` needed
 */
export function anchorPopover(panel, anchor, { focus = false, placement } = {}) {
    PENDING.set(panel, { anchor, focus, placement });
    const current = OPEN.get(panel);
    if (!current || !isOpen(panel)) {
        return false;
    }
    open(current.grid, panel, current.config);
    return true;
}

/**
 * @param {HTMLElement} panel
 * @returns {Boolean}
 */
function isOpen(panel) {
    try {
        return panel.matches(":popover-open");
    } catch {
        return false;
    }
}

/**
 * Whether `element` belongs to `grid` itself rather than to a grid nested in
 * it: the nearest wired ancestor is `grid`.
 * @param {Element} grid
 * @param {Element} element
 * @returns {Boolean}
 */
function owns(grid, element) {
    for (let node = element.parentElement; node; node = node.parentElement) {
        if (GRIDS.has(node)) {
            return node === grid;
        }
    }
    return false;
}

/**
 * The panel's `[popovertarget]` buttons that `grid` owns, not those of a grid
 * nested in it.
 * @param {Element} grid
 * @param {HTMLElement} panel
 * @returns {HTMLElement[]}
 */
function invokers(grid, panel) {
    return /** @type {HTMLElement[]} */ (
        [...grid.querySelectorAll(`[popovertarget="${panel.id}"]`)].filter((invoker) => owns(grid, invoker))
    );
}

/**
 * Stop tracking the open panels of `grid` that left the document. Removing an
 * open popover hides it without a `toggle` event, and the positioning engine
 * skips a detached panel without calling back: call this when the grid
 * disconnects, and after a rerender that replaces panels (the filter row).
 * @param {Element} grid
 */
export function releasePopovers(grid) {
    const state = GRIDS.get(grid);
    for (const panel of state?.open ?? []) {
        if (!panel.isConnected) {
            OPEN.get(panel)?.stop?.();
            OPEN.delete(panel);
            PENDING.delete(panel);
            state?.open.delete(panel);
        }
    }
}

/**
 * Ensure one delegated popover listener per grid and selector.
 * @param {Element} grid
 * @param {PopoverPositioningOptions} options
 */
export function attachPopoverPositioning(grid, options) {
    let state = GRIDS.get(grid);
    if (!state) {
        const created = { configs: new Map(), open: new Set() };
        state = created;
        GRIDS.set(grid, created);
        grid.addEventListener("click", (event) => {
            const trigger = event.target instanceof Element ? event.target.closest("[popovertarget]") : null;
            const panel = trigger && grid.ownerDocument.getElementById(trigger.getAttribute("popovertarget") ?? "");
            if (trigger && panel && owns(grid, trigger) && owns(grid, panel)) {
                PENDING.set(panel, {
                    anchor: /** @type {HTMLElement} */ (trigger),
                    focus: /** @type {MouseEvent} */ (event).detail === 0,
                });
            }
        });
        grid.addEventListener(
            "toggle",
            (event) => {
                const panel = event.target;
                if (!(panel instanceof HTMLElement) || !owns(grid, panel)) {
                    return;
                }
                for (const [selector, config] of created.configs) {
                    if (panel.matches(selector)) {
                        onToggle(grid, panel, /** @type {Event & { newState?: String }} */ (event), config);
                        return;
                    }
                }
            },
            true,
        );
    }
    state.configs.set(options.selector, options);
}

/**
 * @param {Element} grid
 * @param {HTMLElement} panel
 * @param {Event & { newState?: String }} event
 * @param {PopoverPositioningOptions} config
 */
function onToggle(grid, panel, event, config) {
    if (event.newState === "open") {
        open(grid, panel, config);
        return;
    }
    PENDING.delete(panel);
    const previous = OPEN.get(panel);
    OPEN.delete(panel);
    GRIDS.get(grid)?.open.delete(panel);
    previous?.stop?.();
    if (previous?.anchor instanceof HTMLElement) {
        release(grid, panel, previous.anchor);
    }
}

/**
 * Bind an open panel to its anchor: the pending one, else its invoker.
 * @param {Element} grid
 * @param {HTMLElement} panel
 * @param {PopoverPositioningOptions} config
 */
function open(grid, panel, config) {
    const pending = PENDING.get(panel);
    PENDING.delete(panel);
    // A close and an open in the same task coalesce into one open event, and
    // an open panel can be moved: release the previous binding first.
    const previous = OPEN.get(panel);
    OPEN.delete(panel);
    GRIDS.get(grid)?.open.delete(panel);
    previous?.stop?.();
    if (!panel.isConnected) {
        // The panel left the document: nothing to position, but its former
        // invoker must not keep describing an open panel.
        if (previous?.anchor instanceof HTMLElement) {
            expand(panel, previous.anchor, false);
        }
        return;
    }
    const opening = pending ?? { anchor: null, focus: false };
    const anchor = opening.anchor ?? invokers(grid, panel)[0] ?? null;
    if (previous?.anchor instanceof HTMLElement && previous.anchor !== anchor) {
        expand(panel, previous.anchor, false);
    }
    // Or the panel would be measured under the height limit of its previous opening.
    panel.style.removeProperty("--available-height");
    /** @type {(() => void)|null} */
    let stop = null;
    if (anchor instanceof HTMLElement) {
        expand(panel, anchor, true);
        const placement = opening.placement ?? config.placement;
        /**
         * Position once, and keep following while the panel is open. A
         * geometry that is momentarily unavailable (`reposition()` returns
         * false for an anchor outside the viewport or a hidden panel) is not a
         * terminal state: the next scroll, resize or element resize retries.
         * Only a removed anchor or a closed panel stops for good.
         */
        const update = () => {
            if (!panel.isConnected) {
                OPEN.get(panel)?.stop?.();
                return false;
            }
            if (!anchor.isConnected) {
                closePopover(panel);
                return false;
            }
            if (config.matchWidth) {
                panel.style.inlineSize = `${anchor.getBoundingClientRect().width}px`;
            }
            reposition(anchor, panel, { placement, distance: config.distance ?? 0 });
            return true;
        };
        update();
        stop = autoUpdate(anchor, panel, update);
    } else if (anchor) {
        // A pointer position (right click): down from it, flipping above
        // when there is no room below, clamped inside the viewport.
        repositionAt(anchor.x, anchor.y, panel, {
            placement: opening.placement ?? "bottom-start",
            shiftPadding: 0,
        });
    }
    OPEN.set(panel, { anchor, stop, grid, config });
    GRIDS.get(grid)?.open.add(panel);
    if (opening.focus) {
        /** @type {HTMLElement|null} */ (panel.querySelector(FOCUSABLE))?.focus();
    }
}

/**
 * The panel closed: its invoker collapses, and the focus the browser left
 * nowhere (or inside the hidden panel) returns to the anchor. An anchor gone
 * meanwhile (a chip removed by clearing its filter) hands the focus to the
 * panel's native invoker when it has a single one (the Filters button); a
 * panel shared by many buttons (the column menu) has no fallback to guess.
 * @param {Element} grid
 * @param {HTMLElement} panel
 * @param {HTMLElement} anchor
 */
function release(grid, panel, anchor) {
    expand(panel, anchor, false);
    const doc = panel.ownerDocument;
    const active = doc.activeElement;
    if (active && active !== doc.body && !panel.contains(active)) {
        return;
    }
    const fallback = anchor.isConnected ? [] : invokers(grid, panel);
    (anchor.isConnected ? anchor : fallback.length === 1 ? fallback[0] : null)?.focus();
}

/**
 * Only the panel's own invoker reports its state, and only when it opted in
 * with an `aria-expanded` attribute: another panel's button used as an anchor
 * keeps describing its own panel.
 * @param {HTMLElement} panel
 * @param {HTMLElement} anchor
 * @param {Boolean} expanded
 */
function expand(panel, anchor, expanded) {
    if (anchor.hasAttribute("aria-expanded") && anchor.getAttribute("popovertarget") === panel.id) {
        anchor.setAttribute("aria-expanded", String(expanded));
    }
}
