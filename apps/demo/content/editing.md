---
title: Editing
description: Let people change cells with built-in or custom editors, keep your data in step, and give them undo and redo.
---

{{example editing}}

## Making cells editable

Set `editable: true` on a column, or on `defaultColDef` for all of them. Pass a function to decide cell
by cell:

```tsx
{
  field: 'salary',
  // People who have left cannot have their salary changed.
  editable: (p) => p.data?.status !== 'Left',
}
```

An edit starts with a double-click, <kbd>Enter</kbd>, <kbd>F2</kbd>, or by typing, which replaces what
was there. <kbd>Enter</kbd> or <kbd>Tab</kbd> keeps the change, and so does clicking away.
<kbd>Escape</kbd> gives it up.

| Option | What it does | Default |
| --- | --- | --- |
| `singleClickEdit` | Starts an edit with one click | off |
| `stopEditingWhenCellsLoseFocus` | Keeps the change when focus leaves the cell | on |
| `tabToNextCell` | <kbd>Tab</kbd> moves to the next cell. Set `false` and it leaves the cells, as it leaves any other control | on |

## Editors {#editors}

The editor follows the column's [kind of value](/docs/columns/#kinds). Or choose one with `cellEditor`:

| `cellEditor` | What the user gets |
| --- | --- |
| `'text'` | A text box |
| `'number'` | A number box |
| `'date'` | The browser's date picker |
| `'select'` | A list of the choices in `cellEditorParams.values` |
| `'checkbox'` | A checkbox, changed with a click or <kbd>Space</kbd> without opening an editor |
| `'largeText'` | A box of several lines. <kbd>Shift</kbd> <kbd>Enter</kbd> adds a line |

```tsx
{
  field: 'status',
  editable: true,
  cellEditor: 'select',
  cellEditorParams: { values: ['Active', 'On leave', 'Left'] },
}
```

### An editor of your own {#custom-editor}

An editor is a React component. It gets the cell's `value`, and
[these props](/docs/types/#CellEditorProps) to report back with:

```tsx
import type { CellEditorProps } from '@gridfold/react';

function Rating({ value, onValueChange, stopEditing }: CellEditorProps<Person, number>) {
  return (
    <input
      type="range"
      min={1}
      max={5}
      defaultValue={value}
      autoFocus
      // Tell the grid the value on every change. It is written when the edit ends.
      onChange={(event) => onValueChange(Number(event.target.value))}
      onBlur={() => stopEditing()}
    />
  );
}

const columns: ColDef<Person>[] = [{ field: 'rating', editable: true, cellEditor: Rating }];
```

`stopEditing(true)` gives the change up. `initialKey` is the key that started the edit when the user
began by typing, so your editor can start with it.

## Checking and changing what was typed {#parsing}

`valueParser` turns what was typed, or pasted, into the value to store. `valueSetter` writes it, when
writing to `field` is not what you want. Return `false` from the setter to refuse the change.

```tsx
{
  field: 'salary',
  editable: true,
  // "98,000" and "98000" both become the number 98000.
  valueParser: (p) => Number(String(p.newValue).replace(/,/g, '')),
  // Refuse anything that is not a sensible salary.
  valueSetter: (p) => {
    if (!Number.isFinite(p.newValue) || p.newValue < 0) return false;
    p.data.salary = p.newValue;
    return true;
  },
}
```

## Where the change goes {#data}

By default the grid writes the new value into your row object, then calls `onCellValueChanged`:

```tsx
<DataGrid
  columnDefs={columns}
  rowData={people}
  onCellValueChanged={(event) => {
    // event.data is the row, already changed.
    save(event.data, event.colDef.field, event.oldValue, event.newValue);
  }}
/>
```

`event.source` says how the change came about: `'edit'`, `'paste'`, `'fill'`, `'clear'`, `'undo'`,
`'redo'` or `'api'`.

### Data you do not want changed {#controlled-data}

If your rows live in React state or a store, they should not be changed behind its back. Set
`readOnlyEdit`: the grid then leaves your objects alone and asks you to make the change.

```tsx
const [people, setPeople] = useState(initialPeople);

<DataGrid
  columnDefs={columns}
  rowData={people}
  getRowId={(row) => row.data.id}
  readOnlyEdit
  onCellEditRequest={(event) => {
    const field = event.colDef.field;
    const changed = event.data;
    if (!field || !changed) return;
    setPeople((rows) => rows.map((row) => (row.id === changed.id ? { ...row, [field]: event.newValue } : row)));
  }}
/>;
```

## Undo and redo {#undo}

<kbd>Ctrl</kbd> <kbd>Z</kbd> takes back the last change, and <kbd>Ctrl</kbd> <kbd>Y</kbd> makes it again.
A paste or a fill over many cells is one step. The grid keeps the last 50 changes: `undoRedoLimit`
changes that number, and `0` turns undo off.

In code: `api.undo()`, `api.redo()`, `api.canUndo()` and `api.canRedo()`.

## Editing in code {#api}

```tsx
const api = grid.current;

api?.startEditing(0, 'salary'); // Row index among the rows shown, then the column id.
api?.stopEditing(); // Keeps the change. stopEditing(true) gives it up.

// Write a value without opening an editor.
const node = api?.getRowNode('p07');
if (node) api?.setCellValue(node, 'salary', 91000);
```

## After an edit

An edited row stays where it is, even if the sort or a filter would now move or hide it. Call
`api.refreshRowModel()` to sort and filter again.
