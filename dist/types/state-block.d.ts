/** @typedef {import("./data-source.js").QueryState} QueryState */
/** @typedef {import("./data-source.js").PageResult} PageResult */
export type QueryState = import("./data-source.js").QueryState;
export type PageResult = import("./data-source.js").PageResult;
export type StateBlock = {
    /**
     * Query the server rendered
     */
    initialQuery?: Partial<QueryState>;
    /**
     * Page of that query
     */
    initialResult?: PageResult;
};
/**
 * Read the initial state a server rendered into a direct child
 * `<script type="application/json" data-state>`. The block is all or nothing
 * for the query: a malformed `initialQuery` also drops the result it labels,
 * while a malformed `initialResult` keeps a valid query. Diagnostics never
 * echo the payload.
 * @param {Element} host
 * @returns {StateBlock|null} Null when no direct block is present
 */
export declare function readStateBlock(host: Element): StateBlock | null;
//# sourceMappingURL=state-block.d.ts.map