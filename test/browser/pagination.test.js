import { afterAll, beforeAll, expect, test } from "bun:test";
import { ensureServer, IS_WINDOWS, read, stopServer, view, waitFor } from "./helpers.js";

beforeAll(ensureServer);
afterAll(stopServer);

test.skipIf(IS_WINDOWS)(
    "the responsive footer keeps the results window and page controls on one line when they fit",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/demo/responsive.html`);
        const frame = "document.querySelector('#responsive-frame')";
        const grid = "document.querySelector('#responsive-demo data-grid')";
        const footer = `${grid}.footerEl`;
        const compact = `(${footer}.querySelector('.dg-btn-first').getClientRects().length === 0)`;
        const inputWidth = `${footer}.querySelector('.dg-input-page').offsetWidth`;
        await waitFor(v, `${grid}?.rows.length === 15 && !${grid}.loading`);
        await v.evaluate(`${grid}.setQuery({ page: 2 })`);
        await waitFor(v, `${grid}.query.page === 2 && !${grid}.loading`);
        const regularWidth = await read(v, inputWidth);
        const oneLine = `(() => {
            const range = ${footer}.querySelector('.dg-page-range').getBoundingClientRect();
            const pager = ${footer}.querySelector('.dg-pagination').getBoundingClientRect();
            return range.top < pager.bottom && range.bottom > pager.top && range.right <= pager.left;
        })()`;

        // The jump field is already sized to the page count: a narrower
        // footer drops first / last instead of shrinking it.
        await v.evaluate(`${frame}.style.width = '392px'`);
        await waitFor(v, compact);
        await waitFor(v, oneLine);
        expect(await read(v, inputWidth)).toBe(regularWidth);

        // Narrower still, the optional range folds away: the actual page-size
        // value becomes visible, while the jump field stays available.
        await v.evaluate(`${frame}.style.width = '322px'`);
        await waitFor(v, `${footer}.querySelector('.dg-page-range').getClientRects().length === 0`);
        expect(await read(v, `getComputedStyle(${footer}.querySelector('.dg-select-per-page')).opacity`)).toBe("1");
        expect(await read(v, `${footer}.querySelector('.dg-btn-prev').getClientRects().length`)).toBe(1);
        expect(await read(v, `${footer}.querySelector('.dg-btn-next').getClientRects().length`)).toBe(1);
        expect(await read(v, `${footer}.querySelector('.dg-input-page').getClientRects().length`)).toBe(1);

        await v.evaluate(`${frame}.style.removeProperty('width')`);
        await waitFor(v, `!${compact}`);
        expect(await read(v, inputWidth)).toBe(regularWidth);
        expect(await read(v, `${footer}.querySelector('.dg-input-page').value`)).toBe("2");
    },
    15000,
);

test.skipIf(IS_WINDOWS)(
    "the compact RTL page-size caret stays on the select",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/test/browser/fixtures/grid.html`);
        await v.evaluate(`(async () => {
            const { default: DataGrid, ArrayDataSource } = await import('/dist/data-grid.js');
            const grid = new DataGrid({
                columns: [{ field: 'name' }],
                dataSource: new ArrayDataSource(Array.from({ length: 30 }, (_, i) => ({ id: i, name: 'Row ' + i }))),
                dir: 'rtl',
            });
            grid.style.width = '280px';
            document.body.prepend(grid);
            window.rtlPaginationGrid = grid;
        })()`);
        const grid = "window.rtlPaginationGrid";
        await waitFor(
            v,
            `${grid}?.rows.length === 10 && !${grid}.loading && ${grid}.footerEl.querySelector('.dg-page-range').getClientRects().length === 0`,
        );
        expect(
            await read(
                v,
                `(() => {
                    const field = ${grid}.footerEl.querySelector('.dg-page-nav > .dg-select-field');
                    const rect = field.getBoundingClientRect();
                    return document.elementFromPoint(rect.left + 15, rect.top + rect.height / 2)?.className ?? '';
                })()`,
            ),
        ).toContain("dg-select-per-page");
    },
    15000,
);

test.skipIf(IS_WINDOWS)(
    "a compact footer preserves the results window and progressive loaded count",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/test/browser/fixtures/grid.html`);
        await v.evaluate(`(async () => {
            const { default: DataGrid, ArrayDataSource } = await import('/dist/data-grid.js');
            const grid = new DataGrid({
                id: 'pagination-grid',
                columns: [{ field: 'name' }],
                dataSource: new ArrayDataSource(Array.from({ length: 30 }, (_, i) => ({ id: i, name: 'Row ' + i }))),
                responsive: true,
                showPageSize: false,
                pageSize: 10,
            });
            grid.style.width = '800px';
            document.body.prepend(grid);
            window.paginationGrid = grid;
        })()`);
        await waitFor(v, "window.paginationGrid.rows.length === 10 && !window.paginationGrid.loading");
        const grid = "window.paginationGrid";
        // Compact footer: first / last go, previous / next stay.
        const firstHidden = `(${grid}.footerEl.querySelector('.dg-btn-first').getClientRects().length === 0)`;
        const visibleMeta = `(() => {
            const meta = ${grid}.querySelector('.dg-meta');
            return meta.getClientRects().length > 0 && getComputedStyle(meta).visibility === 'visible';
        })()`;
        expect(await read(v, firstHidden)).toBe(false);
        await v.evaluate(`${grid}.style.width = '240px'`);
        await waitFor(v, firstHidden);
        expect(await read(v, visibleMeta)).toBe(true);
        expect(await read(v, `${grid}.querySelector('.dg-meta').textContent`)).toBe("1–10 of 30");

        await v.evaluate(`${grid}.setQuery({ page: 2 })`);
        await waitFor(v, `${grid}.query.page === 2 && !${grid}.loading`);
        expect(await read(v, visibleMeta)).toBe(true);
        expect(await read(v, `${grid}.querySelector('.dg-meta').textContent`)).toBe("11–20 of 30");

        await v.evaluate(`${grid}.style.width = '800px'`);
        await v.evaluate(`${grid}.setAttribute('show-page-size', 'true')`);
        await waitFor(v, `${grid}.querySelector('.dg-page-range').getClientRects().length > 0`);
        expect(await read(v, `${grid}.querySelector('.dg-meta').getClientRects().length`)).toBe(0);
        await v.evaluate(`${grid}.setAttribute('show-page-size', 'false')`);
        await waitFor(v, visibleMeta);

        await v.evaluate(`${grid}.setAttribute('pager', 'more')`);
        await waitFor(v, `${grid}.options.pager === 'more' && !${grid}.loading && ${grid}.rows.length === 10`);
        expect(await read(v, visibleMeta)).toBe(true);
        expect(await read(v, `${grid}.querySelector('.dg-meta').textContent`)).toBe("10 of 30");

        await v.evaluate(`${grid}.style.width = '800px'`);
        expect(await read(v, visibleMeta)).toBe(true);
    },
    15000,
);

test.skipIf(IS_WINDOWS)(
    "showPageSize: false renders no page size field, only the range text",
    async () => {
        await using v = view();
        await v.navigate(`${ensureServer()}/demo/controls.html?scenario=no-page-size`);
        const grid = "document.querySelector('#scenario-no-page-size data-grid')";
        await waitFor(v, `${grid}?.rows.length === 5 && !${grid}.loading`);
        expect(
            await read(v, `${grid}.footerEl.querySelector('.dg-page-nav > .dg-select-field').getClientRects().length`),
        ).toBe(0);
        expect(await read(v, `${grid}.footerEl.querySelector('.dg-meta').textContent.trim()`)).toBe("1–5 of 12");
        // The range text takes the leading slot, before the page navigation.
        expect(
            await read(
                v,
                `${grid}.footerEl.querySelector('.dg-meta').getBoundingClientRect().left - ${grid}.footerEl.getBoundingClientRect().left < 40`,
            ),
        ).toBe(true);
    },
    15000,
);
