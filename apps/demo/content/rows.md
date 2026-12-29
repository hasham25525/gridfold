---
title: Rows and data
description: Give the grid its rows, keep them up to date, and control their height, their pages and the rows that stay in place.
---

The grid shows the array you pass as `rowData`: one object for each row. It draws only the rows and
columns in view, so the array can be long. The [demo](/demo/) runs 100,000 rows.

## Row ids {#ids}

Tell the grid how to recognise a row, and it keeps its selection, its open groups and its edits when the
data changes.

```tsx
<DataGrid columnDefs={columns} rowData={people} getRowId={(row) => row.data.id} />
```

Without `getRowId`, a row is known by its place in the array, so a new array looks like all new rows.
**Pass `getRowId` whenever rows can change.**

## Changing rows {#changing}

There are two ways, and they can be mixed.

**Pass a new array.** This suits data that lives in React state. With `getRowId` set, the grid matches
the new rows to the old ones.

**Apply a transaction.** This suits a few changes to a long list, such as updates that arrive one by
one. It adds, replaces and removes rows in one step.

```tsx
grid.current?.applyTransaction({
  add: [newPerson],
  addIndex: 0, // Where to add. Left out: at the end.
  update: [changedPerson], // Found through getRowId.
  remove: [oldPerson],
});
```

{{example transactions}}

> [!NOTE]
> `update` needs `getRowId`: it is how the grid finds the row to replace. `remove` works without it, on
> the very objects you passed in.

If you change a row object yourself, tell the grid: `api.refreshCells()` reads every cell again, and
`api.refreshRowModel()` also sorts, filters and groups again.

## Loading and empty states {#loading}

```tsx
<DataGrid
  columnDefs={columns}
  rowData={people ?? []}
  // Shows "Loading…" over the grid.
  loading={people === null}
  // What to show in place of "No rows to show".
  noRowsOverlay={<p>Nobody works here yet.</p>}
/>
```

`loadingOverlay` replaces the loading message in the same way. To change only the words, use
[`localeText`](/docs/theming/#text).

## Row height {#height}

`density` sets the height of every row and of the header:

| `density` | Rows | Header |
| --- | --- | --- |
| `'compact'` | 28 pixels | 32 pixels |
| `'standard'` (the default) | 36 pixels | 40 pixels |
| `'comfortable'` | 44 pixels | 48 pixels |

`rowHeight` and `headerHeight` set exact numbers. For rows of different heights, `getRowHeight` returns
the height of one row, or `undefined` for the usual height:

```tsx
<DataGrid
  columnDefs={columns}
  rowData={people}
  getRowHeight={({ data }) => (data?.notes ? 64 : undefined)}
/>
```

The grid remembers the answers. When one would change, call `api.resetRowHeights()`.

To let a short grid grow with its rows, with no height on its parent, pass `autoHeight`.

## Pagination {#pagination}

`pagination` splits the rows into pages and adds a bar under the grid to move between them.

{{example pagination}}

| Option | What it does | Default |
| --- | --- | --- |
| `pagination` | Turns pages on | off |
| `pageSize` | Rows on a page | 100 |
| `pageSizeOptions` | Sizes the user can pick from | 25, 50, 100, 250 |

In code: `api.setPage(2)` (pages count from 0), `api.setPageSize(50)`, `api.getPageCount()`.
`onPaginationChanged` tells you when any of them changes.

## Rows that stay in place {#pinned}

{{badge Next release}}

`pinnedTopRows` and `pinnedBottomRows` keep rows in view while the others scroll. `totalRow` adds a row
of totals at the bottom.

{{example pinned-rows}}

- A pinned row is only shown. It is not sorted, filtered, selected, edited or exported.
- The total row sums up each column that has an [`aggFunc`](/docs/grouping/#totals), over the rows that
  pass the filters. Filter the grid above by department and watch it change.
- In callbacks a pinned row has `node.pinned` set to `'top'` or `'bottom'`, and the total row has
  `node.kind === 'total'` and no `data`.

## Styling rows {#styling}

| Option | Use it for |
| --- | --- |
| `getRowClass` | A class, or a list of classes, for a row |
| `rowClassRules` | Classes switched on by a test: `{ 'is-new': (p) => p.data?.status === 'New' }` |
| `getRowStyle` | Inline styles for a row |

```tsx
<DataGrid
  columnDefs={columns}
  rowData={people}
  rowClassRules={{ 'on-leave': (p) => p.data?.status === 'On leave' }}
/>
```

For zebra stripes, one property is enough: [`--gf-row-odd-bg`](/docs/theming/#properties).

## Reading rows in code {#reading}

```tsx
const api = grid.current;

api?.getDisplayedRowCount(); // Rows on screen, with group rows, after filters.
api?.getRowNode('p07'); // One row, by its id.
api?.forEachNodeAfterFilterAndSort((node) => console.log(node.data)); // In the order shown.
```

A row comes as a [`RowNode`](/docs/types/#RowNode). Its `kind` is `'data'` for one of your rows,
`'group'` for a group row, `'detail'` for a detail row and `'total'` for the total row. Only data rows
are sure to have `data`.

## Downloading CSV {#csv}

```tsx
grid.current?.exportDataAsCsv({ fileName: 'people.csv' });
```

The file holds what is shown: the displayed columns, the rows that pass the filters, in sorted order,
with formatted text. [`CsvExportParams`](/docs/types/#CsvExportParams) changes each of those.
`getDataAsCsv()` returns the same text without downloading it.

## How many rows

Sorting, filtering and grouping happen in the browser, on all the rows. That is quick for tens of
thousands of rows and works for a few hundred thousand.

Two limits to know:

- Every row must be in the browser's memory. A server-side row model, for data that does not fit, is
  not built yet.
- Browsers cap how tall an element can be. At the default row height that is several hundred thousand
  rows. Pagination removes the limit.
