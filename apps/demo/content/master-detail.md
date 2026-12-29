---
title: Master/detail
description: Let each row open to show more below it: another grid, a form, a chart, or any component of yours.
---

With `masterDetail`, each row gets an arrow that opens a detail row under it. What the detail row shows
is up to you: `detailRenderer` is a React component.

{{example master-detail}}

## Setting it up

```tsx
import { DataGrid, type DetailRendererProps } from '@gridfold/react';

function OrderLines({ data }: DetailRendererProps<Order>) {
  return (
    <ul>
      {data.lines.map((line) => (
        <li key={line.id}>
          {line.quantity} × {line.product}
        </li>
      ))}
    </ul>
  );
}

<DataGrid
  columnDefs={columns}
  rowData={orders}
  getRowId={(row) => row.data.id}
  masterDetail
  detailRenderer={OrderLines}
/>;
```

The component gets [`DetailRendererProps`](/docs/types/#DetailRendererProps): the row's `data`, its
`node`, the grid's `api` and your [`context`](/docs/grid-options/#context).

Pass [`getRowId`](/docs/rows/#ids), so that open rows stay open when the data changes.

## Options {#options}

| Option | What it does | Default |
| --- | --- | --- |
| `masterDetail` | Turns detail rows on | off |
| `detailRenderer` | The component that draws a detail row | |
| `detailRowHeight` | Height of a detail row, in pixels | 300 |
| `getRowHeight` | Height of one row. It is asked for detail rows too | |
| `isRowMaster` | Says which rows can be opened. Others get no arrow | every row |

The arrow goes in the first column. To put it in another, set
[`showDetailToggle`](/docs/column-options/#showDetailToggle) on that column.

## Height of a detail row {#height}

The grid must know where every row is without drawing it, so a detail row gets its height from you, not
from what is inside it. Give one height for all with `detailRowHeight`, or work it out row by row with
`getRowHeight`. For a detail row, `node.kind` is `'detail'` and `data` is the data of the row above it.

```tsx
<DataGrid
  columnDefs={columns}
  rowData={orders}
  masterDetail
  detailRenderer={OrderLines}
  getRowHeight={({ node, data }) =>
    // A title, the lines, and some space around them. Other rows keep the usual height.
    node.kind === 'detail' ? 48 + (data?.lines.length ?? 0) * 28 : undefined
  }
/>
```

If what you show is taller than the row, let your component scroll inside it.

## A grid in a grid {#nested}

A detail row can hold another `<DataGrid>`, as the example at the top does. Two things make it sit
well:

- Give the inner grid `autoHeight` when it has few rows, or a parent with a height when it has many.
- Give it its own `aria-label`, so the two grids can be told apart by a screen reader.

## Opening rows in code {#api}

Rows are named by their id, so pass [`getRowId`](/docs/rows/#ids).

```tsx
const api = grid.current;

api?.setDetailExpanded('order-17', true); // Open. Pass false to close.
api?.isDetailExpanded('order-17'); // true
```

## Keyboard

<kbd>Alt</kbd> <kbd>↓</kbd> opens the detail of the row that has focus, and <kbd>Alt</kbd> <kbd>↑</kbd>
closes it. On the cell that holds the arrow, <kbd>Enter</kbd> does both when the cell cannot be edited.
The [Keyboard](/docs/keyboard/) page lists every key.
