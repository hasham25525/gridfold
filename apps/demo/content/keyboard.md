---
title: Keyboard and accessibility
description: Every key the grid answers to, in the cells, the headers and the menus, and what the grid does for people who use a screen reader.
---

Everything in the grid can be done without a mouse: moving, sorting, filtering, editing, selecting,
moving and resizing columns, and opening groups and detail rows.

On a Mac, use <kbd>⌘</kbd> where this page says <kbd>Ctrl</kbd>.

## In the cells {#cells}

### Moving

| Keys | What they do |
| --- | --- |
| <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> | Move between cells. With <kbd>Ctrl</kbd>, jump to the edge |
| <kbd>Home</kbd>, <kbd>End</kbd> | First and last column. With <kbd>Ctrl</kbd>, first and last row |
| <kbd>Page Up</kbd>, <kbd>Page Down</kbd> | Move by a screenful |
| <kbd>Tab</kbd>, <kbd>Shift</kbd> <kbd>Tab</kbd> | Next and previous cell, and out of the grid at either end |

With `tabToNextCell={false}`, <kbd>Tab</kbd> leaves the cells at once, as it leaves any other control.
Choose this when the grid is one stop among many on a form.

### Selecting {#selecting}

| Keys | What they do |
| --- | --- |
| <kbd>Shift</kbd> with any key that moves | Extends the selected range. Needs `cellSelection` |
| <kbd>Ctrl</kbd> <kbd>A</kbd> | Selects everything |
| <kbd>Space</kbd> | Selects the row, or ticks a checkbox cell |

### Editing {#editing}

| Keys | What they do |
| --- | --- |
| <kbd>Enter</kbd>, <kbd>F2</kbd> | Edit the cell. <kbd>Enter</kbd> again keeps the change |
| Typing | Starts editing with what you typed |
| <kbd>Escape</kbd> | Gives up the edit |
| <kbd>Delete</kbd> | Clears the selected cells that can be edited |
| <kbd>Ctrl</kbd> <kbd>Z</kbd>, <kbd>Ctrl</kbd> <kbd>Y</kbd> | Undo, redo |

On a cell that cannot be edited, <kbd>Enter</kbd> opens the row's detail if the cell holds its arrow,
and otherwise moves down.

### Clipboard and fill {#clipboard}

| Keys | What they do |
| --- | --- |
| <kbd>Ctrl</kbd> <kbd>C</kbd>, <kbd>Ctrl</kbd> <kbd>X</kbd>, <kbd>Ctrl</kbd> <kbd>V</kbd> | Copy, cut, paste |
| <kbd>Ctrl</kbd> <kbd>D</kbd>, <kbd>Ctrl</kbd> <kbd>R</kbd> | With `fillHandle`, fill the selected range down from its top row, or right from its first column {{badge Next release}} |
| <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>D</kbd>, <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>R</kbd> | Fill up from the bottom row, or left from the last column {{badge Next release}} |
| <kbd>Shift</kbd> <kbd>F10</kbd>, or the menu key | With `contextMenu`, open the menu of the cell {{badge Next release}} |

### Groups and detail rows {#groups}

| Keys | What they do |
| --- | --- |
| <kbd>Alt</kbd> <kbd>↓</kbd> | Opens the group, or the detail of the row |
| <kbd>Alt</kbd> <kbd>↑</kbd> | Closes it |
| <kbd>Enter</kbd> on a group row | Opens and closes the group |

## In the headers {#headers}

The headers are one stop for <kbd>Tab</kbd>, before the cells.

| Keys | What they do |
| --- | --- |
| <kbd>←</kbd>, <kbd>→</kbd> | Move between headers |
| <kbd>Enter</kbd> | Sorts by the column. With <kbd>Shift</kbd>, adds it to the sort |
| <kbd>Alt</kbd> <kbd>↓</kbd> | Opens the column menu |
| <kbd>↓</kbd> | Goes to the rows |

The column menu holds everything a mouse can do to a column: sort, filter, pin, move left or right,
set an exact width {{badge Next release}}, autosize, group and hide.

## In a menu {#menus}

| Keys | What they do |
| --- | --- |
| <kbd>↑</kbd>, <kbd>↓</kbd>, <kbd>Home</kbd>, <kbd>End</kbd> | Move between items |
| <kbd>Enter</kbd> | Chooses the item |
| <kbd>Escape</kbd> | Closes the menu and returns to where you were |

## Screen readers {#screen-readers}

- The grid uses the ARIA `grid` roles, with row and column counts and positions, so a screen reader can
  say "row 12 of 1,000" although only a few rows are drawn.
- A sorted column says so with `aria-sort`, and a selected row with `aria-selected`.
- There is one tab stop for the headers and one for the cells. Arrow keys move inside each.
- Whatever has focus shows a focus mark.
- Give each grid a name with `aria-label` or `aria-labelledby`, as you would any region of a page:

```tsx
<DataGrid aria-label="People" columnDefs={columns} rowData={people} />
```

> [!NOTE]
> The grid has not been through a formal accessibility audit. If something cannot be reached or is read
> wrongly, please [report it](https://github.com/hammad2914/gridfold/issues).

## Colour and motion

The project's tests check the text colours of both themes for contrast. The grid's few animations are
switched off when the system asks for reduced motion.
