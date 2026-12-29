import { describe, expect, it } from 'vitest';
import { GROUP_COLUMN_ID, type RowNode } from '../src';
import { makeItems, makeStore, shownIds, type Item } from './fixtures';

describe('sorting', () => {
  it('sorts numbers with blanks first, and reverses', () => {
    const store = makeStore();
    store.setSortModel([{ colId: 'stock', sort: 'asc' }]);
    expect(shownIds(store)).toEqual([3, 7, 5, 2, 1, 6, 4, 8]);
    store.setSortModel([{ colId: 'stock', sort: 'desc' }]);
    expect(shownIds(store)).toEqual([8, 4, 6, 1, 2, 5, 7, 3]);
  });

  it('sorts text without regard to case', () => {
    const store = makeStore();
    store.setSortModel([{ colId: 'name', sort: 'asc' }]);
    expect(store.getRows().map((n) => n.data!.name)).toEqual([
      'acorn',
      'Birch',
      'Gale',
      'Linden',
      'Marigold',
      'Nettle',
      'Olive',
      'Zaria',
    ]);
  });

  it('sorts by several columns, and keeps ties in data order', () => {
    const store = makeStore();
    store.setSortModel([
      { colId: 'country', sort: 'asc' },
      { colId: 'stock', sort: 'desc' },
    ]);
    expect(shownIds(store)).toEqual([8, 6, 3, 1, 5, 4, 2, 7]);
    store.setSortModel([{ colId: 'open', sort: 'asc' }]);
    expect(shownIds(store)).toEqual([2, 5, 7, 1, 3, 4, 6, 8]);
  });

  it('cycles asc, desc, none on toggle, and adds columns with multi', () => {
    const store = makeStore();
    store.toggleSort('stock');
    expect(store.getSortModel()).toEqual([{ colId: 'stock', sort: 'asc' }]);
    store.toggleSort('price', true);
    expect(store.getSortModel()).toEqual([
      { colId: 'stock', sort: 'asc' },
      { colId: 'price', sort: 'asc' },
    ]);
    store.toggleSort('stock', true);
    store.toggleSort('stock', true);
    expect(store.getSortModel()).toEqual([{ colId: 'price', sort: 'asc' }]);
    store.toggleSort('name');
    expect(store.getSortModel()).toEqual([{ colId: 'name', sort: 'asc' }]);
  });

  it('uses a column comparator', () => {
    const store = makeStore({
      columnDefs: [{ field: 'name', comparator: (a: string, b: string) => a.length - b.length }],
    });
    store.setSortModel([{ colId: 'name', sort: 'desc' }]);
    expect(store.getRows()[0]!.data!.name).toBe('Marigold');
  });

  it('reads the initial sort from the definitions', () => {
    const store = makeStore({
      columnDefs: [
        { field: 'country', sort: 'asc', sortIndex: 1 },
        { field: 'open', sort: 'desc', sortIndex: 0 },
      ],
    });
    expect(store.getSortModel()).toEqual([
      { colId: 'open', sort: 'desc' },
      { colId: 'country', sort: 'asc' },
    ]);
  });
});

describe('grouping', () => {
  const describeRows = (rows: RowNode<Item>[]) =>
    rows.map((n) => (n.kind === 'group' ? `${'>'.repeat(n.level + 1)}${n.key}` : String(n.data!.id)));

  it('groups rows, closed by default, with aggregates', () => {
    const store = makeStore();
    store.setRowGroupColumns(['country']);
    expect(describeRows(store.getRows())).toEqual(['>Spain', '>USA', '>Germany', '>UK', '>']);

    const spain = store.getRows()[0]!;
    expect(spain.aggData).toEqual({ stock: 165, price: 8.25 });
    expect(store.getValue('stock', spain)).toBe(165);
    expect(store.getFormattedValue(GROUP_COLUMN_ID, spain)).toBe('Spain');
    expect(store.getFormattedValue(GROUP_COLUMN_ID, store.getRows()[4]!)).toBe('(Blanks)');
  });

  it('adds the group column and hides the grouped column', () => {
    const store = makeStore();
    expect(store.getDisplayedColumns().byId.has(GROUP_COLUMN_ID)).toBe(false);
    store.setRowGroupColumns(['country']);
    const ids = store.getDisplayedColumns().all.map((c) => c.colId);
    expect(ids[0]).toBe(GROUP_COLUMN_ID);
    expect(ids).not.toContain('country');
    store.setRowGroupColumns([]);
    expect(store.getDisplayedColumns().all.map((c) => c.colId)).toContain('country');
    expect(store.getDisplayedColumns().byId.has(GROUP_COLUMN_ID)).toBe(false);
  });

  it('opens and closes groups', () => {
    const store = makeStore();
    store.setRowGroupColumns(['country']);
    store.setGroupExpanded(store.getRows()[0]!, true);
    expect(describeRows(store.getRows()).slice(0, 4)).toEqual(['>Spain', '1', '5', '>USA']);
    store.expandAll();
    expect(store.getRows()).toHaveLength(13);
    store.collapseAll();
    expect(store.getRows()).toHaveLength(5);
  });

  it('nests groups and honours groupDefaultExpanded', () => {
    const store = makeStore({ groupDefaultExpanded: 1 });
    store.setRowGroupColumns(['country', 'open']);
    expect(describeRows(store.getRows()).slice(0, 4)).toEqual(['>Spain', '>>true', '>>false', '>USA']);
    const leaf = store.getRowNode(1)!;
    expect(leaf.level).toBe(2);
    expect(leaf.parent!.key).toBe('true');
  });

  it('orders groups by the group column and by aggregates', () => {
    const store = makeStore();
    store.setRowGroupColumns(['country']);
    store.setSortModel([{ colId: GROUP_COLUMN_ID, sort: 'asc' }]);
    expect(describeRows(store.getRows())).toEqual(['>', '>Germany', '>Spain', '>UK', '>USA']);
    store.setSortModel([{ colId: 'stock', sort: 'desc' }]);
    expect(describeRows(store.getRows())).toEqual(['>', '>UK', '>Germany', '>Spain', '>USA']);
  });

  it('orders groups by the comparator of the column they are grouped by', () => {
    const order = ['UK', 'Spain', 'USA', 'Germany', null];
    const store = makeStore({
      columnDefs: [
        {
          field: 'country',
          rowGroup: true,
          // Reads the rows as well as the values: a group has no data of its own to give.
          comparator: (_a, _b, nodeA, nodeB) =>
            order.indexOf(nodeA.data!.country) - order.indexOf(nodeB.data!.country),
        },
      ],
    });
    for (const colId of ['country', GROUP_COLUMN_ID]) {
      store.setSortModel([{ colId, sort: 'asc' }]);
      expect(describeRows(store.getRows())).toEqual(['>UK', '>Spain', '>USA', '>Germany', '>']);
      store.setSortModel([{ colId, sort: 'desc' }]);
      expect(describeRows(store.getRows())).toEqual(['>', '>Germany', '>USA', '>Spain', '>UK']);
    }
  });

  it('reads grouping from the definitions and clears levels when grouping ends', () => {
    const store = makeStore({
      columnDefs: [{ field: 'country', rowGroup: true }, { field: 'stock', aggFunc: 'max' }],
      groupDefaultExpanded: -1,
    });
    expect(store.getRowGroupColumns()).toEqual(['country']);
    expect(store.getRows()[0]!.aggData).toEqual({ stock: 120 });
    store.setRowGroupColumns([]);
    expect(store.getRowNode(1)!.level).toBe(0);
    expect(store.getRowNode(1)!.parent).toBeNull();
  });

  it('accepts a custom aggregate function', () => {
    const store = makeStore({
      columnDefs: [
        { field: 'country', rowGroup: true },
        { field: 'stock', aggFunc: ({ values }) => values.filter((v) => v != null).length },
      ],
    });
    expect(store.getRows().map((n) => n.aggData!.stock)).toEqual([2, 2, 1, 1, 1]);
  });
});

describe('pagination', () => {
  it('slices the rows into pages and clamps the page', () => {
    const store = makeStore({ pagination: true, pageSize: 3 });
    expect(store.getPageCount()).toBe(3);
    expect(shownIds(store)).toEqual([1, 2, 3]);
    store.setPage(2);
    expect(shownIds(store)).toEqual([7, 8]);
    store.setPage(99);
    expect(store.getPage()).toBe(2);

    // Filtering down to one page brings the page back into range.
    store.setQuickFilter('spain');
    expect(store.getPage()).toBe(0);
    expect(shownIds(store)).toEqual([1, 5]);
  });

  it('keeps the first row in view when the page size changes', () => {
    const store = makeStore({ pagination: true, pageSize: 3 });
    store.setPage(1);
    store.setPageSize(2);
    expect(store.getPage()).toBe(1);
    expect(shownIds(store)).toEqual([3, 4]);
  });
});

describe('master/detail', () => {
  it('adds a detail row under an open master, with its own height', () => {
    const store = makeStore({ masterDetail: true, rowHeight: 30, detailRowHeight: 200 });
    store.setDetailExpanded('2', true);
    const rows = store.getRows();
    expect(rows).toHaveLength(9);
    expect(rows[2]!.kind).toBe('detail');
    expect(rows[2]!.master).toBe(rows[1]);

    const layout = store.getRowLayout();
    expect(layout.top(2)).toBe(60);
    expect(layout.height(2)).toBe(200);
    expect(layout.top(3)).toBe(260);
    expect(layout.totalHeight).toBe(8 * 30 + 200);
    expect(layout.indexAt(100)).toBe(2);
    expect(layout.indexAt(261)).toBe(3);
  });

  it('only opens rows that isRowMaster allows', () => {
    const store = makeStore({ masterDetail: true, isRowMaster: (data) => data.open });
    store.setDetailExpanded('1', true);
    store.setDetailExpanded('2', true);
    expect(store.getRows().filter((n) => n.kind === 'detail')).toHaveLength(1);
  });
});

describe('row data', () => {
  it('keeps the node of a row whose data object is unchanged', () => {
    const data = makeItems();
    const store = makeStore({ rowData: data });
    const before = store.getRowNode(3);
    const changed = { ...data[0]!, stock: 1 };
    store.setOptions({ ...store.getOptions(), rowData: [changed, ...data.slice(1)] });
    expect(store.getRowNode(3)).toBe(before);
    expect(store.getRowNode(1)!.data).toBe(changed);
  });

  it('drops selected rows that are gone', () => {
    const data = makeItems();
    const store = makeStore({ rowData: data, rowSelection: 'multiple' });
    store.setSelectedIds([1, 2]);
    store.setOptions({ ...store.getOptions(), rowData: data.slice(1) });
    expect(store.getSelectedIds()).toEqual(['2']);
  });

  it('keeps one row when several are set in single selection', () => {
    const store = makeStore({ rowSelection: 'single', isRowSelectable: (node) => node.data!.id !== 1 });
    store.setSelectedIds([1, 2, 3]);
    expect(store.getSelectedIds()).toEqual(['2']);
    store.setSelectedIds([]);
    expect(store.getSelectedIds()).toEqual([]);
  });

  it('applies add, update and remove transactions', () => {
    const store = makeStore();
    const added: Item = { id: 9, name: 'Umber', country: 'Japan', stock: 60, price: 7, date: null, open: true };
    store.applyTransaction({ add: [added], addIndex: 0 });
    expect(shownIds(store)[0]).toBe(9);
    store.applyTransaction({ update: [{ ...added, stock: 61 }] });
    expect(store.getRowNode(9)!.data!.stock).toBe(61);
    store.applyTransaction({ remove: [added] });
    expect(store.getRowNode(9)).toBeNull();
    expect(shownIds(store)).toHaveLength(8);
  });

  it('identifies rows by index without getRowId', () => {
    const store = makeStore({ getRowId: undefined });
    expect(store.getRowNode(0)!.data!.id).toBe(1);
    expect(store.getRowIndex('7')).toBe(7);
  });
});
