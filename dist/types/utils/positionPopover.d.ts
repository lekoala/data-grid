export type PopoverAnchor = HTMLElement | {
    x: number;
    y: number;
};
export type PopoverOpening = {
    anchor: PopoverAnchor | null;
    focus: boolean;
    placement?: import("@lekoala/floating").Placement;
};
export type PopoverPositioningOptions = {
    /**
     * CSS selector matching the popover panels to manage.
     */
    selector: string;
    /**
     * Desired placement; flip and shift keep the panel inside the viewport.
     */
    placement: import("@lekoala/floating").Placement;
    /**
     * Gap between the anchor and the panel, in pixels.
     */
    distance?: number;
    /**
     * Match the panel inline size to its trigger, like the former `anchor-size()`.
     */
    matchWidth?: boolean;
};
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
export declare function anchorPopover(panel: HTMLElement, anchor: PopoverAnchor | null, { focus, placement }?: {
    focus?: boolean;
    placement?: import("@lekoala/floating").Placement;
}): boolean;
/**
 * Stop tracking the open panels of `grid` that left the document. Removing an
 * open popover hides it without a `toggle` event, and the positioning engine
 * skips a detached panel without calling back: call this when the grid
 * disconnects, and after a rerender that replaces panels (the filter row).
 * @param {Element} grid
 */
export declare function releasePopovers(grid: Element): void;
/**
 * Ensure one delegated popover listener per grid and selector.
 * @param {Element} grid
 * @param {PopoverPositioningOptions} options
 */
export declare function attachPopoverPositioning(grid: Element, options: PopoverPositioningOptions): void;
//# sourceMappingURL=positionPopover.d.ts.map