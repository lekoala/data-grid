import { afterAll, beforeAll, expect, test } from "bun:test";
import { ensureServer, IS_WINDOWS, read, stopServer, view, waitFor } from "./helpers.js";

const PAGE = "demo/ssr.html";
const TIMEOUT = 15000;

beforeAll(ensureServer);
afterAll(stopServer);

/** Requests served by the isolated JSON route of the server-rendered page. */
async function ssrRequests() {
    const response = await Bun.fetch(`${ensureServer()}/api/ssr-users/requests`);
    return /** @type {{ count: number }} */ (await response.json()).count;
}

test.skipIf(IS_WINDOWS)(
    "the grid starts from the server page without a request, then loads on the next interaction",
    async () => {
        const before = await ssrRequests();
        await using v = view();
        await v.navigate(`${ensureServer()}/${PAGE}?page=2`);
        await waitFor(v, 'document.querySelector("#ssr-grid.dg-initialized")');
        expect(await read(v, 'document.querySelector("#ssr-grid").query.page')).toBe(2);
        expect(await read(v, 'document.querySelector("#ssr-grid tbody tr.dg-data-row").textContent')).toContain(
            "First name 11",
        );
        expect(await ssrRequests()).toBe(before);

        // Space is the established keyboard activation primitive in this suite.
        await v.evaluate('document.querySelector("#ssr-grid .dg-btn-next").focus()');
        await v.press("Space");
        await waitFor(v, 'document.querySelector("#ssr-grid").rows[0]?.id === 21');
        expect(await read(v, 'document.querySelector("#ssr-grid").query.page')).toBe(3);
        expect(await ssrRequests()).toBe(before + 1);
    },
    TIMEOUT,
);

test.skipIf(IS_WINDOWS)(
    "a searched closing script tag survives the round trip",
    async () => {
        const before = await ssrRequests();
        await using v = view();
        await v.navigate(`${ensureServer()}/${PAGE}?search=%3C/script%3E`);
        await waitFor(v, 'document.querySelector("#ssr-grid.dg-initialized")');
        expect(await read(v, 'document.querySelector("#ssr-grid").query.search')).toBe("</script>");
        expect(await read(v, 'document.querySelector("#ssr-grid").total')).toBe(0);
        expect(await ssrRequests()).toBe(before);
    },
    TIMEOUT,
);
