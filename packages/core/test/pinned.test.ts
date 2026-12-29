import { describe, expect, it, vi } from 'vitest';
import { makeItems, makeStore, shownIds } from './fixtures';

describe('pinned rows', () => {
  it('stay out of sorting, filtering, selecting and editing', () => {
    const [first, second, ...rest] = makeItems();
    const store = makeStore({
      rowData: rest,
      pinnedTopRows: [first!],
      pinnedBottomRows: [second!],
      rowSelection: 'multiple',
    });
    store.setQuickFilter('nothing like this');
    expect(shownIds(store)).toEqual([]);
    const [top] = store.getPinnedRows('top');
    expect(top!.data).toBe(first);
    expect(store.getPinnedRows('bottom').map((n) => n.data!.id)).toEqual([2]);
    expect(store.getValue('name', top!)).toBe('Zaria');
    expect(store.isRowSelectable(top!)).toBe(false);
    expect(store.isCellEditable(top!, 'stock')).toBe(false);
    expect(store.setCellValue(top!, 'stock', 1)).toBe(false);
    expect(store.getTotalRowCount()).toBe(6);
  });

  it('lie one under another, with their own heights', () => {
    const items = makeItems();
    const store = makeStore({
      pinnedTopRows: items.slice(0, 2),
      rowHeight: 30,
      getRowHeight: ({ node, data }) => (node.pinned && data!.id === 1 ? 50 : undefined),
    });
    const layout = store.getPinnedLayout('top');
    expect([layout.top(1), layout.totalHeight]).toEqual([50, 80]);
    expect(store.getPinnedLayout('bottom').totalHeight).toBe(0);
  });
});

describe('the total row', () => {
  const total = (store: ReturnType<typeof makeStore>) => store.getPinnedRows('bottom').at(-1);

  it('adds up the rows that pass the filters, on every page', () => {
    const store = makeStore({ totalRow: true, pagination: true, pageSize: 2 });
    expect(total(store)!.kind).toBe('total');
    expect(store.getValue('stock', total(store)!)).toBe(1270);
    store.setColumnFilter('country', { filterType: 'set', values: ['Spain'] });
    expect(total(store)!.aggData).toEqual({ stock: 165, price: 8.25 });
    // Columns without a total are empty, and their formatters are not asked.
    expect(store.getFormattedValue('name', total(store)!)).toBe('');
  });

  it('follows edits, and is the same row while nothing changes', () => {
    const store = makeStore({ totalRow: true });
    const before = store.getPinnedRows('bottom');
    store.setSortModel([{ colId: 'name', sort: 'asc' }]);
    expect(store.getPinnedRows('bottom')).toBe(before);
    store.setCellValue(store.getRowNode(1)!, 'stock', 121);
    expect(store.getValue('stock', total(store)!)).toBe(1271);
  });

  it('comes after the pinned rows, and goes when there are no rows', () => {
    const store = makeStore({ totalRow: true, pinnedBottomRows: makeItems().slice(0, 1) });
    expect(store.getPinnedRows('bottom').map((n) => n.kind)).toEqual(['data', 'total']);
    store.setQuickFilter('nothing like this');
    expect(store.getPinnedRows('bottom').map((n) => n.kind)).toEqual(['data']);
  });
});

describe('the list of a set filter', () => {
  it('is read once while only its own filter changes', () => {
    const read = vi.fn(({ data }) => data.country);
    const store = makeStore({ columnDefs: [{ colId: 'country', valueGetter: read, filter: 'set' }, { field: 'name' }] });
    const list = store.getSetFilterValues('country');
    const reads = read.mock.calls.length;
    store.setColumnFilter('country', { filterType: 'set', values: ['Spain'] });
    expect(store.getSetFilterValues('country')).toBe(list);
    expect(read.mock.calls.length).toBe(reads);

    store.setColumnFilter('name', { filterType: 'text', conditions: [{ type: 'contains', filter: 'gale' }] });
    expect(store.getSetFilterValues('country').map((v) => v.key)).toEqual(['USA']);
  });

  it('is read again after an edit, new rows or an external filter', () => {
    let open = false;
    const store = makeStore({
      isExternalFilterPresent: () => open,
      doesExternalFilterPass: (node) => node.data!.open,
    });
    const keys = () => store.getSetFilterValues('country').map((v) => v.key);
    expect(keys()).toContain('USA');
    open = true;
    store.onExternalFilterChanged();
    expect(keys()).not.toContain('USA');
    store.setCellValue(store.getRowNode(1)!, 'country', 'Peru');
    expect(keys()).toContain('Peru');
    store.applyTransaction({ remove: [store.getRowNode(1)!.data!] });
    expect(keys()).not.toContain('Peru');
  });
});
