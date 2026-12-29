---
title: Selection and clipboard
description: Select rows with checkboxes or clicks, select ranges of cells, copy and paste with a spreadsheet, fill cells by dragging, and open a right-click menu.
---

There are two kinds of selection, and a grid can have both. **Row selection** marks whole rows, for
actions such as "delete these". **Cell selection** marks a block of cells, for copying, pasting and
filling, as in a spreadsheet.

{{example selection}}

## Selecting rows {#rows}

```tsx
// Checkboxes, and a checkbox in the header that selects every row.
<DataGrid columnDefs={columns} rowData={people} rowSelection="multiple" />

// One row at a time, by clicking it.
<DataGrid columnDefs={columns} rowData={people} rowSelection="single" />
```

For more control, pass an object:

```tsx
<DataGrid
  columnDefs={columns}
  rowData={people}
  rowSelection={{
    mode: 'multiple',
    // What the header checkbox selects: 'all', 'filtered' or 'page'.
    selectAll: 'page',
    // Also select by clicking anywhere on a row.
    enableClickSelection: true,
  }}
  // Rows that cannot be selected get no checkbox.
  isRowSelectable={(node) => node.data?.status !== 'Left'}
/>
```

Every setting is listed under [`RowSelectionOptions`](/docs/types/#RowSelectionOptions).

With the keyboard, <kbd>Space</kbd> selects the row that has focus. With click selection, hold
<kbd>Ctrl</kbd> to add or remove a row and <kbd>Shift</kbd> to select every row between two clicks.
<kbd>Shift</kbd> works on the checkboxes too.

### Reading and setting the selection {#rows-api}

```tsx
<DataGrid
  ref={grid}
  columnDefs={columns}
  rowData={people}
  getRowId={(row) => row.data.id}
  rowSelection="multiple"
  onSelectionChanged={(event) => {
    event.selectedIds; // The ids of the selected rows.
    event.api.getSelectedRows(); // Their data.
  }}
/>;

grid.current?.getSelectedRows(); // Person[]
grid.current?.setSelectedIds(['p03', 'p07']);
grid.current?.selectAll();
grid.current?.deselectAll();
```

Pass [`getRowId`](/docs/rows/#ids) with row selection, so that the selection survives new data.

## Selecting cells {#cell-ranges}

`cellSelection` lets people select a block of cells: drag across them, or hold <kbd>Shift</kbd> and
click or press an arrow key. <kbd>Ctrl</kbd> <kbd>A</kbd> selects every cell.

Add `statusBar`, and the bar under the grid shows the count of the selected cells and, when they hold
numbers, their sum, average, smallest and largest.

In code, `api.getCellRanges()` returns what is selected and `onRangeSelectionChanged` runs when it
changes. To select a block yourself:

```tsx
// Rows are given by their index among the rows shown.
grid.current?.setCellRanges([{ startRow: 0, endRow: 4, startColId: 'name', endColId: 'salary' }]);
```

`api.getRangeSummary()` returns the numbers the status bar shows.

## Copy and paste {#clipboard}

With `cellSelection`, the usual keys work on the selected cells:

| Keys | What happens |
| --- | --- |
| <kbd>Ctrl</kbd> <kbd>C</kbd> | Copies the cells as tab-separated text, which spreadsheets read |
| <kbd>Ctrl</kbd> <kbd>X</kbd> | Copies, then clears the cells that can be edited |
| <kbd>Ctrl</kbd> <kbd>V</kbd> | Pastes, starting at the top-left selected cell. Only editable cells change |
| <kbd>Delete</kbd> | Clears the selected cells that can be edited |

On a Mac, use <kbd>⌘</kbd> in place of <kbd>Ctrl</kbd>.

A block copied from a spreadsheet pastes as a block. One copied value pastes into every selected cell.
A paste is one step for [undo](/docs/editing/#undo), and each changed cell reports
[`onCellValueChanged`](/docs/editing/#data) with `source: 'paste'`.

Pasted text goes through the column's [`valueParser`](/docs/editing/#parsing), as typed text does. Two
more hooks change values on their way out and in:

```tsx
<DataGrid
  columnDefs={columns}
  rowData={people}
  cellSelection
  // Copy salaries as plain numbers, whatever the cell shows.
  processCellForClipboard={(p) => (p.column.colId === 'salary' ? p.data?.salary : p.value)}
  // Strip a currency sign from pasted text.
  processCellFromClipboard={(p) => (typeof p.value === 'string' ? p.value.replace(/^\$/, '') : p.value)}
/>
```

## Filling cells {#fill}

{{badge Next release}}

`fillHandle` puts a small square on the corner of the selection. Drag it over the cells below, above or
beside, and they are filled from the selected ones. It needs `cellSelection`, and only editable cells
change.

- One selected value is copied.
- Numbers and dates in even steps are carried on: select `10` and `20`, drag down, and you get `30`,
  `40`, `50`. Dates written as `2026-03-09` step by days, and by whole months or years when the selected
  ones do.
- Anything else repeats in order.
- Hold <kbd>Ctrl</kbd> while dragging to copy, where the grid would carry on a series.
- <kbd>Escape</kbd> gives up a drag. One undo takes back the whole fill.

From the keyboard, select the cells to fill, with the values to copy on their edge:

| Keys | Fills |
| --- | --- |
| <kbd>Ctrl</kbd> <kbd>D</kbd> | Down, from the top row of the selection |
| <kbd>Ctrl</kbd> <kbd>R</kbd> | Right, from its first column |
| <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>D</kbd> | Up, from its bottom row |
| <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>R</kbd> | Left, from its last column |

The keys copy. They do not carry on a series.

In code: `api.fillSelection('down')`, and `api.fillRangeTo(rowIndex, colId, { series: true })`, which
does what a drag to that cell does.

## The right-click menu {#context-menu}

{{badge Next release}}

`contextMenu` opens a menu on a right-click on a cell, with Cut, Copy, Paste, "Download as CSV" and,
when rows are selected, "Download selected rows as CSV". <kbd>Shift</kbd> <kbd>F10</kbd> and the menu
key open it from the keyboard.

A right-click outside the selection moves the selection to that cell first, so the menu always acts on
what is under the pointer.

> [!NOTE]
> Browsers decide whether a page may read the clipboard from a menu. Where one refuses, the menu says so
> and names the keys to press. <kbd>Ctrl</kbd> <kbd>V</kbd> always works.

Your own items in this menu are not supported yet.
