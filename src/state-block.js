/** @typedef {import("./data-source.js").QueryState} QueryState */
/** @typedef {import("./data-source.js").PageResult} PageResult */

/**
 * @typedef {Object} StateBlock
 * @property {Partial<QueryState>} [initialQuery] Query the server rendered
 * @property {PageResult} [initialResult] Page of that query
 */

const SELECTOR = ':scope > script[type="application/json"][data-state]';

/**
 * Read the initial state a server rendered into a direct child
 * `<script type="application/json" data-state>`. The block is all or nothing
 * for the query: a malformed `initialQuery` also drops the result it labels,
 * while a malformed `initialResult` keeps a valid query. Diagnostics never
 * echo the payload.
 * @param {Element} host
 * @returns {StateBlock|null} Null when no direct block is present
 */
export function readStateBlock(host) {
    const scripts = host.querySelectorAll(SELECTOR);
    if (scripts.length === 0) {
        return null;
    }
    if (scripts.length > 1) {
        warn("only one direct data-state block is allowed; all ignored");
        return {};
    }
    let value;
    try {
        value = JSON.parse(scripts[0].textContent || "");
    } catch {
        warn("data-state must contain valid JSON; ignored");
        return {};
    }
    if (!isObject(value)) {
        warn("data-state must contain a JSON object; ignored");
        return {};
    }
    /** @type {StateBlock} */
    const state = {};
    if (value.initialQuery !== undefined) {
        if (!isQuery(value.initialQuery)) {
            warn("data-state initialQuery is malformed; block ignored");
            return {};
        }
        state.initialQuery = value.initialQuery;
    }
    if (value.initialResult !== undefined) {
        if (isResult(value.initialResult)) {
            state.initialResult = value.initialResult;
        } else {
            warn("data-state initialResult is malformed; the page will be loaded");
        }
    }
    return state;
}

/** @param {String} message */
function warn(message) {
    console.warn(`data-grid: ${message}`);
}

/**
 * @param {any} value
 * @returns {value is Record<string, any>}
 */
function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {any} value */
function isPositiveInteger(value) {
    return Number.isInteger(value) && value >= 1;
}

/**
 * Shape check before normalizeQuery(), which would silently repair it.
 * @param {any} query
 * @returns {Boolean}
 */
function isQuery(query) {
    if (!isObject(query)) {
        return false;
    }
    const { page, pageSize, search, sort, filters } = query;
    if (page !== undefined && !isPositiveInteger(page)) return false;
    if (pageSize !== undefined && !isPositiveInteger(pageSize)) return false;
    if (search !== undefined && typeof search !== "string") return false;
    if (
        sort !== undefined &&
        !(
            Array.isArray(sort) &&
            sort.every(
                (entry) =>
                    isObject(entry) &&
                    typeof entry.field === "string" &&
                    entry.field !== "" &&
                    (entry.direction === undefined || entry.direction === "asc" || entry.direction === "desc"),
            )
        )
    ) {
        return false;
    }
    if (filters !== undefined) {
        if (!(isObject(filters) && Object.values(filters).every(isFilter))) {
            return false;
        }
    }
    return true;
}

/**
 * @param {any} filter
 * @returns {Boolean}
 */
function isFilter(filter) {
    return isObject(filter) && typeof filter.operator === "string" && filter.operator !== "";
}

/**
 * Shape check before applyResult(): parseResult() alone would turn a result
 * without rows into an empty page and hide a malformed server payload.
 * Totals, metadata and hasMore keep their usual normalization downstream.
 * @param {any} result
 * @returns {Boolean}
 */
function isResult(result) {
    return (
        isObject(result) &&
        Array.isArray(result.rows) &&
        result.rows.every(isObject) &&
        (result.hasMore === undefined || typeof result.hasMore === "boolean") &&
        (result.meta === undefined || isObject(result.meta))
    );
}
