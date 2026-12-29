# GridFold

[![npm version](https://img.shields.io/npm/v/@gridfold/react?label=npm)](https://www.npmjs.com/package/@gridfold/react)
[![CI](https://img.shields.io/github/actions/workflow/status/hammad2914/gridfold/ci.yml?branch=main&label=CI)](https://github.com/hammad2914/gridfold/actions/workflows/ci.yml)
[![MIT licence](https://img.shields.io/npm/l/@gridfold/react?label=licence)](https://github.com/hammad2914/gridfold/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/hammad2914/gridfold?style=flat&label=stars)](https://github.com/hammad2914/gridfold)

An open-source data grid for React and Next.js. It is written in TypeScript, licensed under MIT, and has
no runtime dependencies besides React.

**[Read the documentation](https://hammad2914.github.io/gridfold/)**: a guide for each feature, with examples
you can try in the page, and a reference of every option and method.
**[Try the live demo](https://hammad2914.github.io/gridfold/demo/)** with 100,000 rows, in your browser.

> **Status: 0.1, early.** The API may still change before 1.0.

```tsx
import { DataGrid, type ColDef } from '@gridfold/react';
import '@gridfold/react/styles.css';

const columns: ColDef<Person>[] = [
  { field: 'name', pinned: 'left' },
  { field: 'department', filter: 'set' },
  { field: 'salary', cellDataType: 'number', editable: true, aggFunc: 'sum' },
  { field: 'joined', cellDataType: 'date' },
];

export function People({ people }: { people: Person[] }) {
  return (
    <div style={{ height: 600 }}>
      <DataGrid columnDefs={columns} rowData={people} getRowId={(p) => p.data.id} />
    </div>
  );
}
```

## What it does

| Area | Features |
| --- | --- |
| Rows | Row and column virtualization (the demo runs 100,000 rows), per-row heights, pagination, rows pinned to the top or bottom, a total row |
| Columns | Resize, drag to reorder, pin left or right, hide and show, column chooser, fit to content, flex widths, multi-level header groups, column types, column spanning |
| Sorting | Click to sort, Shift-click for several columns, custom comparators |
| Filtering | Text, number, date and value-list (set) filters, filter boxes under the headers, quick search across columns, external and custom filters |
| Grouping | Group by any number of columns, group bar, aggregation (`sum`, `avg`, `min`, `max`, `count`, `first`, `last`, or your own function) |
| Master/detail | An expandable row under any row, drawn by your own component, which can hold another grid |
| Editing | Text, number, date, select, checkbox and multi-line editors, your own editor components, value parsers and setters, undo and redo, a read-only mode for controlled data |
| Selection | Row selection with checkboxes and select-all, spreadsheet-style cell ranges, copy and paste, a fill handle that carries on series, a right-click menu, a status bar with the sum, average, min and max of the selected cells |
| Keyboard | Arrow keys, Home/End, Page Up/Down, Tab, Enter, F2, Space, Delete, Alt+↓/↑, Ctrl+A/C/X/V/Z/Y. Column menus, filters, moving a column and opening a detail row all work without a mouse |
| Export | CSV |
| Look | Light, dark and system themes, three densities, every colour and size a CSS custom property |
| Text | Every string the grid shows can be replaced through `localeText` |
| Rendering | Renders on the server, so it works in the Next.js App Router without a loading flash |

## Packages

| Package | What it is |
| --- | --- |
| [`@gridfold/react`](packages/react) | The `<DataGrid>` component and its stylesheet. This is the one to install. |
| [`@gridfold/core`](packages/core) | The engine underneath: columns, sorting, filtering, grouping, selection, editing and export, with no DOM and no framework. Use it to build a grid for another UI library. |
| [`apps/demo`](apps/demo) | The website, a Next.js app: the documentation with its live examples, and a demo of the grid with 100,000 rows of made-up people. |

## Install

```sh
npm install @gridfold/react
```

React 18 or later is required.

## Using it

Give the grid's parent a height. The grid fills it and scrolls inside it. For a short list that should
simply grow with its rows, pass `autoHeight`.

### Next.js

`@gridfold/react` is a client module, so it can be used from any component. Column definitions usually
hold functions (formatters, renderers), and functions cannot cross from a server component to a client
one, so keep the definitions in a client file:

```tsx
// app/people/people-grid.tsx
'use client';

import { DataGrid, type ColDef } from '@gridfold/react';

const columns: ColDef<Person>[] = [
  { field: 'name' },
  { field: 'salary', cellDataType: 'number', valueFormatter: (p) => p.value.toFixed(2) },
];

export function PeopleGrid({ people }: { people: Person[] }) {
  return <DataGrid columnDefs={columns} rowData={people} />;
}
```

```tsx
// app/people/page.tsx  (a server component)
import '@gridfold/react/styles.css';
import { PeopleGrid } from './people-grid';

export default async function Page() {
  const people = await loadPeople();
  return (
    <div style={{ height: '80vh' }}>
      <PeopleGrid people={people} />
    </div>
  );
}
```

The first rows are in the HTML the server sends. Format dates and numbers with a fixed locale (or as
plain strings), so the server and the browser produce the same text.

### Columns

A column definition names a `field` of the row, or computes a value with `valueGetter`. Everything else
is optional. `defaultColDef` is merged into every column, and `columnTypes` holds named sets of options a
column picks up through `type`.

| Option | What it does |
| --- | --- |
| `field`, `colId`, `headerName` | The row property to show (dots reach into nested objects), a unique id, and the header text |
| `cellDataType` | `'text'`, `'number'`, `'date'` or `'boolean'`. Sets the alignment, the filter and the editor |
| `width`, `minWidth`, `maxWidth`, `flex` | Size in pixels, or a share of the free width |
| `pinned`, `hide`, `resizable`, `suppressMovable` | Layout |
| `sortable`, `sort`, `sortIndex`, `comparator` | Sorting |
| `filter`, `filterParams`, `floatingFilter` | `true`, `'text'`, `'number'`, `'date'`, `'set'`, or an object with `doesFilterPass` |
| `valueGetter`, `valueFormatter`, `valueParser`, `valueSetter` | Computing, showing and writing a value |
| `editable`, `cellEditor`, `cellEditorParams` | `'text'`, `'number'`, `'date'`, `'select'`, `'checkbox'`, `'largeText'`, or a component |
| `cellRenderer`, `cellRendererParams` | A component that draws the cell |
| `align`, `cellClass`, `cellClassRules`, `cellStyle` | Appearance |
| `tooltipField`, `tooltipValueGetter` | Tooltips |
| `colSpan` | A cell that covers several columns |
| `rowGroup`, `rowGroupIndex`, `enableRowGroup`, `aggFunc` | Grouping and totals |
| `showDetailToggle` | Which column holds the master/detail arrow |

Columns nest under header groups:

```tsx
const columns = [
  { field: 'name' },
  { headerName: 'Pay', children: [{ field: 'salary' }, { field: 'bonus' }] },
];
```

A cell renderer and a cell editor are ordinary components:

```tsx
import type { CellEditorProps, CellRendererProps } from '@gridfold/react';

function Status({ value }: CellRendererProps<Person, string>) {
  return <span className={`status status-${value}`}>{value}</span>;
}

function Rating({ value, onValueChange, stopEditing }: CellEditorProps<Person, number>) {
  return (
    <input
      type="range"
      min={1}
      max={5}
      defaultValue={value}
      autoFocus
      onChange={(e) => onValueChange(Number(e.target.value))}
      onBlur={() => stopEditing()}
    />
  );
}
```

### Grid options

`<DataGrid>` takes these props. All but `columnDefs` are optional.

| Prop | What it does |
| --- | --- |
| `rowData`, `getRowId` | The rows, and a stable id for each. Give `getRowId` whenever rows can change, so selection and open groups survive |
| `defaultColDef`, `columnTypes`, `autoGroupColumnDef` | Shared column options |
| `rowHeight`, `headerHeight`, `groupHeaderHeight`, `floatingFilterHeight`, `getRowHeight` | Sizes |
| `rowSelection` | `'single'`, `'multiple'`, or `{ mode, checkboxes, headerCheckbox, selectAll, enableClickSelection }` |
| `isRowSelectable` | Which rows can be selected |
| `cellSelection` | Turns on cell ranges, copy and paste |
| `fillHandle` | With `cellSelection`, adds a handle to the corner of the selected range. Drag it to copy the values over other cells. Two or more numbers or dates in even steps carry on (1, 2, 3…); hold Ctrl as you let go to copy them instead |
| `contextMenu` | Opens a menu on a right-click on a cell: cut, copy, paste and CSV export |
| `pinnedTopRows`, `pinnedBottomRows` | Rows that stay in place while the others scroll. They are only shown: not sorted, filtered, selected, edited or exported |
| `totalRow` | Adds a row at the bottom that stays in place, with the total of every column that has an `aggFunc`, over the rows that pass the filters. In callbacks it has `node.kind === 'total'` and no `data` |
| `sortingOrder`, `suppressMultiSort` | Sorting behaviour |
| `quickFilterText`, `isExternalFilterPresent`, `doesExternalFilterPass` | Filtering from outside the grid |
| `groupDefaultExpanded`, `showGroupedColumns`, `showGroupBar` | Grouping behaviour |
| `masterDetail`, `detailRenderer`, `isRowMaster`, `detailRowHeight` | Master/detail |
| `pagination`, `pageSize`, `pageSizeOptions` | Paging |
| `singleClickEdit`, `stopEditingWhenCellsLoseFocus`, `readOnlyEdit`, `undoRedoLimit` | Editing behaviour |
| `tabToNextCell` | `false` makes Tab leave the cells, as it leaves any other control, instead of moving to the next cell |
| `getRowClass`, `rowClassRules`, `getRowStyle` | Styling rows |
| `processCellForClipboard`, `processCellFromClipboard` | Changing values on their way to and from the clipboard |
| `loading`, `loadingOverlay`, `noRowsOverlay` | What shows when there are no rows yet |
| `theme`, `density`, `autoHeight`, `statusBar`, `className`, `style` | Appearance |
| `localeText`, `context` | Replacement text, and a value passed back in every callback |
| `on…` | Events: `onGridReady`, `onSortChanged`, `onFilterChanged`, `onSelectionChanged`, `onCellValueChanged`, `onCellEditRequest`, `onCellClicked`, `onRowClicked`, `onColumnResized`, `onColumnMoved`, `onPaginationChanged` and more |

Edits write into your row objects, then fire `onCellValueChanged`. If your rows live in a store you do
not want touched, set `readOnlyEdit` and apply the change yourself in `onCellEditRequest`. After an edit,
rows keep their place even if the sort or a filter would now move them; call `api.refreshRowModel()` to
re-apply both.

### The API

A ref on the grid gives you its API:

```tsx
const grid = useRef<GridApi<Person>>(null);

<DataGrid ref={grid} columnDefs={columns} rowData={people} />;

grid.current?.setQuickFilter('berlin');
grid.current?.setSortModel([{ colId: 'salary', sort: 'desc' }]);
grid.current?.setRowGroupColumns(['department']);
grid.current?.exportDataAsCsv({ fileName: 'people.csv' });
const state = grid.current?.getColumnState(); // save it, restore it with applyColumnState
```

It covers columns (`applyColumnState`, `setColumnPinned`, `autoSizeAllColumns`…), sorting, filtering
(`setFilterModel`, `setColumnFilter`), rows (`applyTransaction`, `refreshCells`, `forEachNode`…),
selection, groups and details, paging, focus and ranges, editing (`startEditing`, `undo`, `redo`) and
export. The full list is the `GridApi` type in
[`packages/core/src/types.ts`](packages/core/src/types.ts).

### Theming

Set `theme` to `'light'`, `'dark'` or `'auto'` (follows the system), and `density` to `'compact'`,
`'standard'` or `'comfortable'`. The grid takes its font from the page around it.

Every colour, size and radius is a CSS custom property. They are declared with no specificity, so a
plain class is enough to change them, wherever your CSS is loaded:

```css
.people-grid {
  --gf-accent: #0f766e;
  --gf-selected-bg: #d1fae5;
  --gf-row-odd-bg: #fafafa; /* zebra rows */
  --gf-font-size: 14px;
  --gf-radius: 0;
}
```

```tsx
<DataGrid className="people-grid" … />
```

The properties are listed at the top of
[`packages/react/src/styles.css`](packages/react/src/styles.css). Menus and filter panels are drawn at
the end of `<body>` so nothing can clip them; they carry the grid's class and theme, so the same rules
reach them.

### Keyboard

| Keys | Action |
| --- | --- |
| Arrow keys | Move between cells. With Ctrl (⌘ on a Mac), jump to the edge |
| Home, End | First and last column. With Ctrl, first and last row |
| Page Up, Page Down | Move by a screenful |
| Shift + any of the above | Extend the selected range |
| Tab, Shift+Tab | Next and previous cell; out of the grid at either end. With `tabToNextCell={false}`, Tab leaves the cells at once |
| Enter, F2 | Edit the cell, or open and close a group. Enter again commits. On a cell that cannot be edited, Enter opens the row's detail if the cell holds its arrow, and otherwise moves down |
| Alt+↓, Alt+↑ | Open and close the group or the detail of the row |
| Typing | Starts editing with what you typed |
| Escape | Cancel the edit, or close a menu |
| Space | Select the row, or tick a checkbox cell |
| Delete | Clear the selected cells that are editable |
| Ctrl+A, Ctrl+C, Ctrl+X, Ctrl+V | Select all, copy, cut, paste |
| Ctrl+D, Ctrl+R | With `fillHandle`, fill the selected range down from its top row, or right from its first column. With Shift, up from its last row or left from its last column |
| Shift+F10, or the menu key | With `contextMenu`, open the menu of the cell |
| Ctrl+Z, Ctrl+Y | Undo, redo |
| In a header: ←, → | Move between headers. Enter sorts, Alt+↓ opens the column menu (sort, filter, pin, move left or right, set an exact width, autosize, group, hide), ↓ goes to the rows |
| In a menu: ↑, ↓, Home, End | Move between items. Enter chooses, Escape closes and returns to the header |

The grid uses the ARIA `grid` roles, keeps one tab stop for the cells and one for the headers, and shows a
focus mark on whatever has focus. It has not been through a formal accessibility audit; reports of
anything that cannot be reached or read are welcome.

## If you know AG Grid

Option names follow the conventions most data grids share, so `columnDefs`, `rowData`, `defaultColDef`,
`valueGetter`, `cellRenderer`, `pinned`, `floatingFilter` and `onCellValueChanged` mean what you expect.
GridFold is its own code base and is **not a drop-in replacement**. The differences you will meet first:

- The component is `DataGrid`, and its API comes from a `ref`, not from `onGridReady` alone.
- Filters are named `'text'`, `'number'`, `'date'` and `'set'`.
- Cell renderers and editors are plain React components with the props shown above.
- Master/detail takes a `detailRenderer` component instead of detail grid options.
- There are no modules to register and no licence key.

## Not built yet

These are planned and open for contribution:

- Row spanning
- A server-side row model and infinite loading, for data that does not fit in the browser
- Tree data and pivoting
- Excel export, and your own items in the right-click menu
- Repeating several rows or carrying on a series from the keyboard (Ctrl+D copies one row down)
- Right-to-left layout
- Scaling for grids taller than the browser's maximum element height (several hundred thousand rows at the default row height)

## Development

Node 20 or later.

```sh
npm install
npm start          # build everything and open the site on http://localhost:3210 (the demo is at /demo/)
npm run build      # build @gridfold/core, then @gridfold/react
npm test           # unit tests for the engine, server-render tests for the component, checks of the documentation
npm run typecheck
npm run demo       # the site alone, once the packages are built
npm run demo:build && npm run test:browser   # the site in Chromium, Firefox and WebKit
```

The site uses the built packages. While working on one, run its watcher in a second terminal, for
example `npm run dev -w @gridfold/react`, and the site picks up each rebuild.

```
packages/core    the engine: GridStore and everything it computes
packages/react   the component, its parts (Header, Body, filters, editors…) and styles.css
apps/demo        the website: the documentation (content/, app/examples/) and the demo (app/demo/)
e2e              browser tests, which use the demo and the documentation as a person would
```

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) says how the code is
laid out, what a change needs and how a release is made. Everyone taking part is expected to follow the
[code of conduct](CODE_OF_CONDUCT.md). To report a security problem, see [SECURITY.md](SECURITY.md).
Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Licence

[MIT](LICENSE)
