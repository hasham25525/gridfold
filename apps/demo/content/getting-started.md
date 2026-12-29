---
title: Getting started
description: Put a working data grid on your page in a few minutes. Install one package, add one file, then switch features on as you need them.
---

GridFold is a data grid for React and Next.js. It is free under the MIT licence, written in TypeScript,
and depends on nothing but React. There are no modules to register and no licence key to buy.

This is the grid, running in this page. Click a header to sort. Type in a box under a header to filter.
Double-click a salary to change it. Drag across some cells to see their sum under the grid.

{{example features}}

## Before you start

You need three things:

- **React 18 or later.** React 19 works too.
- **A project that can import a CSS file**, which Next.js, Vite, Remix and most other setups can.
- **Nothing else.** TypeScript is optional, and the types come with the package.

## 1. Install {#install}

{{install}}

This is the only package to install. It brings the engine, `@gridfold/core`, with it.

## 2. Add a grid {#add-a-grid}

Create this file. It is a whole component, so you can copy it as it is and it will run.

{{example quick-start show=code-first}}

What each part does:

- `import '@gridfold/react/styles.css'` loads the look of the grid. It is needed once in your app, in any
  file. Without it the grid has no borders and no layout.
- `rows` is your data: one object for each row.
- `columns` says which properties to show. The header text comes from the field name, so `jobTitle`
  becomes "Job Title". Set `headerName` to choose your own.
- `<DataGrid>` draws the grid. It needs `columnDefs`. Everything else is optional.
- `'use client'` is for Next.js, where a file that uses the grid must be a client file. Other setups
  ignore the line.

## 3. Give it a height {#height}

The grid fills its parent and scrolls inside it, so **the parent needs a height**. This is the one thing
people miss. Any of these works:

```tsx
// A fixed height.
<div style={{ height: 500 }}>
  <DataGrid columnDefs={columns} rowData={rows} />
</div>

// A share of the window.
<div style={{ height: '80vh' }}>
  <DataGrid columnDefs={columns} rowData={rows} />
</div>

// No height at all: the grid grows to fit its rows. Use this for short lists.
<DataGrid columnDefs={columns} rowData={rows} autoHeight />
```

> [!WARNING]
> A grid in a parent with no height is zero pixels tall: the page looks as if nothing was drawn. If your
> grid does not show, check the height first.

## 4. Switch features on {#features}

Sorting and resizing work from the start. Everything else is an option you turn on, either for one
column or for the whole grid.

```tsx
const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1 },
  { field: 'department', filter: 'set' },
  { field: 'salary', cellDataType: 'number', editable: true },
];

<DataGrid
  columnDefs={columns}
  // Merged into every column: a filter, and a filter box under each header.
  defaultColDef={{ filter: true, floatingFilter: true }}
  rowData={rows}
  // A stable id for each row, so selection and edits survive new data.
  getRowId={(row) => row.data.id}
  cellSelection
  statusBar
/>
```

The options most people reach for first:

| To get | Set | Read more |
| --- | --- | --- |
| Filters | `filter` and `floatingFilter` on a column | [Sorting and filtering](/docs/sorting-and-filtering/) |
| Editing | `editable` on a column | [Editing](/docs/editing/) |
| A column that stays in view | `pinned` on a column | [Columns](/docs/columns/#pinning) |
| Row selection with checkboxes | `rowSelection="multiple"` | [Selection](/docs/selection/) |
| Cell ranges, copy and paste | `cellSelection` | [Selection](/docs/selection/#cell-ranges) |
| Groups with totals | `rowGroup` and `aggFunc` on a column | [Grouping](/docs/grouping/) |
| Pages | `pagination` | [Rows and data](/docs/rows/#pagination) |
| Dark theme | `theme="dark"` or `theme="auto"` | [Theming](/docs/theming/) |

The grid at the top of this page is this code. Open "Code for this example" under it to see all of it.

## 5. Control it from your code {#api}

A `ref` on the grid gives you its API: every action a person can take, you can take in code.

{{example grid-api}}

The API also reads state, so you can save it and put it back: `getColumnState()`, `getSortModel()` and
`getFilterModel()` each have a matching method that applies what they returned. The
[Grid API](/docs/grid-api/) page lists every method.

## TypeScript

Pass the type of your rows to `ColDef` and to `GridApi`, and every callback knows it:

```tsx
const columns: ColDef<Person>[] = [
  {
    field: 'salary',
    // `p.data` is a Person, or undefined on a group row.
    valueFormatter: (p) => (p.data ? `${p.value} (${p.data.city})` : ''),
  },
];

const grid = useRef<GridApi<Person>>(null);
grid.current?.getSelectedRows(); // Person[]
```

Every type is exported from `@gridfold/react`. The [Types](/docs/types/) page lists them.

## If something is wrong {#troubleshooting}

| What you see | Why, and what to do |
| --- | --- |
| Nothing where the grid should be | The parent has no height. [Give it a height](#height), or pass `autoHeight`. |
| Plain text with no borders or layout | The stylesheet is missing. Add `import '@gridfold/react/styles.css'` once in your app. |
| Next.js says functions cannot be passed to Client Components | Column definitions hold functions, so they must live in a client file. See [Next.js](/docs/nextjs/). |
| A warning that the server and the browser drew different text | A date or number was formatted with the visitor's locale. Format with a fixed locale. See [Next.js](/docs/nextjs/#formatting). |
| Selection or open groups are lost when the data changes | Rows have no stable id. Pass [`getRowId`](/docs/grid-options/#getRowId). |
| An edit changed your original objects | That is how edits work by default. Give the grid copies, or use [`readOnlyEdit`](/docs/editing/#controlled-data). |

Still stuck? [Open an issue](https://github.com/hammad2914/gridfold/issues) with a small example.

## About versions

These pages describe the `main` branch. A few features are newer than the latest release on npm. They
carry this mark: {{badge Next release}}. They arrive with the next version.

## Where next

{{pages columns rows sorting-and-filtering editing theming grid-options}}
