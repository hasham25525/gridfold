import { describe, expect, it } from 'vitest';
import { compileFilter, formatNumberCondition, isFilterActive, parseNumberExpression } from '../src';
import { makeStore, shownIds } from './fixtures';

describe('compileFilter', () => {
  it('matches text without regard to case by default', () => {
    const test = compileFilter({ filterType: 'text', conditions: [{ type: 'contains', filter: 'AC' }] })!;
    expect(test('acorn')).toBe(true);
    expect(test('Zaria')).toBe(false);
    expect(test(null)).toBe(false);
  });

  it('respects caseSensitive', () => {
    const model = { filterType: 'text' as const, conditions: [{ type: 'startsWith' as const, filter: 'Ac' }] };
    expect(compileFilter(model, { caseSensitive: true })!('acorn')).toBe(false);
    expect(compileFilter(model)!('acorn')).toBe(true);
  });

  it('joins two conditions with AND or OR', () => {
    const both = compileFilter({
      filterType: 'number',
      operator: 'AND',
      conditions: [
        { type: 'greaterThan', filter: 10 },
        { type: 'lessThan', filter: 20 },
      ],
    })!;
    expect(both(15)).toBe(true);
    expect(both(25)).toBe(false);

    const either = compileFilter({
      filterType: 'number',
      operator: 'OR',
      conditions: [
        { type: 'lessThan', filter: 10 },
        { type: 'greaterThan', filter: 20 },
      ],
    })!;
    expect(either(5)).toBe(true);
    expect(either(15)).toBe(false);
  });

  it('ignores a condition that is still empty', () => {
    expect(compileFilter({ filterType: 'text', conditions: [{ type: 'contains', filter: '' }] })).toBeNull();
    expect(compileFilter({ filterType: 'number', conditions: [{ type: 'inRange', filter: 1 }] })).toBeNull();
    expect(isFilterActive({ filterType: 'text', conditions: [{ type: 'contains', filter: ' ' }] })).toBe(false);
    expect(isFilterActive({ filterType: 'text', conditions: [{ type: 'blank' }] })).toBe(true);
  });

  it('treats number ranges as inclusive, in either order', () => {
    const test = compileFilter({ filterType: 'number', conditions: [{ type: 'inRange', filter: 20, filterTo: 10 }] })!;
    expect(test(10)).toBe(true);
    expect(test(20)).toBe(true);
    expect(test(21)).toBe(false);
    expect(test('15')).toBe(true);
    expect(test(null)).toBe(false);
  });

  it('compares dates by calendar day', () => {
    const test = compileFilter({ filterType: 'date', conditions: [{ type: 'after', dateFrom: '2026-02-01' }] })!;
    expect(test('2026-02-01')).toBe(false);
    expect(test('2026-02-02T08:00:00Z')).toBe(true);
    expect(test(new Date(2026, 5, 1))).toBe(true);
    expect(test(null)).toBe(false);
  });

  it('keeps the listed keys in a set filter, with blank as its own key', () => {
    const test = compileFilter({ filterType: 'set', values: ['Spain', ''] })!;
    expect(test('Spain')).toBe(true);
    expect(test(null)).toBe(true);
    expect(test('USA')).toBe(false);
    expect(test(['USA', 'Spain'])).toBe(true);
  });
});

describe('number expressions', () => {
  it('reads operators and ranges', () => {
    expect(parseNumberExpression('120')).toEqual({ type: 'equals', filter: 120 });
    expect(parseNumberExpression('>= 100')).toEqual({ type: 'greaterThanOrEqual', filter: 100 });
    expect(parseNumberExpression('<5')).toEqual({ type: 'lessThan', filter: 5 });
    expect(parseNumberExpression('!=3')).toEqual({ type: 'notEqual', filter: 3 });
    expect(parseNumberExpression('10..20')).toEqual({ type: 'inRange', filter: 10, filterTo: 20 });
    expect(parseNumberExpression('1,250')).toEqual({ type: 'equals', filter: 1250 });
    expect(parseNumberExpression('1,000..2,500')).toEqual({ type: 'inRange', filter: 1000, filterTo: 2500 });
    expect(parseNumberExpression('abc')).toBeNull();
    expect(parseNumberExpression('')).toBeNull();
  });

  it('writes a condition back the way it is typed', () => {
    for (const text of ['120', '>=100', '<5', '!=3', '10..20']) {
      expect(formatNumberCondition(parseNumberExpression(text)!)).toBe(text);
    }
  });
});

describe('filtering rows', () => {
  it('applies column filters together', () => {
    const store = makeStore();
    store.setColumnFilter('country', { filterType: 'set', values: ['Spain', 'Germany'] });
    expect(shownIds(store)).toEqual([1, 3, 5, 6]);
    store.setColumnFilter('stock', { filterType: 'number', conditions: [{ type: 'greaterThan', filter: 100 }] });
    expect(shownIds(store)).toEqual([1, 6]);
    store.setColumnFilter('country', null);
    expect(shownIds(store)).toEqual([1, 4, 6, 8]);
    store.setFilterModel(null);
    expect(shownIds(store)).toHaveLength(8);
  });

  it('needs every word of the quick filter, in any column', () => {
    const store = makeStore();
    store.setQuickFilter('spain  zar');
    expect(shownIds(store)).toEqual([1]);
    store.setQuickFilter('GERMANY');
    expect(shownIds(store)).toEqual([3, 6]);
    expect(store.isAnyFilterPresent()).toBe(true);
    store.setQuickFilter('');
    expect(store.isAnyFilterPresent()).toBe(false);
  });

  it('lists set filter values from the rows the other filters let through', () => {
    const store = makeStore();
    const all = store.getSetFilterValues('country');
    expect(all.map((v) => [v.label, v.count])).toEqual([
      ['(Blanks)', 1],
      ['Germany', 2],
      ['Spain', 2],
      ['UK', 1],
      ['USA', 2],
    ]);

    // The column's own filter does not narrow its own list; other filters do.
    store.setColumnFilter('country', { filterType: 'set', values: ['Spain'] });
    expect(store.getSetFilterValues('country')).toHaveLength(5);
    store.setColumnFilter('stock', { filterType: 'number', conditions: [{ type: 'greaterThan', filter: 100 }] });
    expect(store.getSetFilterValues('country').map((v) => v.label)).toEqual(['(Blanks)', 'Germany', 'Spain', 'UK']);
  });

  it('runs an external filter, and again when told it changed', () => {
    let openOnly = false;
    const store = makeStore({
      isExternalFilterPresent: () => openOnly,
      doesExternalFilterPass: (node) => !!node.data?.open,
    });
    expect(shownIds(store)).toHaveLength(8);
    openOnly = true;
    store.onExternalFilterChanged();
    expect(shownIds(store)).toEqual([1, 3, 4, 6, 8]);
  });

  it('tells listeners once per change', () => {
    const store = makeStore();
    let calls = 0;
    let events = 0;
    store.subscribe(() => calls++);
    store.setOptions({ ...store.getOptions(), onFilterChanged: () => events++ });
    store.setColumnFilter('name', { filterType: 'text', conditions: [{ type: 'contains', filter: 'a' }] });
    expect(calls).toBe(1);
    expect(events).toBe(1);
  });
});
