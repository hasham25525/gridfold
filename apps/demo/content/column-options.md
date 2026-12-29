---
title: Column options
description: Every property of a column definition, with its type and what it does.
---

A column definition is one entry of `columnDefs`. Options set in
[`defaultColDef`](/docs/grid-options/#defaultColDef) apply to every column, and a column that sets the
same option wins. The [Columns](/docs/columns/) guide shows them in use.

```tsx
import type { ColDef } from '@gridfold/react';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, pinned: 'left' },
  { field: 'salary', cellDataType: 'number', editable: true, aggFunc: 'sum' },
];
```

A column needs a `field`, a `colId`, or both.

{{api ColDef level=2}}

## Header groups {#header-groups}

An entry of `columnDefs` with `children` is a header that sits over several columns. See
[Header groups](/docs/columns/#groups).

{{types ColGroupDef}}

## Columns the grid adds {#added-columns}

The grid adds a column of its own for row checkboxes, and one for groups. Their ids are exported, for
use with the API and with saved column state:

```tsx
import { GROUP_COLUMN_ID, SELECTION_COLUMN_ID } from '@gridfold/react';

grid.current?.setColumnPinned(GROUP_COLUMN_ID, 'left');
```

The group column takes its options from [`autoGroupColumnDef`](/docs/grid-options/#autoGroupColumnDef).
