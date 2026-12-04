/**
 * Whether the browser can render native Popover surfaces. The panels that use
 * the Popover API are positioned in JavaScript (see positionPopover.js), so a
 * browser with Popover support gets the full feature; every older browser
 * falls back to the ordinary controls.
 * @returns {Boolean}
 */
export function supportsPopover() {
    return "popover" in HTMLElement.prototype;
}

/**
 * Close a popover that may already be closed: the first Popover
 * implementations threw on a closed one instead of ignoring the call.
 * @param {HTMLElement|null|undefined} surface
 */
export function closePopover(surface) {
    try {
        surface?.hidePopover();
    } catch {
        // Already closed.
    }
}
