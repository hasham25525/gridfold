---
title: Grid API
description: Every method you can call on the grid from your own code, with its arguments and what it does.
---

The API is what a `ref` on the grid gives you. Anything a person can do in the grid, the API can do
too, and it can read the grid's state back.

```tsx
import { DataGrid, type GridApi } from '@gridfold/react';
import { useRef } from 'react';

function People() {
  const grid = useRef<GridApi<Person>>(null);

  return (
    <>
      <button type="button" onClick={() => grid.current?.exportDataAsCsv()}>
        Download
      </button>
      <DataGrid ref={grid} columnDefs={columns} rowData={people} />
    </>
  );
}
```

The same object comes with every event and callback, as `api`:

```tsx
<DataGrid
  columnDefs={columns}
  rowData={people}
  onGridReady={({ api }) => api.autoSizeAllColumns()}
/>
```

> [!NOTE]
> The `ref` is `null` until the grid is on the page. To do something as soon as it is,
> use [`onGridReady`](/docs/grid-options/#onGridReady).

Where a method takes a row index, it is the row's place among the rows now shown, counted from 0, after
sorting, filtering and grouping. Where it takes a row id, it is what
[`getRowId`](/docs/grid-options/#getRowId) returned.

{{api GridApi level=2}}
