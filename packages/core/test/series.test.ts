import { describe, expect, it } from 'vitest';
import { findSeries } from '../src/series';
import { makeStore } from './fixtures';

const carryOn = (values: unknown[], places: number[]) => {
  const at = findSeries(values);
  return at && places.map(at);
};

describe('findSeries', () => {
  it('carries on numbers in even steps, both ways', () => {
    expect(carryOn([1, 2, 3], [3, 4, -1])).toEqual([4, 5, 0]);
    expect(carryOn([10, 5], [2, 3])).toEqual([0, -5]);
    expect(carryOn([0.1, 0.2], [2, 3, 6])).toEqual([0.3, 0.4, 0.7]);
  });

  it('finds none in one value, equal values, uneven steps, text or gaps', () => {
    for (const values of [[1], [5, 5], [1, 2, 4], ['a', 'b'], ['1', '2'], [1, null, 3], [true, false]]) {
      expect(findSeries(values)).toBeNull();
    }
  });

  it('carries on dates by days, across the end of a month', () => {
    expect(carryOn(['2026-02-26', '2026-02-27'], [2, 3, -1])).toEqual(['2026-02-28', '2026-03-01', '2026-02-25']);
    expect(carryOn(['2026-03-09', '2026-03-02'], [2])).toEqual(['2026-02-23']);
    const next = carryOn([new Date(2026, 11, 30, 9, 15), new Date(2026, 11, 31, 9, 15)], [2])!;
    expect(next).toEqual([new Date(2027, 0, 1, 9, 15)]);
  });

  it('steps by months when the day stays the same, and keeps to the length of the month', () => {
    expect(carryOn(['2026-11-01', '2026-12-01'], [2, -1])).toEqual(['2027-01-01', '2026-10-01']);
    expect(carryOn(['2025-12-31', '2026-01-31'], [2, 3])).toEqual(['2026-02-28', '2026-03-31']);
  });

  it('finds none in dates that do not exist, or dates of two kinds', () => {
    expect(findSeries(['2026-02-30', '2026-02-31'])).toBeNull();
    expect(findSeries(['2026-02-01', new Date(2026, 1, 2)])).toBeNull();
  });
});

describe('filling a series', () => {
  const stocks = (store: ReturnType<typeof makeStore>) =>
    [1, 2, 3, 4, 5, 6, 7, 8].map((id) => store.getRowNode(id)!.data!.stock);

  it('carries on down and up when asked, as one undo step', () => {
    const store = makeStore({ cellSelection: true });
    const before = stocks(store);
    store.setFocusedCell(3, 'stock');
    store.pasteText('10\n20');
    store.fillRangeTo(7, 'stock', { series: true });
    expect(stocks(store).slice(3)).toEqual([10, 20, 30, 40, 50]);
    store.undo();
    store.setCellRanges([{ startRow: 3, endRow: 4, startColId: 'stock', endColId: 'stock' }]);
    store.fillRangeTo(0, 'stock', { series: true });
    expect(stocks(store).slice(0, 5)).toEqual([-20, -10, 0, 10, 20]);
    store.undo();
    store.undo();
    expect(stocks(store)).toEqual(before);
  });

  it('carries on each column by itself, and repeats those without a series', () => {
    const store = makeStore({ cellSelection: true });
    store.setFocusedCell(0, 'stock');
    store.pasteText('1\t7\n2\t7');
    store.fillRangeTo(3, 'price', { series: true });
    expect([3, 4].map((id) => [store.getRowNode(id)!.data!.stock, store.getRowNode(id)!.data!.price])).toEqual([
      [3, 7],
      [4, 7],
    ]);
  });

  it('carries on sideways', () => {
    const row: Record<string, number> = { a: 1, b: 2, c: 0, d: 0 };
    const store = makeStore({
      columnDefs: ['a', 'b', 'c', 'd'].map((field) => ({ field: field as 'id', editable: true })),
      rowData: [row as never],
      getRowId: undefined,
      cellSelection: true,
    });
    store.setCellRanges([{ startRow: 0, endRow: 0, startColId: 'a', endColId: 'b' }]);
    store.fillRangeTo(0, 'd', { series: true });
    expect(row).toEqual({ a: 1, b: 2, c: 3, d: 4 });
    store.setCellRanges([{ startRow: 0, endRow: 0, startColId: 'c', endColId: 'd' }]);
    row.c = 10;
    row.d = 20;
    store.fillRangeTo(0, 'a', { series: true });
    expect(row).toEqual({ a: -10, b: 0, c: 10, d: 20 });
  });

  it('fills the selection from each of its edges', () => {
    const filled = (direction: 'up' | 'down' | 'left' | 'right') => {
      const store = makeStore({ cellSelection: true });
      store.setFocusedCell(0, 'stock');
      store.pasteText('1\t2\n3\t4');
      store.fillSelection(direction);
      return [1, 2].map((id) => [store.getRowNode(id)!.data!.stock, store.getRowNode(id)!.data!.price]);
    };
    expect(filled('down')).toEqual([[1, 2], [1, 2]]);
    expect(filled('up')).toEqual([[3, 4], [3, 4]]);
    expect(filled('right')).toEqual([[1, 1], [3, 3]]);
    expect(filled('left')).toEqual([[2, 2], [4, 4]]);
  });
});
