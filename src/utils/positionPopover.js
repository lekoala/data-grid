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
 * rebuilt by rerenders: the popover `toggle` event does not bubble. Anchors are
 * held per panel only until it closes, so a rerender never leaves the grid
 * holding detached buttons.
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

/** @type {WeakMap<Element, Map<String, PopoverPositioningOptions>>} */
const CONFIGS = new WeakMap();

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
 * Ensure one delegated popover listener per grid and selector.
 * @param {Element} grid
 * @param {PopoverPositioningOptions} options
 */
export function attachPopoverPositioning(grid, options) {
    let configs = CONFIGS.get(grid);
    if (!configs) {
        const created = new Map();
        configs = created;
        CONFIGS.set(grid, created);
        grid.addEventListener("click", (event) => {
            const trigger = event.target instanceof Element ? event.target.closest("[popovertarget]") : null;
            const panel = trigger && grid.ownerDocument.getElementById(trigger.getAttribute("popovertarget") ?? "");
            if (panel) {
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
                if (!(panel instanceof HTMLElement)) {
                    return;
                }
                for (const [selector, config] of created) {
                    if (panel.matches(selector)) {
                        onToggle(grid, panel, /** @type {Event & { newState?: String }} */ (event), config);
                        return;
                    }
                }
            },
            true,
        );
    }
    configs.set(options.selector, options);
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
    previous?.stop?.();
    if (previous?.anchor instanceof HTMLElement) {
        release(panel, previous.anchor);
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
    previous?.stop?.();
    if (!panel.isConnected) {
        return;
    }
    const opening = pending ?? { anchor: null, focus: false };
    const anchor = opening.anchor ?? grid.querySelector(`[popovertarget="${panel.id}"]`);
    if (previous?.anchor instanceof HTMLElement && previous.anchor !== anchor) {
        expand(panel, previous.anchor, false);
    }
    /** @type {(() => void)|null} */
    let stop = null;
    if (anchor instanceof HTMLElement) {
        expand(panel, anchor, true);
        const placement = opening.placement ?? config.placement;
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
            return reposition(anchor, panel, { placement, distance: config.distance ?? 0 });
        };
        if (update()) {
            stop = autoUpdate(anchor, panel, update);
        }
    } else if (anchor) {
        // A pointer position (right click): down from it, flipping above
        // when there is no room below, clamped inside the viewport.
        repositionAt(anchor.x, anchor.y, panel, {
            placement: opening.placement ?? "bottom-start",
            shiftPadding: 0,
        });
    }
    OPEN.set(panel, { anchor, stop, grid, config });
    if (opening.focus) {
        /** @type {HTMLElement|null} */ (panel.querySelector(FOCUSABLE))?.focus();
    }
}

/**
 * The panel closed: its invoker collapses, and the focus the browser left
 * nowhere (or inside the hidden panel) returns to the anchor.
 * @param {HTMLElement} panel
 * @param {HTMLElement} anchor
 */
function release(panel, anchor) {
    expand(panel, anchor, false);
    const doc = panel.ownerDocument;
    const active = doc.activeElement;
    if (anchor.isConnected && (!active || active === doc.body || panel.contains(active))) {
        anchor.focus();
    }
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
