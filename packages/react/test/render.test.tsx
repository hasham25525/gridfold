import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DataGrid } from '../src/DataGrid';
import type { CellRendererProps, ColDef } from '../src/types';

interface Fruit {
  id: number;
  name: string;
  price: number;
  organic: boolean;
}

const fruit: Fruit[] = [
  { id: 1, name: 'Apple', price: 1.2, organic: true },
  { id: 2, name: 'Banana', price: 0.5, organic: false },
  { id: 3, name: 'Cherry', price: 6, organic: true },
];

const columns: ColDef<Fruit>[] = [
  { field: 'name', filter: true, floatingFilter: true },
  { field: 'price', cellDataType: 'number', valueFormatter: (p) => `$${p.value.toFixed(2)}` },
  { field: 'organic', cellDataType: 'boolean' },
];

/**
 * These tests draw the grid to a string, the way a Next.js server does. There is no browser
 * here, so they cover what is drawn first, before anything is measured or clicked.
 */
describe('DataGrid on the server', () => {
  it('draws headers, rows and formatted values without a browser', () => {
    const html = renderToString(<DataGrid columnDefs={columns} rowData={fruit} aria-label="Fruit" />);

    expect(html).toContain('role="grid"');
    expect(html).toContain('aria-label="Fruit"');
    expect(html).toContain('aria-rowcount="4"');
    for (const header of ['Name', 'Price', 'Organic']) expect(html).toContain(`>${header}</span>`);
    for (const value of ['Apple', 'Banana', 'Cherry', '$1.20', '$0.50', '$6.00']) expect(html).toContain(value);
    expect(html.match(/role="gridcell"/g)).toHaveLength(9);
  });

  it('draws only the rows near the top of a long list', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ id: i, name: `Row ${i}`, price: i, organic: false }));
    const html = renderToString(<DataGrid columnDefs={columns} rowData={many} />);

    const drawn = html.match(/role="row" class="gf-row/g)?.length ?? 0;
    expect(drawn).toBeGreaterThan(10);
    expect(drawn).toBeLessThan(60);
    expect(html).toContain('Row 0');
    expect(html).not.toContain('Row 4999');
    expect(html).toContain('aria-rowcount="5001"');
  });

  it('applies the sort, the theme and the density it is given', () => {
    const sorted: ColDef<Fruit>[] = [{ field: 'name', sort: 'desc' }, { field: 'price' }];
    const html = renderToString(<DataGrid columnDefs={sorted} rowData={fruit} theme="dark" density="compact" />);

    expect(html).toContain('data-gf-theme="dark"');
    expect(html).toContain('gf-density-compact');
    expect(html).toContain('aria-sort="descending"');
    expect(html.indexOf('Cherry')).toBeLessThan(html.indexOf('Banana'));
    expect(html.indexOf('Banana')).toBeLessThan(html.indexOf('Apple'));
  });

  it('draws cells with the component a column names', () => {
    const Price = ({ value, data }: CellRendererProps<Fruit, number>) => (
      <strong data-fruit={data?.name}>{value > 5 ? 'dear' : 'cheap'}</strong>
    );
    const html = renderToString(
      <DataGrid columnDefs={[{ field: 'name' }, { field: 'price', cellRenderer: Price }]} rowData={fruit} />
    );

    expect(html).toContain('<strong data-fruit="Cherry">dear</strong>');
    expect(html).toContain('<strong data-fruit="Apple">cheap</strong>');
  });

  it('says so when there is nothing to show, and while loading', () => {
    expect(renderToString(<DataGrid columnDefs={columns} rowData={[]} />)).toContain('No rows to show');
    expect(renderToString(<DataGrid columnDefs={columns} rowData={fruit} quickFilterText="zzz" />)).toContain(
      'No rows match the filters'
    );
    const loading = renderToString(<DataGrid columnDefs={columns} rowData={null} loading />);
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain('Loading');
  });

  it('draws group rows with their totals', () => {
    const grouped: ColDef<Fruit>[] = [
      { field: 'organic', rowGroup: true },
      { field: 'name' },
      { field: 'price', cellDataType: 'number', aggFunc: 'sum', valueFormatter: (p) => `$${p.value.toFixed(2)}` },
    ];
    const html = renderToString(
      <DataGrid columnDefs={grouped} rowData={fruit} groupDefaultExpanded={-1} showGroupBar statusBar pagination />
    );

    expect(html).toContain('gf-row-group');
    expect(html).toContain('$7.20'); // organic: 1.20 + 6.00
    expect(html).toContain('gf-group-bar');
    expect(html).toContain('gf-status-bar');
    expect(html).toContain('gf-pagination');
  });

  it('draws pinned rows and the total row around the others', () => {
    const totals: ColDef<Fruit>[] = [
      { field: 'name' },
      { field: 'price', aggFunc: 'sum', valueFormatter: (p) => `$${p.value.toFixed(2)}` },
      { field: 'organic', cellDataType: 'boolean' },
    ];
    const pinned = [{ id: 9, name: 'Damson', price: 2, organic: true }];
    const html = renderToString(<DataGrid columnDefs={totals} rowData={fruit} pinnedTopRows={pinned} totalRow />);

    const order = ['Damson', 'Apple', 'Cherry', 'Total', '$7.70'].map((text) => html.indexOf(text));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(-1);
    // The header, the pinned row, three rows and the total.
    expect(html).toContain('aria-rowcount="6"');
    for (let i = 1; i <= 6; i++) expect(html.split(`aria-rowindex="${i}"`)).toHaveLength(2);
  });

  it('counts the header as one row, however many levels of column groups it has', () => {
    const html = renderToString(
      <DataGrid
        columnDefs={[{ headerName: 'Fruit', children: [{ field: 'name' }, { field: 'price' }] }, { field: 'organic' }]}
        rowData={fruit}
      />
    );

    expect(html).toContain('>Fruit</span>');
    expect(html.match(/aria-rowindex="1"/g)).toHaveLength(1);
    expect(html).toContain('aria-rowcount="4"');
    expect(html).toContain('aria-rowindex="2"');
    expect(html).toContain('aria-rowindex="4"');
    expect(html).not.toContain('aria-rowindex="5"');
  });

  it('lets the keyboard reach a header that cannot be sorted', () => {
    const html = renderToString(
      <DataGrid columnDefs={[{ field: 'name', sortable: false }, { field: 'price' }]} rowData={fruit} />
    );

    // The first header is the one tab stop of the header row, sortable or not.
    expect(html).toMatch(/<span class="gf-header-label" tabindex="0">/);
    expect(html).toMatch(/<button type="button" class="gf-header-label" tabindex="-1">/);
  });

  it('names its controls from the locale text, with the column where there is one', () => {
    const html = renderToString(
      <DataGrid
        columnDefs={columns}
        rowData={fruit}
        pagination
        localeText={{ filterFor: 'Narrow {column}', columnMenuFor: 'More for {column}', pagination: 'Leaves' }}
      />
    );

    expect(html).toContain('aria-label="Narrow Name"');
    expect(html).toContain('aria-label="More for Price"');
    expect(html).toContain('<nav class="gf-pagination" aria-label="Leaves">');
  });
});
