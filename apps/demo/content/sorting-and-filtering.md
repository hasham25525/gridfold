---
title: Sorting and filtering
description: Let people sort by one column or several, filter with text, numbers, dates and lists of values, and search every column at once.
---

{{example filtering}}

## Sorting

Sorting is on for every column. A click on a header sorts by that column: first ascending, then
descending, then not at all. Hold <kbd>Shift</kbd> and click another header to sort by both.

| To | Set |
| --- | --- |
| Stop a column being sorted | `sortable: false` on the column |
| Sort when the grid first shows | `sort: 'asc'` or `'desc'` on the column |
| Say which of several sorted columns comes first | `sortIndex` on each, lowest first |
| Change what a click cycles through | `sortingOrder={['desc', 'asc', null]}` on the grid |
| Sort by one column at a time, even with Shift | `suppressMultiSort` on the grid |

### Your own order {#comparator}

Blank values come first, then numbers, dates and booleans by value, and everything else as text. For
any other order, give the column a `comparator`. It returns a negative number when `a` comes first.

```tsx
const LEVELS = ['Junior', 'Mid', 'Senior', 'Lead'];

const columns: ColDef<Person>[] = [
  {
    field: 'level',
    // The order of the ladder, not of the alphabet.
    comparator: (a, b) => LEVELS.indexOf(a) - LEVELS.indexOf(b),
  },
];
```

### Sorting in code

```tsx
grid.current?.setSortModel([
  { colId: 'department', sort: 'asc' },
  { colId: 'salary', sort: 'desc' },
]);
grid.current?.getSortModel(); // The same shape, to save and put back.
grid.current?.setSortModel([]); // No sort.
```

`onSortChanged` runs after every change, with the new `sortModel`.

## Column filters {#filters}

`filter: true` gives a column the filter that suits its [kind of value](/docs/columns/#kinds). Or name
one:

| `filter` | What the user gets |
| --- | --- |
| `'text'` | Contains, does not contain, equals, does not equal, starts with, ends with, blank, not blank |
| `'number'` | Equals, does not equal, less than, greater than and their "or equal to" forms, between, blank, not blank |
| `'date'` | Equals, does not equal, before, after, between, blank, not blank |
| `'set'` | A list of the values in the column, each with a checkbox, a count and a search box |

Text, number and date filters take two conditions, joined by "and" or "or".

A filter opens from the funnel button in the header. With `floatingFilter: true`, a box under the header
filters as you type.

### What the box under a number column accepts {#number-box}

| Typed | Means |
| --- | --- |
| `120` or `=120` | Equals 120 |
| `>100`, `>=100`, `<50`, `<=50` | Greater than, and so on |
| `!=0` or `<>0` | Does not equal 0 |
| `10..20` or `10 to 20` | Between 10 and 20 |
| `1,000..2,000` | Thousands separators are ignored {{badge Next release}} |

### Settings {#filter-params}

`filterParams` on a column changes how its filter works:

| Setting | For | What it does | Default |
| --- | --- | --- | --- |
| `caseSensitive` | Text | Tells `A` from `a` | `false` |
| `debounceMs` | Text, number | Waits this long after a key press before filtering | 250 |
| `values` | Set | The values to list, in place of the ones found in the rows | |
| `sortValues` | Set | Sorts the listed values | `true` |
| `filterValueGetter` | All | Reads the value to filter on, in place of the cell's value | |

## Search across columns {#quick-filter}

`quickFilterText` keeps the rows that hold every word of the text, in any column.

```tsx
const [search, setSearch] = useState('');

<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
<DataGrid columnDefs={columns} rowData={people} quickFilterText={search} />
```

Searching many thousands of rows on every key press can lag behind the typing. Wait for a pause before
passing the text on, as the [demo](/demo/) does.

A column can say what text it adds to the search with `getQuickFilterText`. Return an empty string to
leave the column out.

## Filters in code {#filter-models}

Each filter has a model: a plain object that says what it is set to.

```tsx
const api = grid.current;

// One column.
api?.setColumnFilter('name', {
  filterType: 'text',
  conditions: [{ type: 'startsWith', filter: 'A' }],
});

api?.setColumnFilter('salary', {
  filterType: 'number',
  operator: 'AND',
  conditions: [
    { type: 'greaterThanOrEqual', filter: 60000 },
    { type: 'lessThan', filter: 90000 },
  ],
});

api?.setColumnFilter('joined', {
  filterType: 'date',
  conditions: [{ type: 'inRange', dateFrom: '2020-01-01', dateTo: '2021-12-31' }],
});

api?.setColumnFilter('department', { filterType: 'set', values: ['Design', 'Sales'] });

// Every column at once: save it, and put it back.
const saved = api?.getFilterModel();
api?.setFilterModel(saved ?? null);

// Clear everything.
api?.setFilterModel(null);
```

`onFilterChanged` runs after every change, with the `filterModel` and the `quickFilterText`.

## Your own filter logic {#custom}

There are two ways to filter with a function.

**For one column**, give `filter` an object with `doesFilterPass`. The grid draws nothing for it: you
set its model from your own controls, and the model is whatever you choose.

```tsx
const columns: ColDef<Person>[] = [
  {
    field: 'salary',
    filter: {
      doesFilterPass: ({ value, model }) => typeof value === 'number' && value >= (model as number),
    },
  },
];

// From a slider, a button or anything else of yours:
grid.current?.setColumnFilter('salary', { filterType: 'custom', model: 80000 });
```

**For the whole row**, use an external filter. Tell the grid when it is on, and which rows pass.

```tsx
const [onlyFullTime, setOnlyFullTime] = useState(false);

// The grid cannot see your state change, so tell it.
useEffect(() => grid.current?.onExternalFilterChanged(), [onlyFullTime]);

<DataGrid
  ref={grid}
  columnDefs={columns}
  rowData={people}
  isExternalFilterPresent={() => onlyFullTime}
  doesExternalFilterPass={(node) => node.data?.fullTime === true}
/>;
```

## After an edit

When a value is edited, its row stays where it is, even if the sort or a filter would now move or hide
it. Rows jumping away under the cursor is worse than a list that is briefly out of order. To apply the
sort and the filters again, call `api.refreshRowModel()`.
