---
title: Coming from AG Grid
description: What carries over from AG Grid, what is named differently, and what GridFold does not do yet. GridFold is not a drop-in replacement.
---

GridFold uses the option names most data grids share, so much of what you know carries over. It is its
own code, though, and **it is not a drop-in replacement**. This page lists what you will meet first.

## What carries over

These options mean what you expect: `columnDefs`, `rowData`, `defaultColDef`, `columnTypes`, `field`,
`headerName`, `valueGetter`, `valueFormatter`, `valueParser`, `valueSetter`, `cellRenderer`, `cellEditor`,
`editable`, `pinned`, `hide`, `flex`, `sortable`, `comparator`, `filter`, `floatingFilter`, `rowGroup`,
`aggFunc`, `getRowId`, `pagination`, `masterDetail`, `quickFilterText`, `onCellValueChanged` and
`onGridReady`.

Many API methods keep their names too, such as `applyTransaction`, `getColumnState`, `getSelectedRows`,
`forEachNode`, `selectAll`, `expandAll`, `exportDataAsCsv`, `refreshCells` and `stopEditing`. Check the
arguments of each on the [Grid API](/docs/grid-api/) page, because some differ: `applyColumnState` takes
the state first and its options second, and [filter models](/docs/sorting-and-filtering/#filter-models)
have their own shape.

## What is different

| In AG Grid | In GridFold |
| --- | --- |
| `<AgGridReact>` | `<DataGrid>` |
| Modules are registered before the grid is used | Nothing to register. Import the component and the stylesheet |
| A licence key for Enterprise features | No licence key. Everything is MIT |
| `gridRef.current.api`, or the `api` from `onGridReady` | The `ref` is the API: `gridRef.current.setQuickFilter('…')`. `onGridReady` gives it too |
| Filters named `agTextColumnFilter`, `agNumberColumnFilter`, `agDateColumnFilter`, `agSetColumnFilter` | `'text'`, `'number'`, `'date'`, `'set'` |
| Editors named `agTextCellEditor`, `agSelectCellEditor`, `agLargeTextCellEditor` and so on | `'text'`, `'number'`, `'date'`, `'select'`, `'checkbox'`, `'largeText'` |
| A renderer gets `valueFormatted` | A renderer gets `formattedValue`. See [`CellRendererProps`](/docs/types/#CellRendererProps) |
| Row selection modes `'singleRow'` and `'multiRow'` | `'single'` and `'multiple'` |
| `paginationPageSize` and `paginationPageSizeSelector` | `pageSize` and `pageSizeOptions` |
| Master/detail is set up with detail grid options | `detailRenderer` is a component of yours. It can hold a grid, or anything else |
| Themes are objects, or CSS variables that start with `--ag-` | `theme` is `'light'`, `'dark'` or `'auto'`, and CSS custom properties start with `--gf-` |
| Text is replaced through `localeText` with AG Grid's keys | `localeText` too, with [GridFold's keys](/docs/theming/#text) |

## Free here

When this page was written, AG Grid listed these features under its Enterprise licence. Check its site
for the current terms. In GridFold they are part of the one MIT package:

- Row grouping and aggregation
- The value-list (set) filter
- Master/detail
- Cell range selection, with copy and paste
- The fill handle
- The right-click menu
- The status bar

## Not here yet

AG Grid is a larger and older product, and it does things GridFold does not do. If you need one of
these today, GridFold is not the right choice yet:

- A server-side row model and infinite loading, for data that does not fit in the browser
- Tree data and pivoting
- Excel export. CSV export is built in
- Charts made from the grid's data
- Row spanning. Column spanning is built in
- Your own items in the right-click menu
- Right-to-left layout
- Components for Angular and Vue. The engine, `@gridfold/core`, has no framework in it, so they can be
  built

The [list of what is planned](https://github.com/hammad2914/gridfold#not-built-yet) is in the
repository, and contributions are welcome.

## Moving a grid over

1. Replace the imports: `DataGrid` and its types from `@gridfold/react`, and
   `@gridfold/react/styles.css` in place of AG Grid's styles. Remove the module registration.
2. Rename the filters and editors, using the table above.
3. Read the API from the `ref` itself, not from `ref.current.api`.
4. Check each renderer and editor against [`CellRendererProps`](/docs/types/#CellRendererProps) and
   [`CellEditorProps`](/docs/types/#CellEditorProps).
5. Replace `--ag-` variables with the [`--gf-` properties](/docs/theming/#properties).
6. Look up anything else in [Grid options](/docs/grid-options/) and
   [Column options](/docs/column-options/). An option that is not listed there does nothing.
