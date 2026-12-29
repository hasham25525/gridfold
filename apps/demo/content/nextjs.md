---
title: Next.js
description: Use the grid in the App Router and the Pages Router. The first rows are in the HTML the server sends, so there is no loading flash.
---

The grid renders on the server. In the App Router the first screen of rows is already in the HTML, and
the grid starts working as soon as the page's script arrives.

## App Router

`@gridfold/react` is a client module. Put the grid, and its column definitions, in a client file:

```tsx title="app/people/people-grid.tsx"
'use client';

import { DataGrid, type ColDef } from '@gridfold/react';
import type { Person } from './data';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1 },
  { field: 'salary', cellDataType: 'number', valueFormatter: (p) => p.value?.toFixed(2) ?? '' },
];

export function PeopleGrid({ people }: { people: Person[] }) {
  return <DataGrid columnDefs={columns} rowData={people} getRowId={(row) => row.data.id} />;
}
```

Load the rows in a server component and hand them over as a prop:

```tsx title="app/people/page.tsx"
import { loadPeople } from './data';
import { PeopleGrid } from './people-grid';

export default async function Page() {
  const people = await loadPeople();
  return (
    <div style={{ height: '80vh' }}>
      <PeopleGrid people={people} />
    </div>
  );
}
```

Import the stylesheet once, in the root layout:

```tsx title="app/layout.tsx"
import '@gridfold/react/styles.css';
```

### Why the columns go in the client file {#client-file}

Column definitions usually hold functions: a formatter, a renderer, a comparator. A function cannot be
sent from a server component to a client one, and Next.js reports an error if you try. Rows are plain
data, so they cross without trouble.

The rule is short: **rows can come from the server; columns live with the grid.**

### Formatting dates and numbers {#formatting}

The server and the browser must write the same text, or React reports a mismatch. `toLocaleString()`
with no locale uses the server's locale on the server and the visitor's in the browser, and they differ.

Format with a fixed locale:

```ts
// The same text on the server and in every browser.
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

const columns: ColDef<Person>[] = [
  { field: 'salary', cellDataType: 'number', valueFormatter: (p) => money.format(p.value) },
];
```

For dates, keep them as `yyyy-mm-dd` text in your rows. The grid sorts and filters such text as dates,
and no time zone can move the day.

### Data that arrives later

If the rows are fetched in the browser, show the loading message until they arrive:

```tsx
<DataGrid columnDefs={columns} rowData={people ?? []} loading={people === null} />
```

## Pages Router

The grid works the same way. Import the stylesheet in `pages/_app.tsx`, and use `<DataGrid>` in any page
or component. There is no client and server split to think about.

## Static export

A site built with `output: 'export'` works too. This documentation is one: every grid on these pages was
drawn to HTML when the site was built.

## Theme without a flash

`theme="auto"` follows the system setting with CSS alone, so the right theme is drawn before any script
runs. If your site has its own light and dark switch, pass `'light'` or `'dark'` from it. See
[Theming](/docs/theming/).
