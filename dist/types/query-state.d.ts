/** @typedef {import("./data-source.js").FilterState} FilterState */
/** @typedef {import("./data-source.js").QueryState} QueryState */
export type FilterState = import("./data-source.js").FilterState;
export type QueryState = import("./data-source.js").QueryState;
/**
 * Build a fresh, normalized query state.
 * @param {?QueryState} [query]
 * @returns {QueryState}
 */
export declare function normalizeQuery(query?: QueryState | null): QueryState;
/**
 * Whether two queries request the same result once normalized. Sort order is
 * significant; filter keys are not (object insertion order carries no meaning).
 * Array filter values keep their order. Returns false when equality cannot
 * be established.
 * @param {?QueryState} a
 * @param {?QueryState} b
 * @returns {Boolean}
 */
export declare function sameQuery(a: QueryState | null, b: QueryState | null): boolean;
//# sourceMappingURL=query-state.d.ts.map