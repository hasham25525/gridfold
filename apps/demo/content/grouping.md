---
title: Grouping and totals
description: Group rows by any number of columns, show a count and totals on each group, and add a row of totals at the bottom.
---

{{example grouping}}

## Grouping rows

Set `rowGroup: true` on a column, and rows with the same value there are gathered under a group row.
Group by several columns and the groups nest. `rowGroupIndex` says which comes first.

```tsx
const columns: ColDef<Person>[] = [
  { field: 'country', rowGroup: true, rowGroupIndex: 0 },
  { field: 'city', rowGroup: true, rowGroupIndex: 1 },
  { field: 'name' },
];
```

The grid adds a column for the groups, with the arrow that opens each one and the number of rows in it.
The columns you group by are hidden while they are grouped, since the group column already shows their
values. Set `showGroupedColumns` to keep them.

| Option | What it does | Default |
| --- | --- | --- |
| `groupDefaultExpanded` | How many levels start open: `0` none, `1` the first, `-1` all | `0` |
| `autoGroupColumnDef` | Options for the group column: its `headerName`, `width`, `pinned` and so on | |
| `showGroupBar` | Shows a bar above the grid with the columns rows are grouped by | off |
| `showGroupedColumns` | Keeps a column visible while rows are grouped by it | off |

## Letting people choose {#by-the-user}

The column menu has "Group by" for every column, and with `showGroupBar` each group has a button in the
bar that removes it. Set `enableRowGroup: false` on a column that makes no sense to group by, such as a
name or a salary.

## Totals on groups {#totals}

`aggFunc` on a column says what a group row shows for it.

| `aggFunc` | A group row shows |
| --- | --- |
| `'sum'` | The total |
| `'avg'` | The average |
| `'min'`, `'max'` | The smallest, the largest |
| `'count'` | How many values there are |
| `'first'`, `'last'` | The first value, the last value |

Or give a function. It gets the `values` of every row under the group:

```tsx
{
  field: 'salary',
  // The middle value: half the group earns more, half earns less.
  aggFunc: ({ values }) => {
    const sorted = values.filter((v): v is number => typeof v === 'number').sort((a, b) => a - b);
    return sorted.length ? sorted[Math.floor(sorted.length / 2)] : undefined;
  },
}
```

A column's `valueFormatter` draws the totals as it draws the cells, so check for a value that is not
there. See the note under [Values and how they are shown](/docs/columns/#values).

## A total for the whole grid {#total-row}

{{badge Next release}}

`totalRow` adds a row at the bottom that stays in place. It shows the same `aggFunc` results, over every
row that passes the filters. It works with or without groups. The example at the top of this page has
one.

## Groups in code {#api}

```tsx
const api = grid.current;

api?.setRowGroupColumns(['department', 'city']); // Group by these, in this order.
api?.addRowGroupColumn('level'); // One more, inside the others.
api?.setRowGroupColumns([]); // No groups.

api?.expandAll();
api?.collapseAll();
```

`onColumnRowGroupChanged` tells you when the grouped columns change, and `onRowGroupOpened` when a group
is opened or closed.

In callbacks, a group row has `node.kind === 'group'`. It has no `data`. Its `key` is the group's value
as text, `children` holds what is directly under it, `leafChildren` holds every data row under it, and
`aggData` holds its totals by column id. See [`RowNode`](/docs/types/#RowNode).

## Order of the groups

Groups follow the sort. Sort by the group column, or by a column with an `aggFunc`, and the groups are
put in that order. A grouped column's own [`comparator`](/docs/sorting-and-filtering/#comparator) orders
its groups {{badge Next release}}.
