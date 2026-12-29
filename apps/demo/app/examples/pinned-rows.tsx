'use client';

import { DataGrid, type ColDef } from '@gridfold/react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { dollars, people, type Person } from './people';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, minWidth: 150 },
  { field: 'department', filter: 'set' },
  // The total row sums up every column that has an `aggFunc`.
  { field: 'salary', cellDataType: 'number', aggFunc: 'sum', valueFormatter: (p) => dollars(p.value) },
];

// The first two people stay under the header. The rest scroll.
const pinned = people.slice(0, 2);
const rest = people.slice(2);

export default function PinnedRows() {
  const theme = useDocsTheme(); // docs-only
  return (
    <div style={{ height: 340 }}>
      <DataGrid
        theme={theme}
        columnDefs={columns}
        defaultColDef={{ floatingFilter: true }}
        rowData={rest}
        pinnedTopRows={pinned}
        totalRow
        getRowId={(row) => row.data.id}
      />
    </div>
  );
}
