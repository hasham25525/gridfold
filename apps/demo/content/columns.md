---
title: Columns
description: Say what each column shows and how it behaves: its value, width, place, header and the way its cells are drawn.
---

A column definition is a plain object. It names a `field` of the row, or works out a value with
`valueGetter`. Everything else is optional.

{{example columns}}

## Defining a column

```tsx
const columns: ColDef<Person>[] = [
  { field: 'name' },
  // Dots reach into nested objects.
  { field: 'address.city', headerName: 'City' },
  // No field: give the column an id of its own.
  { colId: 'monthly', headerName: 'A month', valueGetter: (p) => p.data && p.data.salary / 12 },
];
```

- `field` is the property to show.
- `headerName` is the header text. Left out, it is made from the field: `jobTitle` becomes "Job Title".
- `colId` is how the API and saved state name the column. It defaults to `field`.

Every option is listed on the [Column options](/docs/column-options/) page.

## Options shared by many columns {#shared}

`defaultColDef` is merged into every column. A column that sets the same option wins.

```tsx
<DataGrid
  columnDefs={columns}
  defaultColDef={{ filter: true, floatingFilter: true, minWidth: 100 }}
/>
```

For options shared by only some columns, name a set of them in `columnTypes` and pick it up with `type`:

```tsx
const columnTypes = {
  money: {
    cellDataType: 'number',
    valueFormatter: (p) => (typeof p.value === 'number' ? `$${p.value.toFixed(2)}` : ''),
  },
} satisfies Record<string, ColDef<Person>>;

const columns: ColDef<Person>[] = [
  { field: 'salary', type: 'money' },
  { field: 'bonus', type: 'money', editable: true },
];

<DataGrid columnDefs={columns} columnTypes={columnTypes} />;
```

The order is: `defaultColDef`, then each type, then the column itself.

## Kinds of value {#kinds}

`cellDataType` tells the grid what a column holds. It sets three things at once:

| `cellDataType` | Cells sit | `filter: true` gives | `editable: true` gives |
| --- | --- | --- | --- |
| `'text'` (the default) | on the left | a text filter | a text box |
| `'number'` | on the right | a number filter | a number box |
| `'date'` | on the left | a date filter | a date picker |
| `'boolean'` | in the centre, as a checkbox | a text filter | a checkbox |

Dates can be `Date` objects or text such as `2026-03-09`. Text is simpler: it sorts and filters as a
date, and it reads the same on the server and in the browser.

## Width {#width}

- `width` is in pixels. The default is 160.
- `minWidth` and `maxWidth` limit what the user, `flex` and autosize can do. The smallest width is 48.
- `flex` shares the free width. A column with `flex: 2` takes twice the share of one with `flex: 1`.

People resize a column by dragging the right edge of its header. A double-click on that edge sizes the
column to fit its content. From the keyboard, the column menu has "Autosize this column" and
"Set width" {{badge Next release}}, which takes an exact number of pixels.

Set `resizable: false` to fix a column's width.

## Pinning {#pinning}

A pinned column stays in view while the others scroll sideways.

```tsx
{ field: 'name', pinned: 'left' }
{ colId: 'actions', pinned: 'right', width: 90 }
```

People pin and unpin from the column menu. In code, call `api.setColumnPinned('name', 'left')`, or pass
`null` to unpin.

## Hiding and choosing columns {#hiding}

`hide: true` starts a column hidden. The column menu has "Hide column", and "Choose columns", which lists
every column with a checkbox and a search box. In code: `api.setColumnVisible('city', false)`.

## Moving

People drag a header to move its column, or use "Move left" and "Move right" in the column menu. Set
`suppressMovable: true` on a column to keep it where it is. In code:
`api.moveColumn('city', 'name', 'after')`.

## Header groups {#groups}

Give an entry `children` in place of a `field`, and its columns sit under one header. Groups can hold
groups.

```tsx
const columns: (ColDef<Person> | ColGroupDef<Person>)[] = [
  { field: 'name' },
  {
    headerName: 'Pay',
    children: [{ field: 'salary' }, { field: 'bonus' }],
  },
];
```

## Values and how they are shown {#values}

Four functions sit between your row and the cell:

| Option | When it runs | What it does |
| --- | --- | --- |
| `valueGetter` | Reading | Works out the value, in place of reading `field` |
| `valueFormatter` | Drawing | Turns the value into the text the cell shows |
| `valueParser` | After an edit or a paste | Turns what was typed into a value |
| `valueSetter` | After an edit or a paste | Writes the value into the row. Return `true` if the row changed |

Sorting, filtering and totals use the value. The formatter only changes what is shown.

> [!NOTE]
> A formatter also runs for group rows and the total row, where `p.data` is `undefined` and the value can
> be too. Check before you use them: `(p) => (typeof p.value === 'number' ? p.value.toFixed(2) : '')`.

## Drawing a cell yourself {#renderers}

A cell renderer is an ordinary React component. It receives
[`CellRendererProps`](/docs/types/#CellRendererProps): the `value`, the row's `data`, the `node`, the
`formattedValue` and the grid's `api`.

```tsx
import type { CellRendererProps } from '@gridfold/react';

function Status({ value }: CellRendererProps<Person, string>) {
  return <span className={`status status-${value}`}>{value}</span>;
}

const columns: ColDef<Person>[] = [{ field: 'status', cellRenderer: Status }];
```

Often you do not need a component. These options style the built-in cell:

| Option | Use it for |
| --- | --- |
| `align` | `'left'`, `'center'` or `'right'` |
| `cellClass` | A class, a list of classes, or a function that returns them |
| `cellClassRules` | Classes switched on by a test: `{ 'is-low': (p) => p.value < 50000 }` |
| `cellStyle` | Inline styles, or a function that returns them |
| `tooltipField`, `tooltipValueGetter` | Text shown when the pointer rests on the cell |

## Cells that span columns {#spanning}

`colSpan` returns how many columns a cell covers. The cells it covers are not drawn.

```tsx
{
  field: 'name',
  // A person who has left takes the whole width of the first three columns.
  colSpan: (p) => (p.data?.status === 'Left' ? 3 : 1),
}
```

## Saving the layout {#state}

`getColumnState()` returns the width, place, visibility and pinning of every column. Keep it, and give it
back to `applyColumnState()`.

```tsx
// Save when a column is moved, resized, pinned or hidden.
const save = () => {
  const layout = grid.current?.getColumnState();
  localStorage.setItem('people-columns', JSON.stringify(layout));
};

<DataGrid
  ref={grid}
  columnDefs={columns}
  onColumnMoved={save}
  onColumnPinned={save}
  onColumnVisible={save}
  onColumnResized={(event) => event.finished && save()}
  // Put it back once the grid is ready.
  onGridReady={({ api }) => {
    const saved = localStorage.getItem('people-columns');
    if (saved) api.applyColumnState(JSON.parse(saved), { applyOrder: true });
  }}
/>;
```

`resetColumnState()` puts every column back to what its definition says.
