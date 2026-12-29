---
title: Grid options
description: Every prop of the DataGrid component, with its type and what it does.
---

These are the props of `<DataGrid>`. Only `columnDefs` is required.

```tsx
import { DataGrid } from '@gridfold/react';

<DataGrid columnDefs={columns} rowData={rows} pagination pageSize={50} />;
```

A prop can change at any time: pass a new value and the grid follows. Options for one column are on the
[Column options](/docs/column-options/) page, and the methods you call on the grid are on the
[Grid API](/docs/grid-api/) page.

Each name below is a link you can copy, to point someone at one option.

{{api DataGridProps except="events" level=2}}

## Events

Every event is a function prop whose name starts with `on`. Each receives one object, which always
holds the grid's `api` and your [`context`](#context), along with what is listed for its type on the
[Types](/docs/types/#events) page.

```tsx
<DataGrid
  columnDefs={columns}
  rowData={rows}
  onCellValueChanged={(event) => console.log(event.colDef.field, event.oldValue, event.newValue)}
  onSelectionChanged={(event) => console.log(event.selectedIds)}
/>
```

{{api DataGridProps only="events"}}
