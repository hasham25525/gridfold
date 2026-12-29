import { describe, expect, it } from 'vitest';
import { GridStore, SELECTION_COLUMN_ID, parseTsv, toCsv, toTsv } from '../src';
import { makeStore, itemColumns, shownIds } from './fixtures';

describe('columns', () => {
  it('names headers from fields and lays columns out in sections', () => {
    const store = makeStore({
      columnDefs: [
        { field: 'id', width: 80, pinned: 'left' },
        { field: 'name', width: 200 },
        { field: 'unitPrice', width: 100, pinned: 'right' },
        { field: 'country', width: 120 },
      ],
    });
    const d = store.getDisplayedColumns();
    expect(d.left.map((c) => c.colId)).toEqual(['id']);
    expect(d.center.map((c) => [c.colId, c.left])).toEqual([
      ['name', 0],
      ['country', 200],
    ]);
    expect(d.right.map((c) => c.colId)).toEqual(['unitPrice']);
    expect(d.totalWidth).toBe(500);
    expect(d.byId.get('unitPrice')!.headerName).toBe('Unit Price');
    expect(d.all.map((c) => c.index)).toEqual([0, 1, 2, 3]);
  });

  it('merges defaultColDef and column types', () => {
    const store = makeStore({
      defaultColDef: { sortable: false, width: 111 },
      columnTypes: { money: { align: 'right', width: 90 } },
      columnDefs: [{ field: 'price', type: 'money' }, { field: 'stock', sortable: true }],
    });
    expect(store.getColumn('price')!.def).toMatchObject({ sortable: false, align: 'right', width: 90 });
    expect(store.getColumn('price')!.width).toBe(90);
    expect(store.getColumn('stock')!.def.sortable).toBe(true);
    expect(store.getColumn('stock')!.width).toBe(111);
  });

  it('shares free width between flex columns within their limits', () => {
    const store = makeStore({
      columnDefs: [
        { field: 'id', width: 100 },
        { field: 'name', flex: 1 },
        { field: 'country', flex: 3, maxWidth: 300 },
      ],
    });
    store.setViewportWidth(1000);
    const d = store.getDisplayedColumns();
    expect(d.byId.get('country')!.width).toBe(300);
    expect(d.byId.get('name')!.width).toBe(600);
    expect(d.totalWidth).toBe(1000);

    // Resizing a flex column by hand fixes its width.
    store.setColumnWidth('name', 250);
    expect(store.getColumn('name')!.flex).toBeNull();
    expect(store.getColumn('name')!.width).toBe(250);
  });

  it('clamps a resize to the min and max width', () => {
    const store = makeStore({ columnDefs: [{ field: 'id', minWidth: 60, maxWidth: 120 }] });
    store.setColumnWidth('id', 10);
    expect(store.getColumn('id')!.width).toBe(60);
    store.setColumnWidth('id', 999);
    expect(store.getColumn('id')!.width).toBe(120);
  });

  it('moves, pins and hides columns', () => {
    const store = makeStore();
    store.moveColumn('price', 'id', 'before');
    expect(store.getDisplayedColumns().all.map((c) => c.colId).slice(0, 3)).toEqual(['price', 'id', 'name']);
    store.setColumnPinned('open', 'left');
    expect(store.getDisplayedColumns().left.map((c) => c.colId)).toEqual(['open']);
    // Dropping beside a pinned column pins the moved one too.
    store.moveColumn('stock', 'open', 'after');
    expect(store.getDisplayedColumns().left.map((c) => c.colId)).toEqual(['open', 'stock']);
    store.setColumnVisible('stock', false);
    expect(store.getDisplayedColumns().byId.has('stock')).toBe(false);
    expect(store.getColumn('stock')).not.toBeNull();
  });

  it('keeps the user\u2019s column state when the definitions are replaced', () => {
    const store = makeStore();
    store.setColumnWidth('name', 321);
    store.moveColumn('price', 'id', 'before');
    store.setOptions({
      ...store.getOptions(),
      columnDefs: [...itemColumns.map((c) => ({ ...c })), { field: 'tags', width: 70 }],
    });
    const ids = store.getDisplayedColumns().all.map((c) => c.colId);
    expect(ids.slice(0, 2)).toEqual(['price', 'id']);
    expect(ids[ids.length - 1]).toBe('tags');
    expect(store.getColumn('name')!.width).toBe(321);
  });

  it('saves and restores column state', () => {
    const store = makeStore();
    const saved = store.getColumnState();
    store.setColumnWidth('id', 200);
    store.moveColumn('open', 'id', 'before');
    store.setColumnVisible('price', false);
    store.applyColumnState(saved, { applyOrder: true });
    expect(store.getColumnState()).toEqual(saved);
  });

  it('reuses column objects that did not change', () => {
    const store = makeStore();
    const before = store.getDisplayedColumns();
    store.setColumnWidth('price', 300);
    const after = store.getDisplayedColumns();
    expect(after.byId.get('id')).toBe(before.byId.get('id'));
    expect(after.byId.get('price')).not.toBe(before.byId.get('price'));
    expect(after.byId.get('date')).not.toBe(before.byId.get('date'));
  });

  it('builds header groups, splitting a group whose columns are apart', () => {
    const store = makeStore({
      columnDefs: [
        { field: 'id', width: 50 },
        {
          headerName: 'Item',
          children: [
            { field: 'stock', width: 100 },
            { field: 'price', width: 100 },
          ],
        },
      ],
    });
    let groups = store.getHeaderGroups();
    expect(groups.depth).toBe(1);
    expect(groups.center[0]!.map((g) => [g.group!.headerName, g.left, g.width])).toEqual([['Item', 50, 200]]);
    store.moveColumn('id', 'stock', 'after');
    groups = store.getHeaderGroups();
    expect(groups.center[0]!.map((g) => [g.left, g.width])).toEqual([
      [0, 100],
      [150, 100],
    ]);
  });
});

describe('partial column state', () => {
  it('keeps what a patch leaves undefined, and the default minimum width', () => {
    const store = makeStore({ columnDefs: [{ field: 'name', width: 200, pinned: 'left' }] });
    store.applyColumnState([{ colId: 'name', width: undefined, pinned: undefined, hide: false }]);
    expect(store.getColumnState()).toEqual([{ colId: 'name', width: 200, flex: null, hide: false, pinned: 'left' }]);
    store.applyColumnState([{ colId: 'name', width: 5, pinned: null }]);
    expect(store.getColumnState()).toEqual([{ colId: 'name', width: 48, flex: null, hide: false, pinned: null }]);
  });
});

describe('row selection', () => {
  it('selects one row at a time in single mode', () => {
    const store = makeStore({ rowSelection: 'single' });
    store.selectRowAt(0);
    store.selectRowAt(2);
    expect(store.getSelectedRows().map((r) => r.id)).toEqual([3]);
    store.selectRowAt(2, { toggle: true });
    expect(store.getSelectedIds()).toEqual([]);
  });

  it('adds a checkbox column for multiple selection', () => {
    const store = makeStore({ rowSelection: { mode: 'multiple' } });
    const first = store.getDisplayedColumns().all[0]!;
    expect(first.colId).toBe(SELECTION_COLUMN_ID);
    expect(first.pinned).toBe('left');
    expect(makeStore({ rowSelection: 'multiple' }).getDisplayedColumns().byId.has(SELECTION_COLUMN_ID)).toBe(false);
  });

  it('toggles rows and selects ranges with shift', () => {
    const store = makeStore({ rowSelection: 'multiple' });
    store.selectRowAt(1, { toggle: true });
    store.selectRowAt(4, { range: true });
    expect(store.getSelectedIds()).toEqual(['2', '3', '4', '5']);
    store.selectRowAt(6, { toggle: true });
    expect(store.getSelectedIds()).toHaveLength(5);
    store.selectRowAt(0);
    expect(store.getSelectedIds()).toEqual(['1']);
  });

  it('selects all filtered rows and reports the header state', () => {
    const store = makeStore({ rowSelection: { mode: 'multiple' } });
    expect(store.getSelectAllState()).toBe('none');
    store.setQuickFilter('germany');
    store.selectAll();
    expect(store.getSelectedIds()).toEqual(['3', '6']);
    expect(store.getSelectAllState()).toBe('all');
    store.setQuickFilter('');
    expect(store.getSelectAllState()).toBe('some');
    store.deselectAll();
    expect(store.getSelectedIds()).toEqual([]);
  });

  it('skips rows that are not selectable', () => {
    const store = makeStore({ rowSelection: { mode: 'multiple' }, isRowSelectable: (node) => !!node.data?.open });
    store.selectAll();
    expect(store.getSelectedIds()).toEqual(['1', '3', '4', '6', '8']);
    expect(store.getSelectAllState()).toBe('all');
  });

  it('selects every row of a group', () => {
    const store = makeStore({ rowSelection: { mode: 'multiple' } });
    store.setRowGroupColumns(['country']);
    const spain = store.getRows()[0]!;
    store.selectRowAt(0, { toggle: true });
    expect(store.getSelectedIds()).toEqual(['1', '5']);
    expect(store.getGroupSelectionState(spain)).toBe('all');
    store.setRowSelected('5', false);
    expect(store.getGroupSelectionState(spain)).toBe('some');
  });

  it('fires onSelectionChanged only when the selection changes', () => {
    let events = 0;
    const store = makeStore({ rowSelection: 'multiple', onSelectionChanged: () => events++ });
    store.setSelectedIds([1, 2]);
    store.setSelectedIds([2, 1]);
    expect(events).toBe(1);
  });
});

describe('editing', () => {
  it('writes a value, parsed for the column, and fires the change event', () => {
    const changes: unknown[] = [];
    const store = makeStore({ onCellValueChanged: (e) => changes.push([e.colDef.field, e.oldValue, e.newValue, e.source]) });
    expect(store.startEditing(0, 'stock')).toBe(true);
    expect(store.getEditingCell()).toMatchObject({ rowId: '1', colId: 'stock' });
    store.setEditingValue('1,250');
    store.stopEditing();
    expect(store.getRowNode(1)!.data!.stock).toBe(1250);
    expect(changes).toEqual([['stock', 120, 1250, 'edit']]);
    expect(store.getEditingCell()).toBeNull();
  });

  it('keeps the old value on cancel, on unchanged input, and on text that is not a number', () => {
    const store = makeStore();
    store.startEditing(0, 'stock');
    store.setEditingValue('5');
    store.stopEditing(true);
    expect(store.getRowNode(1)!.data!.stock).toBe(120);
    store.startEditing(0, 'stock');
    store.setEditingValue('abc');
    store.stopEditing();
    expect(store.getRowNode(1)!.data!.stock).toBe(120);
    expect(store.canUndo()).toBe(false);
  });

  it('refuses to edit columns and rows that are not editable', () => {
    const store = makeStore({
      columnDefs: [{ field: 'id' }, { field: 'stock', editable: (p) => !!p.data?.open }],
    });
    expect(store.startEditing(0, 'id')).toBe(false);
    expect(store.startEditing(0, 'stock')).toBe(true);
    store.stopEditing(true);
    expect(store.startEditing(1, 'stock')).toBe(false);
  });

  it('uses valueSetter and valueParser', () => {
    const store = makeStore({
      columnDefs: [
        {
          colId: 'total',
          editable: true,
          valueGetter: (p) => (p.data!.stock ?? 0) * p.data!.price,
          valueParser: (p) => Number(String(p.newValue).replace('$', '')),
          valueSetter: (p) => {
            p.data.price = p.newValue / (p.data.stock ?? 1);
            return true;
          },
        },
      ],
    });
    store.startEditing(0, 'total');
    store.setEditingValue('$1200');
    store.stopEditing();
    expect(store.getRowNode(1)!.data!.price).toBe(10);
  });

  it('undoes and redoes edits', () => {
    const store = makeStore();
    const node = store.getRowNode(1)!;
    store.setCellValue(node, 'stock', 1);
    store.setCellValue(node, 'stock', 2);
    store.undo();
    expect(node.data!.stock).toBe(1);
    store.undo();
    expect(node.data!.stock).toBe(120);
    expect(store.canUndo()).toBe(false);
    store.redo();
    store.redo();
    expect(node.data!.stock).toBe(2);
    expect(store.canRedo()).toBe(false);
  });

  it('asks instead of writing when readOnlyEdit is on', () => {
    const requests: unknown[] = [];
    const store = makeStore({ readOnlyEdit: true, onCellEditRequest: (e) => requests.push(e.newValue) });
    store.setCellValue(store.getRowNode(1)!, 'stock', 7);
    expect(store.getRowNode(1)!.data!.stock).toBe(120);
    expect(requests).toEqual([7]);
  });

  it('re-runs aggregation after an edit, and leaves the row where it is', () => {
    const store = makeStore();
    store.setSortModel([{ colId: 'stock', sort: 'asc' }]);
    const order = shownIds(store);
    store.setCellValue(store.getRowNode(8)!, 'stock', 1);
    expect(shownIds(store)).toEqual(order);
    store.refreshRowModel();
    expect(shownIds(store)[1]).toBe(8);

    store.setSortModel([]);
    store.setRowGroupColumns(['country']);
    expect(store.getRows()[0]!.aggData!.stock).toBe(165);
    store.setCellValue(store.getRowNode(1)!, 'stock', 100);
    expect(store.getRows()[0]!.aggData!.stock).toBe(145);
  });
});

describe('focus, ranges and clipboard', () => {
  it('moves focus with the keys and stops at the edges', () => {
    const store = makeStore({ cellSelection: true });
    store.navigate('ArrowDown');
    expect(store.getFocusedCell()).toEqual({ rowIndex: 0, colId: 'id' });
    store.navigate('ArrowDown');
    store.navigate('ArrowRight');
    expect(store.getFocusedCell()).toEqual({ rowIndex: 1, colId: 'name' });
    store.navigate('ArrowUp', { toEdge: true });
    store.navigate('ArrowLeft');
    store.navigate('ArrowLeft');
    expect(store.getFocusedCell()).toEqual({ rowIndex: 0, colId: 'id' });
    store.navigate('End', { toEdge: true });
    expect(store.getFocusedCell()).toEqual({ rowIndex: 7, colId: 'open' });
    store.navigate('PageUp', { pageRows: 3 });
    expect(store.getFocusedCell()!.rowIndex).toBe(4);
  });

  it('wraps to the next row on Tab, and lets go at the last cell', () => {
    const store = makeStore();
    store.setFocusedCell(0, 'open');
    expect(store.navigate('Tab')).toBe(true);
    expect(store.getFocusedCell()).toEqual({ rowIndex: 1, colId: 'id' });
    expect(store.navigate('Tab', { backwards: true })).toBe(true);
    expect(store.getFocusedCell()).toEqual({ rowIndex: 0, colId: 'open' });
    store.setFocusedCell(7, 'open');
    expect(store.navigate('Tab')).toBe(false);
  });

  it('steps over detail rows', () => {
    const store = makeStore({ masterDetail: true });
    store.setDetailExpanded('1', true);
    store.setFocusedCell(0, 'id');
    store.navigate('ArrowDown');
    expect(store.getFocusedCell()!.rowIndex).toBe(2);
    store.navigate('ArrowUp');
    expect(store.getFocusedCell()!.rowIndex).toBe(0);
  });

  it('extends a range with shift, and sums it', () => {
    const store = makeStore({ cellSelection: true });
    store.setFocusedCell(0, 'stock');
    store.navigate('ArrowDown', { extend: true });
    store.navigate('ArrowDown', { extend: true });
    store.navigate('ArrowRight', { extend: true });
    expect(store.getCellRanges()).toEqual([{ startRow: 0, startColId: 'stock', endRow: 2, endColId: 'price' }]);
    expect(store.getFocusedCell()).toEqual({ rowIndex: 0, colId: 'stock' });
    expect(store.getRangeSummary()).toEqual({
      cellCount: 6,
      numberCount: 5,
      sum: 120 + 80 + 4.5 + 9 + 2.25,
      avg: (120 + 80 + 4.5 + 9 + 2.25) / 5,
      min: 2.25,
      max: 120,
    });
  });

  it('copies ranges as tab-separated text', () => {
    const store = makeStore({ cellSelection: true });
    store.setFocusedCell(0, 'name');
    store.extendRangeTo(1, 'stock');
    expect(store.getRangesAsText()).toBe('Zaria\tSpain\t120\nacorn\tUSA\t80');
    store.addRangeAt(7, 'country');
    expect(store.getRangesAsText()).toBe('Zaria\tSpain\t120\nacorn\tUSA\t80\n');
  });

  it('pastes a block into editable cells only, as one undo step', () => {
    const store = makeStore({ cellSelection: true });
    store.setFocusedCell(0, 'name');
    store.pasteText('Ivy\tFrance\t7\nAcorn Lane\tCanada\t8\n');
    const first = store.getRowNode(1)!.data!;
    const second = store.getRowNode(2)!.data!;
    expect([first.name, first.country, first.stock]).toEqual(['Ivy', 'Spain', 7]);
    expect([second.name, second.country, second.stock]).toEqual(['Acorn Lane', 'USA', 8]);
    expect(store.getCellRanges()).toEqual([{ startRow: 0, startColId: 'name', endRow: 1, endColId: 'stock' }]);
    store.undo();
    expect([first.name, first.stock, second.name, second.stock]).toEqual(['Zaria', 120, 'acorn', 80]);
  });

  it('fills a range with a single pasted value, and clears it', () => {
    const store = makeStore({ cellSelection: true });
    store.setFocusedCell(0, 'stock');
    store.extendRangeTo(2, 'stock');
    store.pasteText('9');
    expect([1, 2, 3].map((id) => store.getRowNode(id)!.data!.stock)).toEqual([9, 9, 9]);
    store.clearRangeCells();
    expect([1, 2, 3].map((id) => store.getRowNode(id)!.data!.stock)).toEqual([null, null, null]);
  });

  const stocks = (store: ReturnType<typeof makeStore>) => [1, 2, 3, 4, 5, 6, 7, 8].map((id) => store.getRowNode(id)!.data!.stock);


  it('fills down by repeating the range, as one undo step', () => {
    const sources: string[] = [];
    const store = makeStore({ cellSelection: true, onCellValueChanged: (e) => sources.push(e.source) });
    const before = stocks(store);
    store.setFocusedCell(0, 'stock');
    store.extendRangeTo(1, 'stock');
    store.fillRangeTo(6, 'stock');
    expect(stocks(store)).toEqual([120, 80, 120, 80, 120, 80, 120, 500]);
    expect(new Set(sources)).toEqual(new Set(['fill']));
    expect(store.getCellRanges()).toEqual([{ startRow: 0, startColId: 'stock', endRow: 6, endColId: 'stock' }]);
    expect(store.getFocusedCell()).toEqual({ rowIndex: 0, colId: 'stock' });
    store.undo();
    expect(stocks(store)).toEqual(before);
    store.redo();
    expect(stocks(store)[6]).toBe(120);
  });

  it('fills up with the pattern unbroken, and copies an empty cell as empty', () => {
    const store = makeStore({ cellSelection: true });
    store.setFocusedCell(3, 'stock');
    store.extendRangeTo(4, 'stock');
    store.fillRangeTo(0, 'stock');
    expect(stocks(store).slice(0, 5)).toEqual([45, 300, 45, 300, 45]);

    const other = makeStore({ cellSelection: true });
    other.setFocusedCell(2, 'stock');
    other.fillRangeTo(3, 'stock');
    expect(stocks(other)[3]).toBeNull();
  });

  it('fills sideways into columns of another kind, and skips cells that are not editable', () => {
    const store = makeStore({ cellSelection: true });
    const row = store.getRowNode(1)!.data!;
    store.setFocusedCell(0, 'stock');
    store.fillRangeTo(0, 'name');
    // A number becomes text in a text column; country lies between them and is not editable.
    expect([row.name, row.country, row.stock]).toEqual(['120', 'Spain', 120]);
    store.undo();
    store.setFocusedCell(0, 'name');
    store.fillRangeTo(0, 'price');
    // Text that is no number leaves a number column alone.
    expect([row.stock, row.price]).toEqual([120, 4.5]);
  });

  it('keeps numbers and dates what they are when filling sideways', () => {
    const day = new Date(2026, 2, 4);
    const row = { id: 1, from: day as unknown, empty: null, held: new Date(2026, 0, 1), text: '2026-01-01', word: 'a' };
    const names = ['from', 'empty', 'held', 'text', 'word'];
    const store = new GridStore<any>({
      columnDefs: names.map((field) => ({ field, editable: true, ...(field === 'text' && { cellDataType: 'date' }) })),
      rowData: [row],
      getRowId: ({ data }) => data.id,
      cellSelection: true,
    });
    store.setFocusedCell(0, 'from');
    store.fillRangeTo(0, 'word');
    expect(row).toEqual({ id: 1, from: day, empty: day, held: day, text: '2026-03-04', word: '2026-03-04' });
    store.undo();
    row.from = 5;
    store.setFocusedCell(0, 'from');
    store.fillRangeTo(0, 'empty');
    expect(row.empty).toBe(5);
  });

  it('leaves the group column out of a fill', () => {
    const store = makeStore({ cellSelection: true, groupDefaultExpanded: -1 });
    store.setRowGroupColumns(['country']);
    const index = store.getRows().findIndex((node) => node.kind === 'data');
    const group = store.getDisplayedColumns().all.find((column) => column.isAutoGroup)!;
    const data = store.getRows()[index]!.data!;
    store.setCellRanges([{ startRow: index, endRow: index, startColId: group.colId, endColId: 'stock' }]);
    store.fillRangeTo(index, 'price');
    expect(data.price).not.toBeUndefined();
    expect(data.price).not.toBeNull();
  });

  it('fills the way the cell lies further, and does nothing inside the range or with two ranges', () => {
    const store = makeStore({ cellSelection: true });
    store.setFocusedCell(1, 'stock');
    expect(store.getFillRange(3, 'price')).toEqual({ startRow: 2, endRow: 3, startColId: 'stock', endColId: 'stock' });
    expect(store.getFillRange(2, 'date')).toEqual({ startRow: 1, endRow: 1, startColId: 'price', endColId: 'date' });
    expect(store.getFillRange(99, 'stock')!.endRow).toBe(7);
    expect(store.getFillRange(1, 'stock')).toBeNull();
    store.addRangeAt(4, 'stock');
    expect(store.getFillRange(6, 'stock')).toBeNull();
  });

  it('passes over group and detail rows when filling', () => {
    const store = makeStore({ cellSelection: true, groupDefaultExpanded: -1 });
    store.setRowGroupColumns(['country']);
    const rows = store.getRows();
    const data = rows.flatMap((node, index) => (node.kind === 'data' ? [index] : []));
    store.setFocusedCell(data[0]!, 'stock');
    store.extendRangeTo(data[1]!, 'stock');
    const [a, b] = [rows[data[0]!]!.data!.stock, rows[data[1]!]!.data!.stock];
    store.fillRangeTo(data[4]!, 'stock');
    expect(data.slice(0, 5).map((index) => rows[index]!.data!.stock)).toEqual([a, b, a, b, a]);
  });

  it('fills the top row of the range down, and asks when readOnlyEdit is on', () => {
    const store = makeStore({ cellSelection: true });
    store.setFocusedCell(0, 'stock');
    store.extendRangeTo(2, 'price');
    store.fillDown();
    expect(stocks(store).slice(0, 4)).toEqual([120, 120, 120, 300]);
    expect(store.getRowNode(3)!.data!.price).toBe(4.5);

    const asked: unknown[] = [];
    const controlled = makeStore({
      cellSelection: true,
      readOnlyEdit: true,
      onCellEditRequest: (e) => asked.push([e.node.id, e.newValue, e.source]),
    });
    controlled.setFocusedCell(0, 'stock');
    controlled.fillRangeTo(1, 'stock');
    expect(asked).toEqual([['2', 120, 'fill']]);
    expect(stocks(controlled)[1]).toBe(80);
  });

  it('clears ranges when the rows change', () => {
    const store = makeStore({ cellSelection: true });
    store.setFocusedCell(0, 'stock');
    store.extendRangeTo(2, 'stock');
    store.setSortModel([{ colId: 'stock', sort: 'asc' }]);
    expect(store.getCellRanges()).toEqual([]);
  });
});

describe('text formats', () => {
  it('round-trips tab-separated text with quotes, tabs and line breaks', () => {
    const rows = [
      ['plain', 'has\ttab', 'has "quote"'],
      ['two\nlines', '', 'end'],
    ];
    expect(parseTsv(toTsv(rows))).toEqual(rows);
    expect(parseTsv('a\tb\r\nc\td\r\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('quotes CSV cells that need it', () => {
    expect(toCsv([['a,b', 'say "hi"', ' padded', 'ok']])).toBe('"a,b","say ""hi"""," padded",ok');
    expect(toCsv([['a;b', 'c,d']], ';')).toBe('"a;b";c,d');
  });

  it('exports the displayed columns, formatted, in display order', () => {
    const store = makeStore({
      columnDefs: [
        { field: 'name' },
        { field: 'price', valueFormatter: (p) => `$${p.value.toFixed(2)}` },
        { field: 'country', hide: true },
      ],
    });
    store.setSortModel([{ colId: 'price', sort: 'desc' }]);
    store.setQuickFilter('usa');
    expect(store.getDataAsCsv()).toBe('Name,Price\r\nGale,$20.00\r\nacorn,$9.00');
    expect(store.getDataAsCsv({ useFormatter: false, skipHeader: true, columnKeys: ['price', 'country'] })).toBe(
      '20,USA\r\n9,USA'
    );
  });

  it('exports groups with their rows, or the selected rows only', () => {
    const store = makeStore({
      rowSelection: 'multiple',
      columnDefs: [{ field: 'country', rowGroup: true }, { field: 'name' }, { field: 'stock', aggFunc: 'sum' }],
    });
    const lines = store.getDataAsCsv().split('\r\n');
    expect(lines.slice(0, 4)).toEqual(['Group,Name,Stock', 'Spain,,165', ',Zaria,120', ',Marigold,45']);
    store.setSelectedIds([2]);
    expect(store.getDataAsCsv({ onlySelected: true, skipHeader: true })).toBe(',acorn,80');
  });
});
